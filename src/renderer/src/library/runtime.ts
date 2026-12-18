// What interactive sections need in an exported page: a little CSS and plain JavaScript.
// Each part is added only when the page uses it. The canvas loads all of them, so Preview works too.
//
// Classes on <html>:
// - sb-live     the script runs. Without it everything stays visible (no hidden menus or tabs).
// - sb-editing  the editor canvas while editing; the parts then leave clicks to the editor.

import { LANGUAGES } from '../project/languages';
import { effectsFor } from './effects';

interface Part {
  used(html: string): boolean;
  css?: string;
  /** Body of a function with `doc` and `idle()` (true while editing). Uses listeners on the document only. */
  js?: string;
}

const has = (text: string) => (html: string) => html.includes(text);

const PARTS: Record<string, Part> = {
  icon: {
    used: has('data-sb-icon='),
    css: `.sb-icon{display:inline-flex;font-size:28px;line-height:1;color:var(--color-primary);}.sb-icon svg{display:block;}`,
  },

  // Language switch: the export marks the link to the language of the page itself.
  language: {
    used: has('sb-lang-link'),
    css: `.sb-lang-link[aria-current]{opacity:1;font-weight:700;}`,
  },

  // Mobile menu: [data-sb-menu] holds a .sb-menu-btn and the .sb-menu it opens.
  menu: {
    used: has('data-sb-menu'),
    css:
      `.sb-menu-btn{display:none;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:0;border-radius:var(--radius-sm);background:none;color:inherit;font-size:26px;cursor:pointer;}` +
      `.sb-menu-btn .sb-icon{font-size:inherit;color:inherit;}` +
      `@media (max-width:992px){.sb-live .sb-menu-btn{display:inline-flex;}` +
      `.sb-live .sb-menu:not([data-sb-open]){display:none!important;}` +
      `.sb-live .sb-menu{flex-basis:100%;flex-direction:column;align-items:stretch;gap:4px;padding:8px 0;}.sb-live .sb-menu>a:not(.btn){padding:10px 0;}` +
      // The Menu element sits in any box: its links open as a panel under the button, over what is below.
      `.sb-live .sb-fold{position:relative;}.sb-live .sb-fold>.sb-menu{position:absolute;top:100%;right:0;z-index:50;min-width:220px;padding:8px 20px;` +
      `background:var(--color-background);color:var(--color-text);border:1px solid var(--color-border);border-radius:var(--radius);box-shadow:var(--shadow-lg);}.sb-live .sb-fold>.sb-menu[data-sb-left]{right:auto;left:0;}}`,
    js: `
  function setMenu(root, open) {
    var btn = root.querySelector('.sb-menu-btn');
    var menu = root.querySelector('.sb-menu');
    if (!btn || !menu) return;
    menu.toggleAttribute('data-sb-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    // A Menu element near the left edge opens to the right instead, to stay on the screen.
    menu.removeAttribute('data-sb-left');
    if (open && menu.getBoundingClientRect().left < 8) menu.setAttribute('data-sb-left', '');
  }
  doc.addEventListener('click', function (e) {
    if (idle()) return;
    var current = e.target.closest('[data-sb-menu]');
    var btn = e.target.closest('.sb-menu-btn');
    doc.querySelectorAll('[data-sb-menu]').forEach(function (root) {
      var open = !!root.querySelector('.sb-menu[data-sb-open]');
      if (root === current && btn) setMenu(root, !open);
      else if (open && (root !== current || e.target.closest('.sb-menu a'))) setMenu(root, false);
    });
  });
  doc.addEventListener('keydown', function (e) {
    if (idle() || e.key !== 'Escape') return;
    doc.querySelectorAll('[data-sb-menu]').forEach(function (root) {
      if (!root.querySelector('.sb-menu[data-sb-open]')) return;
      setMenu(root, false);
      root.querySelector('.sb-menu-btn').focus();
    });
  });`,
  },

  // Tabs: [data-sb-tabs] holds a .sb-tab-list with buttons, then one .sb-tab-panel per button.
  tabs: {
    used: has('data-sb-tabs'),
    css:
      `.sb-live [data-sb-tabs]:has(>.sb-tab-panel[data-sb-on])>.sb-tab-panel:not([data-sb-on]),` +
      `.sb-live [data-sb-tabs]:not(:has(>.sb-tab-panel[data-sb-on]))>.sb-tab-panel~.sb-tab-panel{display:none!important;}`,
    js: `
  function showTab(root, index, focus) {
    var tabs = root.querySelectorAll('.sb-tab');
    root.querySelectorAll('.sb-tab-panel').forEach(function (panel, i) { panel.toggleAttribute('data-sb-on', i === index); });
    tabs.forEach(function (tab, i) {
      tab.setAttribute('aria-selected', i === index ? 'true' : 'false');
      tab.tabIndex = i === index ? 0 : -1;
    });
    if (focus) tabs[index].focus();
  }
  doc.addEventListener('click', function (e) {
    var tab = e.target.closest('.sb-tab');
    var root = tab && tab.closest('[data-sb-tabs]');
    if (!root || idle()) return;
    showTab(root, Array.prototype.indexOf.call(root.querySelectorAll('.sb-tab'), tab));
  });
  doc.addEventListener('keydown', function (e) {
    var tab = e.target.closest && e.target.closest('.sb-tab');
    var root = tab && tab.closest('[data-sb-tabs]');
    var step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!root || !step || idle()) return;
    var tabs = root.querySelectorAll('.sb-tab');
    showTab(root, (Array.prototype.indexOf.call(tabs, tab) + step + tabs.length) % tabs.length, true);
  });`,
  },

  // Carousel: [data-sb-carousel] holds a scrolling .sb-track and buttons with data-sb-step="-1" or "1".
  carousel: {
    used: has('data-sb-carousel'),
    css: `.sb-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;}.sb-track::-webkit-scrollbar{display:none;}.sb-track>*{flex:0 0 100%;min-width:0;scroll-snap-align:start;}`,
    js: `
  doc.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-sb-step]');
    var root = btn && btn.closest('[data-sb-carousel]');
    var track = root && root.querySelector('.sb-track');
    if (!track || idle()) return;
    var count = track.children.length;
    var now = Math.round(track.scrollLeft / track.clientWidth);
    var next = (now + Number(btn.getAttribute('data-sb-step')) + count) % count;
    var calm = doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: calm ? 'auto' : 'smooth' });
  });`,
  },

  // Gallery: pictures inside [data-sb-lightbox] open large.
  lightbox: {
    used: has('data-sb-lightbox'),
    css:
      `.sb-live [data-sb-lightbox] img{cursor:zoom-in;}` +
      `.sb-lightbox{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:24px 64px;border:0;background:rgba(10,10,16,.92);color:#fff;}` +
      `.sb-lightbox[open]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;}` +
      `.sb-lightbox img{max-width:100%;max-height:calc(100% - 40px);object-fit:contain;border-radius:4px;}.sb-lightbox p{margin:0;min-height:1.4em;text-align:center;}` +
      `.sb-lightbox button{position:absolute;top:50%;width:48px;height:48px;margin-top:-24px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font:26px/1 sans-serif;cursor:pointer;}` +
      `.sb-lightbox button:hover{background:rgba(255,255,255,.28);}.sb-lightbox [data-go="-1"]{left:8px;}.sb-lightbox [data-go="1"]{right:8px;}.sb-lightbox [data-go="0"]{top:36px;right:8px;}`,
    js: `
  function openPicture(images, at) {
    var box = doc.createElement('dialog');
    box.className = 'sb-lightbox';
    box.setAttribute('aria-label', 'Picture');
    box.innerHTML = '<img alt=""><p></p><button type="button" data-go="-1" aria-label="Previous">\\u2039</button>' +
      '<button type="button" data-go="1" aria-label="Next">\\u203a</button><button type="button" data-go="0" aria-label="Close">\\u00d7</button>';
    function show(step) {
      at = (at + step + images.length) % images.length;
      box.querySelector('img').src = images[at].currentSrc || images[at].src;
      box.querySelector('img').alt = images[at].alt;
      box.querySelector('p').textContent = images[at].alt;
    }
    box.addEventListener('click', function (e) {
      e.stopPropagation();
      var go = e.target.getAttribute('data-go');
      if (go === '1' || go === '-1') show(Number(go));
      else if (e.target.tagName !== 'IMG') box.close();
    });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') show(1);
      if (e.key === 'ArrowLeft') show(-1);
      if (e.key === 'Escape') e.stopPropagation();
    });
    box.addEventListener('close', function () { box.remove(); });
    if (images.length < 2) box.querySelectorAll('[data-go="1"],[data-go="-1"]').forEach(function (b) { b.remove(); });
    doc.body.appendChild(box);
    show(0);
    box.showModal();
  }
  doc.addEventListener('click', function (e) {
    var root = e.target.tagName === 'IMG' && e.target.closest('[data-sb-lightbox]');
    if (!root || idle() || e.target.closest('a')) return;
    var images = Array.prototype.slice.call(root.querySelectorAll('img'));
    openPicture(images, images.indexOf(e.target));
  });`,
  },

  // Links to a place on the same page scroll there smoothly.
  scroll: {
    used: (html) => /href="#[^"]/.test(html),
    css: `@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth;}}[id]{scroll-margin-top:24px;}`,
  },
};

const script = (parts: Part[]) => {
  const js = parts.map((p) => p.js ?? '').join('');
  return js && `(function (doc) {
  var root = doc.documentElement;
  root.classList.add('sb-live');
  function idle() { return root.classList.contains('sb-editing'); }${js}
})(document);`;
};

/** CSS and script a page needs, judged by its HTML. */
export function runtimeFor(html: string) {
  const parts = Object.values(PARTS).filter((p) => p.used(html));
  const effects = effectsFor(html);
  return {
    css: parts.map((p) => p.css ?? '').join('') + effects.css,
    js: [script(parts), effects.js].filter(Boolean).join('\n'),
  };
}

const { scroll: _scroll, ...canvasParts } = PARTS;
void _scroll; // would slow down the editor's own scrolling
export const CANVAS_RUNTIME_CSS =
  Object.values(canvasParts).map((p) => p.css ?? '').join('') +
  // On the canvas links are not worked out yet; <html> has the page's language.
  LANGUAGES.map((l) => `html[lang="${l}"] .sb-lang-link[href="lang:${l}"]`).join() + '{opacity:1;font-weight:700;}';
export const CANVAS_RUNTIME_JS = script(Object.values(canvasParts));
