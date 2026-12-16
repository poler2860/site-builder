// "Create a translation": a copy of a page for another language, paired with it, where only the words need replacing.

import type { Component, Editor, Page } from 'grapesjs';
import { flushEdits } from '../editor/flush';
import { linksTo, pageHref, readLink } from '../editor/pageLinks';
import { anchorId } from '../editor/styles';
import { isShared, makeShared, sharedFor } from '../editor/shared';
import { freeFileName } from '../export/fileNames';
import { languageName, pageLang, setTranslationOf, translationsOf } from './languages';

function each(c: Component, fn: (c: Component) => void) {
  fn(c);
  c.components().forEach((child: Component) => each(child, fn));
}

const hrefOf = (c: Component) => (c.get('tagName') === 'a' ? c.get('attributes')?.href : undefined);

export const translationName = (page: Page, lang: string) => `${page.getName()} (${languageName(lang)})`;

/** Copies get other anchor IDs ("contact" → "contact-2"), as an ID can be used only once in a project. */
function sameAnchor(page: Page, id: string) {
  let found = '';
  each(page.getMainComponent(), (c) => {
    const own = anchorId(c);
    if (own && (own === id || (own.startsWith(`${id}-`) && /^\d+$/.test(own.slice(id.length + 1))))) found ||= own;
  });
  return found;
}

/** Page background and other styles of the page itself. */
function copyPageStyles(editor: Editor, from: Component, to: Component) {
  to.setClass(from.getClasses());
  for (const rule of editor.Css.getRules(`#${from.getId()}`)) {
    editor.Css.setIdRule(to.getId(), { ...rule.getStyle() }, { mediaText: rule.get('mediaText'), stateText: rule.get('state') } as object);
  }
}

export function createTranslation(editor: Editor, source: Page, lang: string, typedName = ''): Page | undefined {
  if (pageLang(source) === lang || translationsOf(editor, source).some((p) => pageLang(p) === lang)) return undefined;
  flushEdits();
  const name = typedName.trim() || translationName(source, lang);
  const file = name === translationName(source, lang) ? `${source.getName()}-${lang}` : name;
  const page = editor.Pages.add({
    name, title: name, description: '', lang, address: '', translations: '', fileName: freeFileName(editor, file), component: '',
  }, { select: true });
  if (!page) return undefined;

  const from = source.getMainComponent();
  const body = page.getMainComponent();
  copyPageStyles(editor, from, body);
  const anchors = new Map<string, string>(); // in the source → in the copy
  const own: Component[] = []; // parts that are only on the new page
  for (const part of [...from.components().models]) {
    const shared = isShared(editor, part);
    const theirs = shared ? sharedFor(editor, part, lang) : undefined;
    if (theirs) {
      body.append(editor.Components.addSymbol(theirs)!);
      continue;
    }
    const [copy] = body.append(part.clone());
    // Shared parts always have the same words, so another language needs its own.
    if (shared) editor.Components.detachSymbol(copy);
    own.push(copy);
    const before: Component[] = [];
    const after: Component[] = [];
    each(part, (c) => before.push(c));
    each(copy, (c) => after.push(c));
    before.forEach((c, i) => anchorId(c) && after[i] && anchors.set(anchorId(c), after[i].getId()));
  }
  setTranslationOf(editor, page, source);

  // Links in the copy stay in its language where that page exists.
  for (const part of own) {
    each(part, (c) => {
      const link = readLink(editor, hrefOf(c), source);
      if (link.kind !== 'page' || !link.page) return;
      const target = link.page === source ? page : translationsOf(editor, link.page).find((p) => pageLang(p) === lang);
      if (!target) return c.addAttributes({ href: pageHref(link.page, link.section) });
      const section = link.section && (target === page ? anchors.get(link.section) : sameAnchor(target, link.section));
      c.addAttributes({ href: pageHref(target, section || '') });
    });
  }
  // Pages in this language linked to the original, as there was nothing else to link to.
  for (const { comp, section, from: on } of linksTo(editor, source)) {
    if (on === page || pageLang(on) !== lang) continue;
    comp.addAttributes({ href: pageHref(page, (section && anchors.get(section)) || '') });
  }

  // A shared header stays shared, between the pages in this language.
  from.components().models.forEach((part, i) => {
    const copy = body.components().at(i);
    if (copy && isShared(editor, part) && !isShared(editor, copy)) makeShared(editor, copy);
  });
  return page;
}
