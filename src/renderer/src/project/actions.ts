// Open, save, new site and leaving the editor. Every way in or out of a project goes
// through here, so "Save changes?" is asked the same way everywhere.

import type { Editor } from 'grapesjs';
import type { OpenResult, Rect } from '@shared/ipc';
import { getEditor } from '../editor/instance';
import { getSaved } from '../library/saved';
import { newProjectData } from '../library/templates';
import { platform } from '../platform';
import { useApp } from '../store/app';
import { finishTyping, flushEdits, isTyping } from '../editor/flush';
import { withoutMirrors } from '../canvas/frames';
import { showPageTop } from '../canvas/designMode';
import { getTheme } from '../theme/state';
import { getSiteInfo } from './siteInfo';

let busy = false;

/** GrapesJS data plus the site theme, the saved sections and the site icon. */
function fullProjectData(editor: Editor) {
  flushEdits();
  return { ...withoutMirrors(editor.getProjectData()), siteTheme: getTheme(), savedSections: getSaved(), siteInfo: getSiteInfo() };
}

/** Run one file action at a time (no stacked dialogs). */
async function exclusive<T>(fn: () => Promise<T>): Promise<T | undefined> {
  if (busy) return undefined;
  busy = true;
  try {
    return await fn();
  } finally {
    busy = false;
  }
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** The visible part of the page canvas, without selection outlines, for the project thumbnail. */
async function prepareThumbnail(): Promise<{ rect?: Rect; restore(): void }> {
  const editor = getEditor();
  const frame = document.querySelector('.canvas-area .gjs-frame');
  const area = document.querySelector('.canvas-area');
  if (!editor || !frame || !area) return { restore() {} };
  const selected = editor.getSelectedAll();
  // Show the top of the page, without the scrollbar.
  const view = editor.Canvas.getWindow();
  const goBack = showPageTop();
  const scrollY = view?.scrollY ?? 0;
  view?.scrollTo(0, 0);
  editor.select();
  document.body.classList.add('capturing');
  await nextFrame();
  const scale = editor.Canvas.getZoomDecimal();
  const scrollbar = view ? (view.innerWidth - view.document.documentElement.clientWidth) * scale : 0;
  const f = frame.getBoundingClientRect();
  const a = area.getBoundingClientRect();
  const x = Math.max(f.left, a.left);
  const y = Math.max(f.top, a.top);
  const width = Math.min(f.right - scrollbar, a.right) - x;
  const height = Math.min(Math.min(f.bottom, a.bottom) - y, width * 0.75);
  return {
    rect: width > 0 && height > 0 ? { x, y, width, height } : undefined,
    restore() {
      document.body.classList.remove('capturing');
      view?.scrollTo(0, scrollY);
      goBack();
      if (selected.length) editor.select(selected);
    },
  };
}

async function saveInner(saveAs: boolean): Promise<boolean> {
  const editor = getEditor();
  const s = useApp.getState();
  if (!editor || s.screen !== 'editor') return false;
  await finishTyping(editor);
  const atChanges = useApp.getState().changes;
  const data = fullProjectData(editor);
  const thumb = await prepareThumbnail();
  let res;
  try {
    res = await platform.saveProject({ filePath: s.filePath, name: s.projectName, data, saveAs, thumbRect: thumb.rect });
  } finally {
    thumb.restore();
  }
  if (!res) return false;
  if (!res.ok) {
    s.showToast(res.error);
    return false;
  }
  useApp.getState().markSaved(res.filePath, res.name, atChanges);
  await platform.clearAutosave();
  s.showToast(`Saved ${res.name}`);
  return true;
}

export const saveProject = (saveAs = false) => exclusive(() => saveInner(saveAs)).then((ok) => !!ok);

/** Before leaving the current project: ask to save if needed. Resolves false to stay. */
async function confirmLeaveInner(): Promise<boolean> {
  const s = useApp.getState();
  if (s.screen !== 'editor' || !s.dirty) return true;
  const choice = await platform.confirmUnsaved(s.projectName);
  if (choice === 'cancel') return false;
  if (choice === 'save') return saveInner(false);
  await platform.clearAutosave();
  return true;
}

function show(res: OpenResult) {
  if (!res) return false;
  if (!res.ok) {
    useApp.getState().showToast(res.error);
    return false;
  }
  useApp.getState().openEditor(res.project);
  return true;
}

export const leaveToStart = () =>
  exclusive(async () => {
    if (await confirmLeaveInner()) useApp.getState().backToStart();
  });

export const newSite = (templateId: string) =>
  exclusive(async () => {
    if (!(await confirmLeaveInner())) return;
    useApp.getState().openEditor({ filePath: null, name: 'Untitled site', data: newProjectData(templateId) });
    useApp.getState().setRightTab('site'); // a new site starts with choosing its look
  });

export const openProjectDialog = () =>
  exclusive(async () => {
    if (!(await confirmLeaveInner())) return;
    show(await platform.openProject());
  });

export const openProjectFile = (path: string) =>
  exclusive(async () => {
    const s = useApp.getState();
    if (s.screen === 'editor' && s.filePath === path) return; // already open
    if (!(await confirmLeaveInner())) return;
    show(await platform.openProjectPath(path));
  });

export const restoreRecovery = () =>
  exclusive(async () => {
    if (!(await confirmLeaveInner())) return;
    show(await platform.restoreRecovery());
  });

/** The window is closing and the user chose "Save". */
export async function saveThenClose() {
  if (await saveProject(false)) platform.closeWindow();
}

/** Copy unsaved work to the recovery file (called on a timer). */
let lastAutosave = '';
export async function autosaveTick() {
  const s = useApp.getState();
  const editor = getEditor();
  if (s.screen !== 'editor' || !editor || !s.dirty || !s.session || busy) return;
  if (isTyping(editor)) return; // reading the data would reset the text and its cursor; the next tick saves it
  const key = `${s.session.id}:${s.changes}`;
  if (key === lastAutosave) return;
  lastAutosave = key;
  await platform.writeAutosave({ filePath: s.filePath, name: s.projectName, data: fullProjectData(editor) });
}
