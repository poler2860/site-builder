import type { Editor, Page } from 'grapesjs';
import { resolveLinks } from '../editor/pageLinks';
import { fontIdsInCss } from '../editor/styles';
import { languageAddresses, pageLang } from '../project/languages';
import { pageAddress } from '../project/pageInfo';
import { getSiteInfo } from '../project/siteInfo';
import { runtimeFor } from '../library/runtime';
import { themeCss, themeFontIds } from '../theme/css';
import { embeddedFontCss } from '../theme/fonts';
import type { SiteTheme } from '../theme/model';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Visible text of the page, to pick which font files (scripts) to embed. */
function pageText(html: string) {
  return html.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
}

/** One self-contained HTML document for a page: theme, fonts, CSS and JS inside. */
export async function buildPageHtml(editor: Editor, page: Page, theme: SiteTheme) {
  const comp = page.getMainComponent();
  let html = resolveLinks(editor, page, editor.getHtml({ component: comp }));
  const css = editor.getCss({ component: comp }) || '';
  const runtime = runtimeFor(html);
  const js = [editor.getJs({ component: comp }) || '', runtime.js].filter((s) => s.trim()).join('\n');
  if (!/^\s*<body/i.test(html)) html = `<body>${html}</body>`;

  const title = (page.get('title') as string) || page.getName() || 'Page';
  const fonts = await embeddedFontCss([...themeFontIds(theme), ...fontIdsInCss(css)], title + ' ' + pageText(html));
  const desc = page.get('description') as string | undefined;
  const address = pageAddress(page);
  const { icon } = getSiteInfo();
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(title)}</title>`,
    desc ? `<meta name="description" content="${esc(desc)}">` : '',
    address ? `<link rel="canonical" href="${esc(address)}">` : '',
    ...languageAddresses(editor, page).map((l) => `<link rel="alternate" hreflang="${esc(l.lang)}" href="${esc(l.address)}">`),
    icon ? `<link rel="icon" type="image/png" href="${esc(icon)}">` : '',
    `<style>\n${[fonts, themeCss(theme), runtime.css, css].filter(Boolean).join('\n').replace(/<\/style/gi, '<\\/style')}\n</style>`,
  ]
    .filter(Boolean)
    .join('\n');
  const script = js.trim() ? `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>\n` : '';
  html = html.replace(/<\/body>\s*$/i, script + '</body>');
  return `<!DOCTYPE html>\n<html lang="${esc(pageLang(page))}">\n<head>\n${head}\n</head>\n${html}\n</html>\n`;
}
