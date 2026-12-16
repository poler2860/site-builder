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

/** Left edge of a frame; only the frames that are shown take up room. */
export const frameX = (device: DeviceId, shown: DeviceId[] = FRAME_ORDER) =>
  shown.slice(0, Math.max(0, shown.indexOf(device))).reduce((x, d) => x + FRAME_WIDTHS[d] + FRAME_GAP, 0);

/** From the left edge of the first frame to the right edge of the last. */
export const framesWidth = (shown: DeviceId[]) => shown.reduce((w, d) => w + FRAME_WIDTHS[d], 0) + FRAME_GAP * (shown.length - 1);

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

export interface Box extends Point, Size {}

/** Fit a box into the area, both ways and centred. Small things are shown at 100%, not blown up. */
export function fitBox(area: Size, box: Box, margin = 64): Camera {
  const zoom = Math.min(1, clampZoom(Math.min((area.width - margin * 2) / Math.max(1, box.width), (area.height - margin * 2) / Math.max(1, box.height))));
  return { zoom, x: area.width / 2 - (box.x + box.width / 2) * zoom, y: area.height / 2 - (box.y + box.height / 2) * zoom };
}

/** Part of the frames stays on the screen, so nobody gets lost on an empty canvas. */
export function keepInView(camera: Camera, area: Size, content: Size, keep = 80): Camera {
  const clamp = (at: number, length: number, room: number) => Math.max(keep - length * camera.zoom, Math.min(room - keep, at));
  return { zoom: camera.zoom, x: clamp(camera.x, content.width, area.width), y: clamp(camera.y, content.height, area.height) };
}

const ZOOM_STOPS = [5, 7, 10, 15, 20, 25, 33, 50, 67, 80, 100, 125, 150, 200, 300, 400];

/** The next zoom (in percent) for the zoom buttons: even steps to the eye, whatever the zoom is. */
export const zoomStop = (percent: number, direction: 1 | -1) =>
  direction > 0
    ? ZOOM_STOPS.find((z) => z > percent) ?? ZOOM_STOPS[ZOOM_STOPS.length - 1]
    : ZOOM_STOPS.filter((z) => z < percent).pop() ?? ZOOM_STOPS[0];

/** The engine scales around the middle of the canvas area; translate our camera to its coordinates. */
export const engineCoords = (camera: Camera, area: Size): Point => ({
  x: camera.x - (area.width / 2) * (1 - camera.zoom),
  y: camera.y - (area.height / 2) * (1 - camera.zoom),
});
