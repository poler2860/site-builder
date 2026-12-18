// Dragging rows in Layers: where a row lands, from where the mouse is over another row. Pure rules.

export type Zone = 'before' | 'inside' | 'after';

/**
 * Over a row that can hold things: its top quarter is before it, its bottom quarter after it, the middle inside.
 * Over one that holds nothing (text, a picture): the top half is before, the bottom half after. `fraction` is how far
 * down the row the mouse is, from 0 to 1.
 */
export function zoneAt(fraction: number, canHold: boolean): Zone {
  if (!canHold) return fraction < 0.5 ? 'before' : 'after';
  return fraction < 0.25 ? 'before' : fraction > 0.75 ? 'after' : 'inside';
}

/**
 * The box and the place among its children (as the engine counts them) for a zone of a row. Below an open row with
 * children, "after" means first inside it, where it shows.
 */
export function placeFor(
  zone: Zone,
  row: { index: number; childCount: number; open: boolean },
): { into: 'parent' | 'row'; index: number } {
  if (zone === 'before') return { into: 'parent', index: row.index };
  if (zone === 'inside') return { into: 'row', index: row.childCount };
  return row.open && row.childCount ? { into: 'row', index: 0 } : { into: 'parent', index: row.index + 1 };
}
