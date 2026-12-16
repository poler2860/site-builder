// Which canvas frame shows which screen size. Simple mode has one frame; Design mode adds two "mirror" frames
// that show the same page (same components, same styles) at other widths.

import type { Component, Editor, Frame } from 'grapesjs';
import type { ProjectData } from '@shared/ipc';
import { useApp, type DeviceId } from '../store/app';

const MIRROR = 'sb-mirror-';
export const mirrorId = (device: DeviceId) => MIRROR + device;

export const isMirror = (frame: Frame) => String(frame.id).startsWith(MIRROR);

export const frameDevice = (frame: Frame): DeviceId => (isMirror(frame) ? (String(frame.id).slice(MIRROR.length) as DeviceId) : 'desktop');

/** The frame being worked in: the only one in Simple mode, the one of the current screen size in Design mode. */
export function activeFrame(editor: Editor): Frame | undefined {
  const frames = editor.Canvas.getFrames();
  const device = useApp.getState().device;
  return frames.find((f) => isMirror(f) && frameDevice(f) === device) ?? frames[0];
}

/** An element in the active frame. (The engine's own getEl() follows the mouse from frame to frame.) */
export const elementOf = (editor: Editor, comp: Component): HTMLElement | undefined =>
  comp.getEl(activeFrame(editor)) as HTMLElement | undefined;

export const activeWindow = (editor: Editor): Window | undefined =>
  (activeFrame(editor)?.view?.getWindow() as Window | undefined) ?? editor.Canvas.getWindow();

/** Every document that shows the current page. */
export const frameDocs = (editor: Editor): Document[] =>
  editor.Canvas.getFrames().map((f) => f.view?.getWindow()?.document).filter((d): d is Document => !!d);

/** Project data without the mirror frames: files look the same whichever mode saved them. */
export function withoutMirrors(data: ProjectData): ProjectData {
  const pages = data['pages'] as { frames?: { id?: string }[] }[] | undefined;
  if (!pages) return data;
  return {
    ...data,
    pages: pages.map((p) => (p.frames ? { ...p, frames: p.frames.filter((f) => !String(f.id ?? '').startsWith(MIRROR)) } : p)),
  };
}
