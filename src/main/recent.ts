import { app } from 'electron';
import { existsSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RecentEntry } from '../shared/ipc';

const MAX = 8;
const file = () => join(app.getPath('userData'), 'recent.json');
let cache: RecentEntry[] | null = null;
const listeners = new Set<() => void>();

function load(): RecentEntry[] {
  if (cache) return cache;
  try {
    const list = JSON.parse(readFileSync(file(), 'utf8'));
    cache = Array.isArray(list) ? list.filter((e) => e && typeof e.path === 'string') : [];
  } catch {
    cache = [];
  }
  return cache;
}

function store(list: RecentEntry[]) {
  cache = list.slice(0, MAX);
  writeFile(file(), JSON.stringify(cache)).catch(() => {});
  listeners.forEach((fn) => fn());
}

/** Recent projects that still exist on disk, newest first. */
export function getRecent(): RecentEntry[] {
  return load().filter((e) => existsSync(e.path));
}

export function addRecent(entry: Omit<RecentEntry, 'openedAt'>) {
  const prev = load().find((e) => e.path === entry.path);
  const next: RecentEntry = { ...entry, thumb: entry.thumb ?? prev?.thumb, openedAt: Date.now() };
  store([next, ...load().filter((e) => e.path !== entry.path)]);
  if (process.platform !== 'linux') app.addRecentDocument(entry.path);
}

export function removeRecent(path: string) {
  store(load().filter((e) => e.path !== path));
}

export function clearRecent() {
  store([]);
  if (process.platform !== 'linux') app.clearRecentDocuments();
}

export function onRecentChange(fn: () => void) {
  listeners.add(fn);
}
