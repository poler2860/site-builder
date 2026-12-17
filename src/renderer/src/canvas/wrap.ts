// Design mode: wrap the selection in a stack (Shift+A) or a group (Ctrl+G), and ungroup (Ctrl+Shift+G).
//
// Each is one undo step. The new box takes the place of the first selected element, and its styles are written for
// every screen size, read from that size's own frame, so the page looks right at all three.

import type { Component, Editor, Frame } from 'grapesjs';
import { flushEdits } from '../editor/flush';
import { asOneStep } from '../editor/undoStep';
import { sharedRoot } from '../editor/shared';
import { ownStyles, setStyles, DEVICE_ORDER } from '../editor/styles';
import { useApp, type DeviceId } from '../store/app';
import { activeFrame, frameDevice } from './frames';
import { arrangement, changedFrom, groupStyles, itemStyles, stackStyles, type Layout, type Styles } from './wrapRules';

const toast = (text: string) => useApp.getState().showToast(text);

const elIn = (c: Component, f: Frame) => c.getEl(f) as HTMLElement | undefined;

function layoutOf(el: HTMLElement): Layout {
  const s = el.ownerDocument.defaultView!.getComputedStyle(el);
  return {
    display: s.display, flexDirection: s.flexDirection, flexWrap: s.flexWrap, rowGap: s.rowGap, columnGap: s.columnGap,
    alignItems: s.alignItems, justifyContent: s.justifyContent, gridTemplateColumns: s.gridTemplateColumns,
  };
}

/** The frame of each screen size (Design mode has all three, also when some are hidden). */
function framesBySize(editor: Editor): Map<DeviceId, Frame> {
  return new Map(editor.Canvas.getFrames().map((f) => [frameDevice(f), f] as const));
}

/** The selected elements, if they can be wrapped together: same box, in page order. A message if not. */
function wrappable(editor: Editor): Component[] | string {
  if (useApp.getState().mode !== 'design') return 'Wrapping and grouping work in Design mode.';
  const all = editor.getSelectedAll().filter((c) => c.get('type') !== 'wrapper');
  if (!all.length) return 'Select what to wrap first.';
  const parent = all[0].parent();
  if (!parent || all.some((c) => c.parent() !== parent)) return 'Select elements that are in the same box.';
  if (parent.get('type') === 'text' || all.some((c) => c.get('type') === 'textnode')) return 'Words inside a text cannot be wrapped.';
  if (all.some((c) => sharedRoot(editor, c))) return 'Shared headers and footers cannot be wrapped yet.';
  return [...all].sort((a, b) => a.index() - b.index());
}

/** Put a new box where the first element is and move the elements into it, keeping their order. */
function wrapIn(editor: Editor, items: Component[], name: string, styles: Map<DeviceId, Styles>) {
  const parent = items[0].parent()!;
  const definition = { tagName: 'div', name };
  if (!editor.Components.canMove(parent, definition, items[0].index()).result) {
    toast('This box cannot hold another box.');
    return null;
  }
  flushEdits();
  const box = [parent.components().add(definition, { at: items[0].index() }) as unknown as Component | Component[]].flat()[0];
  for (const c of items) c.move(box, { at: box.components().length });
  writeSizes(editor, box, styles);
  editor.select(box);
  return box;
}

/** Wrap, and anything else `then` changes, as one undo step. */
function wrapStep(editor: Editor, items: Component[], name: string, styles: Map<DeviceId, Styles>, then?: (box: Component) => void) {
  return asOneStep(editor, () => {
    const box = wrapIn(editor, items, name, styles);
    if (box) then?.(box);
    return box;
  });
}

/** Write styles for every size; smaller sizes only get what differs from the size above. */
function writeSizes(editor: Editor, comp: Component, styles: Map<DeviceId, Styles>) {
  let above: Styles = {};
  for (const device of DEVICE_ORDER) {
    const here = styles.get(device);
    if (!here) continue;
    const patch = device === 'desktop' ? here : changedFrom(above, here);
    if (Object.keys(patch).length) setStyles(editor, comp, device, patch, true);
    above = { ...above, ...here };
  }
}

/** Did the elements fill a row by growing (grid cells, or flex items that grow)? Then their box grows too. */
function grew(items: Component[], f: Frame) {
  return items.every((c) => {
    const el = elIn(c, f);
    if (!el?.parentElement) return false;
    const parent = layoutOf(el.parentElement);
    return parent.display.includes('grid') || parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).flexGrow) > 0;
  });
}

/** Shift+A: a stack around the selection, running the way the elements already sit. */
export function wrapInStack(editor: Editor) {
  const items = wrappable(editor);
  if (typeof items === 'string') return toast(items);
  const active = activeFrame(editor)!;
  const boxes = items.map((c) => elIn(c, active)?.getBoundingClientRect()).filter((r): r is DOMRect => !!r);
  const { direction, gap } = arrangement(boxes.map((r) => ({ x: r.left, y: r.top, width: r.width, height: r.height })));
  const shared = grew(items, active); // they grew to share their row, like cards in a grid
  const styles = new Map<DeviceId, Styles>();
  for (const [device, f] of framesBySize(editor)) {
    const parentEl = elIn(items[0].parent()!, f);
    if (!parentEl) continue;
    styles.set(device, { ...stackStyles(direction, gap, shared), ...itemStyles(layoutOf(parentEl), items.length, grew(items, f)) });
  }
  // Cards side by side each keep about the width they had (and grow with the row); too narrow, they go under each
  // other. Anything else keeps its own size.
  const widths = direction === 'row' && shared ? items.map((c, i) => [c, boxes[i]?.width ?? 0] as const) : [];
  wrapStep(editor, items, 'Stack', styles, (box) => {
    for (const [c, width] of widths) {
      if (!ownStyles(editor, c, 'desktop')['width'] && width) setStyles(editor, c, 'desktop', { flex: `1 1 ${Math.round(width)}px`, 'min-width': '0' }, true);
    }
    editor.select(box);
  });
}

/** Ctrl+G: a group around the selection that keeps their arrangement at every size, so nothing moves. */
export function group(editor: Editor) {
  const items = wrappable(editor);
  if (typeof items === 'string') return toast(items);
  const styles = new Map<DeviceId, Styles>();
  for (const [device, f] of framesBySize(editor)) {
    const parentEl = elIn(items[0].parent()!, f);
    if (parentEl) styles.set(device, groupStyles(layoutOf(parentEl), items.length, grew(items, f)));
  }
  wrapStep(editor, items, 'Group', styles);
}

/** Ctrl+Shift+G: take what is in the selected box out of it, in its place, and remove the box. */
export function ungroup(editor: Editor) {
  if (useApp.getState().mode !== 'design') return toast('Wrapping and grouping work in Design mode.');
  const box = editor.getSelectedAll().length === 1 ? editor.getSelected() : undefined;
  const parent = box?.parent();
  const inside = box?.components().models.filter((c) => c.get('type') !== 'textnode') ?? [];
  if (!box || !parent || box.get('type') === 'wrapper') return toast('Select a box to ungroup.');
  if (['text', 'image', 'link'].includes(String(box.get('type'))) || !inside.length || inside.length !== box.components().length) {
    return toast('Only a box with elements in it can be ungrouped.');
  }
  if (sharedRoot(editor, box)) return toast('Shared headers and footers cannot be ungrouped yet.');
  if (inside.some((c, i) => !editor.Components.canMove(parent, c, box.index() + i).result)) return toast('These elements cannot go in the box around it.');
  flushEdits();
  asOneStep(editor, () => {
    let at = box.index();
    for (const c of inside) c.move(parent, { at: at++ });
    box.remove();
  });
  editor.select(inside);
}
