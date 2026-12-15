// IPC handlers for project files, recent files and recovery.

import { app, BrowserWindow, dialog, ipcMain, nativeImage } from 'electron';
import { basename, dirname, extname, join } from 'node:path';
import {
  IPC, PROJECT_EXT,
  type AutosaveRequest, type OpenResult, type Rect, type SaveRequest, type SaveResult, type UnsavedChoice,
} from '../shared/ipc';
import { addRecent, getRecent, removeRecent } from './recent';
import { adoptRecovery, clearAutosave, discardRecovery, getRecovery, writeAutosave } from './recovery';
import { encodeSiteFile, readSiteFile, SiteFileError, writeFileAtomic } from './siteFile';

const FILTERS = [{ name: 'Site Builder project', extensions: [PROJECT_EXT] }];
let lastDir: string | null = null;

const defaultDir = () => lastDir ?? app.getPath('documents');

/** Project name = file name without the extension (renaming the file renames the site). */
export function projectNameFromPath(path: string) {
  const ext = extname(path);
  return basename(path, ext.toLowerCase() === `.${PROJECT_EXT}` ? ext : '');
}

const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Untitled site';

function errorText(e: unknown, fallback: string) {
  return e instanceof SiteFileError ? e.message : fallback;
}

function thumbFromImage(img: Electron.NativeImage) {
  if (img.isEmpty()) return undefined;
  return 'data:image/jpeg;base64,' + img.resize({ width: 360, quality: 'good' }).toJPEG(82).toString('base64');
}

async function captureThumb(win: BrowserWindow, r: Rect) {
  try {
    const rect = {
      x: Math.max(0, Math.round(r.x)),
      y: Math.max(0, Math.round(r.y)),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
    if (rect.width < 16 || rect.height < 16) return undefined;
    const img = await win.webContents.capturePage(rect);
    if (img.isEmpty()) return undefined;
    return { png: new Uint8Array(img.resize({ width: 640, quality: 'good' }).toPNG()), dataUrl: thumbFromImage(img) };
  } catch {
    return undefined;
  }
}

export async function openProjectAt(path: string): Promise<OpenResult> {
  try {
    const content = await readSiteFile(path);
    const name = projectNameFromPath(path);
    const thumb = content.thumb ? thumbFromImage(nativeImage.createFromBuffer(Buffer.from(content.thumb))) : undefined;
    addRecent({ path, name, thumb });
    lastDir = dirname(path);
    return { ok: true, project: { filePath: path, name, data: content.data } };
  } catch (e) {
    if (e instanceof SiteFileError && /moved or deleted/.test(e.message)) removeRecent(path);
    return { ok: false, error: errorText(e, 'The project could not be opened.') };
  }
}

export function askUnsaved(win: BrowserWindow | null, projectName: string): Promise<UnsavedChoice> {
  const opts: Electron.MessageBoxOptions = {
    type: 'warning',
    buttons: ['Save', "Don't Save", 'Cancel'],
    defaultId: 0,
    cancelId: 2,
    noLink: true,
    message: `Save changes to “${projectName || 'Untitled site'}”?`,
    detail: "Your changes will be lost if you don't save them.",
  };
  const shown = win ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts);
  return shown.then(({ response }) => (['save', 'discard', 'cancel'] as const)[response] ?? 'cancel');
}

export function registerProjectIpc() {
  ipcMain.handle(IPC.openProject, async (e): Promise<OpenResult> => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const opts: Electron.OpenDialogOptions = { defaultPath: defaultDir(), filters: FILTERS, properties: ['openFile'] };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (res.canceled || !res.filePaths[0]) return null;
    return openProjectAt(res.filePaths[0]);
  });

  ipcMain.handle(IPC.openProjectPath, (_e, path: string) => openProjectAt(String(path)));

  ipcMain.handle(IPC.saveProject, async (e, req: SaveRequest): Promise<SaveResult> => {
    const win = BrowserWindow.fromWebContents(e.sender);
    // Capture first: the save dialog could cover the canvas.
    const thumb = win && req.thumbRect ? await captureThumb(win, req.thumbRect) : undefined;
    let path = req.filePath;
    if (req.saveAs || !path) {
      const opts: Electron.SaveDialogOptions = {
        title: req.saveAs && path ? 'Save a copy as' : 'Save site',
        defaultPath: join(path ? dirname(path) : defaultDir(), `${safeFileName(req.name)}.${PROJECT_EXT}`),
        filters: FILTERS,
        properties: ['createDirectory', 'showOverwriteConfirmation'],
      };
      const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
      if (res.canceled || !res.filePath) return null;
      path = res.filePath;
      if (extname(path).toLowerCase() !== `.${PROJECT_EXT}`) path += `.${PROJECT_EXT}`;
    }
    const name = projectNameFromPath(path);
    try {
      const bytes = encodeSiteFile({ name, data: req.data, savedAt: Date.now(), thumb: thumb?.png }, app.getVersion());
      await writeFileAtomic(path, bytes);
    } catch (err) {
      return { ok: false, error: errorText(err, 'The project could not be saved.') };
    }
    lastDir = dirname(path);
    addRecent({ path, name, thumb: thumb?.dataUrl });
    return { ok: true, filePath: path, name };
  });

  ipcMain.handle(IPC.getRecent, () => getRecent());
  ipcMain.handle(IPC.removeRecent, (_e, path: string) => removeRecent(String(path)));

  ipcMain.handle(IPC.confirmUnsaved, (e, projectName: string) =>
    askUnsaved(BrowserWindow.fromWebContents(e.sender), String(projectName))
  );

  ipcMain.handle(IPC.writeAutosave, (_e, req: AutosaveRequest) => writeAutosave(req));
  ipcMain.handle(IPC.clearAutosave, () => clearAutosave());

  ipcMain.handle(IPC.getRecovery, async () => {
    const r = await getRecovery();
    return r && { name: r.name, filePath: r.filePath, savedAt: r.savedAt };
  });
  ipcMain.handle(IPC.restoreRecovery, async (): Promise<OpenResult> => {
    const r = await getRecovery();
    if (!r) return { ok: false, error: 'The recovered work is no longer available.' };
    // It becomes the current autosave copy, so it survives another crash.
    await adoptRecovery();
    return { ok: true, project: { filePath: r.filePath, name: r.name, data: r.content.data, restored: true } };
  });
  ipcMain.handle(IPC.discardRecovery, () => discardRecovery());
}
