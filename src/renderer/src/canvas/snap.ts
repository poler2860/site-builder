// Snap guides: while a free element is dragged, its edges and centre catch on the lines of its box and its
// neighbours when close enough. Pure rules, in a page's own pixels.
import type { Box } from './geometry';

/** A line to catch on: where it is on one axis, and how far it runs along the other. */
export interface Line { at: number; from: number; to: number }
export interface Lines { x: Line[]; y: Line[] }

/** The edges and centre of a box, as lines across (x) and down (y). */
export function linesOf(b: Box): Lines {
  const across = { from: b.y, to: b.y + b.height };
  const down = { from: b.x, to: b.x + b.width };
  return {
    x: [b.x, b.x + b.width / 2, b.x + b.width].map((at) => ({ at, ...across })),
    y: [b.y, b.y + b.height / 2, b.y + b.height].map((at) => ({ at, ...down })),
  };
}

/** The smallest move that puts one of `spots` on a line, if one is within reach; and the lines it then sits on. */
export function snapAxis(spots: number[], lines: Line[], within: number): { delta: number; hits: Line[] } | null {
  let best: number | null = null;
  for (const line of lines) for (const s of spots) {
    const d = line.at - s;
    if (Math.abs(d) <= within && (best === null || Math.abs(d) < Math.abs(best))) best = d;
  }
  if (best === null) return null;
  const delta = best;
  return { delta, hits: lines.filter((l) => spots.some((s) => Math.abs(l.at - s - delta) < 0.5)) };
}

/** A guide to show: a line from one point to another (one of width and height is 0). */
export type Guide = Box;

/**
 * Where a dragged element goes: `start` moved by dx and dy, then caught on the nearest line on each axis.
 * The guides run along the line from the element to what it caught on.
 */
export function snapMove(start: Box, dx: number, dy: number, lines: Lines, within: number): { dx: number; dy: number; guides: Guide[] } {
  const box = { ...start, x: start.x + dx, y: start.y + dy };
  const sx = snapAxis([box.x, box.x + box.width / 2, box.x + box.width], lines.x, within);
  const sy = snapAxis([box.y, box.y + box.height / 2, box.y + box.height], lines.y, within);
  const at = { ...box, x: box.x + (sx?.delta ?? 0), y: box.y + (sy?.delta ?? 0) };
  const guides: Guide[] = [];
  for (const l of sx?.hits ?? []) {
    const from = Math.min(l.from, at.y);
    guides.push({ x: l.at, y: from, width: 0, height: Math.max(l.to, at.y + at.height) - from });
  }
  for (const l of sy?.hits ?? []) {
    const from = Math.min(l.from, at.x);
    guides.push({ x: from, y: l.at, width: Math.max(l.to, at.x + at.width) - from, height: 0 });
  }
  return { dx: at.x - start.x, dy: at.y - start.y, guides };
}
