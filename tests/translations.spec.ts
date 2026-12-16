import { test, expect, type Page } from '@playwright/test';
import type { Editor, Page as SitePage } from 'grapesjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeSiteFile } from '../src/main/siteFile';
import { languageAddresses, setTranslationOf, translationProblem, translationsOf } from '../src/renderer/src/project/languages';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

// ---- The rules, without the app ------------------------------------------------

/** Just enough of a site: pages with a name, a language and maybe an address. */
function site(...pages: [name: string, lang: string, address?: string][]) {
  const all = pages.map(([name, lang, address]) => {
    const data: Record<string, unknown> = { lang, address };
    return { getName: () => name, get: (k: string) => data[k], set: (v: object) => void Object.assign(data, v) } as unknown as SitePage;
  });
  return { editor: { Pages: { getAll: () => all } } as unknown as Editor, pages: all };
}
const names = (list: SitePage[]) => list.map((p) => p.getName());

test.describe('rules', () => {
  test('a pair works in both directions', () => {
    const { editor, pages: [en, el, other] } = site(['Home', 'en'], ['Αρχική', 'el'], ['About', 'en']);
    expect(translationsOf(editor, en)).toEqual([]);
    setTranslationOf(editor, el, en);
    expect(names(translationsOf(editor, en))).toEqual(['Αρχική']);
    expect(names(translationsOf(editor, el))).toEqual(['Home']);
    expect(translationsOf(editor, other)).toEqual([]);
  });

  test('a third language joins the same group', () => {
    const { editor, pages: [en, el, de] } = site(['Home', 'en'], ['Αρχική', 'el'], ['Start', 'de']);
    setTranslationOf(editor, el, en);
    setTranslationOf(editor, de, el);
    expect(names(translationsOf(editor, en))).toEqual(['Αρχική', 'Start']);
    setTranslationOf(editor, de, en); // already together: stays as it is
    expect(names(translationsOf(editor, de))).toEqual(['Home', 'Αρχική']);
  });

  test('moving to another page leaves the old pair', () => {
    const { editor, pages: [home, about, el] } = site(['Home', 'en'], ['About', 'en'], ['Σελίδα', 'el']);
    setTranslationOf(editor, el, home);
    setTranslationOf(editor, el, about);
    expect(translationsOf(editor, home)).toEqual([]);
    expect(names(translationsOf(editor, about))).toEqual(['Σελίδα']);
  });

  test('leaving does not break the others', () => {
    const { editor, pages: [en, el, de] } = site(['Home', 'en'], ['Αρχική', 'el'], ['Start', 'de']);
    setTranslationOf(editor, el, en);
    setTranslationOf(editor, de, en);
    setTranslationOf(editor, en, undefined);
    expect(translationsOf(editor, en)).toEqual([]);
    expect(names(translationsOf(editor, el))).toEqual(['Start']);
    setTranslationOf(editor, en, undefined); // twice is fine
    expect(names(translationsOf(editor, el))).toEqual(['Start']);
  });

  test('one page per language', () => {
    const { editor, pages: [home, about, el, el2] } = site(['Home', 'en'], ['About', 'en'], ['Αρχική', 'el'], ['Άλλη', 'el']);
    expect(translationProblem(editor, about, 'en', home)).toContain('“Home” is also in English');
    expect(translationProblem(editor, el, 'el', home)).toBeUndefined();
    setTranslationOf(editor, el, home);
    expect(translationProblem(editor, el, 'el', home)).toBeUndefined(); // itself does not count
    expect(translationProblem(editor, el2, 'el', home)).toContain('already has a translation in Greek: “Αρχική”');
    expect(translationProblem(editor, el2, 'de', home)).toBeUndefined();
  });

  test('search engines only get full addresses, and only when there are two', () => {
    const { editor, pages: [en, el, de] } = site(['Home', 'en', 'https://x.gr/'], ['Αρχική', 'el', 'https://x.gr/el'], ['Start', 'de']);
    expect(languageAddresses(editor, en)).toEqual([]);
    setTranslationOf(editor, de, en);
    expect(languageAddresses(editor, en)).toEqual([]);
    setTranslationOf(editor, el, en);
    expect(languageAddresses(editor, en)).toEqual([{ lang: 'en', address: 'https://x.gr/' }, { lang: 'el', address: 'https://x.gr/el' }]);
    expect(languageAddresses(editor, de)).toEqual([]);
  });
});

// ---- In the app ----------------------------------------------------------------

test.describe('app', () => {
  test.describe.configure({ mode: 'serial' });
  const work = tempDir('translations');
  const shots = process.env.SHOTS_DIR;
  let app: Launched['app'];
  let win: Page;
  const dialog = () => win.getByRole('dialog', { name: 'Page settings' });
  const field = (name: string) => dialog().getByLabel(name, { exact: true });
  const chosen = () => field('Translation of').locator('option:checked');
  const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
  const badge = (name: string) => row(name).locator('.page-lang');
  const button = (name: string) => win.getByRole('button', { name, exact: true });
  const settings = async (name: string) => {
    await row(name).hover();
    await button(`Settings of ${name}`).click();
    await expect(dialog()).toBeVisible();
  };
  const close = async (how: 'Save' | 'Cancel') => {
    await dialog().getByRole('button', { name: how }).click();
    await expect(dialog()).toBeHidden();
  };
  const addPage = async (name: string, lang: string) => {
    await button('Add page').first().click();
    await win.waitForTimeout(300);
    await settings((await win.locator('.page-row .tree-name').last().innerText()).trim());
    await field('Page name').fill(name);
    await field('File name').fill(name);
    await field('Language').selectOption(lang);
    await close('Save');
  };
  const exportHtml = async (name: string) => {
    const path = join(work, name);
    await answerSaveDialog(app, path);
    await menu(app, 'File', 'Export…');
    await expect(win.locator('.toast', { hasText: `Exported ${name}` })).toBeVisible();
    return readFileSync(path, 'utf8');
  };
  const alternates = (html: string) => [...html.matchAll(/<link rel="alternate" hreflang="(\w+)" href="([^"]*)">/g)].map((m) => [m[1], m[2]]);

  test.beforeAll(async () => {
    ({ app, win } = await launch(join(work, 'data')));
    await openTemplate(win);
    await win.waitForTimeout(500);
    await win.getByRole('tab', { name: 'Pages' }).click();
  });
  test.afterAll(async () => {
    if (app) await closeApp(app);
  });

  test('a site with one page does not ask for a translation', async () => {
    await settings('Home');
    await expect(field('Translation of')).toHaveCount(0);
    await close('Cancel');
  });

  test('pairing shows on both pages', async () => {
    await addPage('Αρχική', 'el');
    await expect(badge('Αρχική')).toHaveCount(0);
    await settings('Αρχική');
    await expect(chosen()).toHaveText('No other page');
    await field('Translation of').selectOption({ label: 'Home (English)' });
    if (shots) await win.waitForTimeout(400);
    if (shots) await win.screenshot({ path: join(shots, 'translation.png') });
    await close('Save');
    await expect(badge('Αρχική')).toHaveText('el');
    await expect(badge('Home')).toHaveText('en');
    await settings('Home');
    await expect(chosen()).toHaveText('Αρχική (Greek)');
    await close('Cancel');
  });

  test('pairing is one undo step', async () => {
    await button('Undo').click();
    await expect(win.locator('.page-lang')).toHaveCount(0);
    await expect(row('Αρχική')).toBeVisible();
    await button('Redo').click();
    await expect(win.locator('.page-lang')).toHaveCount(2);
  });

  test('cancel changes nothing', async () => {
    await settings('Home');
    await field('Translation of').selectOption('');
    await close('Cancel');
    await expect(win.locator('.page-lang')).toHaveCount(2);
  });

  test('a second page in the same language is refused', async () => {
    await addPage('Other', 'el');
    await settings('Other');
    await field('Translation of').selectOption({ label: 'Home (English)' });
    await dialog().getByRole('button', { name: 'Save' }).click();
    await expect(dialog()).toContainText('already has a translation in Greek: “Αρχική”');
    await field('Language').selectOption('de'); // another language solves it
    await expect(dialog()).not.toContainText('already has a translation');
    await close('Save');
    await expect(badge('Other')).toHaveText('de');
    await expect(win.locator('.page-lang')).toHaveCount(3);
  });

  test('changing the language of a paired page is checked too', async () => {
    await settings('Αρχική');
    await field('Language').selectOption('en');
    await dialog().getByRole('button', { name: 'Save' }).click();
    await expect(dialog()).toContainText('is also in English');
    await close('Cancel');
    await expect(badge('Αρχική')).toHaveText('el');
  });

  test('renaming a page keeps its translations', async () => {
    await row('Other').dblclick();
    await win.locator('.page-row input').fill('Start');
    await win.locator('.page-row input').press('Enter');
    await expect(badge('Start')).toHaveText('de');
    await expect(win.locator('.page-lang')).toHaveCount(3);
  });

  test('the exported page names its other languages once both have an address', async () => {
    await row('Home').click();
    await win.waitForTimeout(300);
    await settings('Home');
    await field('Published address (optional)').fill('https://example.com/');
    await close('Save');
    expect(alternates(await exportHtml('one.html'))).toEqual([]);
    await settings('Αρχική');
    await field('Published address (optional)').fill('https://example.com/el?a=1&b=2');
    await close('Save');
    const both = [['en', 'https://example.com/'], ['el', 'https://example.com/el?a=1&amp;b=2']];
    expect(alternates(await exportHtml('two.html'))).toEqual(both);
    await row('Αρχική').click();
    await win.waitForTimeout(300);
    expect(alternates(await exportHtml('three.html')).sort()).toEqual([...both].sort());
  });

  test('pairs are saved in the project', async () => {
    const path = join(work, 'site.site');
    await answerSaveDialog(app, path);
    await menu(app, 'File', 'Save');
    await expect(win.locator('.toast', { hasText: 'Saved' })).toBeVisible();
    const pages = (decodeSiteFile(new Uint8Array(readFileSync(path))).data as { pages: { translations: string }[] }).pages;
    expect(pages[0].translations).toBeTruthy();
    expect(new Set(pages.map((p) => p.translations)).size).toBe(1);
    await closeApp(app);
    ({ app, win } = await launch(join(work, 'data2'), [path]));
    await win.waitForTimeout(800);
    await win.getByRole('tab', { name: 'Pages' }).click();
    await expect(win.locator('.page-lang')).toHaveText(['en', 'el', 'de']);
  });

  test('deleting a page ends its part of the pair, and undo brings it back', async () => {
    await win.evaluate(() => { window.confirm = () => true; });
    const remove = async (name: string) => {
      await row(name).hover();
      await row(name).getByRole('button', { name: 'Delete page' }).click();
      await expect(row(name)).toHaveCount(0);
    };
    await remove('Start');
    await expect(win.locator('.page-lang')).toHaveText(['en', 'el']);
    await remove('Αρχική');
    await expect(win.locator('.page-lang')).toHaveCount(0);
    await settings('Home');
    await expect(field('Translation of')).toHaveCount(0);
    await close('Save');
    await button('Undo').click();
    await expect(row('Αρχική')).toBeVisible();
    await expect(win.locator('.page-lang')).toHaveText(['en', 'el']);
  });
});
