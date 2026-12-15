// Autosave and crash recovery.
//
// While a project is open, the editor sends a copy of unsaved work every few seconds.
// It lands in userData/recovery/autosave.site. A clean exit removes it. If the app
// crashes, the next start moves it to recovered.site and offers to restore it.

import { app } from 'electron';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { AutosaveRequest, RecoveryInfo } from '../shared/ipc';
import { encodeSiteFile, readSiteFile, writeFileAtomic, type SiteFileContent } from './siteFile';

const dir = () => join(app.getPath('userData'), 'recovery');
const autosavePath = () => join(dir(), 'autosave.site');
const recoveredPath = () => join(dir(), 'recovered.site');

/** Call once at startup, before the first autosave. */
export function initRecovery() {
  mkdirSync(dir(), { recursive: true });
  if (existsSync(autosavePath())) {
    // Left behind by a crash: keep it for the user.
    renameSync(autosavePath(), recoveredPath());
  }
}

let writing: Promise<void> = Promise.resolve();
let stopped = false;

export function writeAutosave(req: AutosaveRequest) {
  if (stopped) return writing;
  const content: SiteFileContent = { name: req.name, data: req.data, savedAt: Date.now(), meta: { filePath: req.filePath } };
  // Queue writes so an old copy never overwrites a newer one.
  writing = writing.then(() => writeFileAtomic(autosavePath(), encodeSiteFile(content, app.getVersion()))).catch(() => {});
  return writing;
}

export async function clearAutosave() {
  await writing;
  await rm(autosavePath(), { force: true });
}

/** Clean exit: stop autosaving and remove the copy, so the next start offers nothing. */
export async function shutdownRecovery() {
  stopped = true;
  await clearAutosave().catch(() => {});
}

export async function getRecovery(): Promise<(RecoveryInfo & { content: SiteFileContent }) | null> {
  if (!existsSync(recoveredPath())) return null;
  try {
    const content = await readSiteFile(recoveredPath());
    const filePath = typeof content.meta?.filePath === 'string' ? content.meta.filePath : null;
    return { name: content.name, filePath, savedAt: content.savedAt, content };
  } catch {
    await discardRecovery();
    return null;
  }
}

export async function discardRecovery() {
  await rm(recoveredPath(), { force: true });
}

/** The restored copy becomes the current autosave, so it survives another crash. */
export async function adoptRecovery() {
  await writing;
  await rename(recoveredPath(), autosavePath()).catch(() => discardRecovery());
}

/** A new window starts autosaving again (macOS keeps the app open without windows). */
export function resumeRecovery() {
  stopped = false;
}
