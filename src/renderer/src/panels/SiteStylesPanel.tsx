import { useEffect, useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronDown, ChevronRight, Minus, Plus, Search } from 'lucide-react';
import { ColorField, NumberInput, Row, Segmented, Slider } from '../ui/controls';
import { mix, onColor } from '../theme/css';
import { FONT_GROUPS, FONTS, fontById, fontScripts, loadFontsInto } from '../theme/fonts';
import {
  COLOR_KEYS, COLOR_LABELS, TEXT_KEYS, TEXT_LABELS, sameLook,
  type ButtonShape, type ButtonStyle, type ColorKey, type Shadow, type SiteTheme, type Spacing, type TextKey, type TextStyle,
} from '../theme/model';
import { PRESETS, type ThemePreset } from '../theme/presets';
import { updateTheme, useTheme } from '../theme/state';

const latinOnly = (s: { name: string }) => s.name === 'latin';

export function SiteStylesPanel() {
  const theme = useTheme((s) => s.theme);
  // Font previews in the panel itself (Latin only, small).
  useEffect(() => {
    void loadFontsInto(document, [...PRESETS.flatMap((p) => [p.theme.fonts.heading, p.theme.fonts.body]), theme.fonts.heading, theme.fonts.body], latinOnly);
  }, [theme.fonts.heading, theme.fonts.body]);

  return (
    <div className="site-styles">
      <Presets theme={theme} />
      <Colors theme={theme} />
      <Fonts theme={theme} />
      <TextStyles theme={theme} />
      <Shape theme={theme} />
      <Buttons theme={theme} />
    </div>
  );
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="panel-section">
      <h3 className="panel-heading">{title}{action}</h3>
      {children}
    </section>
  );
}

// ---- Presets -----------------------------------------------------------------

function Presets({ theme }: { theme: SiteTheme }) {
  const apply = (p: ThemePreset) => updateTheme(p.theme, true);
  return (
    <Section title="Themes">
      <div className="preset-grid">
        {PRESETS.map((p) => {
          const t = p.theme;
          const active = sameLook(theme, t);
          return (
            <button
              key={p.id}
              className="preset-card"
              aria-pressed={active}
              aria-label={`${p.name} theme`}
              onClick={() => apply(p)}
              style={{ background: t.colors.background, color: t.colors.text, borderColor: active ? undefined : t.colors.border }}
            >
              <span className="preset-sample" style={{ fontFamily: fontById(t.fonts.heading).stack }}>Aa</span>
              <span className="preset-dots">
                {(['primary', 'secondary', 'accent'] as const).map((k) => <i key={k} style={{ background: t.colors[k] }} />)}
              </span>
              <span className="preset-name" style={{ fontFamily: fontById(t.fonts.body).stack }}>{p.name}</span>
              {active && <Check className="preset-check" size={13} />}
            </button>
          );
        })}
      </div>
      <p className="panel-note">Pick a starting point, then adjust anything below.</p>
    </Section>
  );
}

// ---- Colours -----------------------------------------------------------------

function Colors({ theme }: { theme: SiteTheme }) {
  const set = (k: ColorKey, v: string) =>
    updateTheme((t) => ({ ...t, colors: { ...t.colors, [k]: v.toLowerCase() } }));
  const swatches = COLOR_KEYS.map((k) => ({ name: COLOR_LABELS[k].label, value: theme.colors[k] }));
  return (
    <Section title="Colours">
      <div className="color-list">
        {COLOR_KEYS.map((k) => (
          <ColorField
            key={k}
            label={COLOR_LABELS[k].label}
            hint={COLOR_LABELS[k].hint}
            value={theme.colors[k]}
            swatches={swatches.filter((s) => s.name !== COLOR_LABELS[k].label)}
            onChange={(v) => set(k, v)}
          />
        ))}
      </div>
    </Section>
  );
}

// ---- Fonts -------------------------------------------------------------------

function Fonts({ theme }: { theme: SiteTheme }) {
  const set = (which: 'heading' | 'body', id: string) =>
    updateTheme((t) => ({ ...t, fonts: { ...t.fonts, [which]: id } }), true);
  return (
    <Section title="Fonts">
      <Row label="Headings"><FontPicker value={theme.fonts.heading} onChange={(id) => set('heading', id)} label="Heading font" /></Row>
      <Row label="Body text"><FontPicker value={theme.fonts.body} onChange={(id) => set('body', id)} label="Body font" /></Row>
    </Section>
  );
}

function FontPicker({ value, onChange, label }: { value: string; onChange(id: string): void; label: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = fontById(value);
  useEffect(() => {
    if (open) void loadFontsInto(document, FONTS.map((f) => f.id), latinOnly);
  }, [open]);
  const q = query.trim().toLowerCase();
  const list = FONTS.filter((f) => !q || f.name.toLowerCase().includes(q));
  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(''); }}>
      <Popover.Trigger asChild>
        <button className="select-btn" aria-label={label}>
          <span style={{ fontFamily: current.stack }}>{current.name}</span>
          <ChevronDown size={14} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover font-popover" side="left" align="start" sideOffset={10} collisionPadding={12}>
          <label className="search" style={{ margin: '0 0 6px' }}>
            <Search size={14} />
            <input autoFocus placeholder="Search fonts" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="font-list" role="listbox" aria-label={label}>
            {FONT_GROUPS.map((g) => {
              const items = list.filter((f) => f.category === g.category);
              if (!items.length) return null;
              return (
                <div key={g.category}>
                  <div className="menu-label">{g.label}</div>
                  {items.map((f) => {
                    const scripts = fontScripts(f);
                    return (
                      <button
                        key={f.id}
                        role="option"
                        aria-selected={f.id === value}
                        className="font-option"
                        onClick={() => { onChange(f.id); setOpen(false); }}
                      >
                        <span className="font-sample" style={{ fontFamily: f.stack }}>{f.name}</span>
                        {scripts.length > 0 && <span className="font-tag" title={`Also covers ${scripts.join(' and ')} letters`}>{scripts.join(' · ')}</span>}
                        {f.id === value && <Check size={14} className="font-check" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {!list.length && <div className="empty">No font matches “{query}”.</div>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// ---- Text styles ---------------------------------------------------------------

function TextStyles({ theme }: { theme: SiteTheme }) {
  const [open, setOpen] = useState<TextKey | null>(null);
  const setStyle = (k: TextKey, patch: Partial<TextStyle>) =>
    updateTheme((t) => ({ ...t, text: { ...t.text, [k]: { ...t.text[k], ...patch } } }));
  const scaleAll = (factor: number) =>
    updateTheme(
      (t) => ({
        ...t,
        text: Object.fromEntries(
          TEXT_KEYS.map((k) => [k, { ...t.text[k], size: Math.round(t.text[k].size * factor), mobileSize: Math.round(t.text[k].mobileSize * factor) }])
        ) as SiteTheme['text'],
      }),
      true
    );
  const heading = fontById(theme.fonts.heading);
  const body = fontById(theme.fonts.body);
  const weights = (k: TextKey) => {
    const [min, max] = (k.startsWith('h') ? heading : body).weights;
    return [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((w) => w >= min && w <= max);
  };

  return (
    <Section
      title="Text styles"
      action={
        <span className="heading-actions">
          <button className="icon-btn sm" title="All text smaller" aria-label="All text smaller" onClick={() => scaleAll(0.92)}><Minus size={13} /></button>
          <button className="icon-btn sm" title="All text larger" aria-label="All text larger" onClick={() => scaleAll(1.08)}><Plus size={13} /></button>
        </span>
      }
    >
      <div className="text-styles">
        {TEXT_KEYS.map((k) => {
          const s = theme.text[k];
          const isOpen = open === k;
          const font = k.startsWith('h') ? heading : body;
          return (
            <div key={k} className={'text-style' + (isOpen ? ' open' : '')}>
              <button className="text-style-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : k)}>
                {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span className="text-style-name" style={{ fontFamily: font.stack, fontWeight: s.weight }}>{TEXT_LABELS[k]}</span>
                <span className="text-style-size">{s.size}<span> / {s.mobileSize}</span></span>
              </button>
              {isOpen && (
                <div className="text-style-body">
                  <label>Size<NumberInput label={`${TEXT_LABELS[k]} size`} value={s.size} min={8} max={160} unit="px" onChange={(v) => setStyle(k, { size: v })} /></label>
                  <label>On mobile<NumberInput label={`${TEXT_LABELS[k]} size on mobile`} value={s.mobileSize} min={8} max={160} unit="px" onChange={(v) => setStyle(k, { mobileSize: v })} /></label>
                  <label>Weight
                    <select className="select" aria-label={`${TEXT_LABELS[k]} weight`} value={s.weight} onChange={(e) => setStyle(k, { weight: Number(e.target.value) })}>
                      {[...new Set([...weights(k), s.weight])].sort((x, y) => x - y).map((w) => <option key={w} value={w}>{WEIGHT_NAMES[w] ?? w}</option>)}
                    </select>
                  </label>
                  <label>Line height<NumberInput label={`${TEXT_LABELS[k]} line height`} value={s.lineHeight} min={0.8} max={3} step={0.05} onChange={(v) => setStyle(k, { lineHeight: v })} /></label>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="panel-note">Sizes: desktop / mobile, in pixels.</p>
    </Section>
  );
}

const WEIGHT_NAMES: Record<number, string> = {
  100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black',
};

// ---- Shape ---------------------------------------------------------------------

function Shape({ theme }: { theme: SiteTheme }) {
  const set = (patch: Partial<SiteTheme['shape']>, immediate = false) =>
    updateTheme((t) => ({ ...t, shape: { ...t.shape, ...patch } }), immediate);
  const s = theme.shape;
  return (
    <Section title="Shape and spacing">
      <Row label="Corners">
        <div className="slider-row">
          <Slider label="Corner radius" value={s.radius} min={0} max={32} onChange={(v) => set({ radius: v })} />
          <NumberInput label="Corner radius" value={s.radius} min={0} max={48} unit="px" width={58} onChange={(v) => set({ radius: v })} />
        </div>
      </Row>
      <Row label="Shadows" stacked>
        <Segmented<Shadow> label="Shadows" value={s.shadow} onChange={(v) => set({ shadow: v }, true)}
          options={[{ value: 'none', label: 'None' }, { value: 'soft', label: 'Soft' }, { value: 'medium', label: 'Medium' }, { value: 'strong', label: 'Strong' }]} />
      </Row>
      <Row label="Section spacing" hint="Space above and below each section" stacked>
        <Segmented<Spacing> label="Section spacing" value={s.spacing} onChange={(v) => set({ spacing: v }, true)}
          options={[{ value: 'compact', label: 'Compact' }, { value: 'normal', label: 'Normal' }, { value: 'airy', label: 'Airy' }]} />
      </Row>
      <Row label="Content width" hint="Widest a row of content gets on big screens">
        <NumberInput label="Content width" value={s.width} min={640} max={1920} step={10} unit="px" width={80} onChange={(v) => set({ width: v })} />
      </Row>
    </Section>
  );
}

// ---- Buttons -------------------------------------------------------------------

function Buttons({ theme }: { theme: SiteTheme }) {
  const set = (patch: Partial<SiteTheme['buttons']>) => updateTheme((t) => ({ ...t, buttons: { ...t.buttons, ...patch } }), true);
  const b = theme.buttons;
  const styles = useMemo(
    () => [
      { value: 'filled' as ButtonStyle, label: 'Filled' },
      { value: 'outline' as ButtonStyle, label: 'Outline' },
      { value: 'soft' as ButtonStyle, label: 'Soft' },
    ],
    []
  );
  return (
    <Section title="Buttons">
      <ButtonPreview theme={theme} />
      <Row label="Main button" stacked><Segmented label="Main button style" value={b.primary} onChange={(v) => set({ primary: v })} options={styles} /></Row>
      <Row label="Second button" stacked><Segmented label="Second button style" value={b.secondary} onChange={(v) => set({ secondary: v })} options={styles} /></Row>
      <Row label="Shape" stacked>
        <Segmented<ButtonShape> label="Button shape" value={b.shape} onChange={(v) => set({ shape: v })}
          options={[{ value: 'theme', label: 'Corners', title: 'Same corners as the rest of the site' }, { value: 'pill', label: 'Pill' }, { value: 'square', label: 'Square' }]} />
      </Row>
    </Section>
  );
}

function ButtonPreview({ theme }: { theme: SiteTheme }) {
  const radius = theme.buttons.shape === 'pill' ? 999 : theme.buttons.shape === 'square' ? 0 : theme.shape.radius;
  const style = (color: 'primary' | 'secondary', kind: ButtonStyle): React.CSSProperties => {
    const c = theme.colors[color];
    const base = { borderRadius: radius, fontFamily: fontById(theme.fonts.body).stack, borderColor: c };
    if (kind === 'filled') return { ...base, background: c, color: onColor(c) };
    if (kind === 'outline') return { ...base, background: 'transparent', color: c };
    return { ...base, background: mix(c, theme.colors.background, 0.86), color: c, borderColor: 'transparent' };
  };
  return (
    <div className="button-preview" style={{ background: theme.colors.background }}>
      <span style={style('primary', theme.buttons.primary)}>Main</span>
      <span style={style('secondary', theme.buttons.secondary)}>Second</span>
    </div>
  );
}
