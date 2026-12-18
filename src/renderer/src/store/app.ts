import { create } from 'zustand';
import type { OpenedProject, ProjectData } from '@shared/ipc';
import { MAX_ZOOM, MIN_ZOOM } from '../canvas/geometry';
import { readViewPrefs, saveViewPrefs } from './viewPrefs';

export type Screen = 'start' | 'editor';
export type LeftTab = 'pages' | 'layers' | 'insert';
export type InsertTab = 'sections' | 'elements' | 'components';
export type RightTab = 'design' | 'site';
/** Simple: one screen size at a time. Design: all sizes side by side (trial). */
export type EditorMode = 'simple' | 'design';
export type DeviceId = 'desktop' | 'tablet' | 'mobile';
/** Design mode tools: what a drag on the canvas does. */
export type DesignTool = 'select' | 'hand' | 'frame' | 'text' | 'image' | 'rectangle' | 'ellipse';

/** One open project. A new session (new id) remounts the editor. */
export interface EditorSession {
  id: number;
  data: ProjectData;
}

interface AppState {
  screen: Screen;
  session: EditorSession | null;
  projectName: string;
  /** Where the project is saved; null until the first save. */
  filePath: string | null;
  dirty: boolean;
  /** Counts edits, so a save only clears `dirty` if nothing changed meanwhile. */
  changes: number;
  leftTab: LeftTab;
  insertTab: InsertTab;
  rightTab: RightTab;
  mode: EditorMode;
  /** The switch to Design mode is shown. */
  designTrial: boolean;
  /** Screen sizes not shown in Design mode. */
  hiddenFrames: DeviceId[];
  tool: DesignTool;
  device: DeviceId;
  zoom: number; // percent
  previewing: boolean;
  helpOpen: boolean;
  /** ID of the page whose settings are open. */
  pageSettings: string | null;
  /** ID of the page to create a translation of, while its dialog is open. */
  translatePage: string | null;
  exportOpen: boolean;
  toast: { id: number; text: string } | null;

  openEditor(project: OpenedProject): void;
  backToStart(): void;
  noteChange(): void;
  markSaved(filePath: string, name: string, atChanges: number): void;
  setLeftTab(tab: LeftTab): void;
  setInsertTab(tab: InsertTab): void;
  setRightTab(tab: RightTab): void;
  setMode(mode: EditorMode): void;
  setTool(tool: DesignTool): void;
  allowDesignMode(on: boolean): void;
  showFrame(device: DeviceId, on: boolean): void;
  setDevice(device: DeviceId): void;
  setZoom(zoom: number): void;
  setPreviewing(on: boolean): void;
  setHelpOpen(open: boolean): void;
  openPageSettings(pageId: string | null): void;
  openTranslate(pageId: string | null): void;
  setExportOpen(open: boolean): void;
  showToast(text: string): void;
}

let sessionSeq = 0;

export const useApp = create<AppState>((set) => ({
  screen: 'start',
  session: null,
  projectName: 'Untitled site',
  filePath: null,
  dirty: false,
  changes: 0,
  leftTab: 'insert',
  insertTab: 'sections',
  rightTab: 'design',
  mode: 'simple',
  designTrial: false,
  hiddenFrames: readViewPrefs().hiddenFrames,
  tool: 'select',
  device: 'desktop',
  zoom: 100,
  previewing: false,
  helpOpen: false,
  pageSettings: null,
  translatePage: null,
  exportOpen: false,
  toast: null,

  openEditor: (p) =>
    set((s) => ({
      screen: 'editor',
      session: { id: ++sessionSeq, data: p.data },
      projectName: p.name,
      filePath: p.filePath,
      dirty: !!p.restored,
      changes: 0,
      mode: s.designTrial ? readViewPrefs().mode : 'simple',
      tool: 'select',
      device: 'desktop',
      zoom: 100,
      previewing: false,
      pageSettings: null,
      translatePage: null,
      exportOpen: false,
    })),
  backToStart: () => set({ screen: 'start', session: null, filePath: null, dirty: false, previewing: false }),
  noteChange: () => set((s) => ({ changes: s.changes + 1, dirty: true })),
  markSaved: (filePath, projectName, atChanges) => set((s) => ({ filePath, projectName, dirty: s.changes !== atChanges })),
  setLeftTab: (leftTab) => set({ leftTab }),
  setInsertTab: (insertTab) => set({ insertTab }),
  setRightTab: (rightTab) => set({ rightTab }),
  setMode: (mode) => {
    saveViewPrefs({ mode });
    set({ mode });
  },
  setTool: (tool) => set({ tool }),
  allowDesignMode: (on) => set({ designTrial: on, mode: on ? readViewPrefs().mode : 'simple' }),
  showFrame: (device, on) =>
    set((s) => {
      if (device === 'desktop' || s.hiddenFrames.includes(device) === !on) return s;
      const hiddenFrames = on ? s.hiddenFrames.filter((d) => d !== device) : [...s.hiddenFrames, device];
      saveViewPrefs({ hiddenFrames });
      return { hiddenFrames, device: !on && s.device === device ? 'desktop' : s.device };
    }),
  setDevice: (device) => set({ device }),
  setZoom: (zoom) =>
    set((s) => {
      const [min, max] = s.mode === 'design' && !s.previewing ? [MIN_ZOOM * 100, MAX_ZOOM * 100] : [25, 200];
      return { zoom: Math.max(min, Math.min(max, Math.round(zoom))) };
    }),
  setPreviewing: (previewing) => set({ previewing }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  openPageSettings: (pageSettings) => set({ pageSettings }),
  openTranslate: (translatePage) => set({ translatePage }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  showToast: (text) => set({ toast: { id: Date.now(), text } }),
}));
