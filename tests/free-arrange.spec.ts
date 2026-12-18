// Phase 4, update 4: align, distribute and stacking order for free elements.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';
import { alignMoves, bounds, distributeMoves, layerOf, layerZ, stepLayer } from '../src/renderer/src/canvas/align';

test.describe.configure({ mode: 'serial' });

test.describe('rules', () => {
  const a = { x: 0, y: 0, width: 100, height: 50 };
  const b = { x: 150, y: 30, width: 50, height: 100 };

  test('align on their own bounds, or on a given box', () => {
    expect(bounds([a, b])).toEqual({ x: 0, y: 0, width: 200, height: 130 });
    expect(alignMoves([a, b], 'left')).toEqual([{ dx: 0, dy: 0 }, { dx: -150, dy: 0 }]);
    expect(alignMoves([a, b], 'right')).toEqual([{ dx: 100, dy: 0 }, { dx: 0, dy: 0 }]);
    expect(alignMoves([a, b], 'middle')).toEqual([{ dx: 0, dy: 40 }, { dx: 0, dy: -15 }]);
    expect(alignMoves([b], 'center', { x: 0, y: 0, width: 400, height: 300 })).toEqual([{ dx: 25, dy: 0 }]);
    expect(alignMoves([b], 'bottom', { x: 0, y: 0, width: 400, height: 300 })).toEqual([{ dx: 0, dy: 170 }]);
  });

  test('even gaps: the outer ones stay, the inner ones move, in any order given', () => {
    const boxes = [{ x: 300, y: 0, width: 100, height: 10 }, { x: 0, y: 0, width: 100, height: 10 }, { x: 120, y: 0, width: 100, height: 10 }];
    // From 0 to 400, 300 of it taken: gaps of 50, so the middle one goes to 150.
    expect(distributeMoves(boxes, 'x')).toEqual([{ dx: 0, dy: 0 }, { dx: 0, dy: 0 }, { dx: 30, dy: 0 }]);
  });

  test('stacking order', () => {
    expect(['-1', 'auto', '0', '3'].map(layerOf)).toEqual(['behind', 'normal', 'normal', 'front']);
    expect(layerZ('front', ['auto', '2', '-1'])).toBe('3');
    expect(layerZ('front', ['auto'])).toBe('1');
    expect(layerZ('behind', ['5'])).toBe('-1');
    expect(layerZ('normal', ['5'])).toBe('auto');
    expect([stepLayer('normal', 1), stepLayer('front', 1), stepLayer('normal', -1), stepLayer('behind', -1)]).toEqual(['front', 'front', 'behind', 'behind']);
  });
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  const work = tempDir('free-arrange');
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  const frame = () => win.frameLocator('.gjs-frame-wrapper[data-device="desktop"] .gjs-frame');
  const card = (title: string) => frame().locator('h3', { hasText: title }).locator('xpath=..');
  const grid = () => card('First thing').locator('xpath=..');
  const seg = (group: string, option: string) => win.getByRole('group', { name: group, exact: true }).getByRole('button', { name: option, exact: true });
  const button = (name: string) => win.getByRole('button', { name, exact: true });
  const undo = () => button('Undo');
  const css = (l: Locator, prop: string) => l.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), prop);
  /** Where an element is in its box's padding area. */
  const at = (l: Locator) => l.evaluate((el) => {
    const a = el.getBoundingClientRect();
    const box = el.parentElement!;
    const b = box.getBoundingClientRect();
    return { x: Math.round(a.left - b.left - box.clientLeft), y: Math.round(a.top - b.top - box.clientTop), width: Math.round(a.width), height: Math.round(a.height), room: box.clientWidth };
  });
  const number = async (label: string, n: number) => {
    const input = win.getByLabel(label, { exact: true });
    await input.fill(String(n));
    await input.press('Enter');
    await win.waitForTimeout(300);
  };
  /** Select a card (on its padding, not its words), with Shift to add it to the selection. */
  const pick = async (title: string, shift = false) => {
    await card(title).click({ position: { x: 4, y: 4 }, modifiers: shift ? ['Shift'] : [] });
    await win.waitForTimeout(250);
  };
  /** Free, at this distance from the left and the top of the grid. */
  const place = async (title: string, left: number, top: number) => {
    await pick(title);
    await seg('Position', 'Free').click();
    await expect.poll(() => css(card(title), 'position')).toBe('absolute');
    await number('From the left', left);
    await number('From the top', top);
  };
  const undoAll = async () => {
    for (let i = 0; i < 40; i++) {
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

  test('one free element lines up in its box; one undo step each', async () => {
    await pick('First thing');
    await expect(button('Align right')).toHaveCount(0); // in the flow: nothing to align
    await seg('Position', 'Free').click();
    await expect.poll(() => css(card('First thing'), 'position')).toBe('absolute');
    await expect(button('Even gaps across')).toBeDisabled();
    await expect(win.getByRole('group', { name: 'Order', exact: true })).toHaveCount(0); // free: not in the order
    await button('Align right').click();
    await expect.poll(async () => { const a = await at(card('First thing')); return a.room - a.x - a.width; }).toBe(0);
    await button('Align centres across').click();
    await expect.poll(async () => { const a = await at(card('First thing')); return Math.abs(a.x + a.width / 2 - a.room / 2) <= 1; }).toBe(true);
    await undo().click();
    await expect.poll(async () => { const a = await at(card('First thing')); return a.room - a.x - a.width; }).toBe(0);
    await undoAll();
  });

  test('several free elements line up with each other, and spread out evenly', async () => {
    // (Each one still in the layout sits in the first place, so none is freed there.)
    await place('First thing', 0, 400);
    await place('Second thing', 763, 0);
    await place('Third thing', 300, 150);
    await pick('First thing');
    await pick('Second thing', true);
    await pick('Third thing', true);
    await expect(button('Even gaps across')).toBeEnabled();
    if (shots) await win.screenshot({ path: join(shots, 'arrange.png') });
    // From 0 to 1120 with 3 × 357 taken: the middle one goes to 357 + 24.5.
    await button('Even gaps across').click();
    await expect.poll(async () => Math.abs((await at(card('Third thing'))).x - 381.5) <= 1).toBe(true);
    await button('Even gaps down').click();
    // From 0 to 400 + its height: the middle one goes to the second's height plus an even gap.
    const [h1, h2, h3] = await Promise.all(['First thing', 'Second thing', 'Third thing'].map(async (t) => (await at(card(t))).height));
    const gap = (400 + h1 - h1 - h2 - h3) / 2;
    await expect.poll(async () => Math.abs((await at(card('Third thing'))).y - (h2 + gap)) <= 1).toBe(true);
    // The outer ones stayed.
    expect((await at(card('First thing'))).x).toBe(0);
    expect((await at(card('First thing'))).y).toBe(400);
    await button('Align top').click();
    for (const t of ['First thing', 'Second thing', 'Third thing']) await expect.poll(async () => (await at(card(t))).y, t).toBe(0);
    await undo().click(); // one step for all three
    await expect.poll(async () => (await at(card('First thing'))).y).toBe(400);
    expect((await at(card('Second thing'))).y).toBe(0);
  });

  test('stacking order: in front of the others in front, behind keeps above its box', async () => {
    await pick('Second thing');
    await expect(seg('Stacking', 'Normal')).toHaveAttribute('aria-pressed', 'true');
    await seg('Stacking', 'Front').click();
    await expect.poll(() => css(card('Second thing'), 'z-index')).toBe('1');
    await pick('First thing');
    await seg('Stacking', 'Front').click();
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('2');
    await seg('Stacking', 'Back').click();
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('-1');
    expect(await css(grid(), 'isolation')).toBe('isolate');
    await expect(seg('Stacking', 'Back')).toHaveAttribute('aria-pressed', 'true');
    await undo().click(); // the box's isolation and the element's order, one step
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('2');
    expect(await css(grid(), 'isolation')).toBe('auto');
  });

  test('Ctrl+] and Ctrl+[ step to the front and the back', async () => {
    await seg('Stacking', 'Normal').click();
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('auto');
    await win.mouse.move(5, 5);
    await win.keyboard.press('Control+BracketRight');
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('2');
    await win.keyboard.press('Control+BracketLeft');
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('auto');
    await win.keyboard.press('Control+BracketLeft');
    await expect.poll(() => css(card('First thing'), 'z-index')).toBe('-1');
    await expect(seg('Stacking', 'Back')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the exported page keeps it', async () => {
    const target = join(work, 'arranged.html');
    await exportPage(app, win, target);
    const html = readFileSync(target, 'utf8');
    const id = await card('First thing').getAttribute('id');
    const box = await grid().getAttribute('id');
    expect(html).toMatch(new RegExp(`#${id}\\{[^}]*z-index:-1`));
    expect(html).toMatch(new RegExp(`#${box}\\{[^}]*isolation:isolate`));
    await undoAll();
    expect(await css(card('First thing'), 'position')).toBe('static');
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
