// Checks before export: things that work in the editor but not for visitors. Warnings only.

import type { Component, Editor, Page } from 'grapesjs';
import { readLink } from '../editor/pageLinks';
import { anchorId } from '../editor/styles';
import { languageName } from '../project/languages';

export type CheckKind = 'link' | 'form' | 'picture';

export interface Problem {
  kind: CheckKind;
  /** The same text for the same problem on every page, so they can be grouped. */
  message: string;
  page: Page;
  comp: Component;
}

/** One problem, wherever it is (a shared header has the same problem on every page). */
export interface ProblemGroup {
  kind: CheckKind;
  message: string;
  /** Where it is, in page order. */
  places: { page: Page; comp: Component }[];
}

function each(c: Component, fn: (c: Component) => void) {
  fn(c);
  c.components().forEach((child: Component) => each(child, fn));
}

const attrs = (c: Component) => (c.get('attributes') ?? {}) as Record<string, unknown>;
const tagOf = (c: Component) => String(c.get('tagName') || '').toLowerCase();

/** The words of an element, short, as a visitor reads them. */
export function wordsOf(c: Component, max = 40) {
  const box = document.createElement('template');
  box.innerHTML = c.toHTML();
  const words = (box.content.textContent ?? '').replace(/\s+/g, ' ').trim();
  return words.length > max ? `${words.slice(0, max - 1).trimEnd()}…` : words;
}

// ---- Pictures ------------------------------------------------------------------------

/** Descriptions the library and templates start with: they say nothing about the picture. */
const STAND_IN_ALT = /^(describe the image|picture( \d+)?|image|photo|logo( \d+)?|team member|your (image|picture))$/i;
/** The app's built-in placeholder picture (a lilac box with words on it). */
const isStandInPicture = (src: string) => src.startsWith('data:image/svg+xml') && /%23e9e6ff|#e9e6ff/i.test(src);

/** Marked as decoration: screen readers skip it, so it needs no description. */
export const isDecoration = (c: Component) => attrs(c).role === 'presentation' || attrs(c)['aria-hidden'] === 'true';

/** What is missing about a picture, or null when it is fine. */
export function pictureProblem(c: Component): string | null {
  if (tagOf(c) !== 'img') return null;
  const src = String(attrs(c).src ?? '');
  if (isStandInPicture(src)) return 'A sample picture is still there';
  if (isDecoration(c)) return null;
  const alt = String(attrs(c).alt ?? '').trim();
  if (!alt) return 'A picture has no description';
  if (STAND_IN_ALT.test(alt)) return `A picture still has the sample description “${alt}”`;
  return null;
}

// ---- Links -----------------------------------------------------------------------------

const hasAnchor = (page: Page, id: string) => {
  let found = false;
  each(page.getMainComponent(), (c) => void (found ||= anchorId(c) === id || attrs(c).id === id));
  return found;
};

/** What is wrong with a link when only `exported` pages are written, or null. */
export function linkProblem(editor: Editor, c: Component, on: Page, exported: Set<Page>): string | null {
  if (tagOf(c) !== 'a') return null;
  const link = readLink(editor, attrs(c).href, on);
  const name = wordsOf(c) || (attrs(c).title ? String(attrs(c).title) : '') || 'A link';
  const what = name === 'A link' ? name : `“${name}”`;
  switch (link.kind) {
    case 'none':
      return `${what} goes nowhere`;
    case 'language':
      if (!link.page) return `${what} goes to this page in ${languageName(link.lang)}, which does not exist yet`;
      if (!exported.has(link.page) && !link.page.get('address')) return `${what} goes to “${link.page.getName() || 'a page'}”, which is not in this export`;
      return null;
    case 'page': {
      if (!link.page) return `${what} goes to a page that was deleted`;
      const target = link.page.getName() || 'a page';
      if (link.section && !hasAnchor(link.page, link.section))
        return link.page === on ? `${what} goes to a part of this page that is gone` : `${what} goes to a part of “${target}” that is gone`;
      // A page with a published address is reached there, wherever this file goes.
      if (!exported.has(link.page) && !link.page.get('address')) return `${what} goes to “${target}”, which is not in this export`;
      return null;
    }
    default:
      return link.address.trim() ? null : `${what} goes nowhere`;
  }
}

// ---- All of it -------------------------------------------------------------------------

/** Problems on the pages being exported. */
export function checkPages(editor: Editor, pages: Page[]): Problem[] {
  const exported = new Set(pages);
  const found: Problem[] = [];
  for (const page of pages) {
    each(page.getMainComponent(), (comp) => {
      const add = (kind: CheckKind, message: string | null) => message && found.push({ kind, message, page, comp });
      add('link', linkProblem(editor, comp, page, exported));
      if (tagOf(comp) === 'form' && !String(attrs(comp).action ?? '').trim()) add('form', 'A form does not send anywhere');
      add('picture', pictureProblem(comp));
    });
  }
  return found;
}

/** How to fix it, in a sentence. */
export function fixFor(kind: CheckKind, message: string) {
  if (kind === 'form') return 'Select it and fill in “Send to” in the Design tab.';
  if (kind === 'picture')
    return message.startsWith('A sample picture')
      ? 'Select it and use “Replace picture” in the Design tab.'
      : 'Select it and write a description in the Design tab, or turn on “Decoration only”.';
  if (message.endsWith('which does not exist yet')) return 'Create a translation of this page (Pages list), or remove the link.';
  if (message.endsWith('which is not in this export')) return 'Export that page too, or give it a published address in its page settings.';
  return 'Select it and choose where it goes in the Design tab.';
}

const ORDER: CheckKind[] = ['link', 'form', 'picture'];

/** The same problem in many places becomes one entry: links first, then forms, then pictures. */
export function groupProblems(problems: Problem[]): ProblemGroup[] {
  const groups = new Map<string, ProblemGroup>();
  for (const p of problems) {
    const key = `${p.kind}\n${p.message}`;
    const g = groups.get(key) ?? { kind: p.kind, message: p.message, places: [] };
    g.places.push({ page: p.page, comp: p.comp });
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** Open the page and select the element, scrolled into view. */
export function showPlace(editor: Editor, page: Page, comp: Component) {
  const reveal = () => {
    editor.select(comp);
    comp.getEl()?.scrollIntoView({ block: 'center' });
  };
  if (editor.Pages.getSelected() === page) return reveal();
  editor.once('canvas:frame:load:body', () => requestAnimationFrame(reveal));
  editor.Pages.select(page);
}
