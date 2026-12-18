// Position: in the flow (the box's layout places it), or free (placed by hand in its box, pinned to a side or the
// centre). Written for the screen size being edited, so a free element can return to the flow on phones.
import { useEffect, useReducer } from 'react';
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalDistributeCenter,
  AlignStartHorizontal, AlignStartVertical, AlignVerticalDistributeCenter,
} from 'lucide-react';
import type { AlignTo, Layer } from '../../canvas/align';
import { activeFrame, elementOf } from '../../canvas/frames';
import { alignFree, arrangeGroup, distributeFree, layerIn, overflows, setLayer } from '../../canvas/freeMove';
import { DEVICES } from '../../editor/config';
import { DEVICE_ORDER } from '../../editor/styles';
import type { DeviceId } from '../../store/app';
import { TriangleAlert } from 'lucide-react';
import { IN_FLOW, freeStyles, widthWhenFree, offsetOf, offsetStyles, pinXStyles, pinYStyles, readPins, type PinX, type PinY, type Placed, type Room } from '../../canvas/freeRules';
import { setStyles } from '../../editor/styles';
import { asOneStep } from '../../editor/undoStep';
import { NumberInput, Segmented } from '../../ui/controls';
import { Section, StyleRow, useDesign } from './context';

type Mode = 'flow' | 'free';
const X_LABEL: Record<PinX, string> = { left: 'From the left', center: 'From the centre across', right: 'From the right' };
const Y_LABEL: Record<PinY, string> = { top: 'From the top', center: 'From the centre down', bottom: 'From the bottom' };

export function Position() {
  const { editor, comp, device, snap, set } = useDesign();
  const parent = comp.parent();
  if (!parent || parent.get('type') === 'wrapper') return null; // sections stay in the page's flow
  const el = elementOf(editor, comp);
  const box = elementOf(editor, parent);
  if (!el || !box) return null;
  const view = el.ownerDocument.defaultView!;
  const free = snap.computed?.position === 'absolute';
  const own = (prop: string) => snap.declared(prop);
  const pins = readPins(own);

  /** Where it is now, in its box's padding area. */
  const measure = (): { p: Placed; room: Room } => {
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return {
      p: { x: a.left - b.left - box.clientLeft, y: a.top - b.top - box.clientTop, width: a.width, height: a.height },
      room: { width: box.clientWidth, height: box.clientHeight },
    };
  };
  const pick = (mode: Mode) => {
    if (mode === (free ? 'free' : 'flow')) return;
    if (mode === 'flow') return set(device === 'desktop' ? { position: '', left: '', right: '', top: '', bottom: '' } : IN_FLOW, true);
    const { p, room } = measure();
    asOneStep(editor, () => {
      // Its box becomes the place it is measured from.
      if (view.getComputedStyle(box).position === 'static') setStyles(editor, parent, 'desktop', { position: 'relative' }, true);
      // Its width is written only if it would change: one from its own style keeps working on every size.
      set(freeStyles(p, room, Math.abs(widthWhenFree(el) - p.width) > 0.5), true);
    });
  };
  const pinX = (pin: PinX) => { const { p, room } = measure(); set(pinXStyles(p, room, pin), true); };
  const pinY = (pin: PinY) => { const { p, room } = measure(); set(pinYStyles(p, room, pin), true); };

  return (
    <Section title="Position">
      <TooFar />
      <StyleRow label="Position" props={['position']} hint="Free: placed by hand in its box, over what is there">
        <Segmented<Mode> label="Position" value={free ? 'free' : 'flow'} onChange={pick}
          options={[{ value: 'flow', label: 'In the flow' }, { value: 'free', label: 'Free' }]} />
      </StyleRow>
      {free && (
        <>
          <StyleRow label="Across" props={['left', 'right', 'margin-left', 'margin-right']} stacked>
            {/* A new pin, a new field: it must not show the distance typed for the old one. */}
            <div className="slider-row">
              <Segmented<PinX> label="Pin across" value={pins.x} onChange={pinX}
                options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]} />
              <NumberInput key={pins.x} label={X_LABEL[pins.x]} value={offsetOf(pins.x, own, 'x')} min={-4000} max={4000} unit="px" width={72}
                onChange={(n) => set(offsetStyles(pins.x, 'x', n))} />
            </div>
          </StyleRow>
          <StyleRow label="Down" props={['top', 'bottom', 'margin-top', 'margin-bottom']} stacked>
            <div className="slider-row">
              <Segmented<PinY> label="Pin down" value={pins.y} onChange={pinY}
                options={[{ value: 'top', label: 'Top' }, { value: 'center', label: 'Centre' }, { value: 'bottom', label: 'Bottom' }]} />
              <NumberInput key={pins.y} label={Y_LABEL[pins.y]} value={offsetOf(pins.y, own, 'y')} min={-4000} max={4000} unit="px" width={72}
                onChange={(n) => set(offsetStyles(pins.y, 'y', n))} />
            </div>
          </StyleRow>
          <Arrange />
          <p className="panel-note tight">Pinned to a side, it keeps its distance from that side when its box changes size.</p>
        </>
      )}
    </Section>
  );
}

const ALIGN: { side: AlignTo; label: string; Icon: typeof AlignStartVertical }[] = [
  { side: 'left', label: 'Align left', Icon: AlignStartVertical },
  { side: 'center', label: 'Align centres across', Icon: AlignCenterVertical },
  { side: 'right', label: 'Align right', Icon: AlignEndVertical },
  { side: 'top', label: 'Align top', Icon: AlignStartHorizontal },
  { side: 'middle', label: 'Align middles', Icon: AlignCenterHorizontal },
  { side: 'bottom', label: 'Align bottom', Icon: AlignEndHorizontal },
];

/** Align and distribute (one element in its box, or the free elements selected in it), and stacking order. */
function Arrange() {
  const { editor, comp, device } = useDesign();
  const frame = activeFrame(editor);
  const group = arrangeGroup(editor, comp, frame);
  const several = group.length > 1;
  const layer = layerIn(comp, frame);
  return (
    <>
      <StyleRow label="Align" props={[]} hint={several ? `The ${group.length} free elements selected, with each other` : 'In its box'} stacked>
        <div className="icon-row" role="group" aria-label="Align">
          {ALIGN.map(({ side, label, Icon }) => (
            <button key={side} type="button" className="icon-btn" aria-label={label} title={label}
              onClick={() => alignFree(editor, group, side, device, frame)}><Icon size={15} /></button>
          ))}
          <span className="icon-row-gap" />
          <button type="button" className="icon-btn" aria-label="Even gaps across" disabled={group.length < 3}
            title={group.length < 3 ? 'Select three or more free elements in this box' : 'Even gaps across'}
            onClick={() => distributeFree(editor, group, 'x', device, frame)}><AlignHorizontalDistributeCenter size={15} /></button>
          <button type="button" className="icon-btn" aria-label="Even gaps down" disabled={group.length < 3}
            title={group.length < 3 ? 'Select three or more free elements in this box' : 'Even gaps down'}
            onClick={() => distributeFree(editor, group, 'y', device, frame)}><AlignVerticalDistributeCenter size={15} /></button>
        </div>
      </StyleRow>
      <StyleRow label="Stacking" props={['z-index']} hint="Over or under the other elements of its box (Ctrl+] and Ctrl+[)">
        <Segmented<Layer> label="Stacking" value={layer} onChange={(l) => setLayer(editor, comp, l, device, frame)}
          options={[{ value: 'behind', label: 'Back' }, { value: 'normal', label: 'Normal' }, { value: 'front', label: 'Front' }]} />
      </StyleRow>
    </>
  );
}

const names = (ds: DeviceId[]) => ds.map((d) => DEVICES[d].name).join(' and ');

/** Where it goes too far, on any screen size, with a way back into the layout on the smaller ones. */
function TooFar() {
  const { editor, comp } = useDesign();
  const found = overflows(editor, comp);
  // The frames may apply a change (an undo, say) after this is drawn: look again a moment later.
  const key = JSON.stringify(found);
  const [, recheck] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const t = setTimeout(() => JSON.stringify(overflows(editor, comp)) !== key && recheck(), 150);
    return () => clearTimeout(t);
  });
  if (!found.length) return null;
  const on = (kind: string) => DEVICE_ORDER.filter((d) => found.some((f) => f.device === d && f.kind === kind));
  const lines = [
    [on('page'), (n: string) => `Off the page on ${n}: visitors cannot see all of it.`],
    [on('cut'), (n: string) => `Cut off by its box on ${n}.`],
    [on('box'), (n: string) => `Sticks out of its box on ${n}.`],
  ] as const;
  // Smaller sizes where part of it is lost can put it back in the layout.
  const fix = DEVICE_ORDER.filter((d) => d !== 'desktop' && found.some((f) => f.device === d && f.kind !== 'box'));
  return (
    <div className="device-note warn-note" role="status">
      <TriangleAlert size={15} />
      <span>{lines.filter(([ds]) => ds.length).map(([ds, say]) => say(names(ds))).join(' ')}</span>
      {fix.map((d) => (
        <button key={d} type="button" className="link-btn"
          onClick={() => setStyles(editor, comp, d, IN_FLOW, true)}>In the flow on {DEVICES[d].name}</button>
      ))}
    </div>
  );
}
