// Hug, Fill and Fixed: used by the Design panel and by the handles on the canvas.

import type { Styles, StyleSnapshot } from './styles';

export type SizeMode = 'hug' | 'fill' | 'fixed';
export const FLEX_ITEM = ['flex', 'flex-grow', 'flex-shrink', 'flex-basis'];

/** How an element gets its size now. */
export function sizeState(snap: StyleSnapshot, axis: 'width' | 'height', isMedia: boolean): SizeMode {
  const c = snap.computed;
  const p = snap.parent;
  const inFlex = !!p?.display.includes('flex');
  const along = inFlex && p!.flexDirection.startsWith(axis === 'width' ? 'row' : 'column');
  if (along && parseFloat(c?.flexGrow ?? '0') > 0) return 'fill';
  const written = snap.declared(axis) ?? 'auto';
  if (written === '100%') return 'fill';
  if (/^(fit|max|min)-content$/.test(written)) return 'hug';
  if (written !== 'auto') return 'fixed';
  if (axis === 'height') return snap.declared('align-self') === 'stretch' && inFlex && !along ? 'fill' : 'hug';
  if (isMedia || along || c?.display.startsWith('inline')) return 'hug';
  if (inFlex) return ['normal', 'stretch'].includes(p!.alignItems) ? 'fill' : 'hug';
  return 'fill';
}

/** Styles that give an element a size. */
export function sizeStyles(snap: StyleSnapshot, axis: 'width' | 'height', mode: SizeMode, size: number): Styles {
  const p = snap.parent;
  const inFlex = !!p?.display.includes('flex');
  const along = inFlex && p!.flexDirection.startsWith(axis === 'width' ? 'row' : 'column');
  const out: Styles = {};
  if (along) Object.assign(out, { flex: '', 'flex-grow': mode === 'fill' ? '1' : '0', 'flex-shrink': '1', 'flex-basis': mode === 'fill' ? '0%' : 'auto' });
  if (axis === 'height' && inFlex && !along) out['align-self'] = mode === 'fill' ? 'stretch' : '';
  if (mode === 'fixed') {
    out[axis] = `${size}px`;
    // Never wider than the screen.
    if (axis === 'width' && !snap.declared('max-width')) out['max-width'] = '100%';
  } else if (mode === 'hug') out[axis] = axis === 'width' ? 'fit-content' : 'auto';
  else out[axis] = along || (axis === 'height' && inFlex) ? 'auto' : '100%';
  // Width and height do nothing on inline elements.
  if (snap.computed?.display === 'inline') out.display = 'inline-block';
  return out;
}
