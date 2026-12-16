import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('translate');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const BODY = '[data-gjs-type="wrapper"]'; // the page itself, on the canvas
const SURFACE = 'rgb(245, 245, 251)';
const canvas = () => win.frameLocator('.gjs-frame');
const tab = (name: string) => win.getByRole('tab', { name, exact: true }).click();
const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
const onScreen = () => win.getByRole('button', { name: 'Switch page' });
const button = (name: string | RegExp) => win.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = () => win.getByRole('dialog', { name: 'Create a translation' });
const openPage = async (name: string) => {
  await tab('Pages');
  await row(name).click();
  await win.waitForTimeout(400);
};
const openDialog = async (name: string) => {
  await tab('Pages');
  await row(name).hover();
  await button(`Translate ${name}`).click();
  await expect(dialog()).toBeVisible();
};
const translate = async (from: string, to?: string, lang?: string) => {
  await openDialog(from);
  if (lang) await dialog().getByLabel('Language').selectOption(lang);
  if (to) await dialog().getByLabel('Name of the new page').fill(to);
  await dialog().getByRole('button', { name: 'Create' }).click();
  await expect(dialog()).toBeHidden();
  await win.waitForTimeout(400);
};
const addPage = async (name: string) => {
  await tab('Pages');
  await button('Add page').first().click();
  await win.waitForTimeout(400);
  await win.locator('.page-row .tree-name').last().dblclick();
  await win.locator('.page-row input').fill(name);
  await win.locator('.page-row input').press('Enter');
  await expect(row(name)).toBeVisible();
};
let n = 0;
const exportHtml = async () => {
  const name = `page-${++n}.html`;
  await answerSaveDialog(app, join(work, name));
  await menu(app, 'File', 'Export…');
  await expect(win.locator('.toast', { hasText: `Exported ${name}` })).toBeVisible();
  return readFileSync(join(work, name), 'utf8');
};
const hrefs = (html: string, part: string) => {
  const inside = new RegExp(`<(header|section|footer)[^>]*${part}[\\s\\S]*?</\\1>`).exec(html)![0];
  return [...inside.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]);
};
const write = async (selector: string, words: string) => {
  await canvas().locator(selector).first().dblclick();
  await win.waitForTimeout(250);
  await win.keyboard.press('Control+A');
  await win.keyboard.type(words);
  await win.locator('.topbar-center').click({ position: { x: 2, y: 2 } });
  await win.waitForTimeout(200);
};
const looks = () => canvas().locator('body').evaluate((body) => {
  const win = body.ownerDocument.defaultView!;
  return [body, ...body.querySelectorAll('[data-gjs-type="wrapper"], header, section, footer, h1, h2, h3, p, a, img')].map((el) => {
    const s = win.getComputedStyle(el);
    return [el.tagName, s.color, s.backgroundColor, s.backgroundImage.slice(0, 40), s.fontSize, s.padding, s.width, s.height].join('|');
  });
});

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('the dialog offers the other languages, and Cancel does nothing', async () => {
  await openDialog('Home');
  const language = dialog().getByLabel('Language');
  await expect(language).toHaveValue('el');
  await expect(language.locator('option[value="en"]')).toHaveCount(0); // the page is in English
  await expect(dialog().getByLabel('Name of the new page')).toHaveAttribute('placeholder', 'Home (Greek)');
  await win.waitForTimeout(400);
  if (shots) await win.screenshot({ path: join(shots, 'translate.png') });
  await dialog().getByRole('button', { name: 'Cancel' }).click();
  await expect(win.locator('.page-row')).toHaveCount(1);
});

test('the copy looks the same, on every screen size', async () => {
  // Styles of single elements, one of them only for Mobile.
  await canvas().locator('.sb-hero h1').click();
  await tab('Design');
  await win.getByLabel('Text size', { exact: true }).fill('61');
  await win.getByLabel('Text size', { exact: true }).press('Enter');
  await button('Mobile').click();
  await win.waitForTimeout(400);
  await win.getByLabel('Text size', { exact: true }).fill('33');
  await win.getByLabel('Text size', { exact: true }).press('Enter');
  await win.waitForTimeout(600);
  await button('Desktop').click();
  await win.waitForTimeout(400);
  // A background for the page itself.
  await canvas().locator('.sb-hero').click({ position: { x: 5, y: 5 } });
  await win.locator('.gjs-toolbar-item').first().click(); // up: from the section to the page
  await tab('Design');
  await win.getByRole('group', { name: 'Background', exact: true }).getByRole('button', { name: 'Colour' }).click();
  await button(/^Background colour/).click();
  await win.getByRole('button', { name: 'Surface', exact: true }).click();
  await win.keyboard.press('Escape');
  await win.waitForTimeout(600);
  await expect(canvas().locator(BODY)).toHaveCSS('background-color', SURFACE);
  await button('Mobile').click();
  await win.waitForTimeout(400);
  const mobile = await looks();
  await button('Desktop').click();
  await win.waitForTimeout(400);
  const desktop = await looks();
  await translate('Home', 'Αρχική');
  await expect(onScreen()).toContainText('Αρχική');
  expect(await looks()).toEqual(desktop);
  await expect(canvas().locator(BODY)).toHaveCSS('background-color', SURFACE);
  await expect(canvas().locator('.sb-hero h1')).toHaveCSS('font-size', '61px');
  await button('Mobile').click();
  await win.waitForTimeout(400);
  expect(await looks()).toEqual(mobile);
  await expect(canvas().locator('.sb-hero h1')).toHaveCSS('font-size', '33px');
  await button('Desktop').click();
  await win.waitForTimeout(400);
});

test('the pages are paired, with the right language and file name', async () => {
  await tab('Pages');
  await expect(row('Αρχική')).toContainText('archiki.html');
  await expect(win.locator('.page-lang')).toHaveText(['en', 'el']);
  const html = await exportHtml();
  expect(html).toContain('<html lang="el">');
  expect(html).toContain('<title>Αρχική</title>');
});

test('links inside the copy stay in the copy', async () => {
  const html = await exportHtml();
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const links = hrefs(html, 'sb-header');
  expect(links).toHaveLength(4); // logo, Home, About, Contact
  expect(links.slice(0, 2)).toEqual(['archiki.html', 'archiki.html']);
  for (const href of links.slice(2)) {
    expect(href).toMatch(/^#./);
    expect(ids).toContain(href.slice(1));
  }
  await openPage('Home');
  const home = await exportHtml();
  expect(hrefs(home, 'sb-header')).toEqual(['index.html', 'index.html', '#about', '#contact']);
});

test('changing the copy leaves the original alone', async () => {
  await openPage('Αρχική');
  await write('.sb-hero h1', 'Kalimera');
  await canvas().locator('.sb-hero h1').click();
  await tab('Design');
  await win.getByLabel('Text size', { exact: true }).fill('47');
  await win.getByLabel('Text size', { exact: true }).press('Enter');
  await win.waitForTimeout(600);
  await openPage('Home');
  await expect(canvas().locator('.sb-hero h1')).toHaveText('A big, clear headline');
  await expect(canvas().locator('.sb-hero h1')).toHaveCSS('font-size', '61px');
});

test('a language that is there already is not offered', async () => {
  await openDialog('Home');
  await expect(dialog().getByLabel('Language').locator('option[value="el"]')).toHaveCount(0);
  await win.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
});

test('a shared header is shared per language', async () => {
  await openPage('Home');
  await canvas().locator('.sb-header').click({ position: { x: 4, y: 4 } });
  await tab('Design');
  await button('Use this header on every page in English').click();
  await expect(win.getByText('Shared header.')).toBeVisible();
  await openPage('Αρχική');
  await write('.sb-logo', 'Omada');
  await openPage('Home');
  await expect(canvas().locator('.sb-logo')).toHaveText('Your Team');
});

test('the translation of a shared header is shared in its own language', async () => {
  await addPage('About'); // gets the shared English header
  await expect(canvas().locator('.sb-logo')).toHaveText('Your Team');
  await translate('About', 'Sxetika');
  await canvas().locator('.sb-header').click({ position: { x: 4, y: 4 } });
  await tab('Design');
  await expect(win.getByText('Shared header.')).toBeVisible();
  await write('.sb-logo', 'Omada mas');
  await openPage('About');
  await expect(canvas().locator('.sb-logo')).toHaveText('Your Team');
  await addPage('News');
  await translate('News', 'Nea'); // the next Greek page uses the Greek header
  await expect(canvas().locator('.sb-logo')).toHaveText('Omada mas');
  await expect(canvas().locator('header')).toHaveCount(1);
  await write('.sb-logo', 'Omada 2');
  await openPage('Sxetika');
  await expect(canvas().locator('.sb-logo')).toHaveText('Omada 2');
});

test('a new page gets the header of its language', async () => {
  await openPage('Sxetika');
  await addPage('Timi');
  await expect(canvas().locator('.sb-logo')).toHaveText('Omada 2');
  await openPage('Home');
  await addPage('Prices');
  await expect(canvas().locator('.sb-logo')).toHaveText('Your Team');
});

test('links to a page follow once it is translated', async () => {
  // Timi (Greek) links to Prices (English), as there is no Greek version yet.
  await openPage('Timi');
  await tab('Insert');
  await button('Elements').first().click();
  await button('Button').first().click();
  await tab('Design');
  await win.getByLabel('Link goes to').selectOption('page');
  await win.getByLabel('Linked page').selectOption({ label: 'Prices' });
  const last = (html: string) => [...html.matchAll(/<a [^>]*class="[^"]*btn[^"]*"[^>]*>/g)].map((m) => /href="([^"]*)"/.exec(m[0])![1]).pop();
  expect(last(await exportHtml())).toBe('prices.html');
  await translate('Prices', 'Times');
  await openPage('Timi');
  expect(last(await exportHtml())).toBe('times.html');
});

test('a copied link goes to the translation where there is one', async () => {
  await openPage('Home');
  await addPage('Links');
  await tab('Insert');
  await button('Elements').first().click();
  for (const to of ['About', 'Links']) {
    await tab('Insert');
    await button('Button').first().click();
    await tab('Design');
    await win.getByLabel('Link goes to').selectOption('page');
    await win.getByLabel('Linked page').selectOption({ label: to });
  }
  await translate('Links', 'Syndesmoi');
  const html = await exportHtml();
  const buttons = [...html.matchAll(/<a [^>]*class="[^"]*btn[^"]*"[^>]*>/g)].map((m) => /href="([^"]*)"/.exec(m[0])![1]);
  expect(buttons).toEqual(['sxetika.html', 'syndesmoi.html']);
});

test('one undo removes the whole translation, and redo brings it back', async () => {
  const rows = await win.locator('.page-row').count().catch(() => 0);
  await openPage('Home');
  const before = await win.locator('.page-row').count();
  expect(before).toBeGreaterThanOrEqual(rows);
  await translate('Home', 'Startseite', 'de');
  await expect(win.locator('.page-row')).toHaveCount(before + 1);
  const made = await looks();
  await button('Undo').click();
  await expect(row('Startseite')).toHaveCount(0);
  await expect(win.locator('.page-row')).toHaveCount(before);
  await openPage('Home');
  await expect(canvas().locator('.sb-hero h1')).toHaveCSS('font-size', '61px');
  await expect(canvas().locator('.sb-logo')).toHaveText('Your Team');
  await button('Redo').click();
  await expect(row('Startseite')).toBeVisible();
  await openPage('Startseite');
  expect(await looks()).toEqual(made);
  await expect(row('Startseite').locator('.page-lang')).toHaveText('de');
});

test('Enter in the dialog creates it, with a name by default', async () => {
  await win.locator('.page-switch').click();
  await win.getByRole('menuitem', { name: 'Create a translation…' }).click(); // of Startseite: en and el exist already
  await dialog().getByLabel('Language').selectOption('fr');
  await dialog().getByLabel('Name of the new page').press('Enter');
  await expect(row('Startseite (French)')).toContainText('startseite-fr.html');
});

test('everything survives saving and opening', async () => {
  const path = join(work, 'site.site');
  await openPage('Αρχική');
  await win.waitForTimeout(300);
  const before = await looks();
  const links = hrefs(await exportHtml(), 'sb-header');
  await answerSaveDialog(app, path);
  await menu(app, 'File', 'Save');
  await expect(win.locator('.toast', { hasText: 'Saved' })).toBeVisible();
  expect(errors).toEqual([]);
  await closeApp(app);
  ({ app, win } = await launch(join(work, 'data2'), [path]));
  await win.waitForTimeout(800);
  await openPage('Αρχική');
  expect(await looks()).toEqual(before);
  expect(hrefs(await exportHtml(), 'sb-header')).toEqual(links);
  await openPage('Nea');
  await write('.sb-logo', 'Omada 3');
  await openPage('Sxetika');
  await expect(canvas().locator('.sb-logo')).toHaveText('Omada 3'); // still shared
  await openPage('Home');
  await expect(canvas().locator('.sb-logo')).toHaveText('Your Team');
});
