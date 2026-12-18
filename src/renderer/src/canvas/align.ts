// Align, distribute and stacking order for free elements. Pure rules: from boxes to moves, from layers to styles.
import type { Box } from './geometry';

export type AlignTo = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export interface Move { dx: number; dy: number }

/** The smallest box around all of them. */
export function bounds(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
}

/** How far each moves to line up on one side or the middle of `to` (their own bounds when not given). */
export function alignMoves(boxes: Box[], side: AlignTo, to: Box = bounds(boxes)): Move[] {
  return boxes.map((b) => {
    switch (side) {
      case 'left': return { dx: to.x - b.x, dy: 0 };
      case 'center': return { dx: to.x + to.width / 2 - (b.x + b.width / 2), dy: 0 };
      case 'right': return { dx: to.x + to.width - (b.x + b.width), dy: 0 };
      case 'top': return { dx: 0, dy: to.y - b.y };
      case 'middle': return { dx: 0, dy: to.y + to.height / 2 - (b.y + b.height / 2) };
      case 'bottom': return { dx: 0, dy: to.y + to.height - (b.y + b.height) };
    }
  });
}

/** Even gaps between them, across or down: the first and the last stay where they are. */
export function distributeMoves(boxes: Box[], axis: 'x' | 'y'): Move[] {
  const size = axis === 'x' ? 'width' : 'height';
  const order = boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b[axis] - q.b[axis]);
  const first = order[0].b;
  const last = order[order.length - 1].b;
  const room = last[axis] + last[size] - first[axis] - order.reduce((n, { b }) => n + b[size], 0);
  const gap = room / Math.max(1, order.length - 1);
  const moves: Move[] = boxes.map(() => ({ dx: 0, dy: 0 }));
  let at = first[axis];
  for (const { b, i } of order) {
    const d = at - b[axis];
    moves[i] = axis === 'x' ? { dx: d, dy: 0 } : { dx: 0, dy: d };
    at += b[size] + gap;
  }
  return moves;
}

/** Stacking order: behind what is around it, as usual, or in front of it. */
export type Layer = 'behind' | 'normal' | 'front';

export function layerOf(zIndex: string): Layer {
  const z = parseInt(zIndex, 10);
  return z < 0 ? 'behind' : z > 0 ? 'front' : 'normal';
}

/**
 * The z-index for a layer. In front goes over every neighbour already in front; behind goes under the other
 * elements of its box (the box keeps it above its own background, see `BEHIND_BOX`).
 */
export function layerZ(layer: Layer, neighbours: string[]): string {
  if (layer === 'normal') return 'auto';
  if (layer === 'behind') return '-1';
  return String(Math.max(0, ...neighbours.map((z) => parseInt(z, 10) || 0)) + 1);
}

/** On the box of an element behind: a stacking context of its own, so the element stays above the box's background. */
export const BEHIND_BOX = { isolation: 'isolate' };

/** One step towards the front (1) or the back (-1). */
export const LAYERS: Layer[] = ['behind', 'normal', 'front'];
export const stepLayer = (layer: Layer, step: 1 | -1): Layer => LAYERS[Math.max(0, Math.min(2, LAYERS.indexOf(layer) + step))];
