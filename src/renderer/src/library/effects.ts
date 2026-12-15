// Entrance animations and hover effects. An element stores only its choice (data-sb-anim, data-sb-hover);
// the CSS and the small script are added to an exported page only when it uses them.

export const ENTRANCES = [
  { value: '', label: 'None' },
  { value: 'fade', label: 'Fade in' },
  { value: 'up', label: 'Slide up' },
  { value: 'left', label: 'Slide in from the left' },
  { value: 'right', label: 'Slide in from the right' },
  { value: 'zoom', label: 'Zoom in' },
];

export const HOVERS = [
  { value: '', label: 'None' },
  { value: 'lift', label: 'Lift up' },
  { value: 'grow', label: 'Grow' },
  { value: 'fade', label: 'Fade' },
];

export const ANIM_ATTR = 'data-sb-anim';
export const HOVER_ATTR = 'data-sb-hover';

const FROM: Record<string, string> = { fade: '', up: 'translate:0 32px;', left: 'translate:-40px 0;', right: 'translate:40px 0;', zoom: 'scale:.9;' };

export const ENTRANCE_CSS =
  Object.entries(FROM)
    .map(([k, from]) => `@keyframes sb-${k}{from{opacity:0;${from}}}[${ANIM_ATTR}="${k}"].sb-in{animation:sb-${k} .7s cubic-bezier(.2,.7,.2,1) backwards;}`)
    .join('') +
  // Hidden only once the script runs, so a page without scripts still shows everything.
  `.sb-js [${ANIM_ATTR}]:not(.sb-in){opacity:0!important;}` +
  `@media (prefers-reduced-motion:reduce){[${ANIM_ATTR}].sb-in{animation:none;}.sb-js [${ANIM_ATTR}]:not(.sb-in){opacity:1!important;}}`;

export const HOVER_CSS =
  `[${HOVER_ATTR}]{transition:translate .2s,scale .2s,opacity .2s,box-shadow .2s,background-color .15s,color .15s,border-color .15s;}` +
  `[${HOVER_ATTR}="lift"]:hover{translate:0 -4px;}[${HOVER_ATTR}="grow"]:hover{scale:1.04;}[${HOVER_ATTR}="fade"]:hover{opacity:.7!important;}` +
  `@media (prefers-reduced-motion:reduce){[${HOVER_ATTR}]:hover{translate:none;scale:none;}}`;

/** Plays each entrance when the element scrolls into view. */
const ENTRANCE_JS = `(function(){
  var items = document.querySelectorAll('[${ANIM_ATTR}]');
  if (!('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('sb-js');
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('sb-in');
      seen.unobserve(e.target);
    });
  }, { threshold: 0.1 });
  items.forEach(function (el) { seen.observe(el); });
})();`;

/** CSS and script a page needs, judged by its HTML. */
export function effectsFor(html: string) {
  const anim = html.includes(`${ANIM_ATTR}=`);
  const hover = html.includes(`${HOVER_ATTR}=`);
  return { css: (anim ? ENTRANCE_CSS : '') + (hover ? HOVER_CSS : ''), js: anim ? ENTRANCE_JS : '' };
}
