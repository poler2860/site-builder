import { create } from 'zustand';
import type { OpenedProject, ProjectData } from '@shared/ipc';

export type Screen = 'start' | 'editor';
export type LeftTab = 'pages' | 'layers' | 'insert';
export type InsertTab = 'sections' | 'elements';
export type RightTab = 'design' | 'site';
export type DeviceId = 'desktop' | 'tablet' | 'mobile';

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
  device: 'desktop',
  zoom: 100,
  previewing: false,
  helpOpen: false,
  pageSettings: null,
  translatePage: null,
  exportOpen: false,
  toast: null,

  openEditor: (p) =>
    set({
      screen: 'editor',
      session: { id: ++sessionSeq, data: p.data },
      projectName: p.name,
      filePath: p.filePath,
      dirty: !!p.restored,
      changes: 0,
      device: 'desktop',
      zoom: 100,
      previewing: false,
      pageSettings: null,
      translatePage: null,
      exportOpen: false,
    }),
  backToStart: () => set({ screen: 'start', session: null, filePath: null, dirty: false, previewing: false }),
  noteChange: () => set((s) => ({ changes: s.changes + 1, dirty: true })),
  markSaved: (filePath, projectName, atChanges) => set((s) => ({ filePath, projectName, dirty: s.changes !== atChanges })),
  setLeftTab: (leftTab) => set({ leftTab }),
  setInsertTab: (insertTab) => set({ insertTab }),
  setRightTab: (rightTab) => set({ rightTab }),
  setDevice: (device) => set({ device }),
  setZoom: (zoom) => set({ zoom: Math.max(25, Math.min(200, Math.round(zoom))) }),
  setPreviewing: (previewing) => set({ previewing }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  openPageSettings: (pageSettings) => set({ pageSettings }),
  openTranslate: (translatePage) => set({ translatePage }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  showToast: (text) => set({ toast: { id: Date.now(), text } }),
}));
