// Design mode, phase 2: selecting, resizing, distances, duplicate and arrow keys.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';
import { boxBetween, distances, encloses } from '../src/renderer/src/canvas/geometry';

test.describe.configure({ mode: 'serial' });

const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;

type Device = 'desktop' | 'tablet' | 'mobile';
const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const title = (d: Device) => frame(d).locator('h1').first();
const cards = (d: Device) => frame(d).locator('h3');
const card = (d: Device, n: number) => cards(d).nth(n).locator('xpath=..');
const handle = (h: string) => win.locator(`.ov-handle.ov-${h}`);
const selected = () => win.locator('.ov-selected');
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
const size = (l: Locator) => l.evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }));

/** Box of an element on the screen, measured by hand because the frames are zoomed. */
const screen = (l: Locator) => l.evaluate((el) => {
  const r = el.getBoundingClientRect();
  const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
  const b = f.getBoundingClientRect();
  const k = b.width / f.offsetWidth;
  return { x: b.x + r.x * k, y: b.y + r.y * k, w: r.width * k, h: r.height * k };
});
const click = async (l: Locator, keys: string[] = [], at = { x: 0.5, y: 0.5 }) => {
  const b = await screen(l);
  for (const k of keys) await win.keyboard.down(k);
  await win.mouse.move(b.x + b.w * at.x, b.y + b.h * at.y);
  await win.mouse.click(b.x + b.w * at.x, b.y + b.h * at.y);
  for (const k of keys) await win.keyboard.up(k);
};
/** A card itself: its edge, beside the words. */
const clickCard = (d: Device, n: number, keys: string[] = []) => click(card(d, n), keys, { x: 0.5, y: 0.05 });
const fit = async () => {
  await menu(app, 'View', 'Fit to Window');
  await win.waitForTimeout(400);
};
/** Drag a handle; `during` runs before letting go. */
const drag = async (h: string, dx: number, dy: number, during?: () => Promise<void>) => {
  await expect(handle(h)).toBeVisible();
  await win.waitForTimeout(60); // it is drawn in the next frame after a click
  const b = (await handle(h).boundingBox())!;
  const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await win.mouse.move(from.x, from.y);
  await win.mouse.down();
  await win.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 });
  await win.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
  await win.waitForTimeout(60);
  await during?.();
  await win.mouse.up();
  await win.waitForTimeout(60);
  return { x: from.x + dx, y: from.y + dy };
};

test.beforeAll(async () => {
  ({ app, win } = await launch(join(tempDir('select'), 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
  await openTemplate(win);
  await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Design' }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  await win.waitForTimeout(600);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('distances between boxes', () => {
  const a = { x: 10, y: 10, width: 20, height: 20 };
  expect(distances(a, { x: 50, y: 10, width: 20, height: 20 })).toEqual([{ x: 30, y: 20, width: 20, height: 0 }]);
  const inner = distances(a, { x: 0, y: 0, width: 100, height: 50 });
  expect(inner.map((d) => d.width + d.height)).toEqual([10, 70, 10, 20]);
  expect(encloses({ x: 0, y: 0, width: 30, height: 30 }, a)).toBe(true);
  expect(boxBetween({ x: 5, y: 9 }, { x: 1, y: 2 })).toEqual({ x: 1, y: 2, width: 4, height: 7 });
});

test('the selected element has one outline per frame, and handles in the active one', async () => {
  await clickCard('desktop', 0);
  await expect(selected()).toHaveCount(1);
  await expect(win.locator('.ov-echo')).toHaveCount(2);
  const [o, b] = [(await selected().boundingBox())!, await screen(card('desktop', 0))];
  for (const [x, y] of [[o.x, b.x], [o.y, b.y], [o.width, b.w], [o.height, b.h]]) expect(Math.abs(x - y)).toBeLessThan(1.5);
  await expect(handle('se')).toBeVisible();
  // The outline follows the canvas.
  await win.mouse.wheel(0, 60);
  await expect.poll(async () => Math.round((await selected().boundingBox())!.y - o.y)).toBe(-60);
  await fit();
  // Beside the pages: nothing is selected.
  const area = (await win.locator('.canvas-area').boundingBox())!;
  await win.mouse.click(area.x + 12, area.y + 300);
  await expect(selected()).toHaveCount(0);
  await expect(handle('se')).toBeHidden();
});

test('the very first resize can be undone', async () => {
  await clickCard('mobile', 1);
  const before = await size(card('mobile', 1));
  await expect(undo()).toBeDisabled();
  await drag('s', 0, 30);
  await expect(undo()).toBeEnabled();
  await undo().click();
  await expect.poll(() => size(card('mobile', 1))).toEqual(before);
});

test('letting go ends the edge where the mouse is, even without a move before it', async () => {
  await clickCard('mobile', 1);
  await expect(handle('s')).toBeVisible();
  await win.waitForTimeout(60);
  const before = await size(card('mobile', 1));
  const b = (await handle('s').boundingBox())!;
  await win.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await win.mouse.down();
  // The only report of the movement is the release itself, 30 px lower.
  await handle('s').evaluate((el, at) => {
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: at.x, clientY: at.y, pointerId: 1, isPrimary: true, button: 0 }));
  }, { x: b.x + b.width / 2, y: b.y + b.height / 2 + 30 });
  await win.mouse.up();
  await expect.poll(async () => (await size(card('mobile', 1))).h).toBeGreaterThan(before.h + 60);
  await undo().click();
  await expect.poll(() => size(card('mobile', 1))).toEqual(before);
});

for (const zoom of [10, 0, 100, 400]) {
  test(`resizing follows the mouse and is one undo step (${zoom ? zoom + '%' : 'fitted'})`, async () => {
    await fit();
    await click(title('desktop'));
    const before = await size(title('desktop'));
    if (zoom) {
      await menu(app, 'View', 'Zoom to Selection');
      await menu(app, 'View', 'Zoom to 100%'); // around the middle, where the element now is
      const zoomButton = win.getByRole('button', { name: 'Zoom', exact: true });
      await expect(zoomButton).toContainText('100%');
      for (let i = 0; i < 12 && !(await zoomButton.innerText()).startsWith(`${zoom}%`); i++) {
        await menu(app, 'View', zoom > 100 ? 'Zoom In' : 'Zoom Out');
        await win.waitForTimeout(30);
      }
      await expect(win.getByRole('button', { name: 'Zoom', exact: true })).toContainText(`${zoom}%`);
    }
    await win.waitForTimeout(350);
    const h = zoom >= 100 ? 's' : 'e'; // the side edges are outside the window then
    if (zoom === 10) {
      // Tiny on the screen: one handle is left, and it still works.
      const width = (await screen(title('desktop'))).w;
      expect(width).toBeLessThan(150);
    }
    if (h === 'e') {
      const to = await drag('e', zoom === 10 ? -8 : -60, 0, async () => {
        await win.waitForTimeout(700); // a long stop in the middle of a drag
        await win.mouse.move((await handle('e').boundingBox())!.x + 4, (await screen(title('desktop'))).y + 3);
        await win.waitForTimeout(60);
      });
      const b = await screen(title('desktop'));
      expect(Math.abs(b.x + b.w - to.x)).toBeLessThan(3);
      expect((await size(title('desktop'))).w).toBeLessThan(before.w);
    } else {
      const to = await drag('s', 0, 80);
      const b = await screen(title('desktop'));
      expect(Math.abs(b.y + b.h - to.y)).toBeLessThan(6);
      expect((await size(title('desktop'))).h).toBeGreaterThan(before.h);
    }
    await undo().click();
    await expect.poll(() => size(title('desktop'))).toEqual(before);
    await redo().click();
    await expect.poll(() => size(title('desktop'))).not.toEqual(before);
    await undo().click();
    await expect.poll(() => size(title('desktop'))).toEqual(before);
  });
}

test('full width becomes Fill, and pictures keep their proportions', async () => {
  await fit();
  await click(title('desktop'));
  const full = (await size(title('desktop'))).w;
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
  const width = win.getByRole('group', { name: 'Width', exact: true });
  await drag('e', -60, 0);
  await expect(width.getByRole('button', { name: 'Fixed' })).toHaveAttribute('aria-pressed', 'true');
  expect((await size(title('desktop'))).w).toBeLessThan(full);
  await drag('e', 58, 0); // almost back: snaps
  await expect(width.getByRole('button', { name: 'Fill' })).toHaveAttribute('aria-pressed', 'true');
  expect((await size(title('desktop'))).w).toBe(full);
  await undo().click();
  await undo().click();
  const picture = frame('desktop').locator('img').first();
  await click(picture);
  const before = await size(picture);
  await drag('se', -50, -10);
  const after = await size(picture);
  expect(after.w).toBeLessThan(before.w - 50);
  expect(after.w / after.h).toBeCloseTo(before.w / before.h, 1);
  await undo().click();
  await expect.poll(() => size(picture)).toEqual(before);
});

test('Escape cancels a resize', async () => {
  await fit();
  await clickCard('desktop', 0);
  const before = await size(card('desktop', 0));
  const canUndo = await undo().isEnabled();
  await drag('s', 0, 60, async () => {
    expect((await size(card('desktop', 0))).h).toBeGreaterThan(before.h);
    await win.keyboard.press('Escape');
  });
  await expect.poll(() => size(card('desktop', 0))).toEqual(before);
  expect(await undo().isEnabled()).toBe(canUndo);
});

test('resizing on the phone leaves the other sizes alone; boxes keep room for their words', async () => {
  await clickCard('mobile', 0);
  await expect(win.getByRole('button', { name: 'Mobile', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
  const before = { d: await size(card('desktop', 0)), m: await size(card('mobile', 0)) };
  await drag('s', 0, 30);
  expect((await size(card('mobile', 0))).h).toBeGreaterThan(before.m.h + 60);
  expect(await size(card('desktop', 0))).toEqual(before.d);
  await drag('s', 0, -200); // smaller than the words: stops there
  expect((await size(card('mobile', 0))).h).toBeGreaterThanOrEqual(before.m.h - 1);
  await undo().click();
  await undo().click();
  await expect.poll(() => size(card('mobile', 0))).toEqual(before.m);
});

test('Shift+click adds and removes one element', async () => {
  await clickCard('desktop', 0);
  await clickCard('desktop', 2, ['Shift']);
  await expect(selected()).toHaveCount(2); // not the one in between
  await expect(handle('se')).toBeHidden();
  if (shots) await win.screenshot({ path: join(shots, 'two.png') });
  await clickCard('desktop', 0, ['Shift']);
  await expect(selected()).toHaveCount(1);
});

test('dragging a box selects what is inside', async () => {
  await fit();
  const [a, b] = [await screen(card('desktop', 0)), await screen(card('desktop', 1))];
  // On the page, with Shift: two cards.
  await click(title('desktop'));
  const area = (await win.locator('.canvas-area').boundingBox())!;
  await win.mouse.click(area.x + 12, area.y + 500);
  await win.keyboard.down('Shift');
  await win.mouse.move(a.x - 6, a.y - 4);
  await win.mouse.down();
  await win.mouse.move(b.x + b.w + 3, b.y + b.h + 5, { steps: 6 });
  await expect(win.locator('.ov-box')).toHaveCount(1);
  if (shots) await win.screenshot({ path: join(shots, 'box.png') });
  await win.mouse.up();
  await win.keyboard.up('Shift');
  await expect(win.locator('.ov-box')).toHaveCount(0);
  await expect(selected()).toHaveCount(2);
  // From beside the page, without a key: crosses into the frame.
  const all = await screen(card('desktop', 0).locator('xpath=..'));
  await win.mouse.move(area.x + 14, all.y - 5);
  await win.mouse.down();
  await win.mouse.move(all.x + all.w + 8, all.y + all.h + 8, { steps: 8 });
  await win.mouse.up();
  await expect(selected()).toHaveCount(1);
  const o = (await selected().boundingBox())!;
  expect(Math.abs(o.width - all.w)).toBeLessThan(2); // the box that holds the cards
});

test('Alt shows distances', async () => {
  await clickCard('desktop', 0);
  const b = await screen(card('desktop', 1));
  await win.mouse.move(b.x + b.w / 2, b.y + b.h - 3);
  await win.keyboard.down('Alt');
  const gap = await card('desktop', 0).evaluate((el) => Math.round(el.nextElementSibling!.getBoundingClientRect().left - el.getBoundingClientRect().right));
  await expect(win.locator('.ov-number').first()).toHaveText(String(gap));
  if (shots) await win.screenshot({ path: join(shots, 'alt.png') });
  await win.keyboard.up('Alt');
  await expect(win.locator('.ov-number')).toHaveCount(0);
});

test('duplicate keeps the styles, in one undo step', async () => {
  await clickCard('mobile', 1);
  await drag('s', 0, 30);
  const tall = await size(card('mobile', 1));
  await win.keyboard.press('Control+d');
  for (const d of ['desktop', 'tablet', 'mobile'] as const) await expect(cards(d)).toHaveCount(4);
  expect(await size(card('mobile', 2))).toEqual(tall);
  await expect(selected()).toHaveCount(1);
  await undo().click();
  for (const d of ['desktop', 'tablet', 'mobile'] as const) await expect(cards(d)).toHaveCount(3);
  expect(await size(card('mobile', 1))).toEqual(tall);
  await undo().click();
});

test('arrow keys move an element among its neighbours', async () => {
  await fit();
  const words = () => cards('desktop').allInnerTexts();
  // Keys that follow each other within milliseconds would be joined into one undo step.
  const press = async (key: string) => {
    await win.waitForTimeout(50);
    await win.keyboard.press(key);
  };
  const before = await words();
  await clickCard('desktop', 0);
  await press('ArrowRight');
  await expect.poll(words).toEqual([before[1], before[0], before[2]]);
  await expect(selected()).toHaveCount(1);
  await press('ArrowRight');
  await expect.poll(words).toEqual([before[1], before[2], before[0]]);
  await press('ArrowRight'); // the last place
  await expect.poll(words).toEqual([before[1], before[2], before[0]]);
  await press('ArrowLeft');
  await expect.poll(words).toEqual([before[1], before[0], before[2]]);
  for (let i = 0; i < 3; i++) await undo().click();
  await expect.poll(words).toEqual(before);
  // Arrow keys in a field stay in the field.
  await win.getByRole('tab', { name: 'Insert' }).click();
  await win.getByPlaceholder(/Search/).focus();
  await win.keyboard.press('ArrowRight');
  expect(await words()).toEqual(before);
});

test('Preview and Simple mode have none of this', async () => {
  await clickCard('desktop', 0);
  await win.locator('.topbar').getByRole('button', { name: /^Preview/ }).click();
  await expect(win.locator('.canvas-overlay')).toHaveCount(0);
  await win.keyboard.press('Escape');
  await expect(win.locator('.canvas-overlay')).toHaveCount(1);
  await win.getByRole('button', { name: 'Simple', exact: true }).click();
  await expect(win.locator('.canvas-overlay')).toHaveCount(0);
  await win.waitForTimeout(400);
  await win.frameLocator('.gjs-frame').locator('h1').first().click();
  await expect(win.frameLocator('.gjs-frame').locator('h1.gjs-selected')).toHaveCSS('outline-style', 'solid');
});
