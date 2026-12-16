// Languages of pages, and which pages are translations of each other.
// Translations share a `translations` value: a group with one page per language.

import type { Editor, Page } from 'grapesjs';

export const LANGUAGES = ['en', 'el', 'bg', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'ro', 'sq', 'sr', 'sv', 'tr', 'uk', 'ar', 'zh'];

export const languageName = (code: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
};

export const pageLang = (page: Page) => String(page.get('lang') || 'en');

const groupOf = (page: Page) => String(page.get('translations') ?? '');

/** The same page in other languages. */
export function translationsOf(editor: Editor, page: Page): Page[] {
  const group = groupOf(page);
  return group ? editor.Pages.getAll().filter((p) => p !== page && groupOf(p) === group) : [];
}

/** Why a page in this language cannot be a translation of `other`; undefined when it can. */
export function translationProblem(editor: Editor, page: Page, lang: string, other: Page): string | undefined {
  const same = [other, ...translationsOf(editor, other)].find((p) => p !== page && pageLang(p) === lang);
  if (!same) return undefined;
  return same === other
    ? `“${other.getName()}” is also in ${languageName(lang)}. Translations need different languages.`
    : `“${other.getName()}” already has a translation in ${languageName(lang)}: “${same.getName()}”.`;
}

/** Make a page a translation of another one, or of none. */
export function setTranslationOf(editor: Editor, page: Page, other: Page | undefined) {
  const now = translationsOf(editor, page);
  // Nothing to change. A page left alone keeps its group, so undoing the deletion of the other page pairs them again.
  if (other ? now.includes(other) : !now.length) return;
  let group = '';
  if (other) {
    group = groupOf(other) || `t-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setGroup(other, group);
  }
  setGroup(page, group);
}

function setGroup(page: Page, translations: string) {
  // Undo can only put back a value that was there before.
  if (page.get('translations') === undefined) page.set({ translations: '' }, { silent: true });
  page.set({ translations });
}

/**
 * Addresses of a page in all its languages, itself included, for search engines.
 * They only accept full web addresses, so pages without a published address are left out.
 */
export function languageAddresses(editor: Editor, page: Page): { lang: string; address: string }[] {
  const own = String(page.get('address') ?? '');
  if (!own) return [];
  const list = [page, ...translationsOf(editor, page)]
    .map((p) => ({ lang: pageLang(p), address: String(p.get('address') ?? '') }))
    .filter((p) => p.address);
  return list.length > 1 ? list : [];
}

/**
 * Where a switch to a language goes from a page: the page itself if it is in that language, else its translation,
 * else the home page in that language. Undefined when no page is in that language.
 */
export function pageInLanguage(editor: Editor, from: Page | undefined, lang: string): Page | undefined {
  const pages = editor.Pages.getAll();
  const version = (p: Page | undefined) => p && [p, ...translationsOf(editor, p)].find((t) => pageLang(t) === lang);
  return version(from) ?? version(pages[0]) ?? pages.find((p) => pageLang(p) === lang);
}
