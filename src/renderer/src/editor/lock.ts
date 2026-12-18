// Lock: an element that cannot be selected, moved or resized on the canvas (clicks go through to what is under it).
// Its row in Layers still selects it, to change it in the panel. Saved with the site; the exported page is the same.
import type { Component } from 'grapesjs';

/** Locked itself, or inside a locked box. */
export function isLocked(c: Component | undefined): boolean {
  for (let p = c; p; p = p.parent()) if (p.get('locked') === true) return true;
  return false;
}
