// Order: first, in place or last among its neighbours, on each screen size.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const shots = process.env.SHOTS_DIR;
const work = tempDir('item-order');
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const card = (d: Device, title: string) => frame(d).locator('h3', { hasText: title }).locator('xpath=..');
const order = () => win.getByRole('group', { name: 'Order', exact: true });
const place = (name: string) => order().getByRole('button', { name, exact: true });
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
/** The card titles in the order they show in a frame (by place on the screen, not in the page). */
const shown = (d: Device) => frame(d).locator('h3').evaluateAll((els) => els
  .map((e) => ({ t: e.textContent!.trim(), r: e.parentElement!.getBoundingClientRect() }))
  .sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left).map((x) => x.t.split(' ')[0]));
async function device(name: string) {
  await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name, exact: true }).click();
  await win.waitForTimeout(500);
}
const undoAll = async () => {
  for (let i = 0; i < 20; i++) {
    await win.waitForTimeout(150);
    if (!(await undo().isEnabled())) return;
    await undo().click({ timeout: 2000 }).catch(() => undefined);
  }
  throw new Error('Undo stayed on');
};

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

test('no Order outside a row, stack or grid', async () => {
  await frame('desktop').locator('h2', { hasText: 'What we do' }).click();
  await expect(win.locator('.sel-card')).toBeVisible();
  await expect(order()).toHaveCount(0);
});

test('a card: In place to start with', async () => {
  for (const d of DEVICES) expect(await shown(d)).toEqual(['First', 'Second', 'Third']);
  await card('desktop', 'First thing').click({ position: { x: 4, y: 4 } });
  await expect(place('In place')).toHaveAttribute('aria-pressed', 'true');
});

test('Last on Mobile: only the phone changes; one undo step', async () => {
  await device('Mobile');
  await place('Last').click();
  await expect.poll(() => shown('mobile')).toEqual(['Second', 'Third', 'First']);
  expect(await shown('desktop')).toEqual(['First', 'Second', 'Third']);
  expect(await shown('tablet')).toEqual(['First', 'Second', 'Third']);
  await expect(place('Last')).toHaveAttribute('aria-pressed', 'true');
  if (shots) await win.screenshot({ path: join(shots, 'order-mobile.png') });
  await undo().click();
  await expect.poll(() => shown('mobile')).toEqual(['First', 'Second', 'Third']);
  await expect(undo()).toBeDisabled();
});

test('Last on Tablet holds on phones too; In place on Mobile then undoes it there only', async () => {
  await device('Tablet');
  await place('Last').click();
  await expect.poll(() => shown('tablet')).toEqual(['Second', 'Third', 'First']);
  expect(await shown('mobile')).toEqual(['Second', 'Third', 'First']);
  expect(await shown('desktop')).toEqual(['First', 'Second', 'Third']);
  await device('Mobile');
  await expect(place('Last')).toHaveAttribute('aria-pressed', 'true');
  await place('In place').click();
  await expect.poll(() => shown('mobile')).toEqual(['First', 'Second', 'Third']);
  expect(await shown('tablet')).toEqual(['Second', 'Third', 'First']);
});

test('First on Desktop, for every size that has nothing of its own', async () => {
  await device('Desktop');
  await card('desktop', 'Third thing').click({ position: { x: 4, y: 4 } });
  await place('First').click();
  await expect.poll(() => shown('desktop')).toEqual(['Third', 'First', 'Second']);
  // Tablet: the first card is last there, the third first.
  expect(await shown('tablet')).toEqual(['Third', 'Second', 'First']);
  expect(await shown('mobile')).toEqual(['Third', 'First', 'Second']);
});

test('the exported page keeps it', async () => {
  const target = join(work, 'order.html');
  await exportPage(app, win, target);
  const html = readFileSync(target, 'utf8');
  const first = await card('desktop', 'First thing').getAttribute('id');
  const third = await card('desktop', 'Third thing').getAttribute('id');
  expect(html).toMatch(new RegExp(`#${third}\\{[^}]*order:-1`));
  expect(html).toMatch(new RegExp(`@media \\(max-width: 992px\\)\\{[^@]*#${first}\\{[^}]*order:1`));
  expect(html).toMatch(new RegExp(`@media \\(max-width: 480px\\)\\{[^@]*#${first}\\{[^}]*order:0`));
  await undoAll();
  for (const d of DEVICES) expect(await shown(d)).toEqual(['First', 'Second', 'Third']);
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
