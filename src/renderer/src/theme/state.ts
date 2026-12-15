// The theme of the open project, connected to the editor:
// - kept in a Backbone model registered with the GrapesJS UndoManager, so Ctrl+Z undoes theme edits
//   together with page edits (a burst of changes, like dragging a colour picker, is one undo step);
// - injected into every canvas frame as a <style> element plus font faces;
// - mirrored in a small React store for the Site styles panel.

import Backbone from 'backbone';
import type { Editor } from 'grapesjs';
import { create } from 'zustand';
import { useApp } from '../store/app';
import { EDITING_CSS } from '../library/components';
import { ENTRANCE_CSS, HOVER_CSS } from '../library/effects';
import { CANVAS_RUNTIME_CSS } from '../library/runtime';
import { themeCss, themeFontIds } from './css';
import { loadFontsInto } from './fonts';
import { DEFAULT_THEME, normalizeTheme, type SiteTheme } from './model';

export const useTheme = create<{ theme: SiteTheme }>(() => ({ theme: DEFAULT_THEME }));

const STYLE_ID = 'sb-theme';
let model: Backbone.Model | null = null;
let editorRef: Editor | null = null;
let commitTimer: ReturnType<typeof setTimeout> | undefined;
let rev = 0;

const strip = (attrs: Record<string, unknown>): SiteTheme => {
  const { _undo, _rev, ...theme } = attrs;
  void _undo;
  void _rev;
  return theme as unknown as SiteTheme;
};

export const getTheme = (): SiteTheme => (model ? strip(model.attributes) : DEFAULT_THEME);

/** Canvas documents that show the theme (one per page frame). */
const frameDocs = new Set<Document>();

function frameDocuments(): Document[] {
  for (const d of frameDocs) if (!d.defaultView) frameDocs.delete(d); // frame was removed
  return [...frameDocs];
}

function applyToDocument(doc: Document, theme: SiteTheme) {
  let el = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = doc.createElement('style');
    el.id = STYLE_ID;
    // First in <head>, so page styles (sections, the design panel) override theme defaults.
    doc.head.prepend(el);
  }
  const css = [themeCss(theme), CANVAS_RUNTIME_CSS, ENTRANCE_CSS, HOVER_CSS, EDITING_CSS].join('\n');
  if (el.textContent !== css) el.textContent = css;
  void loadFontsInto(doc, themeFontIds(theme));
}

/** Connect a theme to a freshly created editor (before it loads). */
export function attachTheme(editor: Editor, raw: unknown) {
  clearTimeout(commitTimer);
  const theme = normalizeTheme(raw);
  editorRef = editor;
  model = new Backbone.Model({ ...theme, _undo: true, _rev: 0 });
  const m = model;
  useTheme.setState({ theme });

  m.on('change', () => {
    if (model !== m) return;
    const t = strip(m.attributes);
    useTheme.setState({ theme: t });
    frameDocuments().forEach((doc) => applyToDocument(doc, t));
    useApp.getState().noteChange();
  });
  // After the frame head is built (GrapesJS rewrites the head on load).
  editor.on('canvas:frame:load:body', ({ window }: { window: Window }) => {
    if (model !== m) return;
    frameDocs.add(window.document);
    applyToDocument(window.document, strip(m.attributes));
  });
  editor.on('load', () => {
    if (model === m) editor.UndoManager.add(m);
  });
}

export function detachTheme(editor: Editor) {
  if (editorRef !== editor) return;
  flushTheme();
  model?.off();
  model = null;
  frameDocs.clear();
  editorRef = null;
}

/**
 * Change the theme. Changes show at once; they become one undo step after a short pause.
 * `immediate` records the undo step now (for single clicks like picking a preset).
 */
export function updateTheme(next: SiteTheme | ((t: SiteTheme) => SiteTheme), immediate = false) {
  if (!model) return;
  const value = typeof next === 'function' ? next(getTheme()) : next;
  clearTimeout(commitTimer);
  if (immediate) {
    model.set({ ...value, _rev: ++rev });
  } else {
    // Not recorded yet; GrapesJS keeps the "before" state until the commit below.
    model.set(value, { avoidStore: true } as Backbone.ModelSetOptions);
    commitTimer = setTimeout(flushTheme, 450);
  }
}

/** Record pending theme changes as an undo step (call before undo, save, export). */
export function flushTheme() {
  if (commitTimer === undefined || !model) return;
  clearTimeout(commitTimer);
  commitTimer = undefined;
  model.set({ _rev: ++rev });
}
