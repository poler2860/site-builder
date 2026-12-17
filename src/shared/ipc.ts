// Types shared by the main process, the preload script and the renderer.

/** Commands sent from native menus to the editor. */
export type MenuCommand =
  | 'new-site'
  | 'open'
  | 'save'
  | 'save-as'
  | 'export'
  | 'undo'
  | 'redo'
  | 'duplicate'
  | 'wrap-stack'
  | 'group'
  | 'ungroup'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-fit'
  | 'zoom-selection'
  | 'zoom-100'
  | 'preview'
  | 'device-desktop'
  | 'device-tablet'
  | 'device-mobile'
  | 'help';

export interface AppInfo {
  name: string;
  version: string;
  platform: NodeJS.Platform;
  isDev: boolean;
  /** How often unsaved work is copied to the recovery file. */
  autosaveSeconds: number;
  /** Show the switch to Design mode, which is still a trial. */
  designMode: boolean;
}

/** GrapesJS project JSON (pages, styles, assets, symbols). */
export type ProjectData = Record<string, unknown>;

export interface OpenedProject {
  /** Where the project is saved; null for a project that was never saved. */
  filePath: string | null;
  name: string;
  data: ProjectData;
  /** True when this came from the crash-recovery copy (it has unsaved changes). */
  restored?: boolean;
}

/** null means the user cancelled. */
export type OpenResult = { ok: true; project: OpenedProject } | { ok: false; error: string } | null;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SaveRequest {
  filePath: string | null;
  name: string;
  data: ProjectData;
  /** Always ask where to save. */
  saveAs: boolean;
  /** Part of the window to use as the project thumbnail (CSS pixels). */
  thumbRect?: Rect;
}

/** null means the user cancelled. */
export type SaveResult = { ok: true; filePath: string; name: string } | { ok: false; error: string } | null;

export interface RecentEntry {
  path: string;
  name: string;
  openedAt: number;
  /** PNG data URL. */
  thumb?: string;
}

export interface RecoveryInfo {
  name: string;
  filePath: string | null;
  savedAt: number;
}

export interface AutosaveRequest {
  filePath: string | null;
  name: string;
  data: ProjectData;
}

/** One exported page: a file name like "index.html" and its HTML. */
export interface ExportFile {
  name: string;
  content: string;
}

/** null means the user cancelled. `folder` is the folder, or the .zip file. */
export type ExportResult = { ok: true; folder: string; written: string[] } | { ok: false; error: string } | null;

export type UnsavedChoice = 'save' | 'discard' | 'cancel';

/** The only API the renderer can use to reach the operating system. */
export interface PlatformAPI {
  getAppInfo(): Promise<AppInfo>;
  /** Window title shows the project name; `dirty` marks unsaved changes. */
  setWindowTitle(projectName: string, dirty: boolean): void;
  /** Open http(s)/mailto links in the default browser. */
  openExternal(url: string): Promise<void>;
  /** Ask for a folder (and before replacing files), then write the pages there. */
  exportFiles(files: ExportFile[]): Promise<ExportResult>;
  /** Ask where to save a .zip (suggesting `zipName`), then write the pages into it. */
  exportZip(files: ExportFile[], zipName: string): Promise<ExportResult>;
  /** Subscribe to native menu commands. Returns an unsubscribe function. */
  onMenuCommand(handler: (command: MenuCommand) => void): () => void;

  // Project files (.site)
  /** Show the Open dialog and read the chosen project. */
  openProject(): Promise<OpenResult>;
  /** Read a project from a known path (recent files, double-click). */
  openProjectPath(path: string): Promise<OpenResult>;
  saveProject(req: SaveRequest): Promise<SaveResult>;
  getRecent(): Promise<RecentEntry[]>;
  removeRecent(path: string): Promise<void>;
  /** Native "Save changes?" question. */
  confirmUnsaved(projectName: string): Promise<UnsavedChoice>;

  // Autosave and crash recovery
  writeAutosave(req: AutosaveRequest): Promise<void>;
  clearAutosave(): Promise<void>;
  /** Unsaved work left behind by a crash, if any. */
  getRecovery(): Promise<RecoveryInfo | null>;
  restoreRecovery(): Promise<OpenResult>;
  discardRecovery(): Promise<void>;

  // Opening files from outside (double-click, second launch, Open Recent menu)
  /** The .site file the app was launched with, once. */
  takeLaunchFile(): Promise<string | null>;
  onOpenFile(handler: (path: string) => void): () => void;
  /** The window asks to save before it closes; reply with closeWindow() when done. */
  onSaveBeforeClose(handler: () => void): () => void;
  /** Close the window without asking again. */
  closeWindow(): void;

  /** A bundled font file (woff2) by file name. */
  readFont(file: string): Promise<Uint8Array | null>;
}

export const IPC = {
  getAppInfo: 'app:get-info',
  setWindowTitle: 'window:set-title',
  openExternal: 'shell:open-external',
  exportFiles: 'export:files',
  exportZip: 'export:zip',
  menuCommand: 'menu:command',
  openProject: 'project:open',
  openProjectPath: 'project:open-path',
  saveProject: 'project:save',
  getRecent: 'recent:get',
  removeRecent: 'recent:remove',
  confirmUnsaved: 'project:confirm-unsaved',
  writeAutosave: 'recovery:write',
  clearAutosave: 'recovery:clear',
  getRecovery: 'recovery:get',
  restoreRecovery: 'recovery:restore',
  discardRecovery: 'recovery:discard',
  takeLaunchFile: 'app:take-launch-file',
  openFile: 'app:open-file',
  saveBeforeClose: 'window:save-before-close',
  closeWindow: 'window:close',
  readFont: 'fonts:read',
} as const;

export const PROJECT_EXT = 'site';
