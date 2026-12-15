import type { Editor } from 'grapesjs';
import { flushTheme } from '../theme/state';
import { flushStyles } from './styles';

/** Record edits still in progress as undo steps. Call before undo, redo, save and export. */
export function flushEdits() {
  flushStyles();
  flushTheme();
}

export const isTyping = (editor: Editor) => editor.getModel().isEditing();

/**
 * Close the text being typed in, so its latest words are in the project data.
 * GrapesJS copies them over asynchronously; reading the data right away would give the old text.
 */
export async function finishTyping(editor: Editor) {
  const view = editor.getModel().get('editing') as { disableEditing?(): Promise<void> } | undefined;
  await view?.disableEditing?.();
}
