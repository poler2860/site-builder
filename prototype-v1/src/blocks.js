// Ready-made page sections for non-coders. Each block brings its own CSS
// (inside <style>), which GrapesJS turns into editable style rules.
// Built-in placeholder image (no internet needed). Replace it with a real photo.
const ph = (w, h, text) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect width="100%" height="100%" fill="#e8e6fd"/>` +
      `<text x="50%" y="50%" fill="#5b4cf0" font-family="sans-serif" font-size="${Math.round(Math.min(w, h) / 9)}" text-anchor="middle" dominant-baseline="middle">${text}</text></svg>`
  );

window.SB_SECTION_BLOCKS = [
  {
    id: 'sb-header',
    label: 'Header + menu',
    media: '<i class="fa fa-bars fa-2x"></i>',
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
.sb-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:18px 6%;background:#ffffff;border-bottom:1px solid #e8e8ef;}
.sb-logo{font-weight:700;font-size:22px;color:#1d1d2b;text-decoration:none;}
.sb-nav{display:flex;gap:24px;flex-wrap:wrap;}
.sb-nav-link{color:#44445a;text-decoration:none;font-size:16px;}
.sb-nav-link:hover{color:#5b4cf0;}
</style>`,
  },
  {
    id: 'sb-hero',
    label: 'Hero banner',
    media: '<i class="fa fa-flag fa-2x"></i>',
    content: `
<section class="sb-hero">
  <h1 class="sb-hero-title">A big, clear headline</h1>
  <p class="sb-hero-text">One or two sentences that say what your team does and why it matters.</p>
  <a href="#contact" class="sb-btn">Get in touch</a>
</section>
<style>
.sb-hero{padding:110px 6%;text-align:center;background:linear-gradient(135deg,#5b4cf0 0%,#8e5cf7 100%);color:#ffffff;}
.sb-hero-title{font-size:52px;line-height:1.1;margin:0 0 18px 0;font-weight:700;}
.sb-hero-text{font-size:20px;max-width:640px;margin:0 auto 32px auto;opacity:0.92;line-height:1.5;}
.sb-btn{display:inline-block;padding:14px 30px;border-radius:999px;background:#ffffff;color:#3b2fd0;font-weight:600;text-decoration:none;}
.sb-btn:hover{opacity:0.9;}
@media (max-width: 480px){.sb-hero{padding:70px 6%;}.sb-hero-title{font-size:34px;}.sb-hero-text{font-size:17px;}}
</style>`,
  },
  {
    id: 'sb-features',
    label: '3 features',
    media: '<i class="fa fa-th-large fa-2x"></i>',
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
.sb-section{padding:80px 6%;background:#ffffff;}
.sb-section-title{font-size:36px;text-align:center;margin:0 0 44px 0;color:#1d1d2b;}
.sb-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;max-width:1100px;margin:0 auto;}
.sb-card{padding:28px;border-radius:16px;background:#f5f5fb;}
.sb-card-title{margin:0 0 10px 0;font-size:20px;color:#1d1d2b;}
.sb-card-text{margin:0;color:#55556a;line-height:1.6;}
@media (max-width: 992px){.sb-grid3{grid-template-columns:1fr;}}
</style>`,
  },
  {
    id: 'sb-image-text',
    label: 'Image + text',
    media: '<i class="fa fa-picture-o fa-2x"></i>',
    content: `
<section class="sb-split">
  <img class="sb-split-img" src="${ph(640,440,'Your image')}" alt="Describe the image"/>
  <div class="sb-split-body">
    <h2 class="sb-split-title">Tell your story</h2>
    <p class="sb-split-text">Use this space to explain something in more detail. Double-click the image to replace it with your own.</p>
    <a href="#contact" class="sb-btn-dark">Learn more</a>
  </div>
</section>
<style>
.sb-split{display:flex;align-items:center;gap:48px;padding:80px 6%;background:#ffffff;flex-wrap:wrap;}
.sb-split-img{flex:1 1 360px;max-width:100%;border-radius:16px;}
.sb-split-body{flex:1 1 320px;}
.sb-split-title{font-size:34px;margin:0 0 16px 0;color:#1d1d2b;}
.sb-split-text{font-size:17px;line-height:1.7;color:#55556a;margin:0 0 26px 0;}
.sb-btn-dark{display:inline-block;padding:13px 28px;border-radius:999px;background:#5b4cf0;color:#ffffff;font-weight:600;text-decoration:none;}
</style>`,
  },
  {
    id: 'sb-team',
    label: 'Team members',
    media: '<i class="fa fa-users fa-2x"></i>',
    content: `
<section class="sb-section sb-team">
  <h2 class="sb-section-title">Meet the team</h2>
  <div class="sb-team-grid">
    <div class="sb-member"><img class="sb-avatar" src="${ph(240,240,'Photo')}" alt="Team member"/><h3 class="sb-member-name">Name Surname</h3><p class="sb-member-role">Role</p></div>
    <div class="sb-member"><img class="sb-avatar" src="${ph(240,240,'Photo')}" alt="Team member"/><h3 class="sb-member-name">Name Surname</h3><p class="sb-member-role">Role</p></div>
    <div class="sb-member"><img class="sb-avatar" src="${ph(240,240,'Photo')}" alt="Team member"/><h3 class="sb-member-name">Name Surname</h3><p class="sb-member-role">Role</p></div>
    <div class="sb-member"><img class="sb-avatar" src="${ph(240,240,'Photo')}" alt="Team member"/><h3 class="sb-member-name">Name Surname</h3><p class="sb-member-role">Role</p></div>
  </div>
</section>
<style>
.sb-team{background:#f7f7fc;}
.sb-team-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:28px;max-width:1100px;margin:0 auto;}
.sb-member{text-align:center;}
.sb-avatar{width:150px;height:150px;border-radius:50%;object-fit:cover;}
.sb-member-name{margin:14px 0 4px 0;font-size:19px;color:#1d1d2b;}
.sb-member-role{margin:0;color:#77778a;}
</style>`,
  },
  {
    id: 'sb-cta',
    label: 'Call to action',
    media: '<i class="fa fa-bullhorn fa-2x"></i>',
    content: `
<section class="sb-cta">
  <h2 class="sb-cta-title">Ready to work with us?</h2>
  <a href="#contact" class="sb-btn">Contact us</a>
</section>
<style>
.sb-cta{padding:70px 6%;text-align:center;background:#1d1d2b;color:#ffffff;}
.sb-cta-title{font-size:32px;margin:0 0 26px 0;}
</style>`,
  },
  {
    id: 'sb-contact',
    label: 'Contact details',
    media: '<i class="fa fa-envelope fa-2x"></i>',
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
.sb-contact{max-width:520px;margin:0 auto;text-align:center;font-size:18px;color:#44445a;}
.sb-contact-line{margin:0 0 12px 0;}
</style>`,
  },
  {
    id: 'sb-footer',
    label: 'Footer',
    media: '<i class="fa fa-window-minimize fa-2x"></i>',
    content: `
<footer class="sb-footer">
  <p class="sb-footer-text">© 2026 Your Team. All rights reserved.</p>
</footer>
<style>
.sb-footer{padding:28px 6%;text-align:center;background:#111119;color:#a0a0b4;font-size:14px;}
.sb-footer-text{margin:0;}
</style>`,
  },
  {
    id: 'sb-button',
    label: 'Button',
    category: 'Basic',
    media: '<i class="fa fa-hand-pointer-o fa-2x"></i>',
    content: '<a href="#" class="sb-btn-dark">Button</a>',
  },
];

window.SB_STARTER_HTML = (blocks) =>
  ['sb-header', 'sb-hero', 'sb-features', 'sb-image-text', 'sb-cta', 'sb-contact', 'sb-footer']
    .map((id) => blocks.find((b) => b.id === id).content)
    .join('\n');
