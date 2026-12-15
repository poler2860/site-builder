// The site theme: colours, fonts, text styles, shape and buttons, chosen by the user.
// It is stored in the project file and becomes CSS variables in the canvas and in every exported page.

export const COLOR_KEYS = ['primary', 'secondary', 'accent', 'text', 'muted', 'background', 'surface', 'border'] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const COLOR_LABELS: Record<ColorKey, { label: string; hint: string }> = {
  primary: { label: 'Primary', hint: 'Main brand colour: buttons, links, highlights' },
  secondary: { label: 'Secondary', hint: 'Second brand colour: gradients, secondary buttons' },
  accent: { label: 'Accent', hint: 'Small touches that should stand out' },
  text: { label: 'Text', hint: 'Headings and body text; also dark bands' },
  muted: { label: 'Muted text', hint: 'Less important text' },
  background: { label: 'Background', hint: 'Page background' },
  surface: { label: 'Surface', hint: 'Cards and alternate sections' },
  border: { label: 'Border', hint: 'Lines and dividers' },
};

export const TEXT_KEYS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body', 'small'] as const;
export type TextKey = (typeof TEXT_KEYS)[number];

export const TEXT_LABELS: Record<TextKey, string> = {
  h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', h5: 'Heading 5', h6: 'Heading 6',
  body: 'Body text', small: 'Small text',
};

export interface TextStyle {
  /** px on desktop and tablet */
  size: number;
  /** px on mobile */
  mobileSize: number;
  weight: number;
  lineHeight: number;
}

export type ButtonStyle = 'filled' | 'outline' | 'soft';
export type ButtonShape = 'theme' | 'pill' | 'square';
export type Shadow = 'none' | 'soft' | 'medium' | 'strong';
export type Spacing = 'compact' | 'normal' | 'airy';

export interface SiteTheme {
  /** Preset the theme started from (for display only). */
  preset: string | null;
  colors: Record<ColorKey, string>;
  fonts: { heading: string; body: string };
  text: Record<TextKey, TextStyle>;
  shape: { radius: number; shadow: Shadow; spacing: Spacing; width: number };
  buttons: { primary: ButtonStyle; secondary: ButtonStyle; shape: ButtonShape };
}

/** Text styles from a base size and a ratio between heading levels. */
export function makeTextScale(opts: { base?: number; ratio?: number; headingWeight?: number; headingLine?: number; bodyLine?: number } = {}): Record<TextKey, TextStyle> {
  const { base = 17, ratio = 1.25, headingWeight = 700, headingLine = 1.15, bodyLine = 1.6 } = opts;
  // Big ratios would make Heading 1 huge; keep the top sizes sensible.
  const CAP: Record<number, number> = { 6: 68, 4: 48 };
  const size = (step: number) => Math.min(CAP[step] ?? Infinity, Math.round(base * Math.pow(ratio, step)));
  const mobile = (px: number, step: number) => Math.max(base, Math.round(px * (step >= 4 ? 0.68 : step >= 2 ? 0.8 : 0.92)));
  const heading = (step: number): TextStyle => ({
    size: size(step),
    mobileSize: mobile(size(step), step),
    weight: step <= 1 ? Math.min(headingWeight, 600) : headingWeight,
    lineHeight: step >= 4 ? headingLine : Math.min(1.4, headingLine + 0.1),
  });
  return {
    h1: heading(6),
    h2: heading(4),
    h3: heading(2),
    h4: heading(1.3),
    h5: heading(1),
    h6: heading(0.5),
    body: { size: base, mobileSize: Math.max(15, base - 1), weight: 400, lineHeight: bodyLine },
    small: { size: Math.round(base * 0.82), mobileSize: Math.round(base * 0.82), weight: 400, lineHeight: 1.5 },
  };
}

export const DEFAULT_THEME: SiteTheme = {
  preset: 'violet',
  colors: {
    primary: '#5b4cf5',
    secondary: '#8e5cf7',
    accent: '#f59e0b',
    text: '#1d1d2b',
    muted: '#5c5c70',
    background: '#ffffff',
    surface: '#f5f5fb',
    border: '#e6e6ef',
  },
  fonts: { heading: 'inter', body: 'inter' },
  text: makeTextScale(),
  shape: { radius: 14, shadow: 'soft', spacing: 'normal', width: 1120 },
  buttons: { primary: 'filled', secondary: 'outline', shape: 'pill' },
};

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;

/** Fill in missing or broken values (older files, hand-edited files). */
export function normalizeTheme(raw: unknown): SiteTheme {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<SiteTheme>;
  const d = DEFAULT_THEME;
  const colors = { ...d.colors };
  for (const k of COLOR_KEYS) if (isHex(t.colors?.[k])) colors[k] = t.colors![k].toLowerCase();
  const text = { ...d.text };
  for (const k of TEXT_KEYS) {
    const s = t.text?.[k];
    const def = d.text[k];
    text[k] = {
      size: num(s?.size, 8, 160, def.size),
      mobileSize: num(s?.mobileSize, 8, 160, def.mobileSize),
      weight: num(s?.weight, 100, 900, def.weight),
      lineHeight: num(s?.lineHeight, 0.8, 3, def.lineHeight),
    };
  }
  return {
    preset: typeof t.preset === 'string' ? t.preset : null,
    colors,
    fonts: {
      heading: typeof t.fonts?.heading === 'string' ? t.fonts.heading : d.fonts.heading,
      body: typeof t.fonts?.body === 'string' ? t.fonts.body : d.fonts.body,
    },
    text,
    shape: {
      radius: num(t.shape?.radius, 0, 48, d.shape.radius),
      shadow: oneOf(t.shape?.shadow, ['none', 'soft', 'medium', 'strong'], d.shape.shadow),
      spacing: oneOf(t.shape?.spacing, ['compact', 'normal', 'airy'], d.shape.spacing),
      width: num(t.shape?.width, 640, 1920, d.shape.width),
    },
    buttons: {
      primary: oneOf(t.buttons?.primary, ['filled', 'outline', 'soft'], d.buttons.primary),
      secondary: oneOf(t.buttons?.secondary, ['filled', 'outline', 'soft'], d.buttons.secondary),
      shape: oneOf(t.buttons?.shape, ['theme', 'pill', 'square'], d.buttons.shape),
    },
  };
}

/** Same look (ignores which preset it came from). */
export const sameLook = (a: SiteTheme, b: SiteTheme) =>
  JSON.stringify({ ...a, preset: null }) === JSON.stringify({ ...b, preset: null });
