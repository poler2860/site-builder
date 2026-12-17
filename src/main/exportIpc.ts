// Exporting pages: choose a folder, ask before replacing files, write them.

import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { IPC, type ExportFile, type ExportResult } from '../shared/ipc';

let lastFolder: string | null = null;

/** Only plain page names like "index.html": nothing that leaves the folder. */
export const isSafePageFile = (name: unknown) =>
  typeof name === 'string' && /^[^\\/:*?"<>|]+\.html$/i.test(name) && !name.startsWith('.') && basename(name) === name;

const list = (names: string[]) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export function registerExportIpc() {
  ipcMain.handle(IPC.exportFiles, async (e, files: ExportFile[]): Promise<ExportResult> => {
    if (!Array.isArray(files) || !files.length || !files.every((f) => isSafePageFile(f?.name) && typeof f.content === 'string'))
      return { ok: false, error: 'These pages could not be exported.' };
    const win = BrowserWindow.fromWebContents(e.sender);
    const opts: Electron.OpenDialogOptions = {
      title: 'Choose a folder for the exported pages',
      buttonLabel: 'Export here',
      defaultPath: lastFolder ?? app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'],
    };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    const folder = res.filePaths[0];
    if (res.canceled || !folder) return null;
    lastFolder = folder;

    const existing = files.map((f) => f.name).filter((n) => existsSync(join(folder, n)));
    if (existing.length) {
      const ask: Electron.MessageBoxOptions = {
        type: 'question',
        buttons: ['Replace', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        message: existing.length === 1 ? `Replace ${existing[0]}?` : `Replace ${existing.length} files?`,
        detail: `${list(existing)} ${existing.length === 1 ? 'is' : 'are'} already in “${basename(folder)}”. The old ${existing.length === 1 ? 'file' : 'files'} will be lost.`,
      };
      const { response } = win ? await dialog.showMessageBox(win, ask) : await dialog.showMessageBox(ask);
      if (response !== 0) return null;
    }
    try {
      for (const f of files) await writeFile(join(folder, f.name), f.content, 'utf8');
    } catch {
      return { ok: false, error: `Could not write to “${basename(folder)}”. Check that the folder can be written to.` };
    }
    return { ok: true, folder, written: files.map((f) => f.name) };
  });
}
