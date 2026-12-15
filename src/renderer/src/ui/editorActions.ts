import type { Component, Editor } from 'grapesjs';
import { DESKTOP_MIN_WIDTH, DEVICES } from '../editor/config';
import { getEditor } from '../editor/instance';
import { cleanFileName, pageFileName } from '../export/buildPageHtml';
import { blockById } from '../library/blocks';
import type { DeviceId } from '../store/app';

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
  const page = editor.Pages.add({ name: pageName, fileName: cleanFileName(pageName), title: pageName, component: '' }, { select: true });
  return page;
}

/** Top-level section (direct child of the page) that contains a component. */
function topLevel(c: Component | undefined): Component | undefined {
  let cur = c;
  while (cur && cur.parent() && cur.parent()!.get('type') !== 'wrapper') cur = cur.parent();
  return cur && cur.parent() ? cur : undefined;
}

/** Click on a block: add it below the selected section (or at the end) and select it. */
export function insertBlock(editor: Editor, blockId: string) {
  const wrapper = editor.getWrapper();
  if (!wrapper) return;
  const def = blockById(blockId);
  const anchor = topLevel(editor.getSelected());
  const at = anchor ? anchor.index() + 1 : wrapper.components().length;
  const added = wrapper.components().add(def.content, { at }) as unknown as Component | Component[];
  const first = Array.isArray(added) ? added.find((c) => c.get('type') !== 'textnode') : added;
  if (first) {
    editor.select(first);
    first.getEl()?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export function currentEditor() {
  return getEditor();
}
