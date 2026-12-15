import { ICONS } from './iconData';

/** Inline drawing of an icon. It takes the size and colour of the text around it. */
export const iconSvg = (name: string) =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(ICONS[name] ?? ICONS.star)[1]}</svg>`;

export const ICON_ATTR = 'data-sb-icon';

/** HTML of an icon element for library content; the drawing itself is filled in (see components.ts). */
export const icon = (name: string, cls = '') => `<span class="sb-icon${cls && ' ' + cls}" ${ICON_ATTR}="${name}"></span>`;
