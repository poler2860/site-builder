// Phase 6: components. Update 1: make a component and place linked copies.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('components');
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const frame = (d = 'desktop') => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const cards = () => frame().locator('.sb-card');
const card = (title: string) => frame().locator('h3', { hasText: title }).locator('xpath=..');
const selName = () => win.locator('.sel-card .name');
const selHint = () => win.locator('.sel-card .kind');
const makeBtn = () => win.getByRole('button', { name: 'Make a component' });
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
const insertTab = (name: string) => win.getByRole('group', { name: 'What to add' }).getByRole('button', { name, exact: true });
const tile = (name: string) => win.locator('.block-tile', { has: win.locator('.block-label', { hasText: name }) });
const css = (l: ReturnType<typeof card>, prop: string) => l.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), prop);

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Design' }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  await win.waitForTimeout(800);
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('Insert has an empty Components list to start with', async () => {
  await win.getByRole('tab', { name: 'Insert', exact: true }).click();
  await insertTab('Components').click();
  await expect(win.locator('.empty')).toContainText('No components yet');
});

test('a whole section cannot be a component; a card can', async () => {
  await frame().locator('section', { hasText: 'What we do' }).first().click({ position: { x: 4, y: 4 } });
  await expect(selName()).toHaveText('Three features');
  await expect(makeBtn()).toHaveCount(0);
  await card('First thing').click({ position: { x: 4, y: 4 } });
  await expect(makeBtn()).toBeEnabled();
});

test('Make a component, with a name: it stays as the first copy; one undo step', async () => {
  await makeBtn().click();
  const name = win.getByRole('textbox', { name: 'Component name' });
  await expect(name).toHaveValue('Box');
  await name.fill('Card');
  await name.press('Enter');
  await expect(selName()).toHaveText('Card');
  await expect(selHint()).toHaveText('Component, 1 copy');
  await expect(win.locator('.component-note')).toContainText('Component Card, 1 copy.');
  await expect(cards()).toHaveCount(3); // nothing moved or added
  await expect(tile('Card')).toContainText('1 copy');
  await undo().click();
  await expect(selName()).toHaveText('Box');
  await expect(makeBtn()).toBeVisible();
  await redo().click();
  await expect(selName()).toHaveText('Card');
});

test('a copy placed from Insert goes after the selected card; the count follows', async () => {
  await tile('Card').click();
  await expect(cards()).toHaveCount(4);
  await expect(selName()).toHaveText('Card');
  await expect(selHint()).toHaveText('Component, 2 copies');
  await expect(tile('Card')).toContainText('2 copies');
  // The new one is second: right after the first card.
  await expect(cards().nth(1).locator('h3')).toHaveText('First thing');
  await expect(win.locator('[role="treeitem"].is-component')).toHaveCount(0); // Layers is not open
  await win.getByRole('tab', { name: 'Layers', exact: true }).click();
  await expect(win.locator('[role="treeitem"].is-component')).toHaveCount(2);
  await win.getByRole('tab', { name: 'Insert', exact: true }).click();
});

test('a style changed on one copy shows on the other', async () => {
  const input = win.getByLabel('Inside top', { exact: true });
  await input.fill('40');
  await input.press('Enter');
  await expect.poll(() => css(cards().nth(0), 'padding-top')).toBe('40px');
  await expect.poll(() => css(cards().nth(1), 'padding-top')).toBe('40px');
  await expect.poll(() => css(cards().nth(2), 'padding-top')).not.toBe('40px'); // not a copy
});

test('inside a copy: no Make, and a new copy goes after the copy, not into it', async () => {
  await cards().nth(1).locator('h3').click();
  await expect(win.locator('.component-note')).toContainText('Part of the component Card.');
  await expect(makeBtn()).toHaveCount(0);
  await tile('Card').click();
  await expect(cards()).toHaveCount(5);
  await expect(cards().nth(1).locator('.sb-card')).toHaveCount(0);
  await expect(selHint()).toHaveText('Component, 3 copies');
  if (process.env.SHOTS_DIR) await win.screenshot({ path: join(process.env.SHOTS_DIR, 'components.png') });
});

test('the exported page has plain copies', async () => {
  const target = join(work, 'components.html');
  await exportPage(app, win, target);
  const html = readFileSync(target, 'utf8');
  expect(html.match(/First thing/g)?.length).toBe(3);
  expect(html).not.toMatch(/symbol|sbComponent|data-gjs/i);
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
