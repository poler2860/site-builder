// Text, Fill, Border and corners, Shadow and opacity, Effects.

import { hasPlainLinks, holdsLinks, plainFrom, setPlainLinks } from '../../editor/linkLook';
import { elementOf } from '../../canvas/frames';
import { useRef } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ImagePlus } from 'lucide-react';
import { fillStyles, parseFill, px, type Fill } from '../../editor/cssValues';
import { importImage } from '../../editor/images';
import type { StyleSnapshot } from '../../editor/styles';
import { ANIM_ATTR, ENTRANCES, HOVER_ATTR, HOVERS } from '../../library/effects';
import { useApp } from '../../store/app';
import { SHADOWS } from '../../theme/css';
import { FONTS, fontById } from '../../theme/fonts';
import { TEXT_KEYS, TEXT_LABELS, type TextKey } from '../../theme/model';
import { useTheme } from '../../theme/state';
import { FontPicker, WEIGHT_NAMES, fontWeights } from '../../ui/FontPicker';
import { NumberInput, Row, Segmented, Slider } from '../../ui/controls';
import { Section, StyleRow, useDesign } from './context';
import { SmartColor } from './SmartColor';

// ---- Text -------------------------------------------------------------------------

type Align = 'left' | 'center' | 'right' | 'justify';

const isHeadingTag = (tag: string) => /^h[1-6]$/.test(tag);

/** Text style in use: chosen here, or the normal one for this kind of text. */
function textStyleKey(snap: StyleSnapshot, tag: string): TextKey | '' {
  const size = snap.declared('font-size');
  if (size) return TEXT_KEYS.find((k) => size === `var(--fs-${k})`) ?? '';
  return isHeadingTag(tag) ? (tag as TextKey) : tag === 'small' ? 'small' : 'body';
}

function fontChoice(snap: StyleSnapshot, tag: string) {
  const written = snap.declared('font-family');
  if (!written) return isHeadingTag(tag) ? 'site-heading' : 'site-body';
  if (written === 'var(--font-heading)') return 'site-heading';
  if (written === 'var(--font-body)') return 'site-body';
  const first = written.split(',')[0].replace(/['"]/g, '').trim();
  return FONTS.find((f) => f.name === first || f.stack.split(',')[0].replace(/['"]/g, '') === first)?.id ?? 'site-body';
}

export function Text({ container }: { container: boolean }) {
  const { snap, set, comp } = useDesign();
  const theme = useTheme((s) => s.theme);
  const c = snap.computed;
  const tag = String(comp.get('tagName') || '').toLowerCase();
  const styleKey = textStyleKey(snap, tag);
  const font = fontChoice(snap, tag);
  const fontInfo = fontById(font === 'site-heading' ? theme.fonts.heading : font === 'site-body' ? theme.fonts.body : font);
  const weight = Number(c?.fontWeight) || 400;
  const size = px(c?.fontSize) ?? 16;
  const line = px(c?.lineHeight);
  const align = ({ start: 'left', end: 'right', '-webkit-center': 'center' }[c?.textAlign ?? 'start'] ?? c?.textAlign) as Align;
  const site = [
    { id: 'site-heading', name: 'Heading font', stack: fontById(theme.fonts.heading).stack },
    { id: 'site-body', name: 'Body font', stack: fontById(theme.fonts.body).stack },
  ];
  return (
    <Section title="Text">
      {!container && (
        <>
          <StyleRow label="Style" hint="Text styles come from Site styles" props={['font-size', 'font-weight', 'line-height', 'font-family']}>
            <select className="select wide" aria-label="Text style" value={styleKey}
              onChange={(e) => {
                const k = e.target.value as TextKey;
                set({
                  'font-family': `var(--font-${k.startsWith('h') ? 'heading' : 'body'})`,
                  'font-size': `var(--fs-${k})`, 'font-weight': `var(--fw-${k})`, 'line-height': `var(--lh-${k})`,
                }, true);
              }}>
              {!styleKey && <option value="" disabled>Custom</option>}
              {TEXT_KEYS.map((k) => <option key={k} value={k}>{TEXT_LABELS[k]}</option>)}
            </select>
          </StyleRow>
          <StyleRow label="Font" props={['font-family']}>
            <FontPicker label="Font" value={font} extra={site}
              onChange={(id) => set({ 'font-family': id === 'site-heading' ? 'var(--font-heading)' : id === 'site-body' ? 'var(--font-body)' : fontById(id).stack }, true)} />
          </StyleRow>
          <StyleRow label="Weight" props={['font-weight']}>
            <select className="select wide" aria-label="Weight" value={weight} onChange={(e) => set({ 'font-weight': e.target.value }, true)}>
              {[...new Set([...fontWeights(fontInfo), weight])].sort((a, b) => a - b).map((w) => <option key={w} value={w}>{WEIGHT_NAMES[w] ?? w}</option>)}
            </select>
          </StyleRow>
          <div className="pair-grid">
            <StyleRow label="Size" props={['font-size']} stacked>
              <NumberInput label="Text size" value={size} min={6} max={300} unit="px" width={100} onChange={(v) => set({ 'font-size': `${v}px` })} />
            </StyleRow>
            <StyleRow label="Line height" props={['line-height']} stacked>
              <NumberInput label="Line height" value={line ? Math.round((line / size) * 100) / 100 : 1.2} min={0.6} max={4} step={0.05} width={100} onChange={(v) => set({ 'line-height': String(v) })} />
            </StyleRow>
          </div>
        </>
      )}
      <StyleRow label="Colour" props={['color']}>
        <SmartColor label="Text colour" value={snap.declared('color')} shown={c?.color} onChange={(v, now) => set({ color: v }, now)}
          onClear={snap.own.color ? () => set({ color: '' }, true) : undefined} />
      </StyleRow>
      <StyleRow label="Align text" props={['text-align']}>
        <Segmented<Align> label="Align text" value={align} onChange={(v) => set({ 'text-align': v }, true)}
          options={[
            { value: 'left', label: <AlignLeft size={14} />, title: 'Left' }, { value: 'center', label: <AlignCenter size={14} />, title: 'Centre' },
            { value: 'right', label: <AlignRight size={14} />, title: 'Right' }, { value: 'justify', label: <AlignJustify size={14} />, title: 'Both edges' },
          ]} />
      </StyleRow>
      <LinksLook />
    </Section>
  );
}

/** Links underlined in the link colour (the usual), or plain: like the words around them, as in a menu. */
function LinksLook() {
  const { editor, comp } = useDesign();
  if (!holdsLinks(comp)) return null;
  const own = hasPlainLinks(comp);
  const from = own ? undefined : plainFrom(comp);
  if (from) return <Row label="Links"><span className="ctl-note">Plain, as set on the box around it</span></Row>;
  return (
    <Row label="Links" hint="Plain links have the text colour and no line, and the main colour when pointed at">
      <Segmented<'line' | 'plain'> label="Links" value={own ? 'plain' : 'line'} onChange={(v) => setPlainLinks(editor, comp, v === 'plain')}
        options={[{ value: 'line', label: 'Underlined' }, { value: 'plain', label: 'Plain' }]} />
    </Row>
  );
}

// ---- Fill ---------------------------------------------------------------------------

const FILL_PROPS = ['background', 'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat'];

function currentFill(snap: StyleSnapshot): Fill {
  const image = parseFill(snap.declared('background-image', 'background'));
  if (image.kind === 'image' || image.kind === 'gradient') return image;
  const written = snap.declared('background-color', 'background');
  // Nothing written, but painted all the same (a button's style): a colour, shown as it is, that None can take away.
  if (written === undefined && !transparent(snap.computed?.backgroundColor)) return { kind: 'color', color: '' };
  return parseFill(written);
}

const transparent = (c: string | undefined) => !c || c === 'transparent' || /^rgba\([^)]*,\s*0\)$/.test(c);

export function FillSection() {
  const { snap, set, comp } = useDesign();
  const file = useRef<HTMLInputElement>(null);
  const fill = currentFill(snap);
  const write = (f: Fill, immediate = false) => set(fillStyles(f), immediate);
  const pick = (kind: Fill['kind']) => {
    if (kind === fill.kind) return;
    if (kind === 'none') write({ kind }, true);
    if (kind === 'color') write({ kind, color: fill.kind === 'gradient' ? fill.from : 'var(--color-surface)' }, true);
    if (kind === 'gradient') write({ kind, angle: 135, from: fill.kind === 'color' ? fill.color : 'var(--color-primary)', to: 'var(--color-secondary)' }, true);
    if (kind === 'image') file.current?.click();
  };
  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      const url = await importImage(f);
      const keep = fill.kind === 'image' ? fill : { overlay: '#000000', overlayAmount: 0 };
      set({
        ...fillStyles({ kind: 'image', url, overlay: keep.overlay, overlayAmount: keep.overlayAmount }),
        ...(fill.kind === 'image' ? {} : { 'background-size': 'cover', 'background-position': 'center', 'background-repeat': 'no-repeat' }),
      }, true);
    } catch {
      useApp.getState().showToast('This picture could not be opened. Try a JPG, PNG or WebP file.');
    }
  };
  return (
    <Section title="Fill">
      <StyleRow label="Background" props={FILL_PROPS} stacked>
        <Segmented<Fill['kind']> label="Background" value={fill.kind} onChange={pick}
          options={[{ value: 'none', label: 'None' }, { value: 'color', label: 'Colour' }, { value: 'gradient', label: 'Gradient' }, { value: 'image', label: 'Image' }]} />
      </StyleRow>
      <input ref={file} key={comp.getId()} type="file" accept="image/*" hidden aria-label="Background image file"
        onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
      {fill.kind === 'color' && (
        <div className="ctl-row"><span className="ctl-label">Colour</span>
          <SmartColor label="Background colour" value={fill.color || undefined} shown={snap.computed?.backgroundColor} onChange={(color, now) => write({ kind: 'color', color }, now)} />
        </div>
      )}
      {fill.kind === 'gradient' && (
        <>
          <div className="ctl-row"><span className="ctl-label">From</span><SmartColor label="Gradient start" value={fill.from} onChange={(from, now) => write({ ...fill, from }, now)} /></div>
          <div className="ctl-row"><span className="ctl-label">To</span><SmartColor label="Gradient end" value={fill.to} onChange={(to, now) => write({ ...fill, to }, now)} /></div>
          <div className="ctl-row"><span className="ctl-label">Direction</span>
            <div className="slider-row">
              <Slider label="Gradient direction" value={fill.angle} min={0} max={360} step={5} onChange={(angle) => write({ ...fill, angle })} />
              <NumberInput label="Gradient direction in degrees" value={fill.angle} min={0} max={360} unit="°" width={54} onChange={(angle) => write({ ...fill, angle })} />
            </div>
          </div>
        </>
      )}
      {fill.kind === 'image' && (
        <>
          <div className="image-preview" style={{ backgroundImage: `url("${fill.url}")` }} />
          <button type="button" className="btn full" onClick={() => file.current?.click()}><ImagePlus size={15} /> Replace image</button>
          <StyleRow label="Fit" props={['background-size']} stacked>
            <Segmented<'cover' | 'contain'> label="Image fit" value={snap.computed?.backgroundSize === 'contain' ? 'contain' : 'cover'}
              onChange={(v) => set({ 'background-size': v, 'background-position': 'center', 'background-repeat': 'no-repeat' }, true)}
              options={[{ value: 'cover', label: 'Fill the box' }, { value: 'contain', label: 'Show all' }]} />
          </StyleRow>
          <div className="ctl-row" title="A tint over the image, so text on top stays readable"><span className="ctl-label">Tint</span>
            <div className="slider-row">
              <Slider label="Tint strength" value={fill.overlayAmount} min={0} max={100} onChange={(overlayAmount) => write({ ...fill, overlayAmount })} />
              <NumberInput label="Tint strength in percent" value={fill.overlayAmount} min={0} max={100} unit="%" width={54} onChange={(overlayAmount) => write({ ...fill, overlayAmount })} />
            </div>
          </div>
          {fill.overlayAmount > 0 && (
            <div className="ctl-row"><span className="ctl-label">Tint colour</span><SmartColor label="Tint colour" value={fill.overlay} onChange={(overlay, now) => write({ ...fill, overlay }, now)} /></div>
          )}
        </>
      )}
    </Section>
  );
}

// ---- Border and corners ----------------------------------------------------------------

type Line = 'none' | 'solid' | 'dashed' | 'dotted';
const EDGES = ['top', 'right', 'bottom', 'left'];
const CORNERS: { value: string; label: string; title: string }[] = [
  { value: '0', label: 'Square', title: 'No rounding' },
  { value: 'var(--radius)', label: 'Site', title: 'Same corners as the rest of the site' },
  { value: '999px', label: 'Round', title: 'Fully rounded' },
];

export function Border() {
  const { snap, set } = useDesign();
  const c = snap.computed;
  const visible = EDGES.filter((e) => c?.getPropertyValue(`border-${e}-style`) !== 'none' && parseFloat(c?.getPropertyValue(`border-${e}-width`) ?? '0') > 0);
  const edge = visible[0];
  const line = (edge ? c!.getPropertyValue(`border-${edge}-style`) : 'none') as Line;
  // The written width: the browser rounds the computed one to screen pixels when the canvas is zoomed.
  const writtenWidth = edge && /(?:^|\s)([\d.]+)px/.exec(snap.declared(`border-${edge}-width`, 'border-width', `border-${edge}`, 'border') ?? '')?.[1];
  const width = edge ? (writtenWidth ? Number(writtenWidth) : Math.round(parseFloat(c!.getPropertyValue(`border-${edge}-width`)))) : 0;
  // A line on some sides only (like under a header) stays on those sides.
  const edges = visible.length ? visible : EDGES;
  const each = (part: string, v: string) => Object.fromEntries(edges.map((e) => [`border-${e}-${part}`, v]));
  const all = (...parts: string[]) => ['border', ...EDGES.map((e) => `border-${e}`), ...parts.flatMap((p) => [`border-${p}`, ...EDGES.map((e) => `border-${e}-${p}`)])];
  const pick = (v: Line) =>
    v === 'none' || edge
      ? set(each('style', v), true)
      : set({ ...each('style', v), ...each('width', '1px'), ...each('color', 'var(--color-border)') }, true);
  const color = edge ? snap.declared(`border-${edge}-color`, 'border-color') ?? colorOf(snap.declared(`border-${edge}`, 'border')) : undefined;
  const radius = snap.declared('border-radius');
  // A side on gets the same line as the others; off, it has none. The last side off is the same as None.
  const toggleSide = (side: string) =>
    visible.includes(side)
      ? set({ [`border-${side}-style`]: 'none' }, true)
      : set({
        [`border-${side}-style`]: line,
        [`border-${side}-width`]: `${width}px`,
        [`border-${side}-color`]: color ?? c!.getPropertyValue(`border-${edge}-color`),
      }, true);
  return (
    <Section title="Border and corners">
      <StyleRow label="Line" props={all('style')} stacked>
        <Segmented<Line> label="Border line" value={line} onChange={pick}
          options={[{ value: 'none', label: 'None' }, { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }]} />
      </StyleRow>
      {edge && (
        <>
          <StyleRow label="Sides" props={all('style')}>
            <div className="segmented full border-sides" role="group" aria-label="Border sides">
              {EDGES.map((side) => (
                <button key={side} type="button" aria-pressed={visible.includes(side)} title={`Line on the ${side}`} aria-label={`Line on the ${side}`} onClick={() => toggleSide(side)}>
                  <SideIcon side={side} />
                </button>
              ))}
            </div>
          </StyleRow>
          <StyleRow label="Thickness" props={all('width')}>
            <NumberInput label="Border thickness" value={width} min={0.5} max={60} step={0.5} unit="px" onChange={(v) => set(each('width', `${v}px`))} />
          </StyleRow>
          <StyleRow label="Colour" props={all('color')}>
            <SmartColor label="Border colour" value={color} shown={c!.getPropertyValue(`border-${edge}-color`)} onChange={(v, now) => set(each('color', v), now)} />
          </StyleRow>
        </>
      )}
      <StyleRow label="Corners" props={['border-radius']} stacked>
        <div className="slider-row">
          <Segmented label="Corners" value={CORNERS.find((o) => o.value === radius || (o.value === '0' && radius === '0px'))?.value ?? null} options={CORNERS} onChange={(v) => set({ 'border-radius': v }, true)} />
          <NumberInput label="Corner size" value={px(c?.borderTopLeftRadius) ?? 0} min={0} max={999} unit="px" width={64} onChange={(v) => set({ 'border-radius': `${v}px` })} />
        </div>
      </StyleRow>
    </Section>
  );
}

/** A square with one side drawn strong: which side of the box has a line. */
function SideIcon({ side }: { side: string }) {
  const lines: Record<string, [number, number, number, number]> = { top: [3, 3, 13, 3], right: [13, 3, 13, 13], bottom: [3, 13, 13, 13], left: [3, 3, 3, 13] };
  const [x1, y1, x2, y2] = lines[side];
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="3" width="10" height="10" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeDasharray="2 2" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** The colour part of "1px solid var(--color-border)". */
const colorOf = (border: string | undefined) => /(var\([^)]*\)|#[0-9a-f]{3,8})/i.exec(border ?? '')?.[1];

// ---- Shadow and opacity -------------------------------------------------------------------

const SHADOW_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'var(--shadow)', label: 'Same as site' },
  { value: 'var(--shadow-lg)', label: 'Same as site, large' },
  { value: SHADOWS.soft[0], label: 'Soft' },
  { value: SHADOWS.medium[0], label: 'Medium' },
  { value: SHADOWS.strong[0], label: 'Strong' },
];

export function ShadowOpacity({ shadow }: { shadow: boolean }) {
  const { snap, set } = useDesign();
  const siteShadow = useTheme((s) => s.theme.shape.shadow);
  const value = snap.declared('box-shadow') ?? 'none';
  const opacity = Math.round(parseFloat(snap.computed?.opacity ?? '1') * 100);
  // Read the written value: the canvas may be in the middle of a hover effect.
  const written = parseFloat(snap.declared('opacity') ?? '');
  const percent = Number.isFinite(written) ? Math.round(written * 100) : opacity;
  return (
    <Section title={shadow ? 'Shadow and opacity' : 'Opacity'}>
      {shadow && (
        <StyleRow label="Shadow" props={['box-shadow']}>
          <select className="select wide" aria-label="Shadow" value={SHADOW_OPTIONS.some((o) => o.value === value) ? value : 'custom'} onChange={(e) => set({ 'box-shadow': e.target.value }, true)}>
            {!SHADOW_OPTIONS.some((o) => o.value === value) && <option value="custom" disabled>Custom</option>}
            {SHADOW_OPTIONS.map((o) => <option key={o.label} value={o.value}>{o.label}</option>)}
          </select>
        </StyleRow>
      )}
      {shadow && siteShadow === 'none' && value.startsWith('var(--shadow') && <p className="panel-note tight">Shadows are turned off in Site styles.</p>}
      <StyleRow label="Opacity" props={['opacity']}>
        <div className="slider-row">
          <Slider label="Opacity" value={percent} min={0} max={100} onChange={(v) => set({ opacity: String(v / 100) })} />
          <NumberInput label="Opacity in percent" value={percent} min={0} max={100} unit="%" width={58} onChange={(v) => set({ opacity: String(v / 100) })} />
        </div>
      </StyleRow>
    </Section>
  );
}

// ---- Effects ---------------------------------------------------------------------------

export function Effects() {
  const { editor, comp } = useDesign();
  const attrs = comp.getAttributes({ noClass: true, noStyle: true }) as Record<string, string>;
  const choose = (attr: string, value: string) => (value ? comp.addAttributes({ [attr]: value }) : comp.removeAttributes(attr));
  /** Play the entrance once on the canvas. */
  const play = () => {
    const el = elementOf(editor, comp);
    if (!el) return;
    el.classList.remove('sb-in');
    void el.offsetWidth; // restart the animation
    el.classList.add('sb-in');
    setTimeout(() => el.classList.remove('sb-in'), 900);
  };
  return (
    <Section title="Effects">
      <div className="ctl-row"><span className="ctl-label">Appear</span>
        <select className="select wide" aria-label="Entrance animation" value={attrs[ANIM_ATTR] ?? ''} onChange={(e) => { choose(ANIM_ATTR, e.target.value); if (e.target.value) requestAnimationFrame(play); }}>
          {ENTRANCES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <div className="ctl-row"><span className="ctl-label">On hover</span>
        <select className="select wide" aria-label="Hover effect" value={attrs[HOVER_ATTR] ?? ''} onChange={(e) => choose(HOVER_ATTR, e.target.value)}>
          {HOVERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {attrs[ANIM_ATTR] && <button type="button" className="btn full" onClick={play}>Play animation</button>}
      <p className="panel-note tight">Effects are the same on every screen size. “Appear” plays when a visitor scrolls to it.</p>
    </Section>
  );
}
