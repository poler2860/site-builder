import type { Editor, Page } from 'grapesjs';

// Greek names in Latin letters (after accents are removed): "Επικοινωνία" → "epikoinonia".
const GREEK: Record<string, string> = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p',
  ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
};
const latin = (s: string) =>
  s
    .replace(/ου/g, 'ou')
    .replace(/([αεη])υ(?=[θκξπσςτφχψ]|$)/g, '$1f')
    .replace(/([αεη])υ/g, '$1v')
    .replace(/γ(?=[γξχ])/g, 'n')
    .replace(/(^|[^α-ω])μπ/g, '$1b')
    .replace(/[α-ως]/g, (c) => GREEK[c] ?? c);

export function slugify(s: string) {
  return (
    latin(
      String(s || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
    )
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'page'
  );
}

export const cleanFileName = (s: string) => slugify(String(s || '').trim().replace(/\.html?$/i, '')) + '.html';

export function pageFileName(editor: Editor, page: Page) {
  const set = page.get('fileName') as string | undefined;
  if (set) return set;
  return editor.Pages.getAll().indexOf(page) === 0 ? 'index.html' : cleanFileName(page.getName() || page.getId());
}

/** A file name no other page uses. */
export function freeFileName(editor: Editor, name: string, forPage?: Page) {
  const taken = new Set(editor.Pages.getAll().filter((p) => p !== forPage).map((p) => pageFileName(editor, p)));
  const file = cleanFileName(name);
  let free = file;
  for (let n = 2; taken.has(free); n++) free = file.replace(/\.html$/, `-${n}.html`);
  return free;
}
