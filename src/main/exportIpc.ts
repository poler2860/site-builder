// Exporting pages: to a folder (asking before replacing files) or into one .zip file.

import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { existsSync } from 'node:fs';
import { rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { IPC, type ExportFile, type ExportResult } from '../shared/ipc';
import { zipFileName, zipPages } from './exportZip';

let lastFolder: string | null = null;
let lastZipFolder: string | null = null;

/** Only plain page names like "index.html": nothing that leaves the folder. */
export const isSafePageFile = (name: unknown) =>
  typeof name === 'string' && /^[^\\/:*?"<>|]+\.html$/i.test(name) && !name.startsWith('.') && basename(name) === name;

const list = (names: string[]) =>
  names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

const validFiles = (files: unknown): files is ExportFile[] =>
  Array.isArray(files) &&
  files.length > 0 &&
  files.every((f) => isSafePageFile(f?.name) && typeof f.content === 'string') &&
  new Set(files.map((f) => f.name.toLowerCase())).size === files.length;

const INVALID = { ok: false, error: 'These pages could not be exported.' } as const;

export function registerExportIpc() {
  ipcMain.handle(IPC.exportZip, async (e, files: ExportFile[], zipName: string): Promise<ExportResult> => {
    if (!validFiles(files)) return INVALID;
    const win = BrowserWindow.fromWebContents(e.sender);
    const opts: Electron.SaveDialogOptions = {
      title: 'Save the pages as a ZIP file',
      defaultPath: join(lastZipFolder ?? app.getPath('documents'), zipFileName(zipName)),
      filters: [{ name: 'ZIP file', extensions: ['zip'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    };
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
    if (res.canceled || !res.filePath) return null;
    const path = extname(res.filePath).toLowerCase() === '.zip' ? res.filePath : `${res.filePath}.zip`;
    lastZipFolder = dirname(path);
    // Write next to it first, so a failed export never leaves half a zip in place of a good one.
    const tmp = `${path}.${process.pid}.tmp`;
    try {
      await writeFile(tmp, zipPages(files));
      await rename(tmp, path);
    } catch {
      await rm(tmp, { force: true }).catch(() => {});
      return { ok: false, error: `Could not save “${basename(path)}”. Check that the folder can be written to.` };
    }
    return { ok: true, folder: path, written: files.map((f) => f.name) };
  });

  ipcMain.handle(IPC.exportFiles, async (e, files: ExportFile[]): Promise<ExportResult> => {
    if (!validFiles(files)) return INVALID;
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
