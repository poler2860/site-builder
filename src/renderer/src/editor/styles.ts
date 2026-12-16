// Reading and writing the style of one element, per screen size.
//
// - Writes go to an #id rule: plain for Desktop, inside a max-width media query for Tablet and Mobile.
//   So a change made on Mobile never touches Desktop.
// - A burst of changes (dragging a slider) shows at once but becomes one undo step, like theme edits.

import { elementOf, frameDocs } from '../canvas/frames';
import type { Component, CssRule, Editor } from 'grapesjs';
import { useApp, type DeviceId } from '../store/app';
import { FONTS, loadFontsInto } from '../theme/fonts';
import { DEVICES } from './config';

export type Styles = Record<string, string>;

/** Fired on the editor after every style write, so panels can refresh. */
export const STYLE_EVENT = 'sb:style';

export const DEVICE_ORDER: DeviceId[] = ['desktop', 'tablet', 'mobile'];
const mediaText = (d: DeviceId) => (DEVICES[d].widthMedia ? `(max-width: ${DEVICES[d].widthMedia})` : '');
const squash = (s: unknown) => String(s ?? '').replace(/\s+/g, '');

/** Which screen size a rule belongs to; null for other media queries. */
function ruleDevice(rule: CssRule): DeviceId | null {
  const media = squash(rule.get('mediaText'));
  return DEVICE_ORDER.find((d) => squash(mediaText(d)) === media) ?? null;
}

function idRule(editor: Editor, id: string, device: DeviceId) {
  return editor.Css.getRules(`#${id}`).find((r) => !r.get('state') && ruleDevice(r) === device);
}

/** Styles set on this element itself for one screen size. */
export const ownStyles = (editor: Editor, comp: Component, device: DeviceId): Styles =>
  ({ ...(idRule(editor, comp.getId(), device)?.getStyle() as Styles | undefined) });

const writeRule = (editor: Editor, id: string, device: DeviceId, styles: Styles) =>
  editor.Css.setIdRule(id, { ...styles }, { mediaText: mediaText(device) });

/** Write an element's styles; copies of a shared header or footer on other pages get the same. */
function writeStyles(editor: Editor, comp: Component, device: DeviceId, styles: Styles) {
  for (const c of [comp, ...editor.Components.getSymbolInfo(comp).relatives]) writeRule(editor, c.getId(), device, styles);
}

// ---- Writing -------------------------------------------------------------------

let burst: { editor: Editor; comp: Component; device: DeviceId; before: Styles } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let dragging = false;

/**
 * Change styles; an empty value removes the property.
 * `immediate` records the undo step now (for single clicks).
 */
export function setStyles(editor: Editor, comp: Component, device: DeviceId, patch: Styles, immediate = false) {
  if (burst && (burst.comp !== comp || burst.device !== device)) flushStyles();
  const current = ownStyles(editor, comp, device);
  burst ??= { editor, comp, device, before: current };
  const next = { ...current };
  for (const [prop, value] of Object.entries(patch)) {
    delete next[prop]; // re-add at the end, so it wins over an earlier shorthand
    if (value !== '') next[prop] = value;
  }
  editor.UndoManager.skip(() => writeStyles(editor, comp, device, next));
  useApp.getState().noteChange();
  clearTimeout(timer);
  if (immediate) flushStyles();
  else if (!dragging) timer = setTimeout(flushStyles, 450);
  editor.trigger(STYLE_EVENT);
}

/** From here until endStyleDrag all changes are one undo step, however long the drag takes. */
export function startStyleDrag() {
  flushStyles();
  dragging = true;
}

/** Finish a drag; with `cancel` the element goes back to how it was. */
export function endStyleDrag(cancel = false) {
  dragging = false;
  if (cancel && burst) {
    const { editor, comp, device, before } = burst;
    burst = null;
    editor.UndoManager.skip(() => writeStyles(editor, comp, device, before));
    editor.trigger(STYLE_EVENT);
  } else flushStyles();
}

/** Record pending style changes as one undo step (call before undo, save, export). */
export function flushStyles() {
  clearTimeout(timer);
  // A recovery copy may be written in the middle of a drag; the styles are already in the page.
  if (!burst || dragging) return;
  const { editor, comp, device, before } = burst;
  burst = null;
  const after = ownStyles(editor, comp, device);
  if (JSON.stringify(after) === JSON.stringify(before)) return;
  // Go back to the start without recording, then record the whole change once.
  editor.UndoManager.skip(() => writeStyles(editor, comp, device, before));
  writeStyles(editor, comp, device, after);
  editor.trigger(STYLE_EVENT); // Undo is possible now
}

/** Give an element a new anchor ID and keep its styles. Returns false when the ID is taken. */
export function renameId(editor: Editor, comp: Component, id: string) {
  flushStyles();
  if (id === comp.getId()) return true;
  if (editor.Pages.getAll().some((p) => p.getMainComponent().find(`#${CSS.escape(id)}`).length)) return false;
  // GrapesJS renames the style rule of the current screen size only if there is one, also on undo.
  // It also refuses to undo back to "no ID", so write the automatic one down first.
  editor.UndoManager.skip(() => {
    DEVICE_ORDER.forEach((d) => writeRule(editor, comp.getId(), d, ownStyles(editor, comp, d)));
    comp.setId(comp.getId(), { idUpdate: true });
    comp.set('sbAnchor', !!anchorId(comp), { noPropagate: true } as object); // undo only restores properties that exist
  });
  comp.setId(id);
  comp.set('sbAnchor', true, { noPropagate: true } as object); // the ID is only on this page's copy
  return comp.getId() === id;
}

/** The anchor ID a person (or a library section) gave the element; empty for automatic IDs like "iy7tb". */
export function anchorId(comp: Component) {
  const id = String(comp.get('attributes')?.id ?? '');
  return comp.get('sbAnchor') || !/^i[a-z0-9]{1,7}(-\d+)?$/.test(id) ? id : '';
}

// ---- Reading -------------------------------------------------------------------

export interface StyleSnapshot {
  /** What the browser shows now. Null while the element is not on the canvas. */
  computed: CSSStyleDeclaration | null;
  parent: CSSStyleDeclaration | null;
  /** Value as written in the element's own or section styles: first listed property that wins the cascade. */
  declared(...props: string[]): string | undefined;
  own: Styles;
}

/** Everything the panel needs to know about an element on a screen size. */
export function readStyles(editor: Editor, comp: Component, device: DeviceId): StyleSnapshot {
  const el = elementOf(editor, comp);
  const view = el?.ownerDocument.defaultView;
  const id = comp.getId();
  const upTo = DEVICE_ORDER.indexOf(device);
  const matching = editor.Css.getRules()
    .map((rule, index) => ({ rule, index, level: DEVICE_ORDER.indexOf(ruleDevice(rule) ?? 'mobile'), known: ruleDevice(rule) !== null }))
    .filter(({ rule, level, known }) => {
      const selector = rule.selectorsToString();
      if (!known || level > upTo || rule.get('state') || selector.includes(':')) return false;
      if (selector === `#${id}`) return true;
      try {
        return !!el?.matches(selector);
      } catch {
        return false;
      }
    })
    .map((m) => ({ ...m, byId: m.rule.selectorsToString() === `#${id}` }))
    // Same order as the browser: ID rules win, then smaller screens, then later rules.
    .sort((a, b) => Number(b.byId) - Number(a.byId) || b.level - a.level || b.index - a.index)
    .map((m) => m.rule.getStyle() as Styles);
  return {
    computed: el && view ? view.getComputedStyle(el) : null,
    parent: el?.parentElement && view ? view.getComputedStyle(el.parentElement) : null,
    own: ownStyles(editor, comp, device),
    declared(...props) {
      for (const style of matching) {
        const key = Object.keys(style).reverse().find((k) => props.includes(k) && style[k]);
        if (key) return String(style[key]);
      }
      return undefined;
    },
  };
}

// ---- Fonts chosen on single elements ---------------------------------------------

/** Bundled fonts named in page styles (besides the theme fonts). */
export const fontIdsInCss = (css: string) =>
  FONTS.filter((f) => f.subsets.length && new RegExp(`['"]${f.name}['"]`).test(css)).map((f) => f.id);

/** Connect style handling to a freshly created editor. */
export function attachStyles(editor: Editor) {
  const loadFonts = () => {
    const families = editor.Css.getRules().map((r) => (r.getStyle() as Styles)['font-family'] ?? '').join(';');
    frameDocs(editor).forEach((doc) => void loadFontsInto(doc, fontIdsInCss(families)));
  };
  editor.on(`canvas:frame:load:body undo redo ${STYLE_EVENT}`, loadFonts);
  // The editor's own undo keys (also pressed inside the canvas) and switching elements end a burst.
  editor.on('command:run:before:core:undo command:run:before:core:redo component:toggled device:select page:select', flushStyles);
}

export function detachStyles(editor: Editor) {
  if (burst?.editor !== editor) return;
  clearTimeout(timer);
  burst = null;
}
