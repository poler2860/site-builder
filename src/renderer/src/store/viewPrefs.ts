// How the person likes to work, remembered on this computer. Not part of the site file.

import type { DeviceId, EditorMode } from './app';

interface ViewPrefs {
  mode: EditorMode;
  /** Screen sizes not shown on the Design mode canvas. Desktop always is. */
  hiddenFrames: DeviceId[];
}

const KEY = 'sb-view';

export function readViewPrefs(): ViewPrefs {
  let saved: Partial<ViewPrefs> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<ViewPrefs>;
  } catch {
    // unreadable: start fresh
  }
  const hidden = Array.isArray(saved.hiddenFrames) ? saved.hiddenFrames : [];
  return { mode: saved.mode === 'design' ? 'design' : 'simple', hiddenFrames: hidden.filter((d) => d === 'tablet' || d === 'mobile') };
}

export const saveViewPrefs = (change: Partial<ViewPrefs>) =>
  localStorage.setItem(KEY, JSON.stringify({ ...readViewPrefs(), ...change }));
