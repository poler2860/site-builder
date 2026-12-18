// Moving a free element by hand: a drag or the arrow keys change its distances from its pins, on one screen size.
import type { Component, Editor, Frame } from 'grapesjs';
import { readStyles, type Styles } from '../editor/styles';
import type { DeviceId } from '../store/app';
import { offsetOf, offsetStyles, readPins } from './freeRules';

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
