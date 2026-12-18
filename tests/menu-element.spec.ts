// The Menu element: links in a row that fold into a menu button on tablets and phones, in any box.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const shots = process.env.SHOTS_DIR;
const work = tempDir('menu-element');
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const canvas = () => win.frameLocator('.gjs-frame');
const fold = () => canvas().locator('.sb-fold');
const input = (label: string) => win.getByLabel(label, { exact: true });
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });

async function device(name: string) {
  await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name }).click();
  await win.waitForTimeout(450);
}
/** Open an exported page in a window of its own, at a width. */
async function visit(file: string, width: number) {
  const opened = app.waitForEvent('window');
  await app.evaluate(({ BrowserWindow }, [file, width]) => {
    void new BrowserWindow({ width, height: 800, useContentSize: true, webPreferences: { sandbox: true } }).loadFile(file);
  }, [file, width] as const);
  const page = await opened;
  page.on('pageerror', (e) => errors.push(`exported page: ${e.message}`));
  await page.waitForLoadState('load');
  return page;
}

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('Insert > Elements > Menu puts it after the selected element: a button and three links', async () => {
  await canvas().locator('.sb-split-title').first().click({ position: { x: 4, y: 4 } });
  await expect(win.locator('.sel-card')).toBeVisible();
  await win.getByRole('tab', { name: 'Insert' }).click();
  await win.getByRole('button', { name: 'Elements', exact: true }).click();
  await win.locator('.block-tile', { hasText: /^Menu$/ }).click();
  await expect(fold()).toHaveCount(1);
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
  await expect(fold()).toHaveAttribute('data-sb-menu', '');
  await expect(fold().locator('.sb-menu-btn')).toHaveCount(1);
  await expect(fold().locator('.sb-menu > a')).toHaveText(['Home', 'About', 'Contact']);
  // Right after the heading it was put next to.
  expect(await canvas().locator('.sb-split-title').first().evaluate((el) => el.nextElementSibling?.classList.contains('sb-fold'))).toBe(true);
  await expect(win.locator('.sel-card')).toContainText('Menu');
});

test('on Desktop the links are in a row and there is no button', async () => {
  await expect(fold().locator('.sb-menu-btn')).toBeHidden();
  const tops = await fold().locator('.sb-menu > a').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test('on Mobile the canvas shows the button; selected, the links show to be edited', async () => {
  await win.keyboard.press('Escape');
  await canvas().locator('h1').first().click({ position: { x: 4, y: 4 } });
  await device('Mobile');
  await expect(fold().locator('.sb-menu-btn')).toBeVisible();
  await expect(fold().locator('.sb-menu')).toBeHidden();
  await fold().locator('.sb-menu-btn').click({ position: { x: 2, y: 2 } });
  await expect(fold().locator('.sb-menu')).toBeVisible();
  await device('Desktop');
});

/** Open the exported page on a phone and the menu: the button and the panel, where they are. */
async function openOnPhone(name: string) {
  const target = join(work, name);
  await exportPage(app, win, target);
  const phone = await visit(target, 390);
  const btn = phone.locator('.sb-fold .sb-menu-btn');
  const links = phone.locator('.sb-fold .sb-menu');
  await btn.scrollIntoViewIfNeeded();
  await expect(links).toBeHidden();
  await btn.click();
  await expect(links).toBeVisible();
  const [b, m] = await Promise.all([btn.boundingBox(), links.boundingBox()]);
  const left = await links.evaluate((el) => el.hasAttribute('data-sb-left'));
  return { phone, btn, links, b: b!, m: m!, left };
}

test('the exported page: a row on a wide screen', async () => {
  const target = join(work, 'menu.html');
  await exportPage(app, win, target);
  const wide = await visit(target, 1200);
  await expect(wide.locator('.sb-fold .sb-menu-btn')).toBeHidden();
  for (const a of await wide.locator('.sb-fold .sb-menu > a').all()) await expect(a).toBeVisible();
  await wide.close();
});

test('on a phone the button opens the links under it; Escape or a click elsewhere closes them', async () => {
  // At the start of its box, by the left edge: the panel opens to the right, to stay on the screen.
  const { phone, btn, links, b, m, left } = await openOnPhone('menu-left.html');
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  expect(m.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  expect(left).toBe(true);
  expect(m.x).toBeGreaterThanOrEqual(0);
  expect(await links.evaluate((el) => getComputedStyle(el).position)).toBe('absolute');
  if (shots) await phone.screenshot({ path: join(shots, 'menu-open.png') });
  await phone.keyboard.press('Escape');
  await expect(links).toBeHidden();
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(btn).toBeFocused();
  await btn.click();
  await expect(links).toBeVisible();
  await phone.mouse.click(5, 5);
  await expect(links).toBeHidden();
  await phone.close();
});

test('further right, the panel lines up with the end of the button', async () => {
  // A link, then its menu: the toolbar's select parent button, twice.
  await fold().locator('.sb-menu > a').first().click();
  const parent = win.locator('.gjs-toolbar:visible .gjs-toolbar-item').first();
  await parent.click();
  await parent.click();
  await expect(win.locator('.sel-card')).toContainText('Menu');
  await expect(win.locator('.sel-card')).not.toContainText('Menu links');
  await input('Outside left').fill('260');
  await input('Outside left').press('Enter');
  const { phone, b, m, left } = await openOnPhone('menu-right.html');
  expect(left).toBe(false);
  expect(Math.abs(m.x + m.width - (b.x + b.width))).toBeLessThanOrEqual(1);
  expect(m.x).toBeGreaterThanOrEqual(0);
  await phone.close();
});

test('undo takes it all away', async () => {
  for (let i = 0; i < 20 && (await undo().isEnabled()); i++) {
    await undo().click();
    await win.waitForTimeout(150);
  }
  await expect(fold()).toHaveCount(0);
});

test('no errors', () => {
  expect(errors).toEqual([]);
});
