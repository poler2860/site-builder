// Pages in one .zip file (no Electron here, so tests can use it directly).

import { strToU8, zipSync, type Zippable } from 'fflate';
import type { ExportFile } from '../shared/ipc';

/** The pages in one zip, at its top level, so unpacking gives the site folder as it is. */
export function zipPages(files: ExportFile[]) {
  const entries: Zippable = {};
  for (const f of files) entries[f.name] = strToU8(f.content);
  return zipSync(entries, { level: 9 });
}

/** "SenseLab" → "SenseLab.zip"; characters files cannot have become "-". */
export const zipFileName = (name: unknown) =>
  (String(name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\.zip$/i, '').trim().replace(/^\.+/, '') || 'Website') + '.zip';
