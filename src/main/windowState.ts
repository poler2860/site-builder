import { app, screen, type BrowserWindow, type Rectangle } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface WindowState {
  bounds: Partial<Rectangle> & { width: number; height: number };
  maximized: boolean;
}

const file = () => join(app.getPath('userData'), 'window-state.json');

/** Last window size and position, if it still fits on a connected screen. */
export function loadWindowState(): WindowState | null {
  try {
    const state = JSON.parse(readFileSync(file(), 'utf8')) as WindowState;
    const visible = screen.getAllDisplays().some((d) => {
      const a = d.workArea;
      const { x = 0, y = 0, width, height } = state.bounds;
      const b = { x, y, width, height };
      return b.x < a.x + a.width && b.x + b.width > a.x && b.y < a.y + a.height && b.y + b.height > a.y;
    });
    return visible ? state : { ...state, bounds: { width: state.bounds.width, height: state.bounds.height } };
  } catch {
    return null;
  }
}

export function trackWindowState(win: BrowserWindow) {
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (win.isDestroyed()) return;
      const state: WindowState = { bounds: win.getNormalBounds(), maximized: win.isMaximized() };
      try {
        writeFileSync(file(), JSON.stringify(state));
      } catch {
        /* not critical */
      }
    }, 400);
  };
  win.on('resize', save);
  win.on('move', save);
  win.on('maximize', save);
  win.on('unmaximize', save);
}
