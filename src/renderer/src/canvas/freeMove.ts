// Moving a free element by hand: a drag or the arrow keys change its distances from its pins, on one screen size.
import type { Component, Editor, Frame } from 'grapesjs';
import { readStyles, type Styles } from '../editor/styles';
import type { DeviceId } from '../store/app';
import { offsetOf, offsetStyles, readPins } from './freeRules';
import type { Box } from './geometry';
import { linesOf, type Lines } from './snap';

/** Placed by hand in this frame (or, without a frame, where it is being edited). */
export function isFree(comp: Component, frame?: Frame) {
  const el = comp.getEl(frame) as HTMLElement | undefined;
  return !!el && el.ownerDocument.defaultView!.getComputedStyle(el).position === 'absolute';
}

/**
 * From where it is now: the styles for moving it by dx and dy page pixels. Pinned right or bottom, moving right or
 * down makes that distance smaller; centred, the distance from the centre follows the mouse.
 */
export function freeMover(editor: Editor, comp: Component, device: DeviceId): (dx: number, dy: number) => Styles {
  const snap = readStyles(editor, comp, device);
  const own = (prop: string) => snap.declared(prop);
  const pins = readPins(own);
  const x0 = offsetOf(pins.x, own, 'x');
  const y0 = offsetOf(pins.y, own, 'y');
  const sx = pins.x === 'right' ? -1 : 1;
  const sy = pins.y === 'bottom' ? -1 : 1;
  return (dx, dy) => ({ ...offsetStyles(pins.x, 'x', x0 + sx * dx), ...offsetStyles(pins.y, 'y', y0 + sy * dy) });
}

/**
 * What a dragged free element can catch on, in its page's pixels: its box (the edges of its padding area and of its
 * content, and the centre) and the elements next to it.
 */
export function snapLinesFor(el: HTMLElement): Lines {
  const box = el.parentElement;
  const out: Lines = { x: [], y: [] };
  if (!box) return out;
  const add = (b: Box) => {
    const l = linesOf(b);
    out.x.push(...l.x);
    out.y.push(...l.y);
  };
  const r = box.getBoundingClientRect();
  const padding = { x: r.left + box.clientLeft, y: r.top + box.clientTop, width: box.clientWidth, height: box.clientHeight };
  add(padding);
  const s = box.ownerDocument.defaultView!.getComputedStyle(box);
  const [t, ri, b, l] = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map((v) => parseFloat(v) || 0);
  if (t + ri + b + l) add({ x: padding.x + l, y: padding.y + t, width: padding.width - l - ri, height: padding.height - t - b });
  for (const other of Array.from(box.children)) {
    if (other === el) continue; // (elements of a page are not this window's HTMLElement)
    const o = other.getBoundingClientRect();
    if (o.width && o.height) add({ x: o.left, y: o.top, width: o.width, height: o.height });
  }
  return out;
}

export const boxOf = (el: HTMLElement): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
};
