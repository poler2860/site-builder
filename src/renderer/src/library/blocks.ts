// The library: ready-made sections and single elements.
//
// Sections use the site theme (CSS variables and the .btn classes, see theme/css.ts), so changing
// Site styles restyles them. Their class names and rules end up in saved projects: never change the
// rules of an existing class, add a new class instead.

import { VIDEO_ATTR, MAP_ATTR } from './components';
import { icon } from './icons';

export interface BlockDef {
  id: string;
  label: string;
  category: string;
  /** Inline SVG for elements. Sections show a live preview instead. */
  thumb?: string;
  content: string;
}

export const ELEMENTS = 'Elements';

// Built-in placeholder image (works offline).
export const placeholder = (w: number, h: number, text: string, size = Math.round(Math.min(w, h) / 9)) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect width="100%" height="100%" fill="#e9e6ff"/>` +
      `<text x="50%" y="50%" fill="#5b4cf5" font-family="sans-serif" font-size="${size}" text-anchor="middle" dominant-baseline="middle">${text}</text></svg>`
  );


/** Evening hills, the stand-in photo of the photo hero. */
const HILLS =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#2b2f5c"/><stop offset=".65" stop-color="#8a5a7d"/><stop offset="1" stop-color="#d98e6b"/></linearGradient></defs><rect width="1600" height="900" fill="url(#s)"/>' +
      '<circle cx="1180" cy="500" r="70" fill="#f3c89b"/><path d="M0 620 320 430l260 170 300-230 330 240 390-200v490H0z" fill="#3c3a63"/><path d="M0 760 400 600l380 140 420-170 400 150v180H0z" fill="#242543"/></svg>'
  );

// ---------- Shared styles -------------------------------------------------------

const STYLES = {
  section: `.sb-section{padding:var(--section-space) 6%;background:var(--color-background);}`,
  /** Title with a line of text below it. */
  head: `.sb-head{max-width:640px;margin:0 auto 44px auto;text-align:center;}.sb-head-title{margin:0 0 12px 0;}.sb-head-text{margin:0;color:var(--color-muted);}`,
  grid3: `.sb-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;max-width:var(--content-width);margin:0 auto;}@media (max-width: 992px){.sb-grid-3{grid-template-columns:repeat(2,minmax(0,1fr));}}@media (max-width: 480px){.sb-grid-3{grid-template-columns:minmax(0,1fr);}}`,
  card: `.sb-card{padding:28px;border-radius:var(--radius-lg);background:var(--color-surface);border:1px solid var(--color-border);box-shadow:var(--shadow);}`,
  muted: `.sb-muted{margin:0;color:var(--color-muted);}`,
  buttons: `.sb-buttons{display:flex;flex-wrap:wrap;gap:14px;}`,
  checks: `.sb-checks{display:grid;gap:12px;margin:0 0 26px 0;}.sb-check{display:flex;align-items:flex-start;gap:10px;}.sb-check-text{margin:0;}.sb-check-icon{flex:none;font-size:20px;margin-top:3px;}`,
  split: `.sb-duo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:56px;max-width:var(--content-width);margin:0 auto;}.sb-duo-img{display:block;width:100%;border-radius:var(--radius-lg);box-shadow:var(--shadow);}@media (max-width: 992px){.sb-duo{grid-template-columns:minmax(0,1fr);gap:32px;}}`,
  lead: `.sb-lead{font-size:calc(var(--fs-body) * 1.15);color:var(--color-muted);margin:0 0 28px 0;}`,
  header: `.sb-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:18px 6%;background:var(--color-background);border-bottom:1px solid var(--color-border);}.sb-logo{font-family:var(--font-heading);font-weight:700;font-size:22px;color:var(--color-text);text-decoration:none;}.sb-menu{display:flex;align-items:center;gap:24px;}.sb-nav-link{color:var(--color-muted);text-decoration:none;}.sb-nav-link:hover{color:var(--color-primary);}`,
  field: `.sb-field{display:grid;gap:6px;}.sb-field-label{font-weight:600;font-size:var(--fs-small);}.sb-input{width:100%;padding:11px 14px;border:1px solid var(--color-border);border-radius:var(--radius);background:var(--color-background);color:var(--color-text);font:inherit;}.sb-input:focus{outline:2px solid var(--color-primary);outline-offset:1px;}.sb-field-check{display:flex;flex-direction:row-reverse;justify-content:flex-end;align-items:center;gap:10px;}.sb-tick{width:18px;height:18px;margin:0;accent-color:var(--color-primary);}`,
  form: `.sb-form{display:grid;gap:18px;padding:28px;border:1px solid var(--color-border);border-radius:var(--radius-lg);background:var(--color-background);}`,
  frame: `.sb-frame{position:relative;width:100%;aspect-ratio:16 / 9;overflow:hidden;border-radius:var(--radius-lg);}.sb-frame iframe,.sb-frame video{display:block;width:100%;height:100%;border:0;}`,
};
const styled = (html: string, own = '', ...shared: (keyof typeof STYLES)[]) =>
  `${html.trim()}\n<style>\n${[...shared.map((k) => STYLES[k]), own].filter(Boolean).join('\n')}\n</style>`;

// ---------- Pieces ---------------------------------------------------------------

const link = (text: string, href = '#') => `<a href="${href}" class="sb-nav-link">${text}</a>`;
const menuButton = `<button type="button" class="sb-menu-btn" aria-label="Menu" aria-expanded="false" data-gjs-name="Menu button">${icon('menu')}</button>`;
const head = (title: string, text: string) => `<div class="sb-head"><h2 class="sb-head-title">${title}</h2><p class="sb-head-text">${text}</p></div>`;
const check = (text: string) => `<div class="sb-check">${icon('circle-check', 'sb-check-icon')}<p class="sb-check-text">${text}</p></div>`;
const field = (label: string, control: string) => `<label class="sb-field" data-gjs-name="Field"><span class="sb-field-label">${label}</span>${control}</label>`;
export const CONTROLS = {
  text: '<input class="sb-input" type="text"/>',
  email: '<input class="sb-input" type="email"/>',
  tel: '<input class="sb-input" type="tel"/>',
  long: '<textarea class="sb-input" rows="5"></textarea>',
  choice: '<select class="sb-input"><option>First choice</option><option>Second choice</option></select>',
  tick: '<input class="sb-tick" type="checkbox" value="Yes"/>',
};
const required = (control: string) => control.replace(/(\/?>)/, ' required$1');
const form = (send: string) =>
  `<form class="sb-form" method="post" data-gjs-name="Form">${field('Name', required(CONTROLS.text))}${field('Email', required(CONTROLS.email))}${field('Message', required(CONTROLS.long))}<button type="submit" class="btn btn-primary">${send}</button></form>`;
const FAQ_CSS = `.sb-faq-item{border-bottom:1px solid var(--color-border);}.sb-faq-q{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 0;font-weight:600;cursor:pointer;list-style:none;}.sb-faq-q::-webkit-details-marker{display:none;}.sb-faq-q::after{content:"";flex:none;width:9px;height:9px;margin:0 6px 4px 0;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s;}.sb-faq-item[open] .sb-faq-q::after{transform:rotate(225deg);margin-bottom:-4px;}.sb-faq-a{padding:0 0 20px 0;}.sb-faq-text{margin:0;color:var(--color-muted);}`;
const question = (q: string, open = false) =>
  `<details class="sb-faq-item"${open ? ' open' : ''} data-gjs-name="Question"><summary class="sb-faq-q"><span>${q}</span></summary><div class="sb-faq-a"><p class="sb-faq-text">Write the answer here. Keep it short and friendly.</p></div></details>`;
const photo = (text: string, w = 640, h = 480) => placeholder(w, h, text);
const times = <T,>(items: T[], make: (item: T, i: number) => string) => items.map(make).join('');

// ---------- Sections ---------------------------------------------------------------

const SECTIONS: BlockDef[] = [
  {
    id: 'header', label: 'Header', category: 'Headers',
    content: styled(`
<header class="sb-header" data-sb-menu>
  <a href="index.html" class="sb-logo">Your Team</a>
  ${menuButton}
  <nav class="sb-menu">${link('Home', 'index.html')}${link('About', '#about')}${link('Contact', '#contact')}</nav>
</header>`, '', 'header'),
  },
  {
    id: 'header-button', label: 'Header with button', category: 'Headers',
    content: styled(`
<header class="sb-header" data-sb-menu>
  <a href="index.html" class="sb-logo">Your Team</a>
  ${menuButton}
  <nav class="sb-menu">${link('Home', 'index.html')}${link('Services', '#about')}${link('Prices', '#prices')}${link('Questions', '#questions')}<a href="#contact" class="btn btn-primary sb-btn-small">Get in touch</a></nav>
</header>`, '.sb-btn-small{padding:.6em 1.2em;font-size:var(--fs-small);text-align:center;}', 'header'),
  },
  { id: 'hero', label: 'Hero banner', category: 'Heroes', content: `
<section class="sb-hero">
  <h1 class="sb-hero-title">A big, clear headline</h1>
  <p class="sb-hero-text">One or two sentences that say what your team does and why it matters.</p>
  <a href="#contact" class="btn btn-light">Get in touch</a>
</section>
<style>
.sb-hero{padding:calc(var(--section-space) * 1.4) 6%;text-align:center;background:linear-gradient(135deg,var(--color-primary) 0%,var(--color-secondary) 100%);color:var(--color-on-primary);}
.sb-hero-title{margin:0 0 18px 0;}
.sb-hero-text{font-size:calc(var(--fs-body) * 1.2);max-width:640px;margin:0 auto 32px auto;opacity:0.92;}
</style>` },
  {
    id: 'hero-split', label: 'Hero with picture', category: 'Heroes',
    content: styled(`
<section class="sb-section">
  <div class="sb-duo">
    <div><h1 class="sb-duo-title">Say what you do best</h1><p class="sb-lead">One or two sentences that tell visitors what they get and why it matters to them.</p>
      <div class="sb-buttons"><a href="#contact" class="btn btn-primary">Get started</a><a href="#about" class="btn btn-secondary">Learn more</a></div></div>
    <img class="sb-duo-img" src="${photo('Your picture')}" alt="Describe the image"/>
  </div>
</section>`, '.sb-duo-title{margin:0 0 18px 0;}', 'section', 'split', 'lead', 'buttons'),
  },
  {
    id: 'hero-photo', label: 'Hero on a photo', category: 'Heroes',
    content: styled(`
<section class="sb-hero-photo">
  <h1 class="sb-hero-photo-title">Let a picture set the mood</h1>
  <p class="sb-hero-photo-text">Pick your own photo under Fill in the Design tab. The tint keeps the words readable.</p>
  <a href="#contact" class="btn btn-light">Plan a visit</a>
</section>`,
      `.sb-hero-photo{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-end;min-height:560px;padding:var(--section-space) 6%;color:#ffffff;background-color:#23233a;background-image:linear-gradient(color-mix(in srgb,#14141c 45%,transparent),color-mix(in srgb,#14141c 45%,transparent)),url("${HILLS}");background-size:cover;background-position:center;}.sb-hero-photo-title{max-width:760px;margin:0 0 16px 0;}.sb-hero-photo-text{max-width:560px;margin:0 0 30px 0;font-size:calc(var(--fs-body) * 1.15);}`),
  },
  {
    id: 'hero-simple', label: 'Simple hero', category: 'Heroes',
    content: styled(`
<section class="sb-hero-simple">
  <p class="sb-eyebrow">Welcome</p>
  <h1 class="sb-hero-simple-title">A calm start with plenty of space</h1>
  <p class="sb-lead">Introduce yourself in a sentence or two, then invite people to read on.</p>
  <div class="sb-buttons"><a href="#contact" class="btn btn-primary">Get in touch</a><a href="#about" class="btn btn-secondary">See our work</a></div>
</section>`,
      `.sb-hero-simple{display:flex;flex-direction:column;align-items:center;text-align:center;padding:calc(var(--section-space) * 1.4) 6%;background:var(--color-surface);}.sb-hero-simple-title{max-width:820px;margin:0 0 18px 0;}.sb-eyebrow{margin:0 0 14px 0;color:var(--color-primary);font-weight:600;font-size:var(--fs-small);letter-spacing:.08em;text-transform:uppercase;}`, 'lead', 'buttons'),
  },
  { id: 'features', label: 'Three features', category: 'Features', content: `
<section class="sb-section" id="about">
  <h2 class="sb-section-title">What we do</h2>
  <div class="sb-grid3">
    <div class="sb-card"><h3 class="sb-card-title">First thing</h3><p class="sb-card-text">Short description of this point. Keep it to two or three lines.</p></div>
    <div class="sb-card"><h3 class="sb-card-title">Second thing</h3><p class="sb-card-text">Short description of this point. Keep it to two or three lines.</p></div>
    <div class="sb-card"><h3 class="sb-card-title">Third thing</h3><p class="sb-card-text">Short description of this point. Keep it to two or three lines.</p></div>
  </div>
</section>
<style>
.sb-section{padding:var(--section-space) 6%;background:var(--color-background);}
.sb-section-title{text-align:center;margin:0 0 44px 0;}
.sb-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;max-width:var(--content-width);margin:0 auto;}
.sb-card{padding:28px;border-radius:var(--radius-lg);background:var(--color-surface);border:1px solid var(--color-border);box-shadow:var(--shadow);}
.sb-card-title{margin:0 0 10px 0;}
.sb-card-text{margin:0;color:var(--color-muted);}
@media (max-width: 992px){.sb-grid3{grid-template-columns:1fr;}}
</style>` },
  {
    id: 'features-icons', label: 'Features with icons', category: 'Features',
    content: styled(`
<section class="sb-section" id="services">
  ${head('What you can count on', 'Six short points. Select an icon to pick another one.')}
  <div class="sb-grid-3">${times([['zap', 'Fast'], ['shield-check', 'Safe'], ['heart', 'Friendly'], ['leaf', 'Sustainable'], ['clock', 'On time'], ['sparkles', 'Well made']], ([i, t]) =>
    `<div class="sb-feature">${icon(i, 'sb-feature-icon')}<h3 class="sb-feature-title">${t}</h3><p class="sb-muted">Explain this point in one or two short lines.</p></div>`)}</div>
</section>`, '.sb-feature{padding:8px 0 20px 0;}.sb-feature-icon{padding:13px;margin:0 0 18px 0;border-radius:var(--radius);background:var(--color-primary-soft);font-size:24px;}.sb-feature-title{margin:0 0 8px 0;}', 'section', 'head', 'grid3', 'muted'),
  },
  {
    id: 'steps', label: 'Steps', category: 'Features',
    content: styled(`
<section class="sb-section">
  ${head('How it works', 'Show what happens, one step at a time.')}
  <div class="sb-grid-3">${times(['Tell us your idea', 'We make a plan', 'Enjoy the result'], (t, i) =>
    `<div class="sb-step"><p class="sb-step-number">${i + 1}</p><h3 class="sb-feature-title">${t}</h3><p class="sb-muted">Describe what happens in this step.</p></div>`)}</div>
</section>`, '.sb-step{text-align:center;}.sb-step-number{display:grid;place-items:center;width:52px;height:52px;margin:0 auto 18px auto;border-radius:50%;background:var(--color-primary);color:var(--color-on-primary);font-family:var(--font-heading);font-weight:700;font-size:22px;}.sb-feature-title{margin:0 0 8px 0;}', 'section', 'head', 'grid3', 'muted'),
  },
  { id: 'image-text', label: 'Image and text', category: 'Pictures and text', content: `
<section class="sb-split">
  <img class="sb-split-img" src="${placeholder(640, 440, 'Your image')}" alt="Describe the image"/>
  <div class="sb-split-body">
    <h2 class="sb-split-title">Tell your story</h2>
    <p class="sb-split-text">Use this space to explain something in more detail. Double-click the image to replace it with your own.</p>
    <a href="#contact" class="btn btn-primary">Learn more</a>
  </div>
</section>
<style>
.sb-split{display:flex;align-items:center;gap:48px;padding:var(--section-space) 6%;background:var(--color-background);flex-wrap:wrap;}
.sb-split-img{flex:1 1 360px;max-width:100%;border-radius:var(--radius-lg);box-shadow:var(--shadow);}
.sb-split-body{flex:1 1 320px;}
.sb-split-title{margin:0 0 16px 0;}
.sb-split-text{color:var(--color-muted);margin:0 0 26px 0;}
</style>` },
  {
    id: 'text-image', label: 'Text and image', category: 'Pictures and text',
    content: styled(`
<section class="sb-section">
  <div class="sb-duo">
    <div><h2 class="sb-duo-heading">Reasons to choose us</h2><p class="sb-lead">A short introduction, followed by the points that matter most.</p>
      <div class="sb-checks">${check('The first good reason')}${check('Another thing people like')}${check('Something only you offer')}</div><a href="#contact" class="btn btn-primary">Ask a question</a></div>
    <img class="sb-duo-img" src="${photo('Your image')}" alt="Describe the image"/>
  </div>
</section>`, '.sb-duo-heading{margin:0 0 16px 0;}', 'section', 'split', 'lead', 'checks'),
  },
  {
    id: 'gallery', label: 'Gallery', category: 'Pictures and text',
    content: styled(`
<section class="sb-section">
  ${head('Gallery', 'Visitors can click a picture to see it large.')}
  <div class="sb-gallery" data-sb-lightbox data-gjs-name="Pictures">${times([1, 2, 3, 4, 5, 6], (n) => `<img class="sb-gallery-img" src="${photo(`Picture ${n}`)}" alt="Picture ${n}"/>`)}</div>
</section>`, '.sb-gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;max-width:var(--content-width);margin:0 auto;}.sb-gallery-img{display:block;width:100%;aspect-ratio:4 / 3;object-fit:cover;border-radius:var(--radius);}@media (max-width: 992px){.sb-gallery{grid-template-columns:repeat(2,minmax(0,1fr));}}', 'section', 'head'),
  },
  {
    id: 'tabs', label: 'Tabs', category: 'Pictures and text',
    content: styled(`
<section class="sb-section">
  ${head('A closer look', 'Select a tab to edit what is inside it.')}
  <div class="sb-tabs" data-sb-tabs data-gjs-name="Tabs">
    <div class="sb-tab-list" data-gjs-name="Tab buttons">${times(['First', 'Second', 'Third'], (t, i) => `<button type="button" class="sb-tab" aria-selected="${i === 0}">${t} tab</button>`)}</div>
    ${times(['First', 'Second', 'Third'], (t) => `<div class="sb-tab-panel" data-gjs-name="${t} tab content"><h3 class="sb-feature-title">${t} topic</h3><p class="sb-muted">Write about this topic here. You can add pictures and buttons too.</p></div>`)}
  </div>
</section>`, '.sb-tabs{max-width:760px;margin:0 auto;}.sb-tab-list{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 24px 0;border-bottom:1px solid var(--color-border);}.sb-tab{padding:12px 18px;margin:0 0 -1px 0;border:0;border-bottom:3px solid transparent;background:none;color:var(--color-muted);font:inherit;font-weight:600;cursor:pointer;}.sb-tab[aria-selected="true"]{border-bottom-color:var(--color-primary);color:var(--color-text);}.sb-tab-panel{min-height:120px;}.sb-feature-title{margin:0 0 8px 0;}', 'section', 'head', 'muted'),
  },
  {
    id: 'stats', label: 'Numbers', category: 'People and proof',
    content: styled(`
<section class="sb-stats">
  <div class="sb-stats-grid">${times([['12', 'Years of work'], ['350+', 'Happy customers'], ['24', 'People in the team'], ['98%', 'Would come back']], ([n, t]) => `<div class="sb-stat"><p class="sb-stat-number">${n}</p><p class="sb-stat-text">${t}</p></div>`)}</div>
</section>`, '.sb-stats{padding:calc(var(--section-space) * .8) 6%;background:var(--color-primary);color:var(--color-on-primary);}.sb-stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:28px;max-width:var(--content-width);margin:0 auto;text-align:center;}.sb-stat-number{margin:0 0 4px 0;font-family:var(--font-heading);font-size:var(--fs-h2);font-weight:700;line-height:1.1;}.sb-stat-text{margin:0;opacity:.85;}@media (max-width: 992px){.sb-stats-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}'),
  },
  {
    id: 'testimonials', label: 'Testimonials', category: 'People and proof',
    content: styled(`
<section class="sb-section sb-quotes">
  <div class="sb-carousel" data-sb-carousel data-gjs-name="Slideshow">
    <div class="sb-track" data-gjs-name="Slides">${times([1, 2, 3], (n) => `<div class="sb-slide" data-gjs-name="Slide ${n}"><p class="sb-quote">“${['They listened, had good ideas and delivered on time.', 'Friendly people who know what they are doing.', 'We would choose them again without a second thought.'][n - 1]}”</p><p class="sb-quote-name">Name Surname</p><p class="sb-muted">Company</p></div>`)}</div>
    <div class="sb-arrows" data-gjs-name="Arrows"><button type="button" class="sb-arrow" data-sb-step="-1" aria-label="Previous">${icon('arrow-left')}</button><button type="button" class="sb-arrow" data-sb-step="1" aria-label="Next">${icon('arrow-right')}</button></div>
  </div>
</section>`, '.sb-quotes{background:var(--color-surface);}.sb-carousel{max-width:820px;margin:0 auto;}.sb-slide{padding:0 12px;text-align:center;}.sb-quote{margin:0 0 24px 0;font-family:var(--font-heading);font-size:var(--fs-h3);line-height:1.4;}.sb-quote-name{margin:0;font-weight:600;}.sb-arrows{display:flex;justify-content:center;gap:10px;margin:28px 0 0 0;}.sb-arrow{display:grid;place-items:center;width:44px;height:44px;padding:0;border:1px solid var(--color-border);border-radius:50%;background:var(--color-background);color:var(--color-text);cursor:pointer;}.sb-arrow .sb-icon{font-size:20px;color:inherit;}.sb-arrow:hover{border-color:var(--color-primary);}', 'section', 'muted'),
  },
  { id: 'team', label: 'Team', category: 'People and proof', content: `
<section class="sb-section sb-team">
  <h2 class="sb-section-title">Meet the team</h2>
  <div class="sb-team-grid">
    ${[1, 2, 3, 4]
      .map(
        () =>
          `<div class="sb-member"><img class="sb-avatar" src="${placeholder(240, 240, 'Photo')}" alt="Team member"/><h3 class="sb-member-name">Name Surname</h3><p class="sb-member-role">Role</p></div>`
      )
      .join('\n    ')}
  </div>
</section>
<style>
.sb-section{padding:var(--section-space) 6%;background:var(--color-background);}
.sb-section-title{text-align:center;margin:0 0 44px 0;}
.sb-team{background:var(--color-surface);}
.sb-team-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px;max-width:var(--content-width);margin:0 auto;}
.sb-member{text-align:center;}
.sb-avatar{width:150px;height:150px;border-radius:50%;object-fit:cover;}
.sb-member-name{margin:14px 0 4px 0;}
.sb-member-role{margin:0;color:var(--color-muted);}
</style>` },
  {
    id: 'logos', label: 'Logos', category: 'People and proof',
    content: styled(`
<section class="sb-logos">
  <p class="sb-logos-title">They work with us</p>
  <div class="sb-logos-row">${times([1, 2, 3, 4, 5], (n) => `<img class="sb-logos-img" src="${placeholder(280, 100, `Logo ${n}`, 32)}" alt="Logo ${n}"/>`)}</div>
</section>`, '.sb-logos{padding:calc(var(--section-space) * .6) 6%;background:var(--color-background);text-align:center;}.sb-logos-title{margin:0 0 24px 0;color:var(--color-muted);font-size:var(--fs-small);}.sb-logos-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:24px 44px;max-width:var(--content-width);margin:0 auto;}.sb-logos-img{height:44px;width:auto;opacity:.8;}'),
  },
  {
    id: 'faq', label: 'Questions', category: 'Questions and prices',
    content: styled(`
<section class="sb-section" id="questions">
  ${head('Frequently asked questions', 'Visitors click a question to open its answer.')}
  <div class="sb-faq" data-gjs-name="Questions">${times(['What do you offer?', 'How long does it take?', 'What does it cost?', 'How do I start?'], (q, i) => question(q, i === 0))}</div>
</section>`, '.sb-faq{max-width:760px;margin:0 auto;}' + FAQ_CSS, 'section', 'head'),
  },
  {
    id: 'pricing', label: 'Prices', category: 'Questions and prices',
    content: styled(`
<section class="sb-section" id="prices">
  ${head('Simple prices', 'Help people find the choice that suits them.')}
  <div class="sb-grid-3">${times([['Small', '€19'], ['Medium', '€39'], ['Large', '€79']], ([name, price], i) =>
    `<div class="sb-price${i === 1 ? ' sb-price-top' : ''}"><h3 class="sb-price-name">${name}</h3><p class="sb-price-amount">${price}</p><p class="sb-price-per">per month</p><div class="sb-checks">${check('What is included')}${check('Another thing')}${check('One more')}</div><a href="#contact" class="btn ${i === 1 ? 'btn-primary' : 'btn-secondary'} sb-price-btn">Choose ${name.toLowerCase()}</a></div>`)}</div>
</section>`, '.sb-price{display:flex;flex-direction:column;padding:32px 28px;border:1px solid var(--color-border);border-radius:var(--radius-lg);background:var(--color-background);}.sb-price-top{border:2px solid var(--color-primary);box-shadow:var(--shadow-lg);}.sb-price-name{margin:0 0 12px 0;}.sb-price-amount{margin:0;font-family:var(--font-heading);font-size:var(--fs-h2);font-weight:700;line-height:1.1;}.sb-price-per{margin:4px 0 24px 0;color:var(--color-muted);font-size:var(--fs-small);}.sb-price-btn{margin-top:auto;text-align:center;}', 'section', 'head', 'grid3', 'checks'),
  },
  { id: 'cta', label: 'Call to action', category: 'Invitations', content: `
<section class="sb-cta">
  <h2 class="sb-cta-title">Ready to work with us?</h2>
  <a href="#contact" class="btn btn-primary">Contact us</a>
</section>
<style>
.sb-cta{padding:var(--section-space) 6%;text-align:center;background:var(--color-text);color:var(--color-background);}
.sb-cta-title{margin:0 0 26px 0;}
</style>` },
  {
    id: 'cta-box', label: 'Call to action in a box', category: 'Invitations',
    content: styled(`
<section class="sb-section">
  <div class="sb-cta-box"><div><h2 class="sb-cta-box-title">Have a project in mind?</h2><p class="sb-cta-box-text">Tell us about it. We usually answer within a day.</p></div><a href="#contact" class="btn btn-light">Write to us</a></div>
</section>`, '.sb-cta-box{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:28px;max-width:var(--content-width);margin:0 auto;padding:52px 48px;border-radius:var(--radius-lg);background:linear-gradient(135deg,var(--color-primary) 0%,var(--color-secondary) 100%);color:var(--color-on-primary);}.sb-cta-box-title{margin:0 0 8px 0;}.sb-cta-box-text{margin:0;opacity:.9;}@media (max-width: 480px){.sb-cta-box{padding:36px 24px;}}', 'section'),
  },
  { id: 'contact', label: 'Contact details', category: 'Contact', content: `
<section class="sb-section" id="contact">
  <h2 class="sb-section-title">Contact</h2>
  <div class="sb-contact">
    <p class="sb-contact-line"><b>Email:</b> <a href="mailto:hello@example.com">hello@example.com</a></p>
    <p class="sb-contact-line"><b>Phone:</b> +00 000 000 000</p>
    <p class="sb-contact-line"><b>Address:</b> Street 1, City</p>
  </div>
</section>
<style>
.sb-section{padding:var(--section-space) 6%;background:var(--color-background);}
.sb-section-title{text-align:center;margin:0 0 44px 0;}
.sb-contact{max-width:520px;margin:0 auto;text-align:center;color:var(--color-muted);}
.sb-contact-line{margin:0 0 12px 0;}
</style>` },
  {
    id: 'contact-form', label: 'Contact form', category: 'Contact',
    content: styled(`
<section class="sb-section sb-contact-form" id="contact">
  <div class="sb-duo sb-duo-top">
    <div><h2 class="sb-duo-heading">Get in touch</h2><p class="sb-lead">Select the form and fill in “Send to” in the Design tab, so the messages reach you.</p>
      <div class="sb-checks">${times([['mail', 'hello@example.com'], ['phone', '+00 000 000 000'], ['map-pin', 'Street 1, City']], ([i, t]) => `<div class="sb-check">${icon(i, 'sb-check-icon')}<p class="sb-check-text">${t}</p></div>`)}</div></div>
    ${form('Send message')}
  </div>
</section>`, '.sb-contact-form{background:var(--color-surface);}.sb-duo-top{align-items:start;}.sb-duo-heading{margin:0 0 16px 0;}', 'section', 'split', 'lead', 'checks', 'form', 'field'),
  },
  {
    id: 'map', label: 'Map', category: 'Contact',
    content: styled(`
<section class="sb-section">
  ${head('Where to find us', 'Street 1, City')}
  <div class="sb-frame sb-map" ${MAP_ATTR}="Brussels"></div>
</section>`, '.sb-map{height:420px;aspect-ratio:auto;max-width:var(--content-width);margin:0 auto;}', 'section', 'head', 'frame'),
  },
  { id: 'footer', label: 'Footer', category: 'Footers', content: `
<footer class="sb-footer">
  <p class="sb-footer-text">© 2026 Your Team. All rights reserved.</p>
</footer>
<style>
.sb-footer{padding:28px 6%;text-align:center;background:var(--color-text);color:var(--color-background);font-size:var(--fs-small);}
.sb-footer-text{opacity:.7;}
.sb-footer-text{margin:0;}
</style>` },
  {
    id: 'footer-columns', label: 'Footer with columns', category: 'Footers',
    content: styled(`
<footer class="sb-foot">
  <div class="sb-foot-grid">
    <div><p class="sb-foot-logo">Your Team</p><p class="sb-foot-text">One line about who you are.</p>
      <div class="sb-social" data-gjs-name="Social links">${times([['facebook', 'Facebook'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn']], ([i, t]) => `<a href="#" class="sb-social-link" aria-label="${t}" data-gjs-name="${t} link">${icon(`social-${i}`)}</a>`)}</div></div>
    ${times([['Pages', ['Home', 'About', 'Contact']], ['Services', ['First service', 'Second service', 'Third service']], ['Contact', ['hello@example.com', '+00 000 000 000']]] as [string, string[]][], ([t, links]) => `<div class="sb-foot-col"><p class="sb-foot-title">${t}</p>${times(links, (l) => `<a href="#" class="sb-foot-link">${l}</a>`)}</div>`)}
  </div>
  <p class="sb-foot-end">© Your Team</p>
</footer>`, '.sb-foot{padding:calc(var(--section-space) * .8) 6% 28px 6%;background:var(--color-text);color:var(--color-background);font-size:var(--fs-small);}.sb-foot-grid{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:36px;max-width:var(--content-width);margin:0 auto;}.sb-foot-logo{margin:0 0 8px 0;font-family:var(--font-heading);font-weight:700;font-size:22px;}.sb-foot-text{margin:0 0 18px 0;opacity:.75;}.sb-social{display:flex;gap:14px;}.sb-social-link{color:inherit;}.sb-social-link .sb-icon{font-size:22px;color:inherit;}.sb-foot-col{display:flex;flex-direction:column;align-items:flex-start;gap:10px;}.sb-foot-title{margin:0 0 4px 0;font-weight:700;}.sb-foot-link{color:inherit;opacity:.75;text-decoration:none;}.sb-foot-link:hover{opacity:1;text-decoration:underline;}.sb-foot-end{max-width:var(--content-width);margin:36px auto 0 auto;padding:20px 0 0 0;border-top:1px solid color-mix(in srgb,currentColor 20%,transparent);opacity:.75;}@media (max-width: 992px){.sb-foot-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}@media (max-width: 480px){.sb-foot-grid{grid-template-columns:minmax(0,1fr);}}'),
  },
];

// ---------- Thumbnails (simple wireframes) ----------
const svg = (body: string) =>
  `<svg class="thumb" viewBox="0 0 120 64" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
const r = (x: number, y: number, w: number, h: number, o = 0.18, rx = 1.5, fill = 'currentColor') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" opacity="${o}"/>`;
const A = '#5b4cf5';


const T = {
  heading: svg(r(14, 24, 92, 14, 0.6, 2)),
  menu: svg(r(14, 29, 16, 6, 0.4) + r(36, 29, 18, 6, 0.4) + r(60, 29, 16, 6, 0.4) + r(90, 22, 16, 3, 0.7, 1.5, A) + r(90, 30.5, 16, 3, 0.7, 1.5, A) + r(90, 39, 16, 3, 0.7, 1.5, A)),
  text: svg(r(14, 18, 92, 4) + r(14, 26, 86, 4) + r(14, 34, 92, 4) + r(14, 42, 60, 4)),
  button: svg(r(34, 22, 52, 20, 1, 10, A)),
  image: svg(r(22, 10, 76, 44, 0.9, 3, '#c9c3ff') + `<path d="M30 48 L48 30 L62 42 L72 34 L90 48 Z" fill="#fff" opacity=".7"/>`),
  row: svg(r(10, 16, 100, 32, 0.06, 3) + r(16, 22, 26, 20, 0.2, 2) + r(47, 22, 26, 20, 0.2, 2) + r(78, 22, 26, 20, 0.2, 2)),
  cols2: svg(r(10, 12, 48, 40, 0.14, 3) + r(62, 12, 48, 40, 0.14, 3)),
  cols3: svg(r(8, 12, 32, 40, 0.14, 3) + r(44, 12, 32, 40, 0.14, 3) + r(80, 12, 32, 40, 0.14, 3)),
  spacer: svg(`<path d="M60 14 V50 M54 20 L60 14 L66 20 M54 44 L60 50 L66 44" stroke="currentColor" stroke-width="2" fill="none" opacity=".45"/>`),
  language: svg('<g font-family="sans-serif" font-size="20" text-anchor="middle"><text x="38" y="39" fill="#5b4cf5" font-weight="700">EN</text><text x="82" y="39" fill="currentColor" opacity=".6">ΕΛ</text></g><path d="M60 20v24" stroke="currentColor" opacity=".3"/>'),
  divider: svg(r(12, 31, 96, 2, 0.45, 1)),
  icon: svg('<path d="m60 14 5.6 11.4 12.6 1.8-9.1 8.9 2.1 12.5L60 42.700l-11.200 5.900 2.100-12.500-9.100-8.900 12.600-1.800Z" fill="none" stroke="#5b4cf5" stroke-width="3" stroke-linejoin="round"/>'),
  video: svg(r(22, 8, 76, 48, 0.85, 4, '#1d1d2b') + '<path d="M53 22v20l17-10z" fill="#fff"/>'),
  map: svg(r(22, 8, 76, 48, 0.12, 4) + '<path d="M60 18a9 9 0 0 0-9 9c0 7 9 16 9 16s9-9 9-16a9 9 0 0 0-9-9z" fill="#5b4cf5"/><circle cx="60" cy="27" r="3" fill="#fff"/>'),
  code: svg('<path d="M48 20 34 32l14 12M72 20l14 12-14 12M65 16 55 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>'),
  stack: svg(r(34, 8, 52, 48, 0.06, 3) + r(40, 13, 40, 10, 0.2, 2) + r(40, 27, 40, 10, 0.2, 2) + r(40, 41, 40, 10, 0.2, 2)),
  card: svg(r(32, 6, 56, 52, 0.12, 4) + r(40, 16, 28, 5, 0.5) + r(40, 28, 40, 3) + r(40, 35, 36, 3) + r(40, 42, 40, 3)),
  form: svg(r(32, 8, 56, 9, 0.16, 2) + r(32, 22, 56, 15, 0.16, 2) + r(32, 44, 26, 11, 1, 5.5, A)),
  field: svg(r(26, 18, 24, 4, 0.5) + r(26, 27, 68, 16, 0.16, 3)),
  question: svg(r(22, 14, 76, 12, 0.16, 2) + r(27, 18, 36, 4, 0.5) + r(22, 32, 70, 3) + r(22, 39, 60, 3) + '<path d="m86 18 3 3 3-3" stroke="currentColor" stroke-width="2" fill="none" opacity=".6"/>'),
};

const ELEMENT_BLOCKS: BlockDef[] = [
  { id: 'heading', label: 'Heading', category: ELEMENTS, thumb: T.heading, content: `<h2>Heading</h2>` },
  {
    id: 'text',
    label: 'Text',
    category: ELEMENTS,
    thumb: T.text,
    content: `<p>Write your text here. Double-click to edit it.</p>`,
  },
  {
    id: 'button',
    label: 'Button',
    category: ELEMENTS,
    thumb: T.button,
    content: `<a href="#" class="btn btn-primary">Button</a>`,
  },
  {
    id: 'image',
    label: 'Image',
    category: ELEMENTS,
    thumb: T.image,
    content: `<img src="${placeholder(800, 500, 'Image')}" alt="" style="display:block;max-width:100%;height:auto;border-radius:var(--radius);"/>`,
  },
  { id: 'icon', label: 'Icon', category: ELEMENTS, thumb: T.icon, content: icon('star') },
  { id: 'video', label: 'Video', category: ELEMENTS, thumb: T.video, content: styled(`<div class="sb-frame" ${VIDEO_ATTR}=""></div>`, '', 'frame') },
  {
    id: 'stack', label: 'Stack', category: ELEMENTS, thumb: T.stack,
    content: `<div style="display:flex;flex-direction:column;align-items:flex-start;gap:16px;padding:16px;min-height:80px;"></div>`,
  },
  {
    id: 'row',
    label: 'Row',
    category: ELEMENTS,
    thumb: T.row,
    content: `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:16px;min-height:80px;"></div>`,
  },
  {
    id: 'columns-2',
    label: '2 columns',
    category: ELEMENTS,
    thumb: T.cols2,
    content: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;padding:16px;"><div style="min-height:80px;"></div><div style="min-height:80px;"></div></div>`,
  },
  {
    id: 'columns-3',
    label: '3 columns',
    category: ELEMENTS,
    thumb: T.cols3,
    content: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px;padding:16px;"><div style="min-height:80px;"></div><div style="min-height:80px;"></div><div style="min-height:80px;"></div></div>`,
  },
  { id: 'spacer', label: 'Spacer', category: ELEMENTS, thumb: T.spacer, content: `<div style="height:48px;"></div>` },
  { id: 'divider', label: 'Divider', category: ELEMENTS, thumb: T.divider, content: `<hr style="border:0;border-top:1px solid var(--color-border);margin:24px 0;"/>` },
  {
    id: 'card', label: 'Card', category: ELEMENTS, thumb: T.card,
    content: styled(`<div class="sb-card" data-gjs-name="Card"><h3 class="sb-card-title">Card title</h3><p class="sb-card-text">A short text about this subject.</p></div>`, '.sb-card-title{margin:0 0 10px 0;}.sb-card-text{margin:0;color:var(--color-muted);}', 'card'),
  },
  {
    // Links in a row; on tablets and phones they fold into a menu button that opens them (runtime.ts).
    id: 'menu', label: 'Menu', category: ELEMENTS, thumb: T.menu,
    content: styled(`<div class="sb-fold" data-sb-menu data-gjs-name="Menu">${menuButton}<nav class="sb-menu" data-gjs-name="Menu links">${link('Home', 'index.html')}${link('About', '#about')}${link('Contact', '#contact')}</nav></div>`,
      '.sb-fold{display:inline-flex;align-items:center;max-width:100%;}.sb-menu{display:flex;align-items:center;gap:24px;}.sb-nav-link{color:var(--color-muted);text-decoration:none;}.sb-nav-link:hover{color:var(--color-primary);}'),
  },
  {
    id: 'language', label: 'Languages', category: ELEMENTS, thumb: T.language,
    content: styled(`<div class="sb-lang" data-gjs-name="Language switch">${[['en', 'EN', 'English'], ['el', 'ΕΛ', 'Ελληνικά']].map(([code, short, name]) => `<a href="lang:${code}" lang="${code}" title="${name}" class="sb-lang-link">${short}</a>`).join('')}</div>`,
      '.sb-lang{display:flex;flex-wrap:wrap;align-items:center;gap:14px;}.sb-lang-link{color:inherit;text-decoration:none;opacity:.7;}.sb-lang-link:hover{opacity:1;text-decoration:underline;}'),
  },
  { id: 'question', label: 'Question', category: ELEMENTS, thumb: T.question, content: styled(question('Your question?'), FAQ_CSS) },
  { id: 'form', label: 'Form', category: ELEMENTS, thumb: T.form, content: styled(form('Send'), '', 'form', 'field') },
  { id: 'field', label: 'Form field', category: ELEMENTS, thumb: T.field, content: styled(field('Your answer', CONTROLS.text), '', 'field') },
  { id: 'map-element', label: 'Map only', category: ELEMENTS, thumb: T.map, content: styled(`<div class="sb-frame" ${MAP_ATTR}=""></div>`, '', 'frame') },
  { id: 'embed', label: 'Embed code', category: ELEMENTS, thumb: T.code, content: `<div data-sb-code="" style="min-height:40px;"></div>` },
];

export const BLOCKS: BlockDef[] = [...SECTIONS, ...ELEMENT_BLOCKS];

// Name each section's root element, so Layers shows "Hero banner" instead of "Section".
// Sections belong directly on the page: dropped onto another section, they land above or below it.
for (const b of SECTIONS) b.content = b.content.replace(/^(\s*<[a-z0-9]+)/i, `$1 data-gjs-name="${b.label}" data-gjs-draggable='[data-gjs-type="wrapper"]'`);

export const blockById = (id: string) => BLOCKS.find((b) => b.id === id)!;
