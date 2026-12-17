import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import { basename } from 'node:path';
import { IPC, type MenuCommand, type RecentEntry } from '../shared/ipc';

const isMac = process.platform === 'darwin';

function send(command: MenuCommand) {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  win?.webContents.send(IPC.menuCommand, command);
}

/**
 * Items whose shortcut the editor page handles itself (undo, copy, zoom...).
 * The menu shows the shortcut but does not grab the key, so text fields and
 * the canvas keep their normal keyboard behaviour.
 */
function pageKey(label: string, accelerator: string, command: MenuCommand): MenuItemConstructorOptions {
  return { label, accelerator, registerAccelerator: false, click: () => send(command) };
}

function cmd(label: string, accelerator: string | undefined, command: MenuCommand): MenuItemConstructorOptions {
  return { label, accelerator, click: () => send(command) };
}

export interface MenuOptions {
  isDev: boolean;
  recent: RecentEntry[];
  openRecent(path: string): void;
  clearRecent(): void;
}

export function buildMenu({ isDev, recent, openRecent, clearRecent }: MenuOptions) {
  const recentItems: MenuItemConstructorOptions[] = recent.length
    ? [
        ...recent.map((r) => ({ label: r.name || basename(r.path), sublabel: r.path, click: () => openRecent(r.path) })),
        { type: 'separator' as const },
        { label: 'Clear Recent', click: clearRecent },
      ]
    : [{ label: 'No recent sites', enabled: false }];
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        cmd('New Site…', 'CmdOrCtrl+N', 'new-site'),
        cmd('Open…', 'CmdOrCtrl+O', 'open'),
        { label: 'Open Recent', submenu: recentItems },
        { type: 'separator' },
        cmd('Save', 'CmdOrCtrl+S', 'save'),
        cmd('Save As…', 'CmdOrCtrl+Shift+S', 'save-as'),
        { type: 'separator' },
        cmd('Export…', 'CmdOrCtrl+E', 'export'),
        ...(isMac ? [] : [{ type: 'separator' as const }, { role: 'quit' as const }]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        pageKey('Undo', 'CmdOrCtrl+Z', 'undo'),
        pageKey('Redo', 'CmdOrCtrl+Shift+Z', 'redo'),
        { type: 'separator' },
        pageKey('Duplicate', 'CmdOrCtrl+D', 'duplicate'),
        pageKey('Wrap in Stack', 'Shift+A', 'wrap-stack'),
        pageKey('Group', 'CmdOrCtrl+G', 'group'),
        pageKey('Ungroup', 'CmdOrCtrl+Shift+G', 'ungroup'),
        { role: 'cut', registerAccelerator: false },
        { role: 'copy', registerAccelerator: false },
        { role: 'paste', registerAccelerator: false },
        { role: 'selectAll', registerAccelerator: false },
      ],
    },
    {
      label: 'View',
      submenu: [
        cmd('Desktop', 'CmdOrCtrl+1', 'device-desktop'),
        cmd('Tablet', 'CmdOrCtrl+2', 'device-tablet'),
        cmd('Mobile', 'CmdOrCtrl+3', 'device-mobile'),
        { type: 'separator' },
        pageKey('Zoom In', 'CmdOrCtrl+=', 'zoom-in'),
        pageKey('Zoom Out', 'CmdOrCtrl+-', 'zoom-out'),
        pageKey('Zoom to 100%', 'CmdOrCtrl+0', 'zoom-100'),
        pageKey('Fit to Window', 'Shift+1', 'zoom-fit'),
        pageKey('Zoom to Selection', 'Shift+2', 'zoom-selection'),
        { type: 'separator' },
        cmd('Preview', 'CmdOrCtrl+P', 'preview'),
        { role: 'togglefullscreen' },
        ...(isDev ? [{ type: 'separator' as const }, { role: 'reload' as const }, { role: 'toggleDevTools' as const }] : []),
      ],
    },
    {
      label: 'Help',
      submenu: [
        cmd('How to Use Site Builder', 'F1', 'help'),
        ...(isMac ? [] : [{ type: 'separator' as const }, { label: `About ${app.getName()}`, role: 'about' as const }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
