import { getEditor } from '../editor/instance';
import { platform } from '../platform';
import { useApp } from '../store/app';
import { finishTyping, flushEdits } from '../editor/flush';
import { getTheme } from '../theme/state';
import { buildPageHtml } from './buildPageHtml';
import { pageFileName } from './fileNames';

/** Export the page on screen as one HTML file (the full export dialog comes in milestone 6). */
export async function exportCurrentPage() {
  const editor = getEditor();
  const page = editor?.Pages.getSelected();
  if (!editor || !page) return;
  await finishTyping(editor);
  flushEdits();
  const html = await buildPageHtml(editor, page, getTheme());
  const saved = await platform.saveTextFile(pageFileName(editor, page), html);
  if (saved) useApp.getState().showToast(`Exported ${saved.split(/[\\/]/).pop()}`);
}
