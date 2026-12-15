/* Site Builder: a visual page editor (GrapesJS) that exports every page as
 * one self-contained HTML file (CSS and JS inside), ready to upload. */
(function () {
  'use strict';

  const STORAGE_KEY = 'sitebuilder-project-v1';

  // ---------- Fonts ----------
  const GOOGLE_FONTS = [
    { label: 'Inter', family: "'Inter', sans-serif", q: 'Inter:wght@400;600;700' },
    { label: 'Poppins', family: "'Poppins', sans-serif", q: 'Poppins:wght@400;600;700' },
    { label: 'Montserrat', family: "'Montserrat', sans-serif", q: 'Montserrat:wght@400;600;700' },
    { label: 'Roboto', family: "'Roboto', sans-serif", q: 'Roboto:wght@400;500;700' },
    { label: 'Open Sans', family: "'Open Sans', sans-serif", q: 'Open+Sans:wght@400;600;700' },
    { label: 'Lora', family: "'Lora', serif", q: 'Lora:wght@400;600;700' },
    { label: 'Playfair Display', family: "'Playfair Display', serif", q: 'Playfair+Display:wght@400;700' },
  ];
  const SYSTEM_FONTS = [
    { label: 'System default', family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { label: 'Arial', family: 'Arial, Helvetica, sans-serif' },
    { label: 'Georgia', family: 'Georgia, serif' },
    { label: 'Times New Roman', family: "'Times New Roman', Times, serif" },
    { label: 'Courier New', family: "'Courier New', Courier, monospace" },
  ];
  const fontsUrl = (list) =>
    'https://fonts.googleapis.com/css2?' + list.map((f) => 'family=' + f.q).join('&') + '&display=swap';

  // ---------- Helpers ----------
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'page';
  const cleanFileName = (s) => {
    let base = String(s || '').trim().replace(/\.html?$/i, '');
    return slugify(base) + '.html';
  };

  let toastTimer;
  function toast(msg) {
    const el = $('#sb-toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // GrapesJS cleans HTML passed to Modal.open, so we insert our own element afterwards.
  function openModal(title, el) {
    editor.Modal.open({ title, content: '' });
    const box = editor.Modal.getContentEl();
    box.innerHTML = '';
    box.appendChild(el);
  }

  function download(name, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const readAsDataURL = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });

  // Big photos are resized (max 1920px) and compressed so the exported HTML stays small.
  async function shrinkImage(file) {
    const original = await readAsDataURL(file);
    if (/svg|gif/.test(file.type) || file.size < 300 * 1024) return original;
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = original;
    });
    const max = 1920;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const smaller = c.toDataURL('image/webp', 0.82);
    return smaller.length < original.length ? smaller : original;
  }

  const plugin = (name) => {
    const p = window[name];
    return p && p.default ? p.default : p;
  };

  // ---------- Our own plugin: blocks, link-to-page trait ----------
  function siteBuilderPlugin(editor) {
    const bm = editor.Blocks;
    window.SB_SECTION_BLOCKS.forEach((b) => {
      bm.add(b.id, { label: b.label, media: b.media, content: b.content, category: b.category || 'Sections' });
    });

    // "Go to page" dropdown on links.
    editor.TraitManager.addType('sb-page-link', {
      createInput() {
        const el = document.createElement('select');
        el.style.cssText = 'width:100%;background:transparent;color:inherit;border:none;padding:4px 0;font:inherit;';
        return el;
      },
      onUpdate({ elInput, component }) {
        const href = component.getAttributes().href || '';
        const opts = ['<option value="">— choose a page —</option>'].concat(
          editor.Pages.getAll().map((p) => {
            const f = pageFileName(p);
            return `<option value="${esc(f)}" style="color:#000">${esc(p.get('name') || f)}</option>`;
          })
        );
        elInput.innerHTML = opts.join('');
        elInput.value = editor.Pages.getAll().some((p) => pageFileName(p) === href) ? href : '';
      },
      onEvent({ elInput, component }) {
        if (elInput.value) component.addAttributes({ href: elInput.value });
      },
    });

    editor.DomComponents.addType('link', {
      model: {
        defaults: {
          traits: [
            { type: 'sb-page-link', name: 'sb-page', label: 'Go to page', changeProp: true },
            { type: 'text', name: 'href', label: 'Or address', placeholder: 'https://… or #section' },
            { type: 'text', name: 'title', label: 'Tooltip' },
            { type: 'checkbox', name: 'target', label: 'New tab', valueTrue: '_blank', valueFalse: '' },
          ],
        },
      },
    });
  }

  // ---------- Pages ----------
  function pageFileName(page) {
    const set = page.get('fileName');
    if (set) return set;
    const all = page.em ? page.em.Pages.getAll() : editor.Pages.getAll();
    return all.indexOf(page) === 0 ? 'index.html' : cleanFileName(page.get('name') || page.getId());
  }

  // ---------- Starter project ----------
  const BASE_STYLE =
    "<style>body{font-family:'Inter',sans-serif;color:#1d1d2b;margin:0;}img{max-width:100%;}</style>";
  const starterProject = {
    pages: [
      {
        id: 'home',
        name: 'Home',
        fileName: 'index.html',
        title: 'Home',
        component: BASE_STYLE + window.SB_STARTER_HTML(window.SB_SECTION_BLOCKS),
      },
    ],
  };

  // ---------- Init editor ----------
  // GrapesJS prefers `projectData` over saved work, so pass the starter only on first use.
  let hasSavedWork = false;
  try {
    hasSavedWork = !!localStorage.getItem(STORAGE_KEY);
  } catch (e) {}

  const editor = grapesjs.init({
    container: '#gjs',
    height: '100%',
    fromElement: false,
    jsInHtml: false, // we add the JS ourselves, inside <body>
    cssIcons: '', // icon font is bundled, no internet needed
    projectData: hasSavedWork ? undefined : starterProject,
    storageManager: {
      type: 'local',
      autosave: true,
      autoload: true,
      stepsBeforeSave: 1,
      options: { local: { key: STORAGE_KEY } },
    },
    canvas: { styles: [fontsUrl(GOOGLE_FONTS)] },
    assetManager: {
      upload: false,
      autoAdd: true,
      uploadText: 'Drop images here or click to choose (big photos are shrunk automatically)',
      async uploadFile(ev) {
        const files = (ev.dataTransfer || ev.target).files;
        for (const f of files) {
          if (!f.type.startsWith('image/')) continue;
          try {
            const src = await shrinkImage(f);
            editor.AssetManager.add({ src, name: f.name, type: 'image' });
          } catch (e) {
            toast('Could not read ' + f.name);
          }
        }
      },
    },
    plugins: [
      siteBuilderPlugin,
      (ed) => plugin('gjs-blocks-basic')(ed, { flexGrid: true, category: 'Basic' }),
      (ed) => plugin('grapesjs-plugin-forms')(ed, { category: 'Forms' }),
      (ed) => plugin('grapesjs-navbar')(ed, { label: 'Menu (mobile)', block: { category: 'Extra' } }),
      (ed) => plugin('grapesjs-tabs')(ed, { tabsBlock: { category: 'Extra' } }),
      (ed) => plugin('grapesjs-custom-code')(ed, { blockCustomCode: { category: 'Extra', label: 'Embed code' } }),
      (ed) => plugin('grapesjs-style-bg')(ed, {}),
      (ed) => plugin('grapesjs-parser-postcss')(ed, {}),
      (ed) =>
        plugin('grapesjs-preset-webpage')(ed, {
          blocks: ['link-block', 'quote', 'text-basic'],
          modalImportTitle: 'Import HTML into this page',
          modalImportLabel:
            '<div style="margin-bottom:10px;font-size:13px;">Paste HTML (with &lt;style&gt;) below. It replaces everything on the current page.</div>',
          modalImportContent: (ed2) => ed2.getHtml() + '<style>' + ed2.getCss() + '</style>',
        }),
    ],
  });
  window.editor = editor; // handy for debugging in the browser console

  // ---------- Export ----------
  function buildPageHtml(page) {
    const comp = page.getMainComponent();
    let html = editor.getHtml({ component: comp });
    const css = editor.getCss({ component: comp }) || '';
    const js = editor.getJs({ component: comp }) || '';
    if (!/^\s*<body/i.test(html)) html = '<body>' + html + '</body>';

    const used = GOOGLE_FONTS.filter((f) => css.includes(f.label));
    const title = page.get('title') || page.get('name') || 'Page';
    const desc = page.get('description');
    const head = [
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${esc(title)}</title>`,
      desc ? `<meta name="description" content="${esc(desc)}">` : '',
      used.length
        ? '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
          '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
          `<link rel="stylesheet" href="${fontsUrl(used)}">`
        : '',
      `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`,
    ]
      .filter(Boolean)
      .join('\n');
    const script = js.trim() ? `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>\n` : '';
    html = html.replace(/<\/body>\s*$/i, script + '</body>');
    const lang = page.get('lang') || 'en';
    return `<!DOCTYPE html>\n<html lang="${esc(lang)}">\n<head>\n${head}\n</head>\n${html}\n</html>\n`;
  }

  function exportCurrentPage() {
    const page = editor.Pages.getSelected();
    download(pageFileName(page), buildPageHtml(page), 'text/html');
    toast('Downloaded ' + pageFileName(page));
  }

  async function exportAllPages() {
    const zip = new JSZip();
    const names = new Set();
    editor.Pages.getAll().forEach((p) => {
      let name = pageFileName(p);
      while (names.has(name)) name = name.replace(/\.html$/, '-2.html');
      names.add(name);
      zip.file(name, buildPageHtml(p));
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    download('website.zip', blob);
    toast('Downloaded website.zip with ' + names.size + ' page(s)');
  }

  // ---------- Project file (backup / share between computers) ----------
  function saveProjectFile() {
    const data = { app: 'site-builder', version: 1, savedAt: new Date().toISOString(), project: editor.getProjectData() };
    const stamp = new Date().toISOString().slice(0, 10);
    download(`website-project-${stamp}.json`, JSON.stringify(data), 'application/json');
    toast('Project file saved. Keep it safe — you can open it on any computer.');
  }

  function openProjectFile(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const parsed = JSON.parse(r.result);
        const project = parsed.project || parsed;
        if (!project.pages) throw new Error('No pages');
        editor.loadProjectData(project);
        editor.store();
        renderPages();
        toast('Project opened');
      } catch (e) {
        alert('This file is not a Site Builder project file.');
      }
    };
    r.readAsText(file);
  }

  // ---------- Page UI ----------
  const pageSelect = $('#sb-page-select');

  function renderPages() {
    const sel = editor.Pages.getSelected();
    pageSelect.innerHTML = editor.Pages.getAll()
      .map((p) => `<option value="${esc(p.getId())}">${esc(p.get('name') || p.getId())} (${esc(pageFileName(p))})</option>`)
      .join('');
    if (sel) pageSelect.value = sel.getId();
  }

  function sharedChromeHtml() {
    // Copy header/nav and footer from the current page so a new page matches.
    const wrapper = editor.Pages.getSelected().getMainComponent();
    const kids = wrapper.components().filter((c) => c.get('type') !== 'textnode');
    const tag = (c) => (c.get('tagName') || '').toLowerCase();
    const header = kids.find((c) => tag(c) === 'header' || tag(c) === 'nav');
    const footer = [...kids].reverse().find((c) => tag(c) === 'footer');
    return { header: header ? header.toHTML() : '', footer: footer ? footer.toHTML() : '' };
  }

  function pageForm({ page, isNew }) {
    const el = document.createElement('form');
    el.className = 'sb-form';
    const name = page ? page.get('name') || '' : '';
    const file = page ? pageFileName(page) : '';
    el.innerHTML = `
      <label>Page name (only shown here)
        <input name="name" required value="${esc(name)}" placeholder="e.g. About us"></label>
      <label>File name
        <input name="fileName" value="${esc(file)}" placeholder="about-us.html">
        <span class="sb-hint">Upload uses this name. Links to this page point to it. The home page is usually <b>index.html</b>.</span></label>
      <label>Browser tab title
        <input name="title" value="${esc(page ? page.get('title') || '' : '')}" placeholder="About us – Your Team"></label>
      <label>Short description (for Google)
        <textarea name="description" rows="2">${esc(page ? page.get('description') || '' : '')}</textarea></label>
      ${isNew ? '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="copyChrome" checked style="width:auto"> Copy header and footer from the current page</label>' : ''}
      <div class="sb-actions">
        <button type="button" class="sb-btn" data-cancel>Cancel</button>
        <button type="submit" class="sb-btn primary">${isNew ? 'Create page' : 'Save'}</button>
      </div>`;
    const nameIn = el.querySelector('[name=name]');
    const fileIn = el.querySelector('[name=fileName]');
    let fileTouched = !isNew;
    fileIn.addEventListener('input', () => (fileTouched = true));
    nameIn.addEventListener('input', () => {
      if (!fileTouched) fileIn.value = cleanFileName(nameIn.value);
    });
    el.querySelector('[data-cancel]').onclick = () => editor.Modal.close();
    el.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(el);
      const props = {
        name: fd.get('name').trim(),
        fileName: cleanFileName(fd.get('fileName') || fd.get('name')),
        title: fd.get('title').trim() || fd.get('name').trim(),
        description: fd.get('description').trim(),
      };
      const clash = editor.Pages.getAll().find((p) => p !== page && pageFileName(p) === props.fileName);
      if (clash) {
        alert(`Another page already uses the file name "${props.fileName}". Choose a different one.`);
        return;
      }
      if (isNew) {
        const chrome = fd.get('copyChrome') ? sharedChromeHtml() : { header: '', footer: '' };
        const body =
          chrome.header +
          `<section class="sb-section"><h2 class="sb-section-title">${esc(props.name)}</h2>` +
          `<p style="text-align:center">Drag sections from the right panel onto the page.</p></section>` +
          chrome.footer;
        const newPage = editor.Pages.add({ ...props, component: body });
        editor.Pages.select(newPage);
      } else {
        page.set(props);
        editor.store();
      }
      editor.Modal.close();
      renderPages();
    };
    openModal(isNew ? 'New page' : 'Page settings', el);
    setTimeout(() => nameIn.focus(), 50);
  }

  function deletePage() {
    const page = editor.Pages.getSelected();
    if (editor.Pages.getAll().length <= 1) {
      alert('A website needs at least one page.');
      return;
    }
    if (!confirm(`Delete the page "${page.get('name')}"? This cannot be undone (unless you have a saved project file).`)) return;
    const other = editor.Pages.getAll().find((p) => p !== page);
    editor.Pages.select(other);
    editor.Pages.remove(page);
    renderPages();
  }

  function showHelp() {
    const el = document.createElement('div');
    el.className = 'sb-help';
    el.innerHTML = `
      <h3>Build a page</h3>
      <ul>
        <li>Open the <b>blocks</b> panel (the <b>+</b> icon, top right) and drag <b>Sections</b> onto the page.</li>
        <li>Double-click text to edit it. Double-click an image to replace it.</li>
        <li>Select something, then use the <b>paint brush</b> panel to change colours, sizes, fonts and spacing.</li>
        <li>Use the screen icons at the top to check <b>tablet</b> and <b>mobile</b>. Changes made there only apply to that screen size.</li>
        <li>The <b>layers</b> panel (stacked icon) shows the page structure. Use it to select hard-to-click items.</li>
      </ul>
      <h3>Links between pages</h3>
      <ul><li>Select a link or button, open the <b>gear</b> panel, and pick a page in <b>Go to page</b>.</li></ul>
      <h3>Saving</h3>
      <ul>
        <li>Your work is saved automatically in <b>this browser on this computer</b>.</li>
        <li>Use <b>Save project</b> to keep a backup file or move work to another computer. Use <b>Open project</b> to load it.</li>
      </ul>
      <h3>Publishing</h3>
      <ul>
        <li><b>Download page</b> gives one HTML file with everything inside. Upload that file.</li>
        <li><b>All pages (.zip)</b> gives every page at once. Unzip it before uploading.</li>
        <li>Forms cannot send anything without a form service. Set the form's <b>Action</b> to a service address (for example Formspree).</li>
      </ul>`;
    openModal('How to use Site Builder', el);
  }

  // ---------- Wire up ----------
  editor.on('load', () => {
    // Make sure every page has a file name.
    editor.Pages.getAll().forEach((p) => {
      if (!p.get('fileName')) p.set('fileName', pageFileName(p));
    });

    // Font list in the style panel.
    const ff = editor.StyleManager.getProperty('typography', 'font-family');
    if (ff) {
      const opts = SYSTEM_FONTS.concat(GOOGLE_FONTS).map((f) => ({ id: f.family, label: f.label }));
      if (ff.setOptions) ff.setOptions(opts);
      else ff.set('options', opts);
    }

    // Toolbar above the page: drop buttons the top bar already has, add plain-language tooltips.
    const pn = editor.Panels;
    ['undo', 'redo', 'preview'].forEach((id) => pn.removeButton('options', id));
    const tips = {
      'sw-visibility': 'Show/hide outlines of boxes',
      fullscreen: 'Full screen',
      'export-template': 'View the code',
      'gjs-open-import-webpage': 'Import HTML (replaces this page)',
      'canvas-clear': 'Empty this page',
    };
    Object.entries(tips).forEach(([id, title]) => {
      const b = pn.getButton('options', id);
      if (b) b.set('attributes', { title });
    });

    // Only the "Sections" block group starts open.
    editor.Blocks.getCategories().each((c) => c.set('open', c.get('id') === 'Sections'));
    const blocksBtn = editor.Panels.getButton('views', 'open-blocks');
    if (blocksBtn) blocksBtn.set('active', true);

    renderPages();
  });

  ['page:add', 'page:remove', 'page:select', 'page:update'].forEach((ev) => editor.on(ev, renderPages));
  editor.on('storage:end:store', () => {
    $('#sb-status').textContent = 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });
  editor.on('storage:error', (err) => {
    $('#sb-status').textContent = 'Not saved!';
    toast('Browser storage is full or blocked. Use "Save project" to keep a file.');
    console.error(err);
  });

  pageSelect.addEventListener('change', () => editor.Pages.select(pageSelect.value));
  $('#sb-page-add').onclick = () => pageForm({ page: null, isNew: true });
  $('#sb-page-settings').onclick = () => pageForm({ page: editor.Pages.getSelected(), isNew: false });
  $('#sb-page-del').onclick = deletePage;
  $('#sb-undo').onclick = () => editor.UndoManager.undo();
  $('#sb-redo').onclick = () => editor.UndoManager.redo();
  $('#sb-preview').onclick = () => editor.runCommand('core:preview');
  $('#sb-save').onclick = saveProjectFile;
  $('#sb-open').onclick = () => $('#sb-file').click();
  $('#sb-file').onchange = (e) => {
    const f = e.target.files[0];
    if (f && confirm('Opening a project replaces what is in the editor now. Continue?')) openProjectFile(f);
    e.target.value = '';
  };
  $('#sb-export').onclick = exportCurrentPage;
  $('#sb-export-all').onclick = exportAllPages;
  $('#sb-help').onclick = showHelp;

  editor.Keymaps.add('sb:save', '⌘+s, ctrl+s', () => {
    editor.store();
    toast('Saved in this browser');
  }, { prevent: true });

  window.SB = { buildPageHtml, pageFileName };
})();
