// Free position: an element placed by hand in its box (position: absolute), pinned to a side or the centre on each
// axis so it behaves when the box changes size. Pure rules: from boxes to styles and back.
//
// Centring does not use translate (hover effects do): both sides are set, left d and right -d, with auto margins,
// which puts an element of known width at the centre moved by d. Down, the same with top, bottom and a height.

export type PinX = 'left' | 'center' | 'right';
export type PinY = 'top' | 'center' | 'bottom';
export type Styles = Record<string, string>;

/** Where the element is, in its box's padding area. */
export interface Placed { x: number; y: number; width: number; height: number }
/** The size of the box's padding area. */
export interface Room { width: number; height: number }

/**
 * Back in the layout on a smaller screen size, while it is free on a larger one: relative, not static, so what is
 * placed inside it (its own free elements, a layer over a photo) stays inside it; and no distances, which would
 * move it.
 */
export const IN_FLOW: Styles = { position: 'relative', left: 'auto', right: 'auto', top: 'auto', bottom: 'auto' };

/** Every property free position writes. */
export const FREE_PROPS = ['position', 'left', 'right', 'top', 'bottom', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom'];

const r = (n: number) => `${Math.round(n)}px`;

export function pinXStyles(p: Placed, room: Room, pin: PinX): Styles {
  if (pin === 'left') return { left: r(p.x), right: 'auto', 'margin-left': '0px', 'margin-right': '0px' };
  if (pin === 'right') return { left: 'auto', right: r(room.width - p.x - p.width), 'margin-left': '0px', 'margin-right': '0px' };
  const d = p.x + p.width / 2 - room.width / 2;
  return { left: r(d), right: r(-d), 'margin-left': 'auto', 'margin-right': 'auto', width: r(p.width) };
}

export function pinYStyles(p: Placed, room: Room, pin: PinY): Styles {
  if (pin === 'top') return { top: r(p.y), bottom: 'auto', 'margin-top': '0px', 'margin-bottom': '0px' };
  if (pin === 'bottom') return { top: 'auto', bottom: r(room.height - p.y - p.height), 'margin-top': '0px', 'margin-bottom': '0px' };
  const d = p.y + p.height / 2 - room.height / 2;
  return { top: r(d), bottom: r(-d), 'margin-top': 'auto', 'margin-bottom': 'auto', height: r(p.height) };
}

/**
 * Free, exactly where it is, never wider than its box on a small screen. `keepWidth`: its width came from the
 * layout (a stretched card, say), so it is written, or the element would shrink to its content. A width of its own
 * (from its style) is left alone, so what that style says on other screen sizes still counts.
 */
export function freeStyles(p: Placed, room: Room, keepWidth = true, pinX: PinX = 'left', pinY: PinY = 'top'): Styles {
  return { position: 'absolute', ...(keepWidth ? { width: r(p.width) } : {}), 'max-width': '100%', ...pinXStyles(p, room, pinX), ...pinYStyles(p, room, pinY) };
}

/** Its width once taken out of the layout, measured for a moment without changing anything for good. */
export function widthWhenFree(el: HTMLElement): number {
  const before = el.style.getPropertyValue('position');
  const priority = el.style.getPropertyPriority('position');
  el.style.setProperty('position', 'absolute', 'important');
  const width = el.getBoundingClientRect().width;
  if (before) el.style.setProperty('position', before, priority);
  else el.style.removeProperty('position');
  return width;
}

/** Which way it is pinned, from the element's own (written) values. */
export function readPins(own: (prop: string) => string | undefined): { x: PinX; y: PinY } {
  const auto = (v: string | undefined) => !v || v === 'auto';
  const x: PinX = own('margin-left') === 'auto' && !auto(own('left')) && !auto(own('right')) ? 'center' : auto(own('left')) && !auto(own('right')) ? 'right' : 'left';
  const y: PinY = own('margin-top') === 'auto' && !auto(own('top')) && !auto(own('bottom')) ? 'center' : auto(own('top')) && !auto(own('bottom')) ? 'bottom' : 'top';
  return { x, y };
}

/** The distance shown for a pin: from the left or right edge, or from the centre. */
export function offsetOf(pin: PinX | PinY, own: (prop: string) => string | undefined, axis: 'x' | 'y'): number {
  const prop = pin === 'right' ? 'right' : pin === 'bottom' ? 'bottom' : axis === 'x' ? 'left' : 'top';
  return Math.round(parseFloat(own(prop) ?? '0') || 0);
}

/** The styles for a new distance from the pinned edge (or the centre). */
export function offsetStyles(pin: PinX | PinY, axis: 'x' | 'y', n: number): Styles {
  if (pin === 'center') return axis === 'x' ? { left: r(n), right: r(-n) } : { top: r(n), bottom: r(-n) };
  return { [pin]: r(n) };
}

/**
 * Where a free element goes too far on one screen size: off the page (visitors cannot see that part, or the page
 * scrolls sideways), cut off by its box (which hides what sticks out), or only out of its box (allowed, but
 * often a mistake). Null when it stays inside. Half a pixel is allowed for rounding.
 */
export type Overflow = 'page' | 'cut' | 'box' | null;

export function overflowOf(el: Box2, box: Box2, pageWidth: number, boxClips: boolean): Overflow {
  const out = (inner: Box2, outer: Box2) =>
    inner.x < outer.x - 0.5 || inner.y < outer.y - 0.5 || inner.x + inner.width > outer.x + outer.width + 0.5 || inner.y + inner.height > outer.y + outer.height + 0.5;
  if (el.x < -0.5 || el.x + el.width > pageWidth + 0.5) return 'page';
  if (!out(el, box)) return null;
  return boxClips ? 'cut' : 'box';
}
interface Box2 { x: number; y: number; width: number; height: number }
