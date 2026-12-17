// Links. A link to a page is stored as "page:ID" or "page:ID#section", so it keeps working when the page is
// renamed; the export writes the real file name. "lang:el" is the page it is on, in another language.
// Plain "about.html" links (library, older projects) work too.

import type { Component, Editor, Page } from 'grapesjs';
import { pageFileName, slugify } from '../export/fileNames';
import { pageInLanguage } from '../project/languages';
import { cleanLink } from './links';
import { describe } from './names';
import { anchorId, renameId } from './styles';

const LANG_REF = /^lang:([a-z]{2,3}(?:-[a-z0-9]+)*)$/i;
const PAGE_REF = /^page:([^#]+)(?:#(.*))?$/;

export type Link =
  | { kind: 'none' }
  /** `page` is missing when it was deleted. `section` is empty for the top of the page. */
  | { kind: 'page'; page?: Page; section: string }
  /** `page` is missing when no page is in that language. */
  | { kind: 'language'; lang: string; page?: Page }
  | { kind: 'web' | 'email' | 'phone'; address: string };

export const pageHref = (page: Page, section = '') => `page:${page.getId()}${section ? `#${section}` : ''}`;

export const languageHref = (lang: string) => `lang:${lang}`;

/** What an address means on a page (by default the one on screen). */
export function readLink(editor: Editor, href: unknown, on = editor.Pages.getSelected()): Link {
  const v = typeof href === 'string' ? href.trim() : '';
  if (!v || v === '#') return { kind: 'none' };
  if (v.startsWith('#')) return { kind: 'page', page: on, section: v.slice(1) };
  const ref = PAGE_REF.exec(v);
  if (ref) return { kind: 'page', page: editor.Pages.get(ref[1]) ?? undefined, section: ref[2] ?? '' };
  const lang = LANG_REF.exec(v)?.[1].toLowerCase();
  if (lang) return { kind: 'language', lang, page: pageInLanguage(editor, on ?? undefined, lang) };
  const file = /^([\w-]+\.html)(?:#(.*))?$/i.exec(v);
  if (file) return { kind: 'page', page: editor.Pages.getAll().find((p) => pageFileName(editor, p) === file[1].toLowerCase()), section: file[2] ?? '' };
  if (/^mailto:/i.test(v)) return { kind: 'email', address: v.slice(7) };
  if (/^tel:/i.test(v)) return { kind: 'phone', address: v.slice(4) };
  return { kind: 'web', address: v };
}

/** Typed text → address to store. A page can be typed as its name or its file name. Null when it is not an address. */
export function typedHref(editor: Editor, input: string): string | null {
  const name = input.trim().toLowerCase();
  const named = editor.Pages.getAll().find((p) => p.getName().toLowerCase() === name);
  if (named) return pageHref(named);
  const href = cleanLink(input);
  const link = href ? readLink(editor, href) : null;
  return link?.kind === 'page' && link.page ? pageHref(link.page, link.section) : href;
}

/** Stored address → text to show in an address box, and what the exported page gets. */
export function shownHref(editor: Editor, href: string, on = editor.Pages.getSelected()): string {
  if (!PAGE_REF.test(href) && !LANG_REF.test(href)) return href;
  const link = readLink(editor, href, on);
  if (link.kind === 'language') return link.page ? pageFileName(editor, link.page) : '#';
  if (link.kind !== 'page' || !link.page) return '#'; // the page was deleted
  const section = link.section ? `#${link.section}` : '';
  return link.page === on && section ? section : pageFileName(editor, link.page) + section;
}

/** Real addresses in the HTML of an exported page: the published address of a page if it has one, else its file name. */
export const resolveLinks = (editor: Editor, page: Page, html: string) =>
  html.replace(/(<a\b[^>]*?\shref=")(page:[^"]*|lang:[^"]*|[\w-]+\.html(?:#[^"]*)?)"/gi, (_m, start: string, href: string) => {
    const link = readLink(editor, href, page);
    const found = (link.kind === 'page' || link.kind === 'language') && link.page;
    const section = link.kind === 'page' ? link.section : '';
    const address = found ? String(found.get('address') ?? '') : '';
    // For screen readers and search engines, and to mark the language the visitor is reading.
    const lang = link.kind === 'language' ? ` hreflang="${link.lang}"${found === page ? ' aria-current="true"' : ''}` : '';
    if (!address || (found === page && section)) return `${start}${shownHref(editor, href, page)}"${lang}`;
    return `${start}${address.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}${section ? `#${section}` : ''}"${lang}`;
  });

// ---- Links and sections in the project -----------------------------------------

function each(c: Component, fn: (c: Component) => void) {
  fn(c);
  c.components().forEach((child: Component) => each(child, fn));
}

const hrefOf = (c: Component) => (c.get('tagName') === 'a' ? c.get('attributes')?.href : undefined);

export interface PageLink {
  comp: Component;
  section: string;
  /** The page the link is on. */
  from: Page;
}

/** All links that go to a page. */
export function linksTo(editor: Editor, target: Page): PageLink[] {
  const found: PageLink[] = [];
  for (const page of editor.Pages.getAll()) {
    each(page.getMainComponent(), (comp) => {
      const link = readLink(editor, hrefOf(comp), page);
      if (link.kind === 'page' && link.page === target) found.push({ comp, section: link.section, from: page });
    });
  }
  return found;
}

/** Before a page gets another file name: links that use the old one point to the page itself from now on. */
export function pinLinks(editor: Editor, page: Page) {
  editor.UndoManager.skip(() => {
    for (const { comp, section } of linksTo(editor, page)) {
      if (!String(hrefOf(comp)).startsWith('#')) comp.addAttributes({ href: pageHref(page, section) });
    }
  });
}

/** "#contact" only works on its own page. Before a header goes on every page, its links name the page too. */
export function pinSectionLinks(root: Component, page: Page) {
  each(root, (c) => {
    const href = String(hrefOf(c) ?? '');
    if (/^#./.test(href)) c.addAttributes({ href: pageHref(page, href.slice(1)) });
  });
}

/** Change an anchor ID; links to it follow. */
export function renameAnchor(editor: Editor, comp: Component, id: string) {
  const old = anchorId(comp);
  const page = editor.Pages.getSelected();
  const links = old && page ? linksTo(editor, page).filter((l) => l.section === old) : [];
  if (!renameId(editor, comp, id)) return false;
  for (const l of links) l.comp.addAttributes({ href: pageHref(page!, id) });
  return true;
}

const words = (c: Component) => {
  const box = document.createElement('template');
  box.innerHTML = c.toHTML();
  return (box.content.textContent ?? '').replace(/\s+/g, ' ').trim();
};

export interface PageSection {
  comp: Component;
  label: string;
  /** Empty until something links to it. */
  id: string;
}

/** Places on a page a link can go to: its sections, and everything with an anchor ID. */
export function sectionsOf(page: Page): PageSection[] {
  const list: PageSection[] = [];
  const body = page.getMainComponent();
  each(body, (comp) => {
    const tag = String(comp.get('tagName') || '').toLowerCase();
    if (comp === body || comp.get('type') === 'textnode' || tag === 'header') return;
    const id = anchorId(comp);
    if (!id && comp.parent() !== body) return;
    let heading: Component | undefined;
    each(comp, (c) => void (heading ??= /^h[1-6]$/.test(String(c.get('tagName'))) ? c : undefined));
    const label = ((heading && words(heading)) || describe(comp).name).slice(0, 40);
    const same = list.filter((s) => s.label === label || s.label.startsWith(`${label} (`)).length;
    list.push({ comp, id, label: same ? `${label} (${same + 1})` : label });
  });
  return list;
}

/** The anchor ID of a section; gives it one, made from its words, when it has none. */
export function anchorOf(editor: Editor, section: PageSection): string {
  if (section.id) return section.id;
  const base = slugify(section.label).slice(0, 30).replace(/^(?=\d)/, 's-').replace(/-+$/, '');
  for (let n = 1; n < 100; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (renameId(editor, section.comp, id)) return id;
  }
  return '';
}
