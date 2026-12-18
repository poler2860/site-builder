// Position: in the flow (the box's layout places it), or free (placed by hand in its box, pinned to a side or the
// centre). Written for the screen size being edited, so a free element can return to the flow on phones.
import { elementOf } from '../../canvas/frames';
import { freeStyles, offsetOf, offsetStyles, pinXStyles, pinYStyles, readPins, type PinX, type PinY, type Placed, type Room } from '../../canvas/freeRules';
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
    if (mode === 'flow') return set(device === 'desktop' ? { position: '', left: '', right: '', top: '', bottom: '' } : { position: 'static' }, true);
    const { p, room } = measure();
    asOneStep(editor, () => {
      // Its box becomes the place it is measured from.
      if (view.getComputedStyle(box).position === 'static') setStyles(editor, parent, 'desktop', { position: 'relative' }, true);
      set(freeStyles(p, room), true);
    });
  };
  const pinX = (pin: PinX) => { const { p, room } = measure(); set(pinXStyles(p, room, pin), true); };
  const pinY = (pin: PinY) => { const { p, room } = measure(); set(pinYStyles(p, room, pin), true); };

  return (
    <Section title="Position">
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
          <p className="panel-note tight">Pinned to a side, it keeps its distance from that side when its box changes size.</p>
        </>
      )}
    </Section>
  );
}
