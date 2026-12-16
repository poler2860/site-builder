import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IPC, PROJECT_EXT, type AppInfo } from '../shared/ipc';
import icon from '../../build/icon.png?asset';
import { buildMenu } from './menu';
import { askUnsaved, registerProjectIpc } from './projectIpc';
import { clearRecent, getRecent, onRecentChange } from './recent';
import { initRecovery, resumeRecovery, shutdownRecovery } from './recovery';
import { loadWindowState, trackWindowState } from './windowState';

const isDev = !app.isPackaged;
const devUrl = process.env['ELECTRON_RENDERER_URL'];
const autosaveSeconds = Math.max(1, Number(process.env['SITE_BUILDER_AUTOSAVE_SECONDS']) || 30);

// Native Wayland when available (Hyprland, GNOME, KDE), X11 otherwise.
app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
app.setName('Site Builder');
// Tests use their own data folder (recent files, recovery) and their own single-instance lock.
if (process.env['SITE_BUILDER_USER_DATA']) app.setPath('userData', resolve(process.env['SITE_BUILDER_USER_DATA']));

// One app instance: double-clicking another .site file opens it in the running window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let mainWindow: BrowserWindow | null = null;
let rendererReady = false;
let pendingFile: string | null = findProjectArg(process.argv.slice(1), process.cwd());
let quitting = false;
/** Per window: project name and unsaved state, reported by the editor. */
const docState = new WeakMap<BrowserWindow, { name: string; dirty: boolean }>();
const closeAllowed = new WeakSet<BrowserWindow>();

function findProjectArg(argv: string[], cwd: string): string | null {
  for (const arg of argv) {
    if (!arg || arg.startsWith('-')) continue;
    let path = arg;
    if (arg.startsWith('file://')) {
      try {
        path = fileURLToPath(arg);
      } catch {
        continue;
      }
    }
    path = resolve(cwd, path);
    if (extname(path).toLowerCase() === `.${PROJECT_EXT}` && existsSync(path)) return path;
  }
  return null;
}

/** Open a project from outside the editor: double-click, second launch, Open Recent. */
function routeOpenFile(path: string) {
  const win = mainWindow;
  if (win && !win.isDestroyed() && rendererReady) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    win.webContents.send(IPC.openFile, path);
  } else {
    pendingFile = path;
    if (app.isReady() && !mainWindow) createWindow();
  }
}

app.on('second-instance', (_e, argv, workingDirectory) => {
  const path = findProjectArg(argv.slice(1), workingDirectory);
  if (path) routeOpenFile(path);
  else if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

// macOS: files opened from Finder (also before the app is ready).
app.on('open-file', (e, path) => {
  e.preventDefault();
  routeOpenFile(path);
});

/** The map in Preview: see mapHtml in library/components.ts. */
const isMapUrl = (url: string) => url.startsWith('https://www.google.com/maps');

function isAppUrl(url: string) {
  return devUrl ? url.startsWith(devUrl) : url.startsWith('file://');
}

function isSafeExternal(url: string) {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

async function closeNow(win: BrowserWindow) {
  await shutdownRecovery();
  closeAllowed.add(win);
  if (!win.isDestroyed()) win.close();
}

function createWindow() {
  const state = loadWindowState();
  const win = new BrowserWindow({
    width: state?.bounds.width ?? 1440,
    height: state?.bounds.height ?? 900,
    x: state?.bounds.x,
    y: state?.bounds.y,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Site Builder',
    backgroundColor: '#f4f4f6',
    icon,
    autoHideMenuBar: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
    },
  });
  mainWindow = win;
  rendererReady = false;
  resumeRecovery();
  if (state?.maximized) win.maximize();
  trackWindowState(win);
  win.once('ready-to-show', () => win.show());
  // The window title is set by the editor (project name + unsaved mark), not by the page <title>.
  win.on('page-title-updated', (e) => e.preventDefault());

  // Ask before losing unsaved work. A clean close also removes the recovery copy.
  win.on('close', (e) => {
    if (closeAllowed.has(win)) return;
    e.preventDefault();
    void (async () => {
      const doc = docState.get(win);
      if (doc?.dirty) {
        const choice = await askUnsaved(win, doc.name);
        if (choice === 'cancel') {
          quitting = false;
          return;
        }
        if (choice === 'save') {
          // The editor saves, then calls closeWindow(). If saving is cancelled, the window stays.
          win.webContents.send(IPC.saveBeforeClose);
          return;
        }
      }
      await closeNow(win);
    })();
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
    if (quitting) app.quit();
  });

  // Never open new windows or navigate away from the editor.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  win.webContents.on('will-frame-navigate', (e) => {
    // The canvas iframe must stay on about:blank (GrapesJS writes into it).
    // Inside it, Preview shows maps; nothing else may load.
    const inCanvas = !!e.frame?.parent?.parent;
    if (!e.isMainFrame && !e.url.startsWith('about:') && !(inCanvas && isMapUrl(e.url))) e.preventDefault();
  });
  // A reload of the editor page: wait until it asks for files again. (The canvas iframe also
  // loads, so only the main frame counts.)
  win.webContents.on('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isSameDocument) rendererReady = false;
  });

  if (devUrl) win.loadURL(devUrl);
  else win.loadFile(join(__dirname, '../renderer/index.html'));
  return win;
}

ipcMain.handle(IPC.getAppInfo, (): AppInfo => ({
  name: app.getName(),
  version: app.getVersion(),
  platform: process.platform,
  isDev,
  autosaveSeconds,
  designMode: process.env['SITE_BUILDER_DESIGN_MODE'] === '1',
}));

ipcMain.on(IPC.setWindowTitle, (e, projectName: string, dirty: boolean) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!win) return;
  const name = String(projectName || 'Untitled');
  docState.set(win, { name, dirty: !!dirty });
  win.setTitle(process.platform === 'darwin' ? name : `${dirty ? '• ' : ''}${name} — Site Builder`);
  if (process.platform === 'darwin') win.setDocumentEdited(!!dirty);
});

ipcMain.on(IPC.closeWindow, (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win) void closeNow(win);
});

ipcMain.handle(IPC.takeLaunchFile, () => {
  rendererReady = true;
  const path = pendingFile;
  pendingFile = null;
  return path;
});

ipcMain.handle(IPC.openExternal, async (_e, url: string) => {
  if (isSafeExternal(url)) await shell.openExternal(url);
});

ipcMain.handle(IPC.saveTextFile, async (e, defaultName: string, content: string) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const opts = {
    defaultPath: join(app.getPath('documents'), String(defaultName).replace(/[\\/]/g, '-')),
    filters: [{ name: 'Web page', extensions: ['html'] }],
  };
  const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
  if (res.canceled || !res.filePath) return null;
  await writeFile(res.filePath, String(content), 'utf8');
  return res.filePath;
});

registerProjectIpc();

// Bundled fonts: resources/fonts in development, <app>/resources/fonts when installed.
const fontsDir = app.isPackaged ? join(process.resourcesPath, 'fonts') : join(app.getAppPath(), 'resources', 'fonts');
ipcMain.handle(IPC.readFont, async (_e, file: string) => {
  if (!/^[a-z0-9-]+\.woff2$/.test(String(file))) return null;
  try {
    return new Uint8Array(await readFile(join(fontsDir, file)));
  } catch {
    return null;
  }
});

function refreshMenu() {
  buildMenu({ isDev, recent: getRecent(), openRecent: routeOpenFile, clearRecent });
}

app.on('before-quit', () => {
  quitting = true;
});

app.whenReady().then(() => {
  initRecovery();
  refreshMenu();
  onRecentChange(refreshMenu);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
