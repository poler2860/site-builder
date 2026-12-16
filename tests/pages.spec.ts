import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeSiteFile } from '../src/main/siteFile';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('pages');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const dialog = () => win.getByRole('dialog', { name: 'Page settings' });
const field = (name: string) => dialog().getByLabel(name, { exact: true });
const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
const openPage = async (name: string) => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await row(name).click();
  await win.waitForTimeout(400);
};
const settings = async (name: string) => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await row(name).hover();
  await win.getByRole('button', { name: `Settings of ${name}`, exact: true }).click();
  await expect(dialog()).toBeVisible();
};
const save = async () => {
  await dialog().getByRole('button', { name: 'Save' }).click();
  await expect(dialog()).toBeHidden();
};
const exportHtml = async (name: string) => {
  const path = join(work, name);
  await answerSaveDialog(app, path);
  await menu(app, 'File', 'Export…');
  await expect(win.locator('.toast', { hasText: `Exported ${name}` })).toBeVisible();
  return readFileSync(path, 'utf8');
};
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="red"/></svg>`;

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('title, description, language and icon reach the exported page', async () => {
  await settings('Home');
  await expect(field('File name')).toBeDisabled();
  await field('Title').fill('Εργαστήριο "Α" & <Β>');
  await field('Description').fill('Space research\nin Chania.');
  await field('Language').selectOption('el');
  await win.getByLabel('Site icon file').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
  await expect(dialog().getByAltText('Site icon')).toBeVisible();
  if (shots) await win.waitForTimeout(400);
  if (shots) await win.screenshot({ path: join(shots, 'page-settings.png') });
  await save();
  const html = await exportHtml('one.html');
  expect(html).toContain('<html lang="el">');
  expect(html).toContain('<title>Εργαστήριο &quot;Α&quot; &amp; &lt;Β&gt;</title>');
  expect(html).toContain('<meta name="description" content="Space research in Chania.">');
  expect(html).toMatch(/<link rel="icon" type="image\/png" href="data:image\/png;base64,/);
  expect(html).not.toContain('rel="canonical"');
});

test('all settings are one undo step', async () => {
  await undo().click();
  let html = await exportHtml('two.html');
  expect(html).toContain('<html lang="en">');
  expect(html).toContain('<title>Home</title>');
  expect(html).not.toContain('rel="icon"');
  await expect(undo()).toBeDisabled();
  await win.getByRole('button', { name: 'Redo', exact: true }).click();
  html = await exportHtml('three.html');
  expect(html).toContain('<html lang="el">');
  expect(html).toContain('rel="icon"');
});

test('a new page starts in the language of the page on screen', async () => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.getByRole('button', { name: 'Add page' }).first().click();
  await win.waitForTimeout(400);
  await settings('Page 2');
  await expect(field('Language')).toHaveValue('el');
  await field('Page name').fill('About');
  await field('File name').fill('About Us.html');
  await expect(dialog()).toContainText('Exported as about-us.html');
  await field('Title').fill('Who we are');
  await save();
  await expect(row('About')).toContainText('about-us.html');
});

test('wrong values are explained and not saved', async () => {
  await settings('About');
  await field('Page name').fill(' ');
  await field('File name').fill('index');
  await field('Published address (optional)').fill('not an address');
  await dialog().getByRole('button', { name: 'Save' }).click();
  await expect(dialog()).toContainText('Give the page a name.');
  await expect(dialog()).toContainText('The page “Home” already uses index.html.');
  await expect(dialog()).toContainText('Use a full web address');
  await win.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await expect(row('About')).toContainText('about-us.html');
});

test('links use the published address', async () => {
  await openPage('Home');
  await win.frameLocator('.gjs-frame').locator('.sb-hero a.btn').click();
  await win.getByRole('tab', { name: 'Design' }).click();
  await win.getByLabel('Link goes to').selectOption('page');
  await win.getByLabel('Linked page').selectOption({ label: 'About' });
  const hero = (html: string) => /<section[^>]*sb-hero[\s\S]*?<a [^>]*href="([^"]*)"/.exec(html)?.[1];
  expect(hero(await exportHtml('four.html'))).toBe('about-us.html');
  await settings('About');
  await field('Published address (optional)').fill('example.com/about?a=1&b=2');
  await save();
  expect(hero(await exportHtml('five.html'))).toBe('https://example.com/about?a=1&amp;b=2');
  await openPage('About');
  expect(await exportHtml('six.html')).toContain('<link rel="canonical" href="https://example.com/about?a=1&amp;b=2">');
});

test('renaming keeps a title written by hand', async () => {
  await row('About').dblclick();
  await win.locator('.page-row input').fill('Team');
  await win.locator('.page-row input').press('Enter');
  await expect(row('Team')).toContainText('team.html');
  expect(await exportHtml('seven.html')).toContain('<title>Who we are</title>');
});

test('keys in the dialog do not touch the page', async () => {
  await openPage('Home');
  await expect(row('Team')).toBeVisible();
  const button = win.frameLocator('.gjs-frame').locator('.sb-hero a.btn');
  await button.click();
  await win.locator('.topbar [aria-haspopup="menu"]', { hasText: 'Home' }).click();
  await win.getByRole('menuitem', { name: 'Page settings…' }).click();
  await expect(dialog()).toBeVisible();
  await field('Language').focus();
  await win.keyboard.press('Delete');
  await dialog().getByRole('button', { name: 'Cancel' }).focus();
  await win.keyboard.press('Delete');
  await win.keyboard.press('Backspace');
  await win.keyboard.press('Control+z');
  await win.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await expect(button).toBeVisible();
  await expect(row('Team')).toBeVisible(); // the rename was not undone
});

test('settings are saved in the project', async () => {
  const path = join(work, 'site.site');
  await answerSaveDialog(app, path);
  await menu(app, 'File', 'Save');
  await expect(win.locator('.toast', { hasText: 'Saved' })).toBeVisible();
  const data = decodeSiteFile(new Uint8Array(readFileSync(path))).data as Record<string, any>;
  expect(data.siteInfo.icon).toMatch(/^data:image\/png/);
  expect(data.pages[0]).toMatchObject({ lang: 'el', description: 'Space research in Chania.' });
  expect(data.pages[1]).toMatchObject({ name: 'Team', title: 'Who we are', fileName: 'team.html', address: 'https://example.com/about?a=1&b=2' });
  await closeApp(app);
  ({ app, win } = await launch(join(work, 'data2'), [path]));
  await win.waitForTimeout(800);
  await settings('Home');
  await expect(dialog().getByAltText('Site icon')).toBeVisible();
  await expect(field('Language')).toHaveValue('el');
  await win.keyboard.press('Escape');
});
