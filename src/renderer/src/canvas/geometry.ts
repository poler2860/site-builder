// Camera maths for Design mode. Plain functions, no editor or browser needed.

import type { DeviceId } from '../store/app';

/** Where a world point lands on the canvas area: screen = world × zoom + (x, y). */
export interface Camera {
  zoom: number; // 1 = 100%
  x: number;
  y: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}

export const FRAME_WIDTHS: Record<DeviceId, number> = { desktop: 1440, tablet: 768, mobile: 390 };
export const FRAME_ORDER: DeviceId[] = ['desktop', 'tablet', 'mobile'];
export const FRAME_GAP = 80;
export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 4;

export const frameX = (device: DeviceId) =>
  FRAME_ORDER.slice(0, FRAME_ORDER.indexOf(device)).reduce((x, d) => x + FRAME_WIDTHS[d] + FRAME_GAP, 0);

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Zoom while the point under the cursor stays where it is. */
export function zoomAt(camera: Camera, zoom: number, at: Point): Camera {
  const next = clampZoom(zoom);
  const k = next / camera.zoom;
  return { zoom: next, x: at.x - (at.x - camera.x) * k, y: at.y - (at.y - camera.y) * k };
}

/** New zoom for one wheel event. Limited per event, so a mouse wheel moves in small steps like a touchpad. */
export const wheelZoom = (zoom: number, deltaY: number) => clampZoom(zoom * Math.exp(-Math.max(-25, Math.min(25, deltaY)) * 0.01));

/** Fit a horizontal range into the area, with the top of the page in view. */
export function fitRange(area: Size, left: number, width: number, margin = 48): Camera {
  const zoom = Math.min(1, clampZoom((area.width - margin * 2) / width));
  return { zoom, x: (area.width - width * zoom) / 2 - left * zoom, y: margin };
}

/** The engine scales around the middle of the canvas area; translate our camera to its coordinates. */
export const engineCoords = (camera: Camera, area: Size): Point => ({
  x: camera.x - (area.width / 2) * (1 - camera.zoom),
  y: camera.y - (area.height / 2) * (1 - camera.zoom),
});
