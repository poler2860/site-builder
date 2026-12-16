// What a page says about itself: title, description, language, file name and published address.

import type { Editor, Page } from 'grapesjs';
import { pinLinks } from '../editor/pageLinks';
import { pageLang, setTranslationOf, translationProblem, translationsOf } from './languages';
import { cleanFileName, freeFileName, pageFileName } from '../export/fileNames';

export interface PageInfo {
  name: string;
  /** Empty: the page name is used. */
  title: string;
  description: string;
  lang: string;
  /** ID of a page that is the same page in another language, or empty. */
  translationOf: string;
  /** The home page is always index.html. */
  fileName: string;
  /** Where the page is on the internet, when the host does not keep the file name. */
  address: string;
}

const text = (page: Page, key: string) => String(page.get(key) ?? '');
export const isHomePage = (editor: Editor, page: Page) => editor.Pages.getAll().indexOf(page) === 0;
export const pageAddress = (page: Page) => text(page, 'address');

export const pageInfo = (editor: Editor, page: Page): PageInfo => ({
  name: page.getName(),
  title: text(page, 'title') === page.getName() ? '' : text(page, 'title'),
  description: text(page, 'description'),
  lang: pageLang(page),
  translationOf: translationsOf(editor, page)[0]?.getId() ?? '',
  fileName: pageFileName(editor, page),
  address: pageAddress(page),
});

/** A typed web address, completed with https://. Null when it is not one. */
export function cleanAddress(input: string): string | null {
  const v = input.trim();
  if (!v) return '';
  const full = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  if (/\s/.test(v) || !URL.canParse(full)) return null;
  const url = new URL(full);
  if (!/^https?:$/.test(url.protocol) || !/[^.]\.[^.]/.test(url.hostname) || url.username) return null;
  url.hash = '';
  return url.href;
}

export type PageErrors = Partial<Record<keyof PageInfo, string>>;

export function checkPageInfo(editor: Editor, page: Page, info: PageInfo): PageErrors {
  const errors: PageErrors = {};
  if (!info.name.trim()) errors.name = 'Give the page a name.';
  if (!isHomePage(editor, page)) {
    const file = cleanFileName(info.fileName);
    const other = editor.Pages.getAll().find((p) => p !== page && pageFileName(editor, p) === file);
    if (!info.fileName.trim()) errors.fileName = 'Give the file a name.';
    else if (other) errors.fileName = `The page “${other.getName()}” already uses ${file}.`;
  }
  const other = info.translationOf ? editor.Pages.get(info.translationOf) : undefined;
  if (other) errors.translationOf = translationProblem(editor, page, info.lang, other);
  const address = cleanAddress(info.address);
  if (address === null) errors.address = 'Use a full web address, like https://example.com/about';
  else if (address && editor.Pages.getAll().some((p) => p !== page && pageAddress(p) === address)) errors.address = 'Another page already has this address.';
  return errors;
}

/** Store checked settings, as one undo step. Links keep going to the page. */
export function savePageInfo(editor: Editor, page: Page, info: PageInfo) {
  const name = info.name.trim();
  const next: Record<string, string> = {
    name,
    title: info.title.trim() || name,
    description: info.description.replace(/\s+/g, ' ').trim(),
    lang: info.lang,
    address: cleanAddress(info.address) ?? '',
    ...(isHomePage(editor, page) ? {} : { fileName: cleanFileName(info.fileName) }),
  };
  if (next.fileName && next.fileName !== pageFileName(editor, page)) pinLinks(editor, page);
  // Undo can only put back values that were there before, so missing ones are filled in first.
  page.set({ title: name, description: '', lang: pageLang(page), address: '', fileName: pageFileName(editor, page), ...page.attributes }, { silent: true });
  page.set(next);
  setTranslationOf(editor, page, editor.Pages.get(info.translationOf) ?? undefined);
}

/** Rename from the Pages list. The file name follows, and so does the title unless it was written by hand. */
export function renamePage(editor: Editor, page: Page, input: string) {
  const name = input.trim();
  const info = pageInfo(editor, page);
  if (!name || name === info.name) return;
  savePageInfo(editor, page, { ...info, name, fileName: freeFileName(editor, name, page) });
}
