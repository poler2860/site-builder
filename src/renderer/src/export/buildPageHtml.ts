import type { Editor, Page } from 'grapesjs';
import { fontIdsInCss } from '../editor/styles';
import { effectsFor } from '../library/effects';
import { themeCss, themeFontIds } from '../theme/css';
import { embeddedFontCss } from '../theme/fonts';
import type { SiteTheme } from '../theme/model';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function slugify(s: string) {
  return (
    String(s || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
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

/** Visible text of the page, to pick which font files (scripts) to embed. */
function pageText(html: string) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
}

/** One self-contained HTML document for a page: theme, fonts, CSS and JS inside. */
export async function buildPageHtml(editor: Editor, page: Page, theme: SiteTheme) {
  const comp = page.getMainComponent();
  let html = editor.getHtml({ component: comp });
  const css = editor.getCss({ component: comp }) || '';
  const effects = effectsFor(html);
  const js = [editor.getJs({ component: comp }) || '', effects.js].filter((s) => s.trim()).join('\n');
  if (!/^\s*<body/i.test(html)) html = `<body>${html}</body>`;

  const title = (page.get('title') as string) || page.getName() || 'Page';
  const fonts = await embeddedFontCss([...themeFontIds(theme), ...fontIdsInCss(css)], title + ' ' + pageText(html));
  const desc = page.get('description') as string | undefined;
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(title)}</title>`,
    desc ? `<meta name="description" content="${esc(desc)}">` : '',
    `<style>\n${[fonts, themeCss(theme), effects.css, css].filter(Boolean).join('\n').replace(/<\/style/gi, '<\\/style')}\n</style>`,
  ]
    .filter(Boolean)
    .join('\n');
  const script = js.trim() ? `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>\n` : '';
  html = html.replace(/<\/body>\s*$/i, script + '</body>');
  const lang = (page.get('lang') as string) || 'en';
  return `<!DOCTYPE html>\n<html lang="${esc(lang)}">\n<head>\n${head}\n</head>\n${html}\n</html>\n`;
}
