// Fonts: bundled web fonts (shipped as woff2 files, work offline) and device fonts.

import { platform } from '../platform';
import { BUNDLED_FONTS } from './fontCatalog';

export type FontCategory = 'sans' | 'serif' | 'handwriting' | 'system';

export interface FontSubset {
  name: string;
  file: string;
  /** CSS unicode-range of this file. */
  range: string;
}

export interface BundledFont {
  id: string;
  name: string;
  category: Exclude<FontCategory, 'system'>;
  fallback: string;
  weights: [number, number];
  subsets: FontSubset[];
}

export interface FontInfo {
  id: string;
  name: string;
  category: FontCategory;
  /** Full CSS font-family value. */
  stack: string;
  weights: [number, number];
  subsets: FontSubset[];
}

const SYSTEM_FONTS: FontInfo[] = [
  { id: 'system-sans', name: 'Device sans serif', category: 'system', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif", weights: [300, 800], subsets: [] },
  { id: 'system-serif', name: 'Georgia', category: 'system', stack: "Georgia, 'Times New Roman', serif", weights: [400, 700], subsets: [] },
  { id: 'system-arial', name: 'Arial / Helvetica', category: 'system', stack: "Arial, 'Helvetica Neue', Helvetica, sans-serif", weights: [400, 700], subsets: [] },
];

export const FONTS: FontInfo[] = [
  ...BUNDLED_FONTS.map((f) => ({ ...f, stack: `'${f.name}', ${f.fallback}` })),
  ...SYSTEM_FONTS,
];

export const FONT_GROUPS: { category: FontCategory; label: string }[] = [
  { category: 'sans', label: 'Sans serif' },
  { category: 'serif', label: 'Serif' },
  { category: 'handwriting', label: 'Handwriting' },
  { category: 'system', label: 'Device fonts (not embedded)' },
];

export const fontById = (id: string): FontInfo => FONTS.find((f) => f.id === id) ?? FONTS[0];

export const SCRIPT_NAMES: Record<string, string> = { greek: 'Greek', cyrillic: 'Cyrillic' };

/** Extra scripts a font covers beyond Latin, for the picker. */
export const fontScripts = (f: FontInfo) => f.subsets.map((s) => SCRIPT_NAMES[s.name]).filter(Boolean);

// ---- Loading font files ---------------------------------------------------

const fileCache = new Map<string, Promise<Uint8Array | null>>();

export function loadFontFile(file: string): Promise<Uint8Array | null> {
  let p = fileCache.get(file);
  if (!p) {
    p = platform.readFont(file).catch(() => null);
    fileCache.set(file, p);
  }
  return p;
}

const added = new WeakMap<Document, Set<string>>();

/** Make bundled fonts available in a document (the editor UI or a canvas frame). */
export async function loadFontsInto(doc: Document, fontIds: string[], subsetFilter?: (s: FontSubset) => boolean) {
  const win = doc.defaultView as (Window & typeof globalThis) | null;
  if (!win) return;
  let done = added.get(doc);
  if (!done) added.set(doc, (done = new Set()));
  const jobs: Promise<void>[] = [];
  for (const id of new Set(fontIds)) {
    const font = fontById(id);
    for (const s of font.subsets) {
      if (done.has(s.file) || (subsetFilter && !subsetFilter(s))) continue;
      done.add(s.file);
      jobs.push(
        loadFontFile(s.file).then((bytes) => {
          if (!bytes) return;
          const face = new win.FontFace(font.name, bytes.slice().buffer, {
            weight: `${font.weights[0]} ${font.weights[1]}`,
            unicodeRange: s.range,
            display: 'swap',
          });
          doc.fonts.add(face);
          return face.load().then(() => undefined, () => undefined);
        })
      );
    }
  }
  await Promise.all(jobs);
}

// ---- Embedding in exported pages ------------------------------------------

function parseRanges(range: string): [number, number][] {
  return range.split(',').map((part) => {
    const [a, b] = part.trim().replace(/^U\+/i, '').split('-');
    const start = parseInt(a.replace(/\?/g, '0'), 16);
    const end = b ? parseInt(b, 16) : parseInt(a.replace(/\?/g, 'F'), 16);
    return [start, end];
  });
}

/** Does the text use any character of this font file? */
export function subsetUsed(subset: FontSubset, codePoints: Set<number>) {
  const ranges = parseRanges(subset.range);
  for (const cp of codePoints) if (ranges.some(([a, b]) => cp >= a && cp <= b)) return true;
  return false;
}

function toBase64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** @font-face rules with the font files inlined, only for the scripts the page text uses. */
export async function embeddedFontCss(fontIds: string[], text: string) {
  const codePoints = new Set<number>();
  for (const ch of text) codePoints.add(ch.codePointAt(0)!);
  const rules: string[] = [];
  for (const id of new Set(fontIds)) {
    const font = fontById(id);
    for (const s of font.subsets) {
      if (!subsetUsed(s, codePoints)) continue;
      const bytes = await loadFontFile(s.file);
      if (!bytes) continue;
      rules.push(
        `@font-face{font-family:'${font.name}';font-style:normal;font-display:swap;` +
          `font-weight:${font.weights[0]} ${font.weights[1]};` +
          `src:url(data:font/woff2;base64,${toBase64(bytes)}) format('woff2');unicode-range:${s.range};}`
      );
    }
  }
  return rules.join('\n');
}
