// Outside spacing set to "auto": takes the room left on that side.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('spacing-auto');
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const TITLE = '.sb-split-title';
const canvas = () => win.frameLocator('.gjs-frame');
const title = () => canvas().locator(TITLE).first();
const input = (label: string) => win.getByLabel(label, { exact: true });
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
/** Where the title is in its box: room on its left and right. */
const room = () => title().evaluate((el) => {
  const p = el.parentElement!;
  const s = getComputedStyle(p);
  const r = el.getBoundingClientRect();
  const b = p.getBoundingClientRect();
  return { left: Math.round(r.left - b.left - parseFloat(s.paddingLeft)), right: Math.round(b.right - parseFloat(s.paddingRight) - r.right) };
});
async function type(label: string, value: string) {
  await input(label).fill(value);
  await input(label).press('Enter');
}

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
  await title().click({ position: { x: 4, y: 4 } });
  await expect(win.locator('.sel-card')).toBeVisible();
  // A heading 200 pixels wide, at the start of its box.
  await win.getByRole('group', { name: 'Width', exact: true }).getByRole('button', { name: 'Fixed' }).click();
  await type('Width in pixels', '200');
  await expect.poll(async () => (await room()).left).toBe(0);
  await win.waitForTimeout(600); // its own undo step
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('auto on the left pushes it to the right end; the box shows auto; one undo step', async () => {
  await expect(input('Outside left')).toHaveAttribute('title', /auto/);
  await type('Outside left', 'auto');
  await expect.poll(async () => (await room()).right).toBe(0);
  expect((await room()).left).toBeGreaterThan(100);
  await expect(input('Outside left')).toHaveValue('auto');
  await expect(input('Outside right')).toHaveValue('0');
  await undo().click();
  await expect.poll(async () => (await room()).left).toBe(0);
  await expect(input('Outside left')).toHaveValue('0');
  await win.keyboard.press('Control+Shift+z');
  await expect.poll(async () => (await room()).right).toBe(0);
});

test('Auto in capitals works; a number replaces it', async () => {
  await type('Outside left', '24');
  await expect.poll(async () => (await room()).left).toBe(24);
  await type('Outside left', ' AUTO ');
  await expect.poll(async () => (await room()).right).toBe(0);
  await expect(input('Outside left')).toHaveValue('auto');
});

test('auto on both sides centres it', async () => {
  await type('Outside right', 'auto');
  await expect.poll(async () => { const r = await room(); return Math.abs(r.left - r.right); }).toBeLessThanOrEqual(1);
  await expect(input('Outside right')).toHaveValue('auto');
});

test('the exported page keeps it', async () => {
  const target = join(work, 'auto.html');
  await exportPage(app, win, target);
  const html = readFileSync(target, 'utf8');
  const id = await title().getAttribute('id');
  const rule = html.match(new RegExp(`#${id}\\{([^}]*)\\}`))?.[1] ?? '';
  expect(rule).toContain('margin-left:auto');
  expect(rule).toContain('margin-right:auto');
});

test('inside spacing takes numbers only', async () => {
  const before = await title().evaluate((el) => getComputedStyle(el).paddingLeft);
  await type('Inside left', 'auto');
  await expect(input('Inside left')).not.toHaveValue('auto');
  expect(await title().evaluate((el) => getComputedStyle(el).paddingLeft)).toBe(before);
  await expect(input('Inside left')).not.toHaveAttribute('title', /auto/);
});

test('with all sides linked, auto still goes on its own side only, and unlinks them', async () => {
  const link = win.getByRole('button', { name: 'Outside: same on all sides' });
  if ((await link.getAttribute('aria-pressed')) !== 'true') await link.click();
  await type('Outside top', '10');
  const margins = () => title().evaluate((el) => { const s = getComputedStyle(el); return [s.marginTop, s.marginRight, s.marginBottom, s.marginLeft]; });
  await expect.poll(margins).toEqual(['10px', '10px', '10px', '10px']);
  await type('Outside left', 'auto');
  await expect.poll(async () => (await room()).right).toBe(10);
  expect((await margins()).slice(0, 3)).toEqual(['10px', '10px', '10px']);
  await expect(link).toHaveAttribute('aria-pressed', 'false');
  await expect(input('Outside left')).toHaveValue('auto');
  await expect(input('Outside top')).toHaveValue('10');
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
