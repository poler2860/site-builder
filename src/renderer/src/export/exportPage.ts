import type { Editor, Page } from 'grapesjs';
import type { ExportFile } from '@shared/ipc';
import { getEditor } from '../editor/instance';
import { finishTyping, flushEdits } from '../editor/flush';
import { platform } from '../platform';
import { useApp } from '../store/app';
import { getTheme } from '../theme/state';
import { buildPageHtml } from './buildPageHtml';
import { pageFileName } from './fileNames';

/** One page as the file it exports to. */
export async function buildExportFile(editor: Editor, page: Page): Promise<ExportFile> {
  return { name: pageFileName(editor, page), content: await buildPageHtml(editor, page, getTheme()) };
}

/** Bytes the file takes on disk. */
export const fileBytes = (content: string) => new TextEncoder().encode(content).length;

/** "640 bytes", "12 KB", "2.3 MB" (1 KB = 1000 bytes, as file managers show). */
export function formatSize(bytes: number) {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

const lastPart = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/**
 * Write the files to a folder the user picks, or into one .zip file named after the site:
 * 'done', 'cancelled' or what went wrong.
 */
export async function writeExport(files: ExportFile[], as: 'folder' | 'zip' = 'folder'): Promise<'done' | 'cancelled' | { error: string }> {
  const res = as === 'zip' ? await platform.exportZip(files, useApp.getState().projectName) : await platform.exportFiles(files);
  if (!res) return 'cancelled';
  if (!res.ok) return { error: res.error };
  const n = res.written.length;
  const place = lastPart(res.folder);
  useApp.getState().showToast(
    as === 'zip'
      ? `Exported ${n === 1 ? res.written[0] : `${n} pages`} in “${place}”`
      : n === 1 ? `Exported ${res.written[0]}` : `Exported ${n} pages to “${place}”`
  );
  return 'done';
}

/** Finish what is being typed, then open the export dialog. */
export async function openExport() {
  const editor = getEditor();
  if (!editor) return;
  await finishTyping(editor);
  flushEdits();
  useApp.getState().setExportOpen(true);
}
