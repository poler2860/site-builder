// Layout, Size and Spacing.

import { elementOf } from '../../canvas/frames';
import { useState } from 'react';
import { Link2, Link2Off } from 'lucide-react';
import { SIDES, boxSide, px, splitTop, type Side } from '../../editor/cssValues';
import { flushStyles, readStyles, setStyles } from '../../editor/styles';
import { FLEX_ITEM, sizeState, sizeStyles, type SizeMode } from '../../editor/sizing';
import { NumberInput, OptionalNumber, Segmented, Switch } from '../../ui/controls';
import { GroupLabel, Section, StyleRow, useDesign } from './context';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ---- Layout ---------------------------------------------------------------------

type Mode = 'block' | 'column' | 'row' | 'grid';
const ONE_COLUMN = 'minmax(0, 1fr)';
const columns = (n: number) => (n === 1 ? ONE_COLUMN : `repeat(${n}, ${ONE_COLUMN})`);

function layoutMode(c: CSSStyleDeclaration | null): Mode {
  if (c?.display.includes('grid')) return 'grid';
  if (c?.display.includes('flex')) return c.flexDirection.startsWith('column') ? 'column' : 'row';
  return 'block';
}

const POSITION: Record<string, number> = { normal: 0, start: 0, 'flex-start': 0, left: 0, center: 1, end: 2, 'flex-end': 2, right: 2 };
const FLEX = ['flex-start', 'center', 'flex-end'];
const GRID = ['start', 'center', 'end'];
const X = ['left', 'centre', 'right'];
const Y = ['top', 'middle', 'bottom'];

export function Layout() {
  const { snap, set } = useDesign();
  const c = snap.computed;
  const mode = layoutMode(c);
  const pick = (m: Mode) =>
    set({
      display: m === 'block' ? 'block' : m === 'grid' ? 'grid' : 'flex',
      'flex-direction': m === 'row' || m === 'column' ? m : '',
      'grid-template-columns': m === 'grid' ? columns(2) : '',
      'justify-content': '', 'justify-items': '', 'align-items': '',
      ...(m !== 'block' && !px(c?.rowGap) ? { gap: '16px' } : {}),
    }, true);
  const count = mode === 'grid' ? splitTop(c!.gridTemplateColumns, ' ').length : 1;
  return (
    <Section title="Layout">
      <StyleRow label="Arrange items" props={['display', 'flex-direction']} stacked>
        <Segmented<Mode> label="Arrange items" value={mode} onChange={pick}
          options={[
            { value: 'block', label: 'Normal', title: 'One under another, without extra control' },
            { value: 'column', label: 'Down', title: 'One under another' },
            { value: 'row', label: 'Across', title: 'Next to each other' },
            { value: 'grid', label: 'Grid', title: 'In equal columns' },
          ]} />
      </StyleRow>
      {mode === 'grid' && (
        <StyleRow label="Columns" props={['grid-template-columns']}>
          <NumberInput label="Columns" value={count} min={1} max={12} onChange={(n) => set({ 'grid-template-columns': columns(n) })} />
        </StyleRow>
      )}
      {mode !== 'block' && (
        <>
          <StyleRow label="Gap" hint="Space between the items" props={['gap', 'row-gap', 'column-gap']}>
            <NumberInput label="Gap" value={px(c!.columnGap) ?? 0} min={0} max={400} unit="px"
              onChange={(v) => set({ gap: `${v}px`, 'row-gap': '', 'column-gap': '' })} />
          </StyleRow>
          <AlignPicker mode={mode} />
        </>
      )}
      {mode === 'row' && (
        <StyleRow label="Wrap" hint="Items that do not fit move to a new line" props={['flex-wrap']}>
          <Switch label="Wrap" checked={c!.flexWrap !== 'nowrap'} onChange={(on) => set({ 'flex-wrap': on ? 'wrap' : 'nowrap' }, true)} />
        </StyleRow>
      )}
      <StackOnMobile />
    </Section>
  );
}

function AlignPicker({ mode }: { mode: Exclude<Mode, 'block'> }) {
  const { snap, set } = useDesign();
  const c = snap.computed!;
  const [xProp, yProp] = mode === 'grid' ? ['justify-items', 'align-items'] : mode === 'row' ? ['justify-content', 'align-items'] : ['align-items', 'justify-content'];
  const values = mode === 'grid' ? GRID : FLEX;
  // "stretch" fills the cell, so no single position is active.
  const at = (prop: string) => {
    const v = c.getPropertyValue(prop);
    return prop !== 'justify-content' && v === 'normal' ? undefined : POSITION[v];
  };
  const [x, y] = [at(xProp), at(yProp)];
  const spread = mode !== 'grid' && c.justifyContent === 'space-between';
  return (
    <>
      <StyleRow label="Align" props={['justify-content', 'justify-items', 'align-items']}>
        <div className="align-grid" role="group" aria-label="Align">
          {Y.flatMap((yName, yi) => X.map((xName, xi) => (
            <button key={yName + xName} type="button" title={cap(`${yName} ${xName}`)} aria-label={cap(`${yName} ${xName}`)}
              aria-pressed={x === xi && y === yi} onClick={() => set({ [xProp]: values[xi], [yProp]: values[yi] }, true)}><i /></button>
          )))}
        </div>
      </StyleRow>
      {mode !== 'grid' && (
        <StyleRow label="Spread out" hint="Share the free space between the items" props={['justify-content']}>
          <Switch label="Spread out" checked={spread} onChange={(on) => set({ 'justify-content': on ? 'space-between' : 'flex-start' }, true)} />
        </StyleRow>
      )}
    </>
  );
}

/** Always edits the Mobile styles, whatever screen size is shown. */
function StackOnMobile() {
  const { editor, comp } = useDesign();
  const read = (device: 'mobile' | 'desktop') => {
    const styles = readStyles(editor, comp, device);
    const display = styles.declared('display') ?? '';
    const tracks = styles.declared('grid-template-columns') ?? '';
    const stacked = display.includes('grid')
      ? !tracks || (!tracks.startsWith('repeat') && splitTop(tracks, ' ').length === 1)
      : (styles.declared('flex-direction') ?? '').startsWith('column');
    return { display, tracks, stacked };
  };
  const mobile = read('mobile');
  if (!/flex|grid/.test(mobile.display)) return null;
  const toggle = (on: boolean) => {
    // A grid with one column: unlike a flex column it ignores the widths items have side by side.
    if (on) return setStyles(editor, comp, 'mobile', { display: 'grid', 'grid-template-columns': ONE_COLUMN }, true);
    setStyles(editor, comp, 'mobile', { display: '', 'grid-template-columns': '', 'flex-direction': '' });
    const desktop = read('desktop');
    // The section itself may stack on small screens; then say explicitly not to.
    if (read('mobile').stacked && !desktop.stacked) {
      setStyles(editor, comp, 'mobile', desktop.display.includes('grid') ? { 'grid-template-columns': desktop.tracks } : { 'flex-direction': 'row' });
    }
    flushStyles();
  };
  return (
    <div className="ctl-row wide-label" title="On phones, show the items one under another">
      <span className="ctl-label">Stack on mobile</span>
      <div className="ctl-value"><Switch label="Stack on mobile" checked={mobile.stacked} onChange={toggle} /></div>
    </div>
  );
}

// ---- Size -------------------------------------------------------------------------

const SIZE_OPTIONS = [
  { value: 'hug' as const, label: 'Hug', title: 'As big as its content' },
  { value: 'fill' as const, label: 'Fill', title: 'Take all the space available' },
  { value: 'fixed' as const, label: 'Fixed', title: 'An exact size' },
];

function SizeRow({ axis, isMedia }: { axis: 'width' | 'height'; isMedia: boolean }) {
  const { editor, snap, set, comp } = useDesign();
  const mode = sizeState(snap, axis, isMedia);
  // Real size of the box; the computed value is "auto" for inline elements.
  const laidOut = (elementOf(editor, comp))?.[axis === 'width' ? 'offsetWidth' : 'offsetHeight'] ?? 0;
  const size = px(snap.computed?.[axis]) ?? laidOut;
  const label = cap(axis);
  return (
    <StyleRow label={label} props={[axis, ...FLEX_ITEM, ...(axis === 'height' ? ['align-self'] : [])]} stacked>
      <div className="slider-row">
        <Segmented<SizeMode> label={label} value={mode} options={SIZE_OPTIONS} onChange={(m) => set(sizeStyles(snap, axis, m, Math.round(size)), true)} />
        {mode === 'fixed' && (
          <NumberInput label={`${label} in pixels`} value={Math.round(size)} min={0} max={4000} unit="px" width={68} onChange={(v) => set(sizeStyles(snap, axis, 'fixed', v))} />
        )}
      </div>
    </StyleRow>
  );
}

const LIMITS = [
  ['min-width', 'Min width'], ['max-width', 'Max width'], ['min-height', 'Min height'], ['max-height', 'Max height'],
] as const;

export function Size({ media }: { media: boolean }) {
  const { snap, set, comp } = useDesign();
  const isImage = comp.get('tagName') === 'img';
  return (
    <Section title="Size">
      <SizeRow axis="width" isMedia={media} />
      <SizeRow axis="height" isMedia={media} />
      {isImage && (
        <StyleRow label="Picture" props={['object-fit']} stacked>
          <Segmented label="Picture fit" value={(['cover', 'contain'].find((v) => v === snap.computed?.objectFit) ?? null) as 'cover' | 'contain' | null}
            onChange={(v) => set({ 'object-fit': v }, true)}
            options={[{ value: 'cover', label: 'Fill the box' }, { value: 'contain', label: 'Show all' }]} />
        </StyleRow>
      )}
      <Section title="Limits" nested>
        <div className="pair-grid">
          {LIMITS.map(([prop, label]) => {
            const value = snap.declared(prop);
            return (
              <StyleRow key={prop} label={label} props={[prop]} stacked>
                <OptionalNumber label={label} width="100%" value={px(value) ?? (value ? px(snap.computed?.getPropertyValue(prop)) : null)}
                  placeholder={value && value !== 'none' ? value : 'None'} onChange={(v) => set({ [prop]: v === null ? (prop.startsWith('max') ? 'none' : '0') : `${v}px` })} />
              </StyleRow>
            );
          })}
        </div>
      </Section>
    </Section>
  );
}

// ---- Spacing -----------------------------------------------------------------------

type Box = 'margin' | 'padding';
const BOX_LABEL: Record<Box, string> = { margin: 'Outside', padding: 'Inside' };

export function Spacing({ margin = true }: { margin?: boolean }) {
  const { comp } = useDesign();
  return (
    <Section title="Spacing">
      <div className="space-box" key={comp.getId()}>
        {margin ? <SpaceBox box="margin"><SpaceBox box="padding" /></SpaceBox> : <SpaceBox box="padding" />}
      </div>
    </Section>
  );
}

function SpaceBox({ box, children }: { box: Box; children?: React.ReactNode }) {
  const { snap, set } = useDesign();
  const sides = SIDES.map((side) => `${box}-${side}`);
  const value = (side: Side): { n: number | null; auto: boolean } => {
    const prop = `${box}-${side}`;
    const raw = snap.declared(prop, box);
    const own = raw && splitTop(raw, ' ').length > 1 ? boxSide(raw, side) : raw;
    return own === 'auto' ? { n: null, auto: true } : { n: px(snap.computed?.getPropertyValue(prop)) ?? 0, auto: false };
  };
  const values = SIDES.map(value);
  const [linked, setLinked] = useState(() => values.every((v) => v.n === values[0].n && !v.auto));
  const change = (side: Side, n: number | null | 'auto') => {
    const v = n === null ? '0px' : n === 'auto' ? 'auto' : `${n}px`;
    // "auto" is for one side (pushing it away from that side), so it never goes all round; the sides then differ.
    if (n === 'auto') {
      setLinked(false);
      return set({ [`${box}-${side}`]: v }, true);
    }
    set(linked ? Object.fromEntries(sides.map((s) => [s, v])) : { [`${box}-${side}`]: v });
  };
  const name = BOX_LABEL[box];
  return (
    <div className={`space ${box}`} role="group" aria-label={`Space ${name.toLowerCase()}`}>
      <div className="space-head">
        <GroupLabel label={name} props={[box, ...sides]} />
        <button type="button" className="icon-btn sm" aria-pressed={linked} aria-label={`${name}: same on all sides`} title={linked ? 'All sides change together' : 'Each side on its own'} onClick={() => setLinked(!linked)}>
          {linked ? <Link2 size={13} /> : <Link2Off size={13} />}
        </button>
      </div>
      {SIDES.map((side, i) => (
        <OptionalNumber key={side} className={`side ${side}`} width={40} unit="" label={`${name} ${side}`} min={box === 'margin' ? -400 : 0} max={800}
          value={values[i].n} placeholder="0" onChange={(n) => change(side, n)}
          {...(box === 'margin' && {
            auto: values[i].auto, onAuto: () => change(side, 'auto'),
            title: 'A number, or auto to take all the room left on this side (pushes it to the other end of a row)',
          })} />
      ))}
      <div className="space-inner">{children}</div>
    </div>
  );
}
