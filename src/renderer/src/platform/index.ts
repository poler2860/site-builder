import { strToU8, zipSync } from 'fflate';
import type { MenuCommand, PlatformAPI } from '@shared/ipc';

declare global {
  interface Window {
    platform?: PlatformAPI;
  }
}

/** Browser fallback so the UI can also run in a normal browser tab during development. */
const webPlatform: PlatformAPI = {
  getAppInfo: async () => ({ name: 'Site Builder', version: 'dev', platform: 'linux', isDev: true, autosaveSeconds: 30, designMode: true }),
  setWindowTitle: (name, dirty) => {
    document.title = `${dirty ? '• ' : ''}${name} — Site Builder`;
  },
  openExternal: async (url) => {
    window.open(url, '_blank', 'noopener');
  },
  exportFiles: async (files) => {
    for (const f of files) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([f.content], { type: 'text/html' }));
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    return { ok: true, folder: 'Downloads', written: files.map((f) => f.name) };
  },
  exportZip: async (files, zipName) => {
    const zip = zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.content)])), { level: 9 });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
    a.download = `${zipName || 'Website'}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return { ok: true, folder: a.download, written: files.map((f) => f.name) };
  },
  onMenuCommand: (_handler: (c: MenuCommand) => void) => () => {},
  // Project files need the desktop app; the browser build only previews the UI.
  openProject: async () => ({ ok: false, error: 'Opening projects needs the desktop app.' }),
  openProjectPath: async () => ({ ok: false, error: 'Opening projects needs the desktop app.' }),
  saveProject: async () => ({ ok: false, error: 'Saving needs the desktop app.' }),
  getRecent: async () => [],
  removeRecent: async () => {},
  confirmUnsaved: async (name) => (confirm(`Discard unsaved changes to “${name}”?`) ? 'discard' : 'cancel'),
  writeAutosave: async () => {},
  clearAutosave: async () => {},
  getRecovery: async () => null,
  restoreRecovery: async () => null,
  discardRecovery: async () => {},
  takeLaunchFile: async () => null,
  onOpenFile: () => () => {},
  onSaveBeforeClose: () => () => {},
  closeWindow: () => window.close(),
  readFont: async () => null,
};

export const platform: PlatformAPI = window.platform ?? webPlatform;
export const isMac = navigator.userAgent.includes('Mac');
export const modKey = isMac ? '⌘' : 'Ctrl';
