import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type MenuCommand, type PlatformAPI } from '../shared/ipc';

function subscribe<T extends unknown[]>(channel: string, handler: (...args: T) => void) {
  const listener = (_e: IpcRendererEvent, ...args: unknown[]) => handler(...(args as T));
  ipcRenderer.on(channel, listener);
  return () => void ipcRenderer.removeListener(channel, listener);
}

const platform: PlatformAPI = {
  getAppInfo: () => ipcRenderer.invoke(IPC.getAppInfo),
  setWindowTitle: (projectName, dirty) => ipcRenderer.send(IPC.setWindowTitle, projectName, dirty),
  openExternal: (url) => ipcRenderer.invoke(IPC.openExternal, url),
  exportFiles: (files) => ipcRenderer.invoke(IPC.exportFiles, files),
  exportZip: (files, zipName) => ipcRenderer.invoke(IPC.exportZip, files, zipName),
  onMenuCommand: (handler) => subscribe<[MenuCommand]>(IPC.menuCommand, handler),

  openProject: () => ipcRenderer.invoke(IPC.openProject),
  openProjectPath: (path) => ipcRenderer.invoke(IPC.openProjectPath, path),
  saveProject: (req) => ipcRenderer.invoke(IPC.saveProject, req),
  getRecent: () => ipcRenderer.invoke(IPC.getRecent),
  removeRecent: (path) => ipcRenderer.invoke(IPC.removeRecent, path),
  confirmUnsaved: (projectName) => ipcRenderer.invoke(IPC.confirmUnsaved, projectName),

  writeAutosave: (req) => ipcRenderer.invoke(IPC.writeAutosave, req),
  clearAutosave: () => ipcRenderer.invoke(IPC.clearAutosave),
  getRecovery: () => ipcRenderer.invoke(IPC.getRecovery),
  restoreRecovery: () => ipcRenderer.invoke(IPC.restoreRecovery),
  discardRecovery: () => ipcRenderer.invoke(IPC.discardRecovery),

  takeLaunchFile: () => ipcRenderer.invoke(IPC.takeLaunchFile),
  onOpenFile: (handler) => subscribe<[string]>(IPC.openFile, handler),
  onSaveBeforeClose: (handler) => subscribe<[]>(IPC.saveBeforeClose, handler),
  closeWindow: () => ipcRenderer.send(IPC.closeWindow),
  readFont: (file) => ipcRenderer.invoke(IPC.readFont, file),
};

contextBridge.exposeInMainWorld('platform', platform);
