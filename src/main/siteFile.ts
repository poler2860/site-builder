// The .site project file: a zip archive.
//
//   project.json   format info + GrapesJS project data (images replaced by asset references)
//   assets/…       images as binary files (smaller than base64 inside JSON)
//   thumb.png      small preview for the start screen (optional)

import { createHash } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { unzipSync, zipSync, strFromU8, strToU8, type Zippable } from 'fflate';
import type { ProjectData } from '../shared/ipc';

export const FORMAT = 'site-builder-project';
/** 2: links to pages are stored as "page:ID". Version 1 files open as they are. */
export const FORMAT_VERSION = 2;

export interface SiteFileContent {
  name: string;
  data: ProjectData;
  savedAt: number;
  /** Extra fields (the recovery copy stores the original file path). */
  meta?: Record<string, unknown>;
  thumb?: Uint8Array;
}

interface ProjectJson {
  format: string;
  version: number;
  name: string;
  savedAt: number;
  app: string;
  meta?: Record<string, unknown>;
  project: ProjectData;
}

export class SiteFileError extends Error {}

const ASSET_PREFIX = 'site-asset:';
const DATA_URL = /data:image\/(png|jpeg|jpg|webp|gif|avif|svg\+xml);base64,([A-Za-z0-9+/]+={0,2})/g;
const ASSET_REF = /site-asset:(assets\/[a-z0-9]+\.(?:png|jpg|webp|gif|avif|svg))/g;
const EXT: Record<string, string> = { png: 'png', jpeg: 'jpg', jpg: 'jpg', webp: 'webp', gif: 'gif', avif: 'avif', 'svg+xml': 'svg' };
const MIME: Record<string, string> = { png: 'png', jpg: 'jpeg', webp: 'webp', gif: 'gif', avif: 'avif', svg: 'svg+xml' };

export function encodeSiteFile(content: SiteFileContent, appVersion: string): Uint8Array {
  const files: Zippable = {};
  // Move base64 images out of the JSON into binary files (deduplicated by content hash).
  const json = JSON.stringify(content.data).replace(DATA_URL, (_m, type: string, b64: string) => {
    const bytes = Buffer.from(b64, 'base64');
    const path = `assets/${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.${EXT[type]}`;
    files[path] = [new Uint8Array(bytes), { level: 0 }];
    return ASSET_PREFIX + path;
  });
  const project: ProjectJson = {
    format: FORMAT,
    version: FORMAT_VERSION,
    name: content.name,
    savedAt: content.savedAt,
    app: appVersion,
    ...(content.meta ? { meta: content.meta } : {}),
    project: {} as ProjectData,
  };
  // Splice the already-serialized project in, so it is not stringified twice.
  const head = JSON.stringify(project);
  files['project.json'] = [strToU8(head.slice(0, head.lastIndexOf('{}')) + json + '}'), { level: 6 }];
  if (content.thumb) files['thumb.png'] = [content.thumb, { level: 0 }];
  return zipSync(files);
}

export function decodeSiteFile(bytes: Uint8Array): SiteFileContent {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new SiteFileError('This file is not a Site Builder project, or it is damaged.');
  }
  const raw = files['project.json'];
  if (!raw) throw new SiteFileError('This file is not a Site Builder project, or it is damaged.');
  const text = strFromU8(raw).replace(ASSET_REF, (m, path: string) => {
    const file = files[path];
    if (!file) return m;
    const ext = path.slice(path.lastIndexOf('.') + 1);
    return `data:image/${MIME[ext]};base64,${Buffer.from(file).toString('base64')}`;
  });
  let json: ProjectJson;
  try {
    json = JSON.parse(text);
  } catch {
    throw new SiteFileError('This project file is damaged and cannot be opened.');
  }
  if (json.format !== FORMAT || typeof json.project !== 'object' || !json.project) {
    throw new SiteFileError('This file is not a Site Builder project.');
  }
  if (json.version > FORMAT_VERSION) {
    throw new SiteFileError('This project was made with a newer version of Site Builder. Please update the app.');
  }
  return {
    name: String(json.name || 'Untitled site'),
    data: json.project,
    savedAt: Number(json.savedAt) || 0,
    meta: json.meta,
    thumb: files['thumb.png'],
  };
}

export async function readSiteFile(path: string) {
  let bytes: Buffer;
  try {
    bytes = await readFile(path);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    throw new SiteFileError(
      code === 'ENOENT' ? 'The file was moved or deleted.' : code === 'EACCES' ? 'No permission to open this file.' : 'The file could not be read.'
    );
  }
  return decodeSiteFile(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}

/** Write next to the target first, then replace it, so a crash never leaves a half-written project. */
export async function writeFileAtomic(path: string, bytes: Uint8Array) {
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    await writeFile(tmp, bytes);
    await rename(tmp, path);
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    const code = (e as NodeJS.ErrnoException).code;
    throw new SiteFileError(
      code === 'EACCES' || code === 'EPERM' ? 'No permission to save in this folder.' : code === 'ENOSPC' ? 'The disk is full.' : 'The project could not be saved.'
    );
  }
}
