// Shared headers and footers: edit one, and every page in the same language follows.
// Built on GrapesJS symbols: a hidden main copy plus one linked copy per page. Symbols keep words,
// pictures and structure in step; styles.ts does the same for styles, which belong to element IDs.

import type { Component, Editor, Page } from 'grapesjs';
import { flushEdits } from './flush';
import { pageLang } from '../project/languages';
import { pinSectionLinks } from './pageLinks';

const tagOf = (c: Component) => String(c.get('tagName') || '').toLowerCase();
const isElement = (c: Component) => c.get('type') !== 'textnode';

/** Headers and footers placed directly on the page can be shared. */
export const canShare = (c: Component) => ['header', 'footer'].includes(tagOf(c)) && c.parent()?.get('type') === 'wrapper';

export const isShared = (editor: Editor, c: Component) => editor.Components.getSymbolInfo(c).isSymbol;

/** The shared header or footer an element is part of. */
export function sharedRoot(editor: Editor, c: Component): Component | null {
  let cur: Component | undefined = c;
  while (cur && !editor.Components.getSymbolInfo(cur).isRoot) cur = cur.parent();
  return cur ?? null;
}

/** Put a copy at the top (header) or bottom (footer) of a page, in place of the one that is there. */
function place(editor: Editor, main: Component, page: Page) {
  const body = page.getMainComponent();
  const tag = tagOf(main);
  const old = body.components().models.find((c) => isElement(c) && tagOf(c) === tag);
  const at = old ? old.index() : tag === 'header' ? 0 : body.components().length;
  old?.remove();
  const copy = editor.Components.addSymbol(main);
  if (copy) body.append(copy, { at });
}

/** Start sharing an element. Returns the hidden main copy. */
export const makeShared = (editor: Editor, comp: Component) => editor.Components.addSymbol(comp);

/** The pages that would share with this one: those in the same language, as shared parts have the same words. */
export const sharingPages = (editor: Editor, page: Page) => editor.Pages.getAll().filter((p) => pageLang(p) === pageLang(page));

export function shareOnAllPages(editor: Editor, comp: Component) {
  flushEdits();
  const here = editor.Pages.getSelected();
  if (!here) return;
  pinSectionLinks(comp, here);
  const main = makeShared(editor, comp);
  if (!main) return;
  for (const page of sharingPages(editor, here)) if (page !== here) place(editor, main, page);
}

/** The shared header or footer that pages in a language use (`like` is a header or a footer). */
export function sharedFor(editor: Editor, like: Component | string, lang: string): Component | undefined {
  const tag = typeof like === 'string' ? like : tagOf(like);
  const pages = editor.Pages.getAll().filter((p) => pageLang(p) === lang);
  const used = new Set<Component>();
  for (const page of pages) {
    for (const c of page.getMainComponent().components().models) {
      const { isSymbol, main } = editor.Components.getSymbolInfo(c);
      if (isSymbol && main && isElement(c) && tagOf(c) === tag) used.add(main);
    }
  }
  return editor.Components.getSymbols().filter((main) => used.has(main)).pop();
}

/** Make the copy on this page independent. The other pages stay linked. */
export function stopSharing(editor: Editor, comp: Component) {
  flushEdits();
  editor.Components.detachSymbol(comp);
}

/** A new page starts with the shared header and footer of its language. */
export function addSharedTo(editor: Editor, page: Page) {
  for (const tag of ['header', 'footer']) {
    const main = sharedFor(editor, tag, pageLang(page));
    if (main) place(editor, main, page);
  }
}
