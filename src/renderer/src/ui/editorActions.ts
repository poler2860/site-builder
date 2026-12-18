import type { Component, Editor } from 'grapesjs';
import { DESKTOP_MIN_WIDTH, DEVICES } from '../editor/config';
import { getEditor } from '../editor/instance';
import { finishTyping, flushEdits } from '../editor/flush';
import { pageLang } from '../project/languages';
import { cleanFileName, freeFileName, pageFileName } from '../export/fileNames';
import { addSharedTo } from '../editor/shared';
import { ELEMENTS } from '../library/blocks';
import { useApp, type DeviceId } from '../store/app';
import { fitAll, fitSelection, goToFrame, isDesignRunning, panTo } from '../canvas/designMode';
import { zoomStop } from '../canvas/geometry';

/** Zoom that fits the selected device width into the canvas area. */
export function fitZoom(device: DeviceId) {
  const px = DEVICES[device].px;
  const area = document.querySelector('.canvas-area') as HTMLElement | null;
  if (!area) return 100;
  if (!px) return Math.min(100, Math.floor((area.clientWidth / DESKTOP_MIN_WIDTH) * 100));
  return Math.min(100, Math.floor(((area.clientWidth - 64) / px) * 100));
}

export function addPage(editor: Editor, name?: string) {
  const taken = new Set(editor.Pages.getAll().map((p) => pageFileName(editor, p)));
  let n = editor.Pages.getAll().length + 1;
  let pageName = name || `Page ${n}`;
  while (taken.has(cleanFileName(pageName))) pageName = `Page ${++n}`;
  const page = editor.Pages.add({ name: pageName, fileName: freeFileName(editor, pageName), title: pageName, lang: pageLang(editor.Pages.getSelected() ?? editor.Pages.getAll()[0]), component: '' }, { select: true });
  if (page) addSharedTo(editor, page);
  return page;
}

/** Top-level section (direct child of the page) that contains a component. */
function topLevel(c: Component | undefined): Component | undefined {
  let cur = c;
  while (cur && cur.parent() && cur.parent()!.get('type') !== 'wrapper') cur = cur.parent();
  return cur && cur.parent() ? cur : undefined;
}

/** Can hold other elements: a box that is not a section, a text or a special element. */
const isContainer = (c: Component) =>
  (c.get('type') || 'default') === 'default' && c.get('droppable') !== false &&
  ['div', 'form', 'article', 'aside', 'ul'].includes(String(c.get('tagName'))) && !c.components().models.some((k) => k.get('type') === 'textnode');

/** Where a clicked block goes: elements into or after the selected one, sections below the current section. */
export function target(editor: Editor, isElement: boolean): { parent: Component; at: number } {
  const wrapper = editor.getWrapper()!;
  const selected = editor.getSelected();
  const section = topLevel(selected);
  if (isElement && selected && section && selected !== section) {
    let cur: Component = selected;
    if (isContainer(cur)) return { parent: cur, at: cur.components().length };
    while (cur.parent() && !isContainer(cur.parent()!) && cur.parent() !== section) cur = cur.parent()!;
    if (cur.parent()) return { parent: cur.parent()!, at: cur.index() + 1 };
  }
  return { parent: wrapper, at: section ? section.index() + 1 : wrapper.components().length };
}

/** Bring an element into view on the canvas. */
export function showElement(comp: Component) {
  if (isDesignRunning()) requestAnimationFrame(() => panTo(comp)); // after the new element is laid out
  else comp.getEl()?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** Zoom so the page (Simple) or all screen sizes (Design) fit the window. */
export function zoomToFit() {
  const s = useApp.getState();
  if (isDesignRunning()) fitAll();
  else s.setZoom(fitZoom(s.device));
}

/** Zoom to the selected element. Simple mode only scrolls to it. */
export function zoomToSelection() {
  if (isDesignRunning()) return fitSelection();
  const selected = getEditor()?.getSelected();
  if (selected) showElement(selected);
}

/** Open or close Preview. Text being typed in is closed first, or it would stay editable in Preview. */
export async function showPreview(on: boolean) {
  const editor = getEditor();
  if (on && editor) {
    await finishTyping(editor);
    flushEdits();
  }
  useApp.getState().setPreviewing(on);
}

/** One step closer or further away. */
export function zoomStep(direction: 1 | -1) {
  const s = useApp.getState();
  s.setZoom(isDesignRunning() ? zoomStop(s.zoom, direction) : s.zoom + 10 * direction);
}

/** The screen size buttons: switch to it (Simple) or go to its frame (Design). */
export function chooseDevice(device: DeviceId) {
  if (isDesignRunning()) goToFrame(device);
  else useApp.getState().setDevice(device);
}

/** Click on a block: add it near the selection and select it. */
export function insertBlock(editor: Editor, blockId: string) {
  const block = editor.Blocks.get(blockId);
  if (!block || !editor.getWrapper()) return;
  const content = String(block.getContent());
  const wrapper = editor.getWrapper()!;
  const edge = /^\s*<(header|footer)\b/i.exec(content)?.[1].toLowerCase();
  const { parent, at } = edge
    ? { parent: wrapper, at: edge === 'header' ? 0 : wrapper.components().length } // headers on top, footers at the end
    : target(editor, block.getCategoryLabel() === ELEMENTS);
  const added = parent.components().add(content, { at }) as unknown as Component | Component[];
  const first = Array.isArray(added) ? added.find((c) => c.get('type') !== 'textnode') : added;
  if (first) {
    editor.select(first);
    showElement(first);
  }
}

export function currentEditor() {
  return getEditor();
}
