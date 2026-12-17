// Show on: which screen sizes an element appears on. Hidden is a class (sb-hide-<size>) with a rule in the site's
// CSS, so the element's own layout (its display) stays as it is.
import { EyeOff, Monitor, Smartphone, Tablet } from 'lucide-react';
import { DEVICES } from '../../editor/config';
import { DEVICE_ORDER } from '../../editor/styles';
import { asOneStep } from '../../editor/undoStep';
import { hiddenOn, hideClass } from '../../editor/visibility';
import type { DeviceId } from '../../store/app';
import { Row } from '../../ui/controls';
import { useDesign } from './context';

const ICONS = { desktop: Monitor, tablet: Tablet, mobile: Smartphone } as const;

export function ShowOn() {
  const { editor, comp, device } = useDesign();
  const hidden = hiddenOn(comp);
  const toggle = (d: DeviceId) =>
    asOneStep(editor, () => {
      // Copies of a shared header or footer on other pages too.
      for (const c of [comp, ...editor.Components.getSymbolInfo(comp).relatives]) {
        if (hidden.includes(d)) c.removeClass(hideClass(d));
        else c.addClass(hideClass(d));
      }
    });
  return (
    <div className="show-on">
      <Row label="Show on">
        <div className="segmented full" role="group" aria-label="Show on">
          {DEVICE_ORDER.map((d) => {
            const Icon = ICONS[d];
            const on = !hidden.includes(d);
            return (
              <button key={d} type="button" aria-pressed={on} title={`${on ? 'Hide on' : 'Show on'} ${DEVICES[d].name}`}
                aria-label={`Show on ${DEVICES[d].name}`} onClick={() => toggle(d)}>
                <Icon size={15} />
              </button>
            );
          })}
        </div>
      </Row>
      {hidden.includes(device) && (
        <p className="device-note hidden-note"><EyeOff size={15} />
          <span>{hidden.length === 3 ? 'Hidden on every screen size.' : `Hidden on ${DEVICES[device].name}. Visitors on ${DEVICE_ORDER.filter((d) => !hidden.includes(d)).map((d) => DEVICES[d].name).join(' and ')} see it.`}</span>
        </p>
      )}
    </div>
  );
}
