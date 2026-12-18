// Hiding an element on some screen sizes: a class per size, with its rule in the site's CSS (theme/css.ts).
import type { Component, Editor } from 'grapesjs';
import { asOneStep } from './undoStep';
import type { DeviceId } from '../store/app';
import { DEVICES } from './config';

const DEVICE_ORDER: DeviceId[] = ['desktop', 'tablet', 'mobile'];

export const hideClass = (d: DeviceId) => `sb-hide-${d}`;

/** The screen sizes an element is hidden on. */
export const hiddenOn = (comp: Component): DeviceId[] => {
  const classes = comp.getClasses().map(String);
  return DEVICE_ORDER.filter((d) => classes.includes(hideClass(d)));
};

/** Each size's own width range, so hiding on Tablet does not also hide on Mobile. */
export function visibilityCss() {
  const tablet = DEVICES.tablet.widthMedia!;
  const mobile = DEVICES.mobile.widthMedia!;
  const hide = (d: DeviceId, media: string) => `@media ${media}{.${hideClass(d)}{display:none!important;}}`;
  return [
    hide('desktop', `(width > ${tablet})`),
    hide('tablet', `(${mobile} < width <= ${tablet})`),
    hide('mobile', `(width <= ${mobile})`),
  ].join('');
}

/** Hide on one screen size, or show there again; copies of a shared header or footer on other pages too. One step. */
export function toggleHidden(editor: Editor, comp: Component, d: DeviceId) {
  const hidden = hiddenOn(comp).includes(d);
  asOneStep(editor, () => {
    for (const c of [comp, ...editor.Components.getSymbolInfo(comp).relatives]) {
      if (hidden) c.removeClass(hideClass(d));
      else c.addClass(hideClass(d));
    }
  });
}
