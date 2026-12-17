// The rules for wrapping elements in a stack or a group, without the app around them (so they can be tested alone).

import type { Box } from './geometry';

export type Styles = Record<string, string>;

/** Which way elements already sit, and the room between them: what a stack around them keeps. */
export function arrangement(boxes: Box[]): { direction: 'row' | 'column'; gap: number } {
  if (boxes.length < 2) return { direction: 'column', gap: 16 };
  const byX = [...boxes].sort((a, b) => a.x - b.x);
  const byY = [...boxes].sort((a, b) => a.y - b.y);
  // Side by side: each starts after the one before ends, and they share some height.
  const sideBySide = byX.every((b, i) => {
    const prev = byX[i - 1];
    return !prev || (b.x >= prev.x + prev.width - 1 && b.y < prev.y + prev.height && prev.y < b.y + b.height);
  });
  const sorted = sideBySide ? byX : byY;
  const gaps = sorted.slice(1).map((b, i) => (sideBySide ? b.x - sorted[i].x - sorted[i].width : b.y - sorted[i].y - sorted[i].height));
  const gap = Math.max(0, Math.round(gaps.reduce((sum, g) => sum + g, 0) / gaps.length));
  return { direction: sideBySide ? 'row' : 'column', gap };
}

/** How many columns a grid has, from its computed (or written) grid-template-columns. */
export function trackCount(columns: string): number {
  const repeat = /repeat\(\s*(\d+)/.exec(columns);
  if (repeat) return Number(repeat[1]);
  if (!columns || columns === 'none') return 1;
  // Split at spaces that are not inside brackets: "minmax(0, 1fr) 200px" is two columns.
  let depth = 0;
  let count = 1;
  for (const ch of columns.trim()) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ' ' && depth === 0) count++;
  }
  return count;
}

/** What a box's layout is, as read from the page (computed styles). */
export interface Layout {
  display: string;
  flexDirection: string;
  flexWrap: string;
  rowGap: string;
  columnGap: string;
  alignItems: string;
  justifyContent: string;
  gridTemplateColumns: string;
}

const isGrid = (l: Layout) => l.display.includes('grid');
const isFlex = (l: Layout) => l.display.includes('flex');

/**
 * Where the new box sits in the box the elements came from: in a grid it takes as many columns as they did, in a
 * row it grows as they did. `count` is how many elements go in; `grew` whether they all grew to fill a row.
 */
export function itemStyles(parent: Layout, count: number, grew: boolean): Styles {
  if (isGrid(parent)) {
    const span = Math.min(count, trackCount(parent.gridTemplateColumns));
    return { 'grid-column': span > 1 ? `span ${span}` : 'auto' };
  }
  if (isFlex(parent) && parent.flexDirection.startsWith('row')) return { flex: grew ? `${count} 1 0%` : '0 1 auto', 'min-width': '0' };
  return {};
}

/** A group: lays out what is in it the way its old box did, so nothing moves. */
export function groupStyles(parent: Layout, count: number, grew: boolean): Styles {
  const inside: Styles = isGrid(parent)
    ? {
        display: 'grid',
        'grid-template-columns': `repeat(${Math.min(count, trackCount(parent.gridTemplateColumns))}, minmax(0, 1fr))`,
        'row-gap': parent.rowGap, 'column-gap': parent.columnGap,
        'align-items': parent.alignItems, 'justify-content': parent.justifyContent,
      }
    : isFlex(parent)
      ? {
          display: 'flex', 'flex-direction': parent.flexDirection, 'flex-wrap': parent.flexWrap,
          'row-gap': parent.rowGap, 'column-gap': parent.columnGap,
          'align-items': parent.alignItems, 'justify-content': parent.justifyContent,
        }
      : { display: 'block' };
  return { ...inside, ...itemStyles(parent, count, grew) };
}

/** A stack: under each other or side by side, as they were, with the same room between them. */
export function stackStyles(direction: 'row' | 'column', gap: number): Styles {
  return {
    display: 'flex',
    'flex-direction': direction,
    ...(direction === 'row' ? { 'flex-wrap': 'wrap' } : {}), // a row that does not fit a phone goes on the next line
    'align-items': direction === 'row' ? 'stretch' : 'flex-start',
    gap: `${gap}px`,
  };
}

/** Only what differs from the size above: a smaller size inherits the rest. */
export function changedFrom(above: Styles, here: Styles): Styles {
  return Object.fromEntries(Object.entries(here).filter(([prop, value]) => above[prop] !== value));
}
