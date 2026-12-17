// Theme → CSS. The same CSS is used in the editor canvas and in exported pages.

import { DEVICES } from '../editor/config';
import { visibilityCss } from '../editor/visibility';
import { linkLookCss } from '../editor/linkLook';
import { fontById } from './fonts';
import { TEXT_KEYS, type ButtonStyle, type ColorKey, type SiteTheme } from './model';

// ---- Colour helpers ----------------------------------------------------------

type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB) {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
}

/** Mix two colours; amount 0 = a, 1 = b. */
export function mix(a: string, b: string, amount: number) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * amount) as RGB);
}

export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Readable text colour on top of a background colour. */
export const onColor = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, '#14141c') ? '#ffffff' : '#14141c');

/** Slightly darker (or lighter, for very dark colours) for hover states. */
export const hoverShade = (hex: string) => (luminance(hex) < 0.06 ? mix(hex, '#ffffff', 0.16) : mix(hex, '#000000', 0.14));

// ---- CSS -------------------------------------------------------------------

export const SHADOWS = {
  none: ['none', 'none'],
  soft: ['0 1px 3px rgba(16,16,32,.06), 0 4px 14px rgba(16,16,32,.06)', '0 4px 12px rgba(16,16,32,.08), 0 18px 40px rgba(16,16,32,.10)'],
  medium: ['0 2px 6px rgba(16,16,32,.08), 0 10px 28px rgba(16,16,32,.10)', '0 8px 20px rgba(16,16,32,.12), 0 28px 60px rgba(16,16,32,.16)'],
  strong: ['0 4px 10px rgba(16,16,32,.14), 0 18px 44px rgba(16,16,32,.18)', '0 12px 28px rgba(16,16,32,.18), 0 40px 80px rgba(16,16,32,.24)'],
} as const;

const SPACING = { compact: 48, normal: 80, airy: 120 } as const;

/** Media query used for mobile sizes (same as the Mobile view in the editor). */
export const MOBILE_MEDIA = `(max-width: ${DEVICES.mobile.widthMedia})`;

export function themeVariables(t: SiteTheme): Record<string, string> {
  const c = t.colors;
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(c) as [ColorKey, string][]) vars[`--color-${k}`] = v;
  for (const k of ['primary', 'secondary', 'accent'] as const) {
    vars[`--color-${k}-hover`] = hoverShade(c[k]);
    vars[`--color-on-${k}`] = onColor(c[k]);
    vars[`--color-${k}-soft`] = mix(c[k], c.background, 0.86);
  }
  vars['--font-heading'] = fontById(t.fonts.heading).stack;
  vars['--font-body'] = fontById(t.fonts.body).stack;
  for (const k of TEXT_KEYS) {
    const s = t.text[k];
    vars[`--fs-${k}`] = `${s.size}px`;
    vars[`--fw-${k}`] = String(s.weight);
    vars[`--lh-${k}`] = String(s.lineHeight);
  }
  const r = t.shape.radius;
  vars['--radius-sm'] = `${Math.round(r / 2)}px`;
  vars['--radius'] = `${r}px`;
  vars['--radius-lg'] = `${Math.round(r * 1.5)}px`;
  vars['--shadow'] = SHADOWS[t.shape.shadow][0];
  vars['--shadow-lg'] = SHADOWS[t.shape.shadow][1];
  vars['--section-space'] = `${SPACING[t.shape.spacing]}px`;
  vars['--content-width'] = `${t.shape.width}px`;
  vars['--btn-radius'] = t.buttons.shape === 'pill' ? '999px' : t.buttons.shape === 'square' ? '0px' : `${r}px`;
  return vars;
}

function buttonCss(sel: string, color: 'primary' | 'secondary', style: ButtonStyle) {
  const c = `var(--color-${color})`;
  const on = `var(--color-on-${color})`;
  const hover = `var(--color-${color}-hover)`;
  switch (style) {
    case 'filled':
      return `${sel}{background:${c};color:${on};border-color:${c};}${sel}:hover{background:${hover};border-color:${hover};}`;
    case 'outline':
      return `${sel}{background:transparent;color:${c};border-color:${c};}${sel}:hover{background:${c};color:${on};}`;
    case 'soft':
      return `${sel}{background:var(--color-${color}-soft);color:${c};border-color:transparent;}${sel}:hover{background:${c};color:${on};}`;
  }
}

/** Variables + base styles for the whole site. Font files are added separately. */
export function themeCss(t: SiteTheme) {
  const vars = themeVariables(t);
  const root = Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('');
  const mobile =
    TEXT_KEYS.map((k) => `--fs-${k}:${t.text[k].mobileSize}px;`).join('') +
    `--section-space:${Math.round(SPACING[t.shape.spacing] * 0.6)}px;`;
  const headings = TEXT_KEYS.filter((k) => k.startsWith('h'))
    .map((k) => `${k}{font-size:var(--fs-${k});font-weight:var(--fw-${k});line-height:var(--lh-${k});}`)
    .join('');
  return [
    `:root{${root}}`,
    `@media ${MOBILE_MEDIA}{:root{${mobile}}}`,
    `*,*::before,*::after{box-sizing:border-box;}`,
    `body{margin:0;background:var(--color-background);color:var(--color-text);font-family:var(--font-body);` +
      `font-size:var(--fs-body);font-weight:var(--fw-body);line-height:var(--lh-body);` +
      `-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;}`,
    `h1,h2,h3,h4,h5,h6{font-family:var(--font-heading);margin:0 0 .5em;}`,
    headings,
    `p{margin:0 0 1em;}`,
    `small{font-size:var(--fs-small);line-height:var(--lh-small);}`,
    `a{color:var(--color-primary);}`,
    `img{max-width:100%;height:auto;}`,
    `.btn{display:inline-block;padding:.85em 1.7em;border:2px solid transparent;border-radius:var(--btn-radius);` +
      `font-family:var(--font-body);font-size:var(--fs-body);font-weight:600;line-height:1.2;text-decoration:none;` +
      `cursor:pointer;transition:background-color .15s,color .15s,border-color .15s;}`,
    buttonCss('.btn-primary', 'primary', t.buttons.primary),
    buttonCss('.btn-secondary', 'secondary', t.buttons.secondary),
    `.btn-light{background:#ffffff;color:#14141c;border-color:#ffffff;}.btn-light:hover{background:transparent;color:#ffffff;}`,
    visibilityCss(),
    linkLookCss(),
  ].join('\n');
}

/** Bundled fonts the theme uses (device fonts need no files). */
export const themeFontIds = (t: SiteTheme) => [t.fonts.heading, t.fonts.body];
