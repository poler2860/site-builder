// Moving a free element by hand: a drag or the arrow keys change its distances from its pins, on one screen size.
import type { Component, Editor, Frame } from 'grapesjs';
import { readStyles, setStyles, type Styles } from '../editor/styles';
import { asOneStep } from '../editor/undoStep';
import type { DeviceId } from '../store/app';
import { offsetOf, offsetStyles, overflowOf, readPins, type Overflow } from './freeRules';
import { frameDevice, isMirror } from './frames';
import { useApp } from '../store/app';
import type { Box } from './geometry';
import { BEHIND_BOX, alignMoves, distributeMoves, layerOf, layerZ, type AlignTo, type Layer, type Move } from './align';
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

// ---- Align, distribute and stacking order ------------------------------------

/**
 * What align and distribute act on: the free elements selected in the same box as `comp`, when there are two or
 * more; otherwise `comp` alone, lined up in its box.
 */
export function arrangeGroup(editor: Editor, comp: Component, frame?: Frame): Component[] {
  const parent = comp.parent();
  const group = editor.getSelectedAll().filter((c) => c.parent() === parent && isFree(c, frame));
  return group.length > 1 && group.includes(comp) ? group : [comp];
}

/** The padding area of an element's box, in its page's pixels. */
function roomOf(el: HTMLElement): Box {
  const box = el.parentElement!;
  const r = box.getBoundingClientRect();
  return { x: r.left + box.clientLeft, y: r.top + box.clientTop, width: box.clientWidth, height: box.clientHeight };
}

function moveAll(editor: Editor, comps: Component[], device: DeviceId, moves: Move[]) {
  asOneStep(editor, () => comps.forEach((c, i) => {
    const { dx, dy } = moves[i];
    if (Math.round(dx) || Math.round(dy)) setStyles(editor, c, device, freeMover(editor, c, device)(dx, dy), true);
  }));
}

/** Line them up: one element in its box, several with each other. */
export function alignFree(editor: Editor, comps: Component[], side: AlignTo, device: DeviceId, frame?: Frame) {
  const els = comps.map((c) => c.getEl(frame) as HTMLElement);
  if (els.some((el) => !el)) return;
  const boxes = els.map(boxOf);
  moveAll(editor, comps, device, alignMoves(boxes, side, comps.length === 1 ? roomOf(els[0]) : undefined));
}

/** Even gaps between three or more, across or down. */
export function distributeFree(editor: Editor, comps: Component[], axis: 'x' | 'y', device: DeviceId, frame?: Frame) {
  const els = comps.map((c) => c.getEl(frame) as HTMLElement);
  if (comps.length < 3 || els.some((el) => !el)) return;
  moveAll(editor, comps, device, distributeMoves(els.map(boxOf), axis));
}

/** Its stacking order now, in this frame. */
export function layerIn(comp: Component, frame?: Frame): Layer {
  const el = comp.getEl(frame) as HTMLElement | undefined;
  return el ? layerOf(el.ownerDocument.defaultView!.getComputedStyle(el).zIndex) : 'normal';
}

/** Behind, as usual or in front of the other elements of its box, on one screen size. */
export function setLayer(editor: Editor, comp: Component, layer: Layer, device: DeviceId, frame?: Frame) {
  const el = comp.getEl(frame) as HTMLElement | undefined;
  const parent = comp.parent();
  if (!el?.parentElement || !parent) return;
  const view = el.ownerDocument.defaultView!;
  const neighbours = Array.from(el.parentElement.children).filter((o) => o !== el).map((o) => view.getComputedStyle(o).zIndex);
  const z = layerZ(layer, neighbours);
  asOneStep(editor, () => {
    if (layer === 'behind' && view.getComputedStyle(el.parentElement!).isolation !== 'isolate') setStyles(editor, parent, 'desktop', BEHIND_BOX, true);
    setStyles(editor, comp, device, { 'z-index': z === 'auto' && device === 'desktop' ? '' : z }, true);
  });
}

// ---- Going too far ------------------------------------------------------------

/** On which screen sizes a free element leaves the page or its box (frames that show it, in Design mode). */
export function overflows(editor: Editor, comp: Component): { device: DeviceId; kind: Exclude<Overflow, null> }[] {
  const frames = editor.Canvas.getFrames();
  // In Design mode the main frame is Desktop and the copies the other sizes; otherwise one frame, the size edited.
  const design = frames.some(isMirror);
  const out: { device: DeviceId; kind: Exclude<Overflow, null> }[] = [];
  for (const f of design ? frames : frames.slice(0, 1)) {
    const el = comp.getEl(f) as HTMLElement | undefined;
    const box = el?.parentElement;
    if (!el?.isConnected || !box || !isFree(comp, f) || !el.getClientRects().length) continue;
    const doc = el.ownerDocument;
    const clips = /hidden|clip|auto|scroll/.test(doc.defaultView!.getComputedStyle(box).overflow);
    const kind = overflowOf(boxOf(el), roomOf(el), doc.documentElement.clientWidth, clips);
    if (kind) out.push({ device: design ? frameDevice(f) : useApp.getState().device, kind });
  }
  return out;
}
