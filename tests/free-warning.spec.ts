// Phase 4, update 5: a warning when a free element goes off the page or out of its box on a screen size.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, openTemplate, tempDir, type Launched } from './helpers';
import { overflowOf } from '../src/renderer/src/canvas/freeRules';

test.describe.configure({ mode: 'serial' });

test('rules: off the page, cut off by its box, out of its box, or inside', () => {
  const box = { x: 100, y: 100, width: 300, height: 200 };
  const el = (x: number, y: number) => ({ x, y, width: 100, height: 50 });
  expect(overflowOf(el(150, 150), box, 1000, false)).toBeNull();
  expect(overflowOf(el(100.3, 100), box, 1000, true)).toBeNull(); // rounding
  expect(overflowOf(el(350, 150), box, 1000, false)).toBe('box');
  expect(overflowOf(el(150, 280), box, 1000, true)).toBe('cut');
  expect(overflowOf(el(950, 150), box, 1000, false)).toBe('page');
  expect(overflowOf(el(-20, 150), box, 1000, true)).toBe('page');
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  const work = tempDir('free-warning');
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  type Device = 'desktop' | 'tablet' | 'mobile';
  const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
  const card = (d: Device) => frame(d).locator('h3', { hasText: 'First thing' }).locator('xpath=..');
  const seg = (group: string, option: string) => win.getByRole('group', { name: group, exact: true }).getByRole('button', { name: option, exact: true });
  const warning = () => win.locator('.warn-note');
  const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
  const css = (l: Locator, prop: string) => l.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), prop);
  const number = async (label: string, n: number) => {
    const input = win.getByLabel(label, { exact: true });
    await input.fill(String(n));
    await input.press('Enter');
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

  test('free where it was: no warning on any size', async () => {
    await card('desktop').click({ position: { x: 4, y: 4 } });
    await seg('Position', 'Free').click();
    await expect.poll(() => css(card('mobile'), 'position')).toBe('absolute');
    await win.waitForTimeout(300);
    await expect(warning()).toHaveCount(0);
  });

  test('far to the right: out of its box on Desktop, off the page on the smaller sizes', async () => {
    await number('From the left', 900);
    await expect(warning()).toHaveText(/Off the page on Tablet and Mobile: visitors cannot see all of it\. Sticks out of its box on Desktop\./);
    await expect(warning().getByRole('button')).toHaveText(['In the flow on Tablet', 'In the flow on Mobile']);
    if (shots) await win.screenshot({ path: join(shots, 'too-far.png') });
  });

  test('In the flow on Mobile puts it back on phones; the warning follows', async () => {
    await win.waitForTimeout(1200); // its own undo step, not merged with the distance typed just before
    await warning().getByRole('button', { name: 'In the flow on Mobile' }).click();
    await expect.poll(() => css(card('mobile'), 'position')).toBe('relative');
    expect(await css(card('tablet'), 'position')).toBe('absolute');
    await expect(warning()).toHaveText(/^Off the page on Tablet: visitors cannot see all of it\. Sticks out of its box on Desktop\.In the flow on Tablet$/);
    await undo().click();
    await expect.poll(() => css(card('mobile'), 'position')).toBe('absolute');
    await expect(warning().getByRole('button')).toHaveCount(2);
  });

  test('only out of its box: said, with nothing to fix; back inside, the warning goes', async () => {
    // On phones it is as wide as its box (never wider), so 10 from the left sticks out by 10.
    await number('From the left', 10);
    await expect(warning()).toHaveText('Sticks out of its box on Mobile.');
    await expect(warning().getByRole('button')).toHaveCount(0);
    await number('From the left', 0);
    await expect(warning()).toHaveCount(0);
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
