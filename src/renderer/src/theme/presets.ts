// Ready-made themes. Every value stays editable after picking one.

import { DEFAULT_THEME, makeTextScale, normalizeTheme, type SiteTheme } from './model';

export interface ThemePreset {
  id: string;
  name: string;
  theme: SiteTheme;
}

const preset = (id: string, name: string, t: Omit<SiteTheme, 'preset'>): ThemePreset => ({
  id,
  name,
  theme: normalizeTheme({ ...t, preset: id }),
});

export const PRESETS: ThemePreset[] = [
  { id: 'violet', name: 'Violet', theme: DEFAULT_THEME },
  preset('ocean', 'Ocean', {
    colors: { primary: '#0b6bcb', secondary: '#06b6d4', accent: '#f97316', text: '#0f1e33', muted: '#51627a', background: '#ffffff', surface: '#f1f6fc', border: '#dde6f1' },
    fonts: { heading: 'manrope', body: 'manrope' },
    text: makeTextScale({ base: 17, ratio: 1.25, headingWeight: 800 }),
    shape: { radius: 10, shadow: 'soft', spacing: 'normal', width: 1160 },
    buttons: { primary: 'filled', secondary: 'outline', shape: 'theme' },
  }),
  preset('forest', 'Forest', {
    colors: { primary: '#2f6b4f', secondary: '#8aa66b', accent: '#d98e32', text: '#1f2a22', muted: '#5b6b5f', background: '#fbfaf6', surface: '#f0efe6', border: '#e2e0d3' },
    fonts: { heading: 'lora', body: 'source-serif-4' },
    text: makeTextScale({ base: 18, ratio: 1.22, headingWeight: 600, headingLine: 1.2, bodyLine: 1.7 }),
    shape: { radius: 6, shadow: 'none', spacing: 'airy', width: 1080 },
    buttons: { primary: 'filled', secondary: 'outline', shape: 'theme' },
  }),
  preset('sunset', 'Sunset', {
    colors: { primary: '#e8553d', secondary: '#f5a524', accent: '#7c3aed', text: '#2b1a17', muted: '#6e5a55', background: '#fffaf6', surface: '#fff0e6', border: '#f3dfd2' },
    fonts: { heading: 'plus-jakarta-sans', body: 'plus-jakarta-sans' },
    text: makeTextScale({ base: 17, ratio: 1.28, headingWeight: 800 }),
    shape: { radius: 18, shadow: 'medium', spacing: 'normal', width: 1140 },
    buttons: { primary: 'filled', secondary: 'soft', shape: 'pill' },
  }),
  preset('midnight', 'Midnight', {
    colors: { primary: '#7c8cff', secondary: '#c084fc', accent: '#34d399', text: '#e8e9f3', muted: '#a0a3bd', background: '#0e1020', surface: '#181b31', border: '#2a2e4a' },
    fonts: { heading: 'space-grotesk', body: 'inter' },
    text: makeTextScale({ base: 17, ratio: 1.3, headingWeight: 700, headingLine: 1.1 }),
    shape: { radius: 12, shadow: 'none', spacing: 'normal', width: 1160 },
    buttons: { primary: 'filled', secondary: 'outline', shape: 'theme' },
  }),
  preset('paper', 'Paper', {
    colors: { primary: '#1f1f1f', secondary: '#9a7b4f', accent: '#b5452f', text: '#1f1f1f', muted: '#66615a', background: '#f8f5ef', surface: '#efe9df', border: '#ddd5c7' },
    fonts: { heading: 'playfair-display', body: 'lora' },
    text: makeTextScale({ base: 18, ratio: 1.3, headingWeight: 600, headingLine: 1.15, bodyLine: 1.75 }),
    shape: { radius: 2, shadow: 'none', spacing: 'airy', width: 1040 },
    buttons: { primary: 'filled', secondary: 'outline', shape: 'square' },
  }),
  preset('mono', 'Mono', {
    colors: { primary: '#111111', secondary: '#555555', accent: '#ff3b30', text: '#111111', muted: '#666666', background: '#ffffff', surface: '#f3f3f3', border: '#e2e2e2' },
    fonts: { heading: 'inter', body: 'inter' },
    text: makeTextScale({ base: 16, ratio: 1.33, headingWeight: 800, headingLine: 1.05 }),
    shape: { radius: 0, shadow: 'none', spacing: 'normal', width: 1200 },
    buttons: { primary: 'filled', secondary: 'outline', shape: 'square' },
  }),
  preset('candy', 'Candy', {
    colors: { primary: '#e0458f', secondary: '#7c5cff', accent: '#ffb020', text: '#2a1630', muted: '#6f5a74', background: '#fffafd', surface: '#fdeef6', border: '#f4dbe8' },
    fonts: { heading: 'nunito', body: 'nunito' },
    text: makeTextScale({ base: 17, ratio: 1.25, headingWeight: 800 }),
    shape: { radius: 22, shadow: 'soft', spacing: 'normal', width: 1100 },
    buttons: { primary: 'filled', secondary: 'soft', shape: 'pill' },
  }),
  preset('corporate', 'Corporate', {
    colors: { primary: '#1d3d8f', secondary: '#2f80ed', accent: '#16a34a', text: '#16213a', muted: '#55607a', background: '#ffffff', surface: '#f4f6fa', border: '#dfe4ee' },
    fonts: { heading: 'roboto', body: 'open-sans' },
    text: makeTextScale({ base: 16, ratio: 1.22, headingWeight: 700 }),
    shape: { radius: 6, shadow: 'soft', spacing: 'compact', width: 1200 },
    buttons: { primary: 'filled', secondary: 'outline', shape: 'theme' },
  }),
  preset('studio', 'Studio', {
    colors: { primary: '#b4532a', secondary: '#3f5e5a', accent: '#e9b949', text: '#231d1a', muted: '#6d625b', background: '#fbf7f2', surface: '#f2ebe2', border: '#e3d9cc' },
    fonts: { heading: 'fraunces', body: 'dm-sans' },
    text: makeTextScale({ base: 17, ratio: 1.3, headingWeight: 600, headingLine: 1.1 }),
    shape: { radius: 10, shadow: 'medium', spacing: 'airy', width: 1120 },
    buttons: { primary: 'filled', secondary: 'soft', shape: 'theme' },
  }),
];

export const presetById = (id: string | null) => PRESETS.find((p) => p.id === id);
