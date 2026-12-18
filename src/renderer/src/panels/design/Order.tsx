// Order: where an element goes among its neighbours in a row, stack or grid, on each screen size (CSS order).
// Written like any other style, so "Last" set on Tablet holds on phones too unless Mobile has its own.
import { elementOf } from '../../canvas/frames';
import { Segmented } from '../../ui/controls';
import { StyleRow, useDesign } from './context';

type Place = 'first' | 'placed' | 'last';

export function Order() {
  const { editor, comp, device, snap, set } = useDesign();
  const parent = comp.parent();
  const box = parent && elementOf(editor, parent);
  const display = box ? box.ownerDocument.defaultView!.getComputedStyle(box).display : '';
  if (!/flex|grid/.test(display) || snap.computed?.position === 'absolute') return null; // free: not in the order // order only means something in a row, stack or grid
  const n = Number(snap.computed?.order) || 0;
  const value: Place = n < 0 ? 'first' : n > 0 ? 'last' : 'placed';
  const pick = (v: Place) => set({ order: v === 'first' ? '-1' : v === 'last' ? '1' : device === 'desktop' ? '' : '0' }, true);
  return (
    <div className="show-on order-row">
      <StyleRow label="Order" props={['order']} hint="Where it goes among the elements next to it, on this screen size">
        <Segmented<Place> label="Order" value={value} onChange={pick}
          options={[{ value: 'first', label: 'First' }, { value: 'placed', label: 'Normal' }, { value: 'last', label: 'Last' }]} />
      </StyleRow>
    </div>
  );
}
