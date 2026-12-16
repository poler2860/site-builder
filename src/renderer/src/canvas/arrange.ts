// Duplicate, and moving an element among its neighbours with the arrow keys.

import type { Component, Editor } from 'grapesjs';
import { flushEdits } from '../editor/flush';
import { splitTop } from '../editor/cssValues';
import { elementOf } from './frames';

/** Copy the selected elements; each copy comes right after its original and is selected. */
export function duplicate(editor: Editor) {
  flushEdits();
  const copies: Component[] = [];
  for (const c of editor.getSelectedAll()) {
    const parent = c.parent();
    if (!parent || !c.get('copyable')) continue;
    const added = parent.components().add(c.clone(), { at: c.index() + 1 }) as unknown as Component | Component[];
    copies.push(...[added].flat());
  }
  if (copies.length) editor.select(copies);
}

export type Arrow = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

/** How many places an arrow key moves an element, given how its box arranges things. 0: that way makes no sense. */
export function arrowStep(arrow: Arrow, parent: Pick<CSSStyleDeclaration, 'display' | 'flexDirection' | 'gridTemplateColumns'>, inline: boolean): number {
  const sideways = arrow === 'ArrowLeft' || arrow === 'ArrowRight';
  const sign = arrow === 'ArrowUp' || arrow === 'ArrowLeft' ? -1 : 1;
  if (parent.display.includes('grid')) {
    const columns = splitTop(parent.gridTemplateColumns, ' ').length;
    return columns > 1 && !sideways ? sign * columns : sign;
  }
  const row = parent.display.includes('flex') ? parent.flexDirection.startsWith('row') : inline;
  const reverse = parent.display.includes('flex') && parent.flexDirection.endsWith('reverse') ? -1 : 1;
  return row === sideways ? sign * reverse : 0;
}

/** Move the selected element one place. Returns false when there is nowhere to go. */
export function moveInOrder(editor: Editor, arrow: Arrow) {
  const comp = editor.getSelectedAll().length === 1 ? editor.getSelected() : undefined;
  const parent = comp?.parent();
  const el = comp && elementOf(editor, comp);
  if (!comp || !parent || !el?.parentElement || comp.get('draggable') === false) return false;
  const view = el.ownerDocument.defaultView!;
  const style = view.getComputedStyle(el);
  if (style.position === 'absolute' || style.position === 'fixed') return false; // has no place in the order
  const step = arrowStep(arrow, view.getComputedStyle(el.parentElement), style.display.startsWith('inline'));
  const items = parent.components().models.filter((c) => c === comp || (c.get('type') !== 'textnode' && !!elementOf(editor, c)?.offsetParent));
  const target = items[items.indexOf(comp) + step];
  if (!step || !target) return false;
  flushEdits();
  comp.move(parent, { at: target.index() + (step > 0 ? 1 : 0) });
  editor.select(comp);
  return true;
}
