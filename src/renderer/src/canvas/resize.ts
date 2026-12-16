// What dragging a handle does to an element. Sizes stay real layout: the same styles the Design panel writes.

import type { Component, Editor } from 'grapesjs';
import { px } from '../editor/cssValues';
import { sizeState, sizeStyles } from '../editor/sizing';
import { readStyles, setStyles, type Styles } from '../editor/styles';
import { isSpecial } from '../library/components';
import type { DeviceId } from '../store/app';
import { elementOf } from './frames';

export type Handle = 'n' | 'e' | 's' | 'w' | 'ne' | 'se' | 'sw' | 'nw';
type Axis = 'width' | 'height';

/** How far each edge moves outwards when the element grows by 1 px. A centred element: half on both sides. */
export interface Edges {
  start: number;
  end: number;
}

const isMedia = (comp: Component) => isSpecial(comp) || ['img', 'video', 'iframe'].includes(String(comp.get('tagName')));

/** Elements that have no size of their own to drag. */
export const canResize = (comp: Component) =>
  !['wrapper', 'sb-icon', 'textnode'].includes(String(comp.get('type'))) && !['tr', 'td', 'th', 'tbody', 'thead'].includes(String(comp.get('tagName')));

/** Try another size for a moment (nothing is painted) and see which edges move. */
export function measureEdges(el: HTMLElement, axis: Axis): Edges {
  const attr = el.getAttribute('style');
  const size = el.getBoundingClientRect()[axis];
  const put = (value: number) => {
    const rules: Styles = { transition: 'none', flex: '0 0 auto', 'box-sizing': 'border-box', [`min-${axis}`]: '0', [`max-${axis}`]: 'none', [axis]: `${value}px` };
    for (const [prop, v] of Object.entries(rules)) el.style.setProperty(prop, v, 'important');
    const r = el.getBoundingClientRect();
    return axis === 'width' ? [r.left, r.right] : [r.top, r.bottom];
  };
  const by = axis === 'width' && size > 60 ? -20 : 20; // growing could run out of room
  const a = put(size);
  const b = put(size + by);
  if (attr === null) el.removeAttribute('style');
  else el.setAttribute('style', attr);
  return { start: (a[0] - b[0]) / by, end: (b[1] - a[1]) / by };
}

const MOVES = 0.2;
/** Handles on edges that stay put would not follow the mouse, so they are not offered. */
export function handlesFor(x: Edges, y: Edges): Handle[] {
  const w = x.start > MOVES;
  const e = x.end > MOVES || !w;
  const n = y.start > MOVES;
  const s = y.end > MOVES || !n;
  return ([['n', n], ['e', e], ['s', s], ['w', w], ['ne', n && e], ['se', s && e], ['sw', s && w], ['nw', n && w]] as [Handle, boolean][])
    .filter(([, on]) => on).map(([h]) => h);
}

/** Start resizing. Returns a function that applies a mouse distance, in page pixels. */
export function startResize(editor: Editor, comp: Component, device: DeviceId, handle: Handle) {
  const el = elementOf(editor, comp)!;
  const snap = readStyles(editor, comp, device);
  const css = snap.computed!;
  const media = isMedia(comp);
  const rect = el.getBoundingClientRect();
  const size = { width: px(css.width) ?? rect.width, height: px(css.height) ?? rect.height };
  const edges = { x: measureEdges(el, 'width'), y: measureEdges(el, 'height') };
  const gain = (v: number) => (v > MOVES ? v : 1);
  const room = el.parentElement ? el.parentElement.clientWidth - parseFloat(snap.parent!.paddingLeft) - parseFloat(snap.parent!.paddingRight) : 0;
  const alongRow = !!snap.parent?.display.includes('flex') && snap.parent.flexDirection.startsWith('row');
  // What the first pixels may overwrite, so going back restores it.
  const reset: Styles = {};
  for (const prop of ['max-width', 'min-height', 'height', 'object-fit']) reset[prop] = snap.own[prop] ?? '';

  const widthStyles = (wanted: number, snapTo: number): Styles => {
    const limit = px(css.maxWidth);
    const fill = !alongRow && room > 0 && Math.abs(wanted + rect.width - size.width - room) <= snapTo;
    const width = fill ? room : Math.max(8, Math.round(wanted));
    return {
      ...sizeStyles(snap, 'width', fill ? 'fill' : 'fixed', width),
      ...(limit !== null && width > limit ? { 'max-width': '100%' } : {}),
    };
  };
  const heightStyles = (wanted: number): Styles => {
    const height = Math.max(8, Math.round(wanted));
    const empty = !comp.components().length;
    if (media || empty || sizeState(snap, 'height', media) === 'fixed') {
      return { ...sizeStyles(snap, 'height', 'fixed', height), ...(comp.get('tagName') === 'img' && css.objectFit === 'fill' ? { 'object-fit': 'cover' } : {}) };
    }
    // A box with content keeps room for all of it, also when the text gets longer on a phone.
    return { 'min-height': `${height}px`, ...(css.display === 'inline' ? { display: 'inline-block' } : {}) };
  };

  let usedX = false;
  let usedY = false;
  return (dx: number, dy: number, options: { proportional: boolean; snapTo: number }) => {
    const growX = handle.includes('e') ? dx / gain(edges.x.end) : handle.includes('w') ? -dx / gain(edges.x.start) : 0;
    const growY = handle.includes('s') ? dy / gain(edges.y.end) : handle.includes('n') ? -dy / gain(edges.y.start) : 0;
    const corner = handle.length === 2;
    const patch: Styles = { ...reset };
    if (corner && (media || options.proportional) && size.width && size.height) {
      const scale = Math.max(0.02, 1 + (Math.abs(growX / size.width) > Math.abs(growY / size.height) ? growX / size.width : growY / size.height));
      Object.assign(patch, widthStyles(size.width * scale, 0));
      // A picture whose height follows its width keeps doing so.
      if (!media || sizeState(snap, 'height', media) !== 'hug') Object.assign(patch, heightStyles(size.height * scale));
    } else {
      usedX ||= Math.abs(growX) >= 1;
      usedY ||= Math.abs(growY) >= 1;
      if (usedX) Object.assign(patch, widthStyles(size.width + growX, options.snapTo));
      if (usedY) Object.assign(patch, heightStyles(size.height + growY));
      if (!usedX && !usedY) return;
    }
    setStyles(editor, comp, device, patch);
  };
}
