import type { EditorConfig } from 'grapesjs';
import type { ProjectData } from '@shared/ipc';
import type { DeviceId } from '../store/app';
import { BLOCKS } from '../library/blocks';

export const DEVICES: Record<DeviceId, { id: DeviceId; name: string; width: string; widthMedia?: string; px?: number }> = {
  desktop: { id: 'desktop', name: 'Desktop', width: '' },
  tablet: { id: 'tablet', name: 'Tablet', width: '768px', widthMedia: '992px', px: 768 },
  mobile: { id: 'mobile', name: 'Mobile', width: '375px', widthMedia: '480px', px: 375 },
};

/**
 * The Desktop view is never laid out narrower than this; in a small window it is zoomed out instead.
 * Otherwise the tablet styles (max-width 992px) would show while editing Desktop.
 */
export const DESKTOP_MIN_WIDTH = 1200;

/** GrapesJS runs "headless": no default panels, our React UI drives it. */
export function editorOptions(projectData: ProjectData): EditorConfig {
  return {
    height: '100%',
    width: 'auto',
    storageManager: false, // saving goes through .site files (see project/actions.ts)
    noticeOnUnload: false, // it would silently block closing the window; the app asks about unsaved changes itself
    panels: { defaults: [] },
    telemetry: false, // no calls to the GrapesJS servers
    jsInHtml: false,
    cssIcons: '',
    showOffsets: true,
    // Editor-only CSS inside the canvas (never exported).
    // The page background comes from the site theme, so drop GrapesJS's white body.
    canvas: { frameStyle: 'html{scrollbar-width:thin;scrollbar-color:rgba(127,127,127,.4) transparent;}' },
    selectorManager: { componentFirst: true },
    undoManager: { trackSelection: false },
    deviceManager: {
      devices: Object.values(DEVICES).map(({ id, name, width, widthMedia }) => ({ id, name, width, widthMedia })),
    },
    blockManager: {
      blocks: BLOCKS.map((b) => ({ id: b.id, label: b.label, category: b.category, media: b.thumb, content: b.content })),
    },
    assetManager: { upload: false },
    projectData,
  };
}
