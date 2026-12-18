// Design mode, drag to reorder: where an element lands when it is let go, and the line that shows it.
//
// Elements keep their real layout: a drag only changes their place in the order, in their own box or another one.
// All positions here are in the coordinates of the frame (page pixels), not of the screen.

import type { Component, ComponentDefinition, Editor } from 'grapesjs';
import type { Box, Point } from './geometry';

/** How a box lines up its children: under each other, side by side, or in rows that wrap (grids). */
export type Flow = 'column' | 'row' | 'wrap';

export interface Drop {
  /** The box the element goes into. */
  parent: Component;
  /** Its place among the parent's children, counted as they are before the move. */
  index: number;
  /** The line to draw, in frame coordinates. */
  line: Box;
  /** It would land where it already is. */
  same: boolean;
}

/** Which child a point comes before: the index in `boxes`, or boxes.length for the end. */
export function insertIndex(boxes: Box[], p: Point, flow: Flow): number {
  if (!boxes.length) return 0;
  if (flow === 'wrap') {
    // The row the point is in (or the nearest one), then left or right of the nearest box in it.
    const rowDistance = (b: Box) => (p.y < b.y ? b.y - p.y : p.y > b.y + b.height ? p.y - b.y - b.height : 0);
    const nearestRow = Math.min(...boxes.map(rowDistance));
    const row = boxes.map((b, i) => [b, i] as const).filter(([b]) => rowDistance(b) === nearestRow);
    const [box, i] = row.reduce((best, cur) => (dist(cur[0], p) < dist(best[0], p) ? cur : best));
    return p.x < box.x + box.width / 2 ? i : i + 1;
  }
  const at = flow === 'column' ? p.y : p.x;
  const i = boxes.findIndex((b) => at < (flow === 'column' ? b.y + b.height / 2 : b.x + b.width / 2));
  return i < 0 ? boxes.length : i;
}

const dist = (b: Box, p: Point) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.width), Math.max(b.y - p.y, 0, p.y - b.y - b.height));

/**
 * The line between the children where something would be put. `px` is the size of a screen pixel in the frame, so
 * the line is as thick, and as far from the boxes, at any zoom.
 */
export function lineAt(boxes: Box[], index: number, flow: Flow, parent: Box, px = 1): Box {
  const thick = 3 * px;
  const gap = 5 * px; // outside the boxes, so the line does not hide in their edges
  const before = boxes[index - 1];
  const after = boxes[index];
  const across = flow === 'column';
  if (!before && !after) {
    // An empty box: a line along its top (or left) inside.
    return across ? { x: parent.x + gap, y: parent.y + gap, width: Math.max(parent.width - 2 * gap, thick), height: thick }
      : { x: parent.x + gap, y: parent.y + gap, width: thick, height: Math.max(parent.height - 2 * gap, thick) };
  }
  if (!across) {
    // Beside the box it comes before; at the end of a row, beside the one it follows.
    const sameRow = !!before && !!after && Math.abs(before.y - after.y) < 1;
    const ref = after && (!before || sameRow) ? after : before!;
    const x = sameRow ? (before!.x + before!.width + after!.x) / 2 : ref === after ? after.x - gap : ref.x + ref.width + gap;
    return { x: x - thick / 2, y: ref.y - gap, width: thick, height: ref.height + 2 * gap };
  }
  const ref = after ?? before!;
  const y = after && before ? (before.y + before.height + after.y) / 2 : after ? after.y - gap : before!.y + before!.height + gap;
  return { x: ref.x - gap, y: y - thick / 2, width: ref.width + 2 * gap, height: thick };
}

/** How an element lays out its children. */
export function flowOf(el: HTMLElement): Flow {
  const s = el.ownerDocument.defaultView!.getComputedStyle(el);
  if (s.display.includes('grid')) return s.gridTemplateColumns.trim().split(/\s+/).length > 1 ? 'wrap' : 'column';
  if (s.display.includes('flex')) {
    if (s.flexDirection.startsWith('column')) return 'column';
    return s.flexWrap === 'nowrap' ? 'row' : 'wrap';
  }
  const first = [...el.children].find((c) => (c as HTMLElement).offsetParent !== null) as HTMLElement | undefined;
  return first && getComputedStyle(first).display.startsWith('inline') ? 'wrap' : 'column';
}

const rect = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
};

/** The component an element of the page belongs to; parts that cannot be selected count as their box. */
export function componentAt(target: EventTarget | null): Component | undefined {
  for (let el = target as (Element & { __gjsv?: { model: Component } }) | null; el; el = el.parentElement) {
    if (el.__gjsv && el.__gjsv.model.get('selectable')) return el.__gjsv.model;
  }
  return undefined;
}

const within = (c: Component | undefined, root: Component) => {
  for (let cur = c; cur; cur = cur.parent()) if (cur === root) return true;
  return false;
};

/** Two elements of the same kind: the same tag, type and classes, like the cards of a grid. */
export function sameKind(a: Component, b: Component) {
  const classes = (c: Component) => c.getClasses().map(String).filter((n: string) => !n.startsWith('gjs-')).sort().join(' ');
  return a.get('tagName') === b.get('tagName') && a.get('type') === b.get('type') && classes(a) === classes(b);
}

/** The element of a component in one frame (each frame has its own copy of the page). */
function elIn(c: Component, doc: Document): HTMLElement | undefined {
  return (c.views ?? []).map((v) => v.el as HTMLElement).find((e) => e?.ownerDocument === doc);
}

/** The children that take part in the order: elements that are shown, laid out in the flow. */
function placed(parent: Component, doc: Document) {
  const view = doc.defaultView!;
  return parent.components().models.flatMap((c) => {
    if (c.get('type') === 'textnode') return [];
    const real = elIn(c, doc);
    if (!real || !real.getClientRects().length) return [];
    const pos = view.getComputedStyle(real).position;
    if (pos === 'absolute' || pos === 'fixed') return [];
    return [{ comp: c, box: rect(real) }];
  });
}


/** The shared header or footer an element is part of (as in editor/shared, which needs the app around it). */
function sharedRoot(editor: Editor, c: Component): Component | null {
  let cur: Component | undefined = c;
  while (cur && !editor.Components.getSymbolInfo(cur).isRoot) cur = cur.parent();
  return cur ?? null;
}

/** What is placed: an element of the page, or a new one (drawing tools) described by its definition. */
export type Source = Component | ComponentDefinition;
const existing = (s: Source): Component | undefined => (typeof (s as Component).getId === 'function' ? (s as Component) : undefined);

/** Can `source` go into `parent`? The engine's rules, and shared headers and footers stay apart from the page. */
export function accepts(editor: Editor, parent: Component, source: Source, index: number) {
  const comp = existing(source);
  if (comp && within(parent, comp)) return false;
  if (sharedRoot(editor, parent) !== (comp ? sharedRoot(editor, comp) : null)) return false;
  return editor.Components.canMove(parent, source, index).result;
}

function dropInto(editor: Editor, parent: Component, source: Source, p: Point, doc: Document, px: number): Drop | null {
  const el = elIn(parent, doc);
  if (!el) return null;
  const items = placed(parent, doc);
  const flow = flowOf(el);
  const i = insertIndex(items.map((x) => x.box), p, flow);
  const index = i < items.length ? items[i].comp.index() : (items.at(-1)?.comp.index() ?? -1) + 1;
  if (!accepts(editor, parent, source, index)) return null;
  const comp = existing(source);
  const same = !!comp && comp.parent() === parent && (index === comp.index() || index === comp.index() + 1);
  return { parent, index, line: lineAt(items.map((x) => x.box), i, flow, rect(el), px), same };
}

/**
 * Where `source` lands when let go at `p` in a frame's document. Over a box that can hold it: inside, among its
 * children. Near the edge of a box (or over something that holds nothing, like text): before or after it.
 * Neighbours of the same kind are solid, so dragging over them changes the order; with `nest` (Ctrl) it can go
 * inside them too. A neighbour of another kind takes it in. `px` is the size of a screen pixel in the frame, `edgePx` how close to an edge (in
 * screen pixels) counts as beside; drawing uses 0, as what is drawn in a box belongs in it.
 */
export function findDrop(editor: Editor, doc: Document, source: Source, p: Point, px: number, nest = false, edgePx = 12): Drop | null {
  const comp = existing(source);
  const edge = edgePx * px; // how close to an edge counts as beside
  // Nothing that can be selected (an empty page, or below everything): the page itself.
  let cur = componentAt(doc.elementFromPoint(p.x, p.y)) ?? editor.getWrapper() ?? undefined;
  if (!cur) return null;
  if (comp && within(cur, comp)) return null; // over itself: it stays
  const siblings = comp?.parent()?.components().models ?? [];
  // Over a neighbour of the same kind (a card among cards): only the order changes. A different box (a button
  // dragged onto a header) takes it in. Ctrl puts it inside either way.
  const solid = nest || !comp ? undefined : siblings.find((sib) => sib !== comp && within(cur, sib) && sameKind(sib, comp));
  if (solid) {
    return dropInto(editor, comp!.parent()!, source, p, doc, px);
  }
  for (; cur; cur = cur.parent()) {
    const el = elIn(cur, doc);
    const parent = cur.parent();
    if (!el) continue;
    const box = rect(el);
    const parentEl = parent && elIn(parent, doc);
    const flow = parentEl ? flowOf(parentEl) : 'column';
    const near = parent && (flow === 'column'
      ? Math.min(p.y - box.y, box.y + box.height - p.y) < Math.min(edge, box.height / 4)
      : Math.min(p.x - box.x, box.x + box.width - p.x) < Math.min(edge, box.width / 4));
    if (!near) {
      const inside = dropInto(editor, cur, source, p, doc, px);
      if (inside) return inside;
    }
    if (parent && parentEl) {
      const beside = dropInto(editor, parent, source, p, doc, px);
      if (beside) return beside;
    }
  }
  return null;
}
