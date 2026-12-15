// Small parsers for the CSS values the Design panel reads and writes.

/** Split on a separator, ignoring separators inside brackets and quotes (data URLs contain ; and ,). */
export function splitTop(value: string, separator: ',' | ';' | ' ' | ':'): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let cur = '';
  for (const ch of value) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === separator && depth === 0) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}

export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = (typeof SIDES)[number];

/** One side of a margin/padding shorthand: "10px 6%" → left = "6%". */
export function boxSide(value: string, side: Side) {
  const [top = '0', right = top, bottom = top, left = right] = splitTop(value, ' ');
  return { top, right, bottom, left }[side];
}

/** "12.34px" → 12.3; null for anything that is not a pixel length. */
export function px(value: string | undefined | null): number | null {
  const m = /^(-?[\d.]+)px$/.exec(value ?? '');
  return m ? Math.round(parseFloat(m[1]) * 10) / 10 : null;
}

/** "rgb(1, 2, 3)" → "#010203"; null when fully transparent or not a plain colour. */
export function rgbToHexString(value: string): string | null {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(value);
  if (!m || m[4] === '0') return null;
  return '#' + m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

// ---- Fill --------------------------------------------------------------------

export type Fill =
  | { kind: 'none' }
  | { kind: 'color'; color: string }
  | { kind: 'gradient'; angle: number; from: string; to: string }
  | { kind: 'image'; url: string; overlay: string; overlayAmount: number };

const inside = (value: string, fn: string) =>
  value.startsWith(fn + '(') && value.endsWith(')') ? value.slice(fn.length + 1, -1).trim() : null;

const DIRECTIONS: Record<string, number> = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 };

function parseGradient(value: string): Extract<Fill, { kind: 'gradient' }> | null {
  const body = inside(value, 'linear-gradient');
  if (body === null) return null;
  const parts = splitTop(body, ',');
  let angle = 180;
  if (/^-?[\d.]+deg$/.test(parts[0])) angle = parseFloat(parts.shift()!);
  else if (parts[0] in DIRECTIONS) angle = DIRECTIONS[parts.shift()!];
  if (parts.length < 2) return null;
  const color = (stop: string) => splitTop(stop, ' ')[0];
  return { kind: 'gradient', angle, from: color(parts[0]), to: color(parts[parts.length - 1]) };
}

/** Understand a background value written by this panel or by a library section. */
export function parseFill(value: string | undefined): Fill {
  const v = (value ?? '').trim();
  if (!v || v === 'none' || v === 'transparent') return { kind: 'none' };
  const layers = splitTop(v, ',');
  const last = layers[layers.length - 1];
  const url = /url\(\s*(["']?)([\s\S]*?)\1\s*\)/.exec(last);
  if (url) {
    const tint = layers.length > 1 ? /color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*transparent\)/.exec(layers[0]) : null;
    return { kind: 'image', url: url[2], overlay: tint?.[1] ?? '#000000', overlayAmount: tint ? Number(tint[2]) : 0 };
  }
  return parseGradient(v) ?? { kind: 'color', color: v };
}

/** CSS for a fill. Every key is always written, so it fully replaces what a section's own style sets. */
export function fillStyles(fill: Fill): Record<string, string> {
  const base = { background: '', 'background-color': 'transparent', 'background-image': 'none' };
  switch (fill.kind) {
    case 'none':
      return base;
    case 'color':
      return { ...base, 'background-color': fill.color };
    case 'gradient':
      return { ...base, 'background-image': `linear-gradient(${fill.angle}deg, ${fill.from}, ${fill.to})` };
    case 'image': {
      const tint = `color-mix(in srgb, ${fill.overlay} ${fill.overlayAmount}%, transparent)`;
      const image = `url("${fill.url}")`;
      return { ...base, 'background-image': fill.overlayAmount > 0 ? `linear-gradient(${tint}, ${tint}), ${image}` : image };
    }
  }
}

// ---- Custom CSS ----------------------------------------------------------------

/** "color: red; gap: 4px" → { color: 'red', gap: '4px' }. Unknown or broken lines are reported. */
export function parseDeclarations(text: string): { styles: Record<string, string>; bad: string[] } {
  const styles: Record<string, string> = {};
  const bad: string[] = [];
  for (const line of splitTop(text.replace(/\/\*[\s\S]*?\*\//g, ''), ';')) {
    const at = line.indexOf(':');
    const prop = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    const ok = at > 0 && value && !/[{}<]/.test(value) && (prop.startsWith('--') || CSS.supports(prop, value));
    if (ok) styles[prop] = value;
    else bad.push(line);
  }
  return { styles, bad };
}
