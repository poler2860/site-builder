// Starter content library. Milestone 5 replaces the sections with the full,
// theme-aware library; the colours already read theme variables with fallbacks.

export interface BlockDef {
  id: string;
  label: string;
  category: 'Sections' | 'Elements';
  thumb: string; // inline SVG
  content: string;
}

// ---------- Thumbnails (simple wireframes) ----------
const svg = (body: string) =>
  `<svg class="thumb" viewBox="0 0 120 64" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
const r = (x: number, y: number, w: number, h: number, o = 0.18, rx = 1.5, fill = 'currentColor') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" opacity="${o}"/>`;
const A = '#5b4cf5';

const T = {
  header: svg(r(0, 22, 120, 20, 0.06, 0) + r(8, 29, 22, 6, 0.5) + r(66, 30, 12, 4) + r(82, 30, 12, 4) + r(98, 30, 14, 4)),
  hero: svg(r(0, 0, 120, 64, 0.9, 0, A) + r(25, 16, 70, 7, 0.95, 2, '#fff') + r(35, 28, 50, 4, 0.6, 2, '#fff') + r(46, 40, 28, 9, 1, 4.5, '#fff')),
  features: svg(r(40, 8, 40, 5, 0.45) + [8, 44, 80].map((x) => r(x, 20, 32, 34, 0.1, 3) + r(x + 5, 27, 18, 4, 0.45) + r(x + 5, 35, 22, 3) + r(x + 5, 41, 20, 3)).join('')),
  imageText: svg(r(8, 10, 50, 44, 0.9, 3, '#c9c3ff') + r(66, 16, 40, 6, 0.5) + r(66, 27, 46, 3) + r(66, 33, 40, 3) + r(66, 43, 22, 7, 0.9, 3.5, A)),
  team: svg(r(42, 6, 36, 5, 0.45) + [10, 36, 62, 88].map((x) => `<circle cx="${x + 11}" cy="30" r="9" fill="#c9c3ff"/>` + r(x + 3, 44, 16, 3, 0.45) + r(x + 5, 50, 12, 2.5)).join('')),
  cta: svg(r(0, 8, 120, 48, 0.85, 0, '#1d1d2b') + r(30, 20, 60, 6, 0.9, 2, '#fff') + r(46, 33, 28, 9, 1, 4.5, '#fff')),
  contact: svg(r(42, 8, 36, 5, 0.45) + r(34, 22, 52, 4) + r(38, 31, 44, 4) + r(36, 40, 48, 4)),
  footer: svg(r(0, 34, 120, 22, 0.88, 0, '#111119') + r(36, 43, 48, 4, 0.5, 2, '#fff')),
  heading: svg(r(14, 24, 92, 14, 0.6, 2)),
  text: svg(r(14, 18, 92, 4) + r(14, 26, 86, 4) + r(14, 34, 92, 4) + r(14, 42, 60, 4)),
  button: svg(r(34, 22, 52, 20, 1, 10, A)),
  image: svg(r(22, 10, 76, 44, 0.9, 3, '#c9c3ff') + `<path d="M30 48 L48 30 L62 42 L72 34 L90 48 Z" fill="#fff" opacity=".7"/>`),
  row: svg(r(10, 16, 100, 32, 0.06, 3) + r(16, 22, 26, 20, 0.2, 2) + r(47, 22, 26, 20, 0.2, 2) + r(78, 22, 26, 20, 0.2, 2)),
  cols2: svg(r(10, 12, 48, 40, 0.14, 3) + r(62, 12, 48, 40, 0.14, 3)),
  cols3: svg(r(8, 12, 32, 40, 0.14, 3) + r(44, 12, 32, 40, 0.14, 3) + r(80, 12, 32, 40, 0.14, 3)),
  spacer: svg(`<path d="M60 14 V50 M54 20 L60 14 L66 20 M54 44 L60 50 L66 44" stroke="currentColor" stroke-width="2" fill="none" opacity=".45"/>`),
  divider: svg(r(12, 31, 96, 2, 0.45, 1)),
};

// Built-in placeholder image (works offline).
export const placeholder = (w: number, h: number, text: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect width="100%" height="100%" fill="#e9e6ff"/>` +
      `<text x="50%" y="50%" fill="#5b4cf5" font-family="sans-serif" font-size="${Math.round(Math.min(w, h) / 9)}" text-anchor="middle" dominant-baseline="middle">${text}</text></svg>`
  );

// Sections use the site theme (CSS variables and the .btn classes, see theme/css.ts),
// so changing Site styles restyles every section.

export const BLOCKS: BlockDef[] = [
  {
    id: 'header',
    label: 'Header',
    category: 'Sections',
    thumb: T.header,
    content: `
<header class="sb-header">
  <a href="index.html" class="sb-logo">Your Team</a>
  <nav class="sb-nav">
    <a href="index.html" class="sb-nav-link">Home</a>
    <a href="#about" class="sb-nav-link">About</a>
    <a href="#contact" class="sb-nav-link">Contact</a>
  </nav>
</header>
<style>
.sb-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:18px 6%;background:var(--color-background);border-bottom:1px solid var(--color-border);}
.sb-logo{font-family:var(--font-heading);font-weight:700;font-size:22px;color:var(--color-text);text-decoration:none;}
.sb-nav{display:flex;gap:24px;flex-wrap:wrap;}
.sb-nav-link{color:var(--color-muted);text-decoration:none;}
.sb-nav-link:hover{color:var(--color-primary);}
</style>`,
  },
  {
    id: 'hero',
    label: 'Hero banner',
    category: 'Sections',
    thumb: T.hero,
    content: `
<section class="sb-hero">
  <h1 class="sb-hero-title">A big, clear headline</h1>
  <p class="sb-hero-text">One or two sentences that say what your team does and why it matters.</p>
  <a href="#contact" class="btn btn-light">Get in touch</a>
</section>
<style>
.sb-hero{padding:calc(var(--section-space) * 1.4) 6%;text-align:center;background:linear-gradient(135deg,var(--color-primary) 0%,var(--color-secondary) 100%);color:var(--color-on-primary);}
.sb-hero-title{margin:0 0 18px 0;}
.sb-hero-text{font-size:calc(var(--fs-body) * 1.2);max-width:640px;margin:0 auto 32px auto;opacity:0.92;}
</style>`,
  },
  {
    id: 'features',
    label: 'Three features',
    category: 'Sections',
    thumb: T.features,
    content: `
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
</style>`,
  },
  {
    id: 'image-text',
    label: 'Image and text',
    category: 'Sections',
    thumb: T.imageText,
    content: `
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
</style>`,
  },
  {
    id: 'team',
    label: 'Team',
    category: 'Sections',
    thumb: T.team,
    content: `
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
.sb-team{background:var(--color-surface);}
.sb-team-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px;max-width:var(--content-width);margin:0 auto;}
.sb-member{text-align:center;}
.sb-avatar{width:150px;height:150px;border-radius:50%;object-fit:cover;}
.sb-member-name{margin:14px 0 4px 0;}
.sb-member-role{margin:0;color:var(--color-muted);}
</style>`,
  },
  {
    id: 'cta',
    label: 'Call to action',
    category: 'Sections',
    thumb: T.cta,
    content: `
<section class="sb-cta">
  <h2 class="sb-cta-title">Ready to work with us?</h2>
  <a href="#contact" class="btn btn-primary">Contact us</a>
</section>
<style>
.sb-cta{padding:var(--section-space) 6%;text-align:center;background:var(--color-text);color:var(--color-background);}
.sb-cta-title{margin:0 0 26px 0;}
</style>`,
  },
  {
    id: 'contact',
    label: 'Contact details',
    category: 'Sections',
    thumb: T.contact,
    content: `
<section class="sb-section" id="contact">
  <h2 class="sb-section-title">Contact</h2>
  <div class="sb-contact">
    <p class="sb-contact-line"><b>Email:</b> <a href="mailto:hello@example.com">hello@example.com</a></p>
    <p class="sb-contact-line"><b>Phone:</b> +00 000 000 000</p>
    <p class="sb-contact-line"><b>Address:</b> Street 1, City</p>
  </div>
</section>
<style>
.sb-contact{max-width:520px;margin:0 auto;text-align:center;color:var(--color-muted);}
.sb-contact-line{margin:0 0 12px 0;}
</style>`,
  },
  {
    id: 'footer',
    label: 'Footer',
    category: 'Sections',
    thumb: T.footer,
    content: `
<footer class="sb-footer">
  <p class="sb-footer-text">© 2026 Your Team. All rights reserved.</p>
</footer>
<style>
.sb-footer{padding:28px 6%;text-align:center;background:var(--color-text);color:var(--color-background);font-size:var(--fs-small);}
.sb-footer-text{opacity:.7;}
.sb-footer-text{margin:0;}
</style>`,
  },
  // ---------- Elements ----------
  { id: 'heading', label: 'Heading', category: 'Elements', thumb: T.heading, content: `<h2>Heading</h2>` },
  {
    id: 'text',
    label: 'Text',
    category: 'Elements',
    thumb: T.text,
    content: `<p>Write your text here. Double-click to edit it.</p>`,
  },
  {
    id: 'button',
    label: 'Button',
    category: 'Elements',
    thumb: T.button,
    content: `<a href="#" class="btn btn-primary">Button</a>`,
  },
  {
    id: 'image',
    label: 'Image',
    category: 'Elements',
    thumb: T.image,
    content: `<img src="${placeholder(800, 500, 'Image')}" alt="" style="display:block;max-width:100%;height:auto;border-radius:var(--radius);"/>`,
  },
  {
    id: 'row',
    label: 'Row',
    category: 'Elements',
    thumb: T.row,
    content: `<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;padding:16px;min-height:80px;"></div>`,
  },
  {
    id: 'columns-2',
    label: '2 columns',
    category: 'Elements',
    thumb: T.cols2,
    content: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;padding:16px;"><div style="min-height:80px;"></div><div style="min-height:80px;"></div></div>`,
  },
  {
    id: 'columns-3',
    label: '3 columns',
    category: 'Elements',
    thumb: T.cols3,
    content: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px;padding:16px;"><div style="min-height:80px;"></div><div style="min-height:80px;"></div><div style="min-height:80px;"></div></div>`,
  },
  { id: 'spacer', label: 'Spacer', category: 'Elements', thumb: T.spacer, content: `<div style="height:48px;"></div>` },
  { id: 'divider', label: 'Divider', category: 'Elements', thumb: T.divider, content: `<hr style="border:0;border-top:1px solid var(--color-border);margin:24px 0;"/>` },
];

// Name each section's root element, so Layers shows "Hero banner" instead of "Section".
for (const b of BLOCKS) {
  if (b.category === 'Sections') b.content = b.content.replace(/^(\s*<[a-z0-9]+)/i, `$1 data-gjs-name="${b.label}"`);
}

export const blockById = (id: string) => BLOCKS.find((b) => b.id === id)!;
