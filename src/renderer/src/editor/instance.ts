import type { Editor } from 'grapesjs';

/** The running editor, for code outside React (menu commands, shortcuts). */
let current: Editor | null = null;
export const setCurrentEditor = (e: Editor | null) => (current = e);
export const getEditor = () => current;
