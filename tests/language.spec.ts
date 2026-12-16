import { test, expect, type Page } from '@playwright/test';
import type { Editor, Page as SitePage } from 'grapesjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pageInLanguage, setTranslationOf } from '../src/renderer/src/project/languages';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

// ---- Where a switch goes, without the app ----------------------------------------

function site(...pages: [name: string, lang: string][]) {
  const all = pages.map(([name, lang]) => {
    const data: Record<string, unknown> = { lang };
    return { getName: () => name, get: (k: string) => data[k], set: (v: object) => void Object.assign(data, v) } as unknown as SitePage;
  });
  const editor = { Pages: { getAll: () => all } } as unknown as Editor;
  return { editor, pages: all, to: (from: number, lang: string) => pageInLanguage(editor, all[from], lang)?.getName() };
}

test.describe('where it goes', () => {
  test('to the translation, and to the page itself in its own language', () => {
    const { editor, pages, to } = site(['Home', 'en'], ['Αρχική', 'el'], ['About', 'en'], ['Σχετικά', 'el']);
    setTranslationOf(editor, pages[1], pages[0]);
    setTranslationOf(editor, pages[3], pages[2]);
    expect([to(0, 'el'), to(0, 'en')]).toEqual(['Αρχική', 'Home']);
    expect([to(2, 'el'), to(2, 'en')]).toEqual(['Σχετικά', 'About']);
    expect([to(3, 'el'), to(3, 'en')]).toEqual(['Σχετικά', 'About']);
  });

  test('without a translation, to the home page in that language', () => {
    const { editor, pages, to } = site(['Home', 'en'], ['News', 'en'], ['Νέα', 'el'], ['Αρχική', 'el']);
    setTranslationOf(editor, pages[3], pages[0]);
    expect(to(1, 'el')).toBe('Αρχική'); // not Νέα, which comes first
    expect(to(2, 'en')).toBe('Home');
  });

  test('without a home page in that language, to its first page', () => {
    const { to } = site(['Home', 'en'], ['Νέα', 'el'], ['Άλλα', 'el']);
    expect(to(0, 'el')).toBe('Νέα');
  });

  test('nowhere when no page is in that language', () => {
    const { to } = site(['Home', 'en'], ['Νέα', 'el']);
    expect(to(0, 'de')).toBeUndefined();
  });

  test('three languages', () => {
    const { editor, pages, to } = site(['Home', 'en'], ['Αρχική', 'el'], ['Start', 'de']);
    setTranslationOf(editor, pages[1], pages[0]);
    setTranslationOf(editor, pages[2], pages[0]);
    expect([to(1, 'de'), to(2, 'el'), to(2, 'en')]).toEqual(['Start', 'Αρχική', 'Home']);
  });
});

// ---- In the app ------------------------------------------------------------------

test.describe('app', () => {
  test.describe.configure({ mode: 'serial' });
  const work = tempDir('language');
  const shots = process.env.SHOTS_DIR;
  let app: Launched['app'];
  let win: Page;
  const canvas = () => win.frameLocator('.gjs-frame');
  const links = () => canvas().locator('.sb-lang-link');
  const tab = (name: string) => win.getByRole('tab', { name, exact: true }).click();
  const dialog = () => win.getByRole('dialog', { name: 'Page settings' });
  const field = (name: string) => dialog().getByLabel(name, { exact: true });
  const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
  const language = () => win.getByLabel('Linked language');
  const onScreen = () => win.getByRole('button', { name: 'Switch page' });
  const openPage = async (name: string) => {
    await tab('Pages');
    await row(name).click();
    await win.waitForTimeout(400);
  };
  const settings = async (name: string, fill: () => Promise<unknown>) => {
    await tab('Pages');
    await row(name).hover();
    await win.getByRole('button', { name: `Settings of ${name}`, exact: true }).click();
    await fill();
    await dialog().getByRole('button', { name: 'Save' }).click();
    await expect(dialog()).toBeHidden();
  };
  const addPage = async (name: string, lang: string) => {
    await tab('Pages');
    await win.getByRole('button', { name: 'Add page' }).first().click();
    await win.waitForTimeout(400);
    await settings((await win.locator('.page-row .tree-name').last().innerText()).trim(), async () => {
      await field('Page name').fill(name);
      await field('File name').fill(name);
      await field('Language').selectOption(lang);
    });
  };
  let n = 0;
  const exportLinks = async () => {
    const name = `page-${++n}.html`;
    await answerSaveDialog(app, join(work, name));
    await menu(app, 'File', 'Export…');
    await expect(win.locator('.toast', { hasText: `Exported ${name}` })).toBeVisible();
    const html = readFileSync(join(work, name), 'utf8');
    const found = [...html.matchAll(/<a [^>]*sb-lang-link[^>]*>/g)].map(([a]) => ({
      href: /href="([^"]*)"/.exec(a)?.[1], lang: /hreflang="([^"]*)"/.exec(a)?.[1], current: a.includes('aria-current="true"'),
    }));
    return { html, found };
  };
  const weights = () => links().evaluateAll((l) => l.map((a) => getComputedStyle(a).fontWeight));

  test.beforeAll(async () => {
    ({ app, win } = await launch(join(work, 'data')));
    await openTemplate(win);
    await win.waitForTimeout(500);
  });
  test.afterAll(async () => {
    if (app) await closeApp(app);
  });

  test('the element goes into the header and marks the current language', async () => {
    await canvas().locator('.sb-header .sb-nav-link').first().click();
    await tab('Insert');
    await win.getByRole('button', { name: 'Elements', exact: true }).click();
    await win.getByRole('button', { name: 'Languages', exact: true }).click();
    await expect(canvas().locator('.sb-header .sb-lang-link')).toHaveText(['EN', 'ΕΛ']);
    expect(await weights()).toEqual(['700', '400']);
    if (shots) await win.waitForTimeout(700);
    if (shots) await win.screenshot({ path: join(shots, 'language.png') });
  });

  test('a missing language is explained', async () => {
    await links().nth(1).click();
    await tab('Design');
    await expect(win.getByLabel('Link goes to')).toHaveValue('language');
    await expect(language()).toHaveValue('el');
    await expect(win.getByText('No page is in Greek yet.')).toBeVisible();
    expect((await exportLinks()).found).toEqual([{ href: 'index.html', lang: 'en', current: true }, { href: '#', lang: 'el', current: false }]);
  });

  test('one shared header is right on every page', async () => {
    await canvas().locator('.sb-header').click({ position: { x: 4, y: 4 } });
    await tab('Design');
    await win.getByRole('button', { name: 'Use this header on every page' }).click();
    await addPage('Arxiki', 'el');
    await settings('Arxiki', () => field('Translation of').selectOption({ label: 'Home (English)' }));
    await addPage('Nea', 'el');
    await expect(links()).toHaveText(['EN', 'ΕΛ']);
    await expect.poll(weights).toEqual(['400', '700']);
    expect((await exportLinks()).found).toEqual([{ href: 'index.html', lang: 'en', current: false }, { href: 'nea.html', lang: 'el', current: true }]);
    await openPage('Home');
    await expect.poll(weights).toEqual(['700', '400']);
    expect((await exportLinks()).found).toEqual([{ href: 'index.html', lang: 'en', current: true }, { href: 'arxiki.html', lang: 'el', current: false }]);
  });

  test('changing the language of the page on screen moves the mark', async () => {
    await openPage('Nea');
    await settings('Nea', () => field('Language').selectOption('en'));
    await expect.poll(weights).toEqual(['700', '400']);
    await win.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect.poll(weights).toEqual(['400', '700']);
  });

  test('the link settings say where it goes', async () => {
    await openPage('Home');
    await links().nth(1).click();
    await tab('Design');
    await expect(win.getByText('From here it goes to “Arxiki”.')).toBeVisible();
    await links().nth(0).click();
    await expect(win.getByText('This page is in English.')).toBeVisible();
    await addPage('Prices', 'en');
    await links().nth(1).click();
    await tab('Design');
    await expect(win.getByText('This page has no version in Greek, so it goes to “Arxiki”.')).toBeVisible();
  });

  test('Preview switches between the languages', async () => {
    await openPage('Home');
    await win.getByRole('button', { name: 'Preview', exact: true }).click();
    await links().nth(1).click();
    await expect(onScreen()).toContainText('Arxiki');
    await win.waitForTimeout(400);
    await expect(canvas().locator('html')).toHaveAttribute('lang', 'el');
    expect(await weights()).toEqual(['400', '700']);
    await links().nth(0).click();
    await expect(onScreen()).toContainText('Home');
    await win.waitForTimeout(400);
    if (shots) await win.screenshot({ path: join(shots, 'language-preview.png') });
    await win.getByRole('button', { name: /Exit preview/ }).click();
    await expect(win.getByRole('tab', { name: 'Pages' })).toBeVisible();
  });

  test('Preview says so when a language has no page', async () => {
    await links().nth(1).click();
    await tab('Design');
    await language().selectOption('de');
    await win.getByRole('button', { name: 'Preview', exact: true }).click();
    await links().nth(1).click();
    await expect(win.locator('.toast', { hasText: 'There is no page in German yet.' })).toBeVisible();
    await win.keyboard.press('Escape');
    await win.getByRole('button', { name: 'Undo', exact: true }).click();
    await links().nth(1).click();
    await expect(language()).toHaveValue('el');
  });

  test('published addresses are used', async () => {
    await settings('Arxiki', () => field('Published address (optional)').fill('https://example.com/el?a=1&b=2'));
    expect((await exportLinks()).found[1]).toEqual({ href: 'https://example.com/el?a=1&amp;b=2', lang: 'el', current: false });
  });

  test('renaming and deleting pages keeps it right', async () => {
    await row('Arxiki').dblclick();
    await win.locator('.page-row input').fill('Kentriki');
    await win.locator('.page-row input').press('Enter');
    await settings('Kentriki', () => field('Published address (optional)').fill(''));
    expect((await exportLinks()).found[1].href).toBe('kentriki.html');
    await win.evaluate(() => { window.confirm = () => true; });
    await row('Kentriki').hover();
    await row('Kentriki').getByRole('button', { name: 'Delete page' }).click();
    expect((await exportLinks()).found[1].href).toBe('nea.html');
    await win.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(row('Kentriki')).toBeVisible();
    expect((await exportLinks()).found[1].href).toBe('kentriki.html');
  });

  test('any link can become a language link, and back, with undo', async () => {
    await openPage('Home');
    await canvas().locator('.sb-hero a.btn').click();
    await tab('Design');
    const kind = win.getByLabel('Link goes to');
    const before = await kind.inputValue();
    await kind.selectOption('language');
    await expect(language()).toHaveValue('el'); // not the page's own language
    const hero = (html: string) => /<section[^>]*sb-hero[\s\S]*?<a [^>]*href="([^"]*)"/.exec(html)?.[1];
    expect(hero((await exportLinks()).html)).toBe('kentriki.html');
    await language().selectOption('en');
    expect(hero((await exportLinks()).html)).toBe('index.html');
    await win.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(language()).toHaveValue('el');
    await win.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(kind).toHaveValue(before);
  });

  test('the text toolbar leaves a language link alone', async () => {
    const text = canvas().locator('.sb-hero p').first();
    const tool = () => win.locator('.gjs-rte-toolbar').getByRole('button', { name: 'Link', exact: true }).or(win.locator('.gjs-rte-toolbar [title^="Link"]')).first();
    await text.dblclick({ position: { x: 40, y: 10 } });
    await win.waitForTimeout(300);
    await tool().click();
    await win.getByLabel('Link address').fill('example.com');
    await win.getByLabel('Link address').press('Enter');
    await text.locator('a').evaluate((a) => a.setAttribute('href', 'lang:el'));
    await tool().click();
    await expect(win.getByLabel('Link address')).toHaveValue('kentriki.html');
    await win.getByRole('button', { name: 'Update', exact: true }).click();
    await expect(text.locator('a')).toHaveAttribute('href', 'lang:el');
    await win.keyboard.press('Escape');
  });

  test('nothing of the editor is left in the exported page', async () => {
    const { html } = await exportLinks();
    expect(html).not.toContain('lang:');
    expect(html).toContain('.sb-lang-link[aria-current]');
  });
});
