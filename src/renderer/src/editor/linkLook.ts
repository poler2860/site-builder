// How links look, and boxes that are links. Classes with their rules in the site's CSS (theme/css.ts).
import type { Component, Editor } from 'grapesjs';
import { asOneStep } from './undoStep';

/** Links in (or on) an element in the text colour, not underlined, and in the main colour when pointed at. */
export const PLAIN_LINKS = 'sb-links-plain';
/** A box made into a link: still a box, its words keep their colour. */
export const BOX_LINK = 'sb-box-link';

export function linkLookCss() {
  const links = `.${PLAIN_LINKS} a:not(.btn),a.${PLAIN_LINKS}:not(.btn)`;
  const hover = `.${PLAIN_LINKS} a:not(.btn):hover,a.${PLAIN_LINKS}:not(.btn):hover`;
  return `${links}{color:inherit;text-decoration:none;}${hover}{color:var(--color-primary);}` +
    // As weak as the site's own rule for links (and after it), so a box's own class (a card's layout) still wins.
    `a:where(.${BOX_LINK}){display:block;color:inherit;text-decoration:none;}`;
}

const has = (c: Component, cls: string) => c.getClasses().map(String).includes(cls);
export const hasPlainLinks = (c: Component) => has(c, PLAIN_LINKS);
export const isBoxLink = (c: Component) => c.get('tagName') === 'a' && has(c, BOX_LINK);

/** The nearest box around it with plain links, if any (its own setting then comes from there). */
export function plainFrom(c: Component): Component | undefined {
  for (let p = c.parent(); p; p = p.parent()) if (hasPlainLinks(p)) return p;
  return undefined;
}

/** Whether the element's words hold links (or it is one), so the Links setting means something. */
export const holdsLinks = (c: Component) => {
  const el = c.getEl();
  return !!el && ((el.tagName === 'A' && !el.classList.contains('btn')) || !!el.querySelector('a:not(.btn)'));
};

export function setPlainLinks(editor: Editor, c: Component, plain: boolean) {
  asOneStep(editor, () => (plain ? c.addClass(PLAIN_LINKS) : c.removeClass(PLAIN_LINKS)));
}

// ---- A box as a link ---------------------------------------------------------------

const INTERACTIVE = 'a,button,input,select,textarea,iframe,video,audio,form,details,label';

/** Why a box cannot be a link, or '' when it can. A link cannot hold another link, a button or a form. */
export function boxLinkProblem(c: Component): string {
  if ((c.get('type') || 'default') !== 'default' || c.get('tagName') !== 'div') return 'Only a box can be a link.';
  const el = c.getEl();
  if (el?.querySelector(INTERACTIVE)) return 'It holds a link, a button or a form, so it cannot be a link itself.';
  return '';
}

export function toBoxLink(c: Component) {
  c.addClass(BOX_LINK);
  c.set('tagName', 'a');
}

export function toBox(c: Component) {
  c.removeAttributes(['href', 'target', 'rel']);
  c.removeClass(BOX_LINK);
  c.set('tagName', 'div');
}
