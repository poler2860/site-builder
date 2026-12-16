import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeSiteFile, encodeSiteFile } from '../src/main/siteFile';
import { writeFileSync } from 'node:fs';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';
import { cleanFileName } from '../src/renderer/src/export/fileNames';

test.describe.configure({ mode: 'serial' });

const work = tempDir('links');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const canvas = () => win.frameLocator('.gjs-frame');
const tab = (name: string) => win.getByRole('tab', { name }).click();
const goesTo = () => win.getByLabel('Link goes to');
const page = () => win.getByLabel('Linked page');
const section = () => win.getByLabel('Linked section');
const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
const openPage = async (name: string) => {
  await tab('Pages');
  await row(name).click();
  await win.waitForTimeout(400);
};
const addPage = async (name: string) => {
  await tab('Pages');
  await win.getByRole('button', { name: 'Add page' }).first().click();
  await win.waitForTimeout(400);
  await rename(/^Page \d/, name);
};
const rename = async (from: string | RegExp, to: string) => {
  await (typeof from === 'string' ? row(from) : win.locator('.page-row', { hasText: from }).last()).dblclick();
  await win.locator('.page-row input').fill(to);
  await win.locator('.page-row input').press('Enter');
  await expect(row(to)).toBeVisible();
};
const exportHtml = async (name: string) => {
  const path = join(work, name);
  await answerSaveDialog(app, path);
  await menu(app, 'File', 'Export…');
  await expect(win.locator('.toast', { hasText: `Exported ${name}` })).toBeVisible();
  return readFileSync(path, 'utf8');
};
const hero = () => canvas().locator('.sb-hero a.btn');
const heroHref = (html: string) => /<section[^>]*sb-hero[\s\S]*?<a [^>]*href="([^"]*)"/.exec(html)?.[1];
const selectHero = async () => {
  await hero().click();
  await tab('Design');
  await expect(goesTo()).toBeVisible();
};

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('file names from Greek and accented names', () => {
  expect(cleanFileName('Επικοινωνία')).toBe('epikoinonia.html');
  expect(cleanFileName('Η ομάδα μας')).toBe('i-omada-mas.html');
  expect(cleanFileName('Αυτοκίνητα & Ευρώπη')).toBe('aftokinita-evropi.html');
  expect(cleanFileName('Café Menu')).toBe('cafe-menu.html');
});

test('two pages never get the same file name', async () => {
  await addPage('Επικοινωνία');
  await expect(row('Επικοινωνία')).toContainText('epikoinonia.html');
  await addPage('Epikoinonia');
  await expect(row('Epikoinonia')).toContainText('epikoinonia-2.html');
  await rename('Epikoinonia', 'About');
  await expect(row('About')).toContainText('about.html');
});

test('a button can go to another page, and follows when it is renamed', async () => {
  await openPage('Home');
  await selectHero();
  await expect(goesTo()).toHaveValue('page'); // the library button goes to #contact
  await expect(section().locator('option:checked')).toHaveText('Contact');
  if (shots) await win.screenshot({ path: join(shots, 'links-panel.png') });
  await page().selectOption({ label: 'About' });
  expect(heroHref(await exportHtml('a.html'))).toBe('about.html');
  await tab('Pages');
  await rename('About', 'Who we are');
  await openPage('Home');
  expect(heroHref(await exportHtml('b.html'))).toBe('who-we-are.html');
});

test('a section without a name gets one; links follow a changed anchor', async () => {
  await selectHero();
  await page().selectOption({ label: 'Home' });
  await section().selectOption({ label: 'What we do' });
  const html = await exportHtml('c.html');
  const href = heroHref(html)!;
  expect(href).toMatch(/^#[\w-]+$/);
  expect(html).toContain(`id="${href.slice(1)}"`);
  await canvas().locator(href).click({ position: { x: 4, y: 4 } });
  const advanced = win.getByRole('button', { name: 'Advanced', exact: true });
  if ((await advanced.getAttribute('aria-expanded')) === 'false') await advanced.click();
  await win.getByLabel('Anchor ID').fill('services');
  await win.getByLabel('Anchor ID').press('Enter');
  expect(heroHref(await exportHtml('d.html'))).toBe('#services');
});

test('website, email and phone; new tab; nothing', async () => {
  await selectHero();
  await goesTo().selectOption('web');
  await win.getByLabel('Web address').fill('javascript:alert(1)');
  await win.getByLabel('Web address').press('Enter');
  await expect(win.getByRole('alert')).toBeVisible();
  await win.getByLabel('Web address').fill('example.com/x');
  await win.getByLabel('Web address').press('Enter');
  await expect(hero()).toHaveAttribute('href', 'https://example.com/x');
  await win.getByLabel('Open in a new tab').click();
  await expect(hero()).toHaveAttribute('target', '_blank');
  await goesTo().selectOption('phone');
  await win.getByLabel('Phone number').fill('+30 28210 37000');
  await win.getByLabel('Phone number').press('Enter');
  await expect(hero()).toHaveAttribute('href', 'tel:+302821037000');
  await goesTo().selectOption('email');
  await win.getByLabel('Email address').fill('me@example.com');
  await win.getByLabel('Email address').press('Enter');
  await expect(hero()).toHaveAttribute('href', 'mailto:me@example.com');
  await expect(hero()).not.toHaveAttribute('target');
  await win.waitForTimeout(300);
  await goesTo().selectOption('none');
  await expect(hero()).not.toHaveAttribute('href');
  await expect(hero()).not.toHaveAttribute('target');
  await menu(app, 'Edit', 'Undo');
  await expect(hero()).toHaveAttribute('href', 'mailto:me@example.com');
});

test('Preview follows links between pages', async () => {
  await selectHero();
  await goesTo().selectOption('page');
  await page().selectOption({ label: 'Who we are' });
  await win.getByRole('button', { name: /^Preview/ }).click();
  await hero().click();
  await expect(canvas().locator('.sb-hero')).toHaveCount(0);
  await win.keyboard.press('Escape');
  await expect(win.locator('.topbar')).toContainText('Who we are');
  await openPage('Home');
  // Within the page: scrolls there.
  await selectHero();
  await page().selectOption({ label: 'Home' });
  await section().selectOption({ label: 'Contact' });
  await win.getByRole('button', { name: /^Preview/ }).click();
  await hero().click();
  await expect(canvas().locator('#contact')).toBeInViewport();
  await win.keyboard.press('Escape');
});

test('a deleted page is reported, and undo brings the link back', async () => {
  await selectHero();
  await page().selectOption({ label: 'Who we are' });
  await tab('Pages');
  let asked = '';
  win.once('dialog', (d) => { asked = d.message(); void d.accept(); });
  await row('Who we are').hover();
  await row('Who we are').getByRole('button', { name: 'Delete page' }).click();
  await expect.poll(() => asked).toContain('1 link goes to this page');
  await selectHero();
  await expect(win.getByText('The page this link went to does not exist.')).toBeVisible();
  expect(heroHref(await exportHtml('e.html'))).toBe('#');
  await menu(app, 'Edit', 'Undo');
  await expect(page().locator('option:checked')).toHaveText('Who we are');
});

test('links in a shared header work from every page', async () => {
  await openPage('Home');
  await tab('Layers');
  await win.locator('.tree-row').first().click();
  await tab('Design');
  await win.getByRole('button', { name: 'Use this header on every page' }).click();
  await expect(win.getByText('Shared header.')).toBeVisible();
  const links = (html: string) => [...html.matchAll(/class="sb-nav-link"[^>]*|<a[^>]*sb-nav-link[^>]*/g)].map((m) => /href="([^"]*)"/.exec(m[0])?.[1]);
  expect(links(await exportHtml('g.html'))).toContain('#contact');
  await openPage('Who we are');
  const other = links(await exportHtml('h.html'));
  expect(other).toContain('index.html#contact');
  expect(other).not.toContain('#contact');
  await openPage('Home');
});

test('saved and opened again; links from older files follow a rename', async () => {
  const path = join(work, 'links.site');
  await answerSaveDialog(app, path);
  await menu(app, 'File', 'Save As…');
  await expect(win.locator('.toast', { hasText: 'Saved' })).toBeVisible();
  const file = decodeSiteFile(readFileSync(path));
  expect(JSON.stringify(file.data)).toContain('"href":"page:');
  // As version 0.5.0 stored it: the file name itself.
  const old = join(work, 'old.site');
  const data = JSON.parse(JSON.stringify(file.data).replace(/"href":"page:(?!home)[^"#]+"/g, '"href":"who-we-are.html"'));
  expect(JSON.stringify(data)).toContain('"href":"who-we-are.html"');
  writeFileSync(old, encodeSiteFile({ ...file, data }, '0.5.0'));
  await closeApp(app);
  ({ app, win } = await launch(join(work, 'data2'), [old]));
  await expect(canvas().locator('.sb-hero')).toBeVisible();
  await win.waitForTimeout(500);
  await tab('Pages');
  await rename('Who we are', 'Team');
  await openPage('Home');
  expect(heroHref(await exportHtml('f.html'))).toBe('team.html');
});
