// Phase 4: free position. An element placed by hand in its box, pinned to a side or the centre.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';
import { freeStyles, offsetOf, offsetStyles, pinXStyles, pinYStyles, readPins } from '../src/renderer/src/canvas/freeRules';
import { linesOf, snapAxis, snapMove } from '../src/renderer/src/canvas/snap';

test.describe.configure({ mode: 'serial' });

test.describe('rules', () => {
  const p = { x: 10, y: 20, width: 100, height: 50 };
  const room = { width: 300, height: 200 };

  test('free where it is: pinned top left, keeping its width', () => {
    expect(freeStyles(p, room)).toEqual({
      position: 'absolute', width: '100px', 'max-width': '100%',
      left: '10px', right: 'auto', 'margin-left': '0px', 'margin-right': '0px',
      top: '20px', bottom: 'auto', 'margin-top': '0px', 'margin-bottom': '0px',
    });
  });

  test('a width of its own is not written', () => {
    expect(freeStyles(p, room, false)).not.toHaveProperty('width');
    expect(freeStyles(p, room, false)).toMatchObject({ position: 'absolute', 'max-width': '100%', left: '10px' });
  });

  test('pins: right and bottom measure from those sides; centre from the middle', () => {
    expect(pinXStyles(p, room, 'right')).toMatchObject({ left: 'auto', right: '190px' });
    expect(pinYStyles(p, room, 'bottom')).toMatchObject({ top: 'auto', bottom: '130px' });
    // Its centre is at 60, the box's at 150: 90 to the left of the middle.
    expect(pinXStyles(p, room, 'center')).toEqual({ left: '-90px', right: '90px', 'margin-left': 'auto', 'margin-right': 'auto', width: '100px' });
    expect(pinYStyles(p, room, 'center')).toEqual({ top: '-55px', bottom: '55px', 'margin-top': 'auto', 'margin-bottom': 'auto', height: '50px' });
  });

  test('pins and distances read back from the styles', () => {
    const read = (s: Record<string, string>) => (prop: string) => s[prop];
    const right = { ...pinXStyles(p, room, 'right'), ...pinYStyles(p, room, 'bottom') };
    expect(readPins(read(right))).toEqual({ x: 'right', y: 'bottom' });
    expect(offsetOf('right', read(right), 'x')).toBe(190);
    const centre = { ...pinXStyles(p, room, 'center'), ...pinYStyles(p, room, 'center') };
    expect(readPins(read(centre))).toEqual({ x: 'center', y: 'center' });
    expect(offsetOf('center', read(centre), 'x')).toBe(-90);
    expect(readPins(read(freeStyles(p, room)))).toEqual({ x: 'left', y: 'top' });
    expect(offsetStyles('center', 'x', 12)).toEqual({ left: '12px', right: '-12px' });
    expect(offsetStyles('bottom', 'y', 8)).toEqual({ bottom: '8px' });
  });
});

test.describe('snap rules', () => {
  const room = linesOf({ x: 0, y: 0, width: 300, height: 200 });

  test('the nearest line within reach wins; out of reach, nothing', () => {
    expect(snapAxis([3, 50, 97], room.x, 6)).toMatchObject({ delta: -3 });
    expect(snapAxis([10, 50, 90], room.x, 6)).toBeNull();
    // Its centre (148) is 2 from the box's (150), closer than its left edge (5) to 0.
    expect(snapAxis([5, 148, 291], room.x, 6)).toMatchObject({ delta: 2 });
  });

  test('a move is caught on both axes, with a guide for each line it sits on', () => {
    const start = { x: 40, y: 40, width: 100, height: 50 };
    const r = snapMove(start, -37, 113, room, 6);
    expect(r).toMatchObject({ dx: -40, dy: 110 }); // left edge on 0, bottom on 200
    expect(r.guides).toEqual([
      { x: 0, y: 0, width: 0, height: 200 },
      { x: 0, y: 200, width: 300, height: 0 },
    ]);
    // Far from every line it moves freely, without guides.
    expect(snapMove(start, 30, 20, room, 6)).toEqual({ dx: 30, dy: 20, guides: [] });
  });

  test('lines of a neighbour count too, and a guide runs from it to the element', () => {
    const lines = linesOf({ x: 200, y: 300, width: 50, height: 50 });
    const r = snapMove({ x: 0, y: 0, width: 40, height: 40 }, 158, 2, lines, 6);
    expect(r.dx).toBe(160); // right edge on the neighbour's left edge (200)
    expect(r.guides).toEqual([{ x: 200, y: 2, width: 0, height: 348 }]);
  });
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  const work = tempDir('free-position');
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  type Device = 'desktop' | 'tablet' | 'mobile';
  const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
  const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
  const card = (d: Device, title = 'First thing') => frame(d).locator('h3', { hasText: title }).locator('xpath=..');
  const grid = (d: Device) => card(d).locator('xpath=..');
  const seg = (group: string, option: string) => win.getByRole('group', { name: group, exact: true }).getByRole('button', { name: option, exact: true });
  const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
  const css = (l: Locator, prop: string) => l.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), prop);
  /** Where an element is in its box's padding area, in page pixels. */
  const at = (l: Locator) => l.evaluate((el) => {
    const a = el.getBoundingClientRect();
    const box = el.parentElement!;
    const b = box.getBoundingClientRect();
    return { x: Math.round(a.left - b.left - box.clientLeft), y: Math.round(a.top - b.top - box.clientTop), width: Math.round(a.width), room: box.clientWidth };
  });
  async function device(name: string) {
    await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name, exact: true }).click();
    await win.waitForTimeout(500);
  }
  const undoAll = async () => {
    for (let i = 0; i < 30; i++) {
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

  test('a section has no Position: it stays in the page', async () => {
    await frame('desktop').locator('section', { hasText: 'What we do' }).first().click({ position: { x: 4, y: 4 } });
    await expect(win.locator('.sel-card')).toBeVisible();
    await expect(win.getByRole('group', { name: 'Position', exact: true })).toHaveCount(0);
  });

  test('Free: it stays exactly where it was, its neighbours close up; one undo step', async () => {
    await card('desktop').click({ position: { x: 4, y: 4 } });
    await expect(seg('Position', 'In the flow')).toHaveAttribute('aria-pressed', 'true');
    const before = await at(card('desktop'));
    const second = await at(card('desktop', 'Second thing'));
    await seg('Position', 'Free').click();
    for (const d of DEVICES) await expect.poll(() => css(card(d), 'position'), d).toBe('absolute');
    expect(await css(grid('desktop'), 'position')).toBe('relative');
    const after = await at(card('desktop'));
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
    // The second card takes the first place.
    expect((await at(card('desktop', 'Second thing'))).x).toBeLessThan(second.x);
    await expect(seg('Pin across', 'Left')).toHaveAttribute('aria-pressed', 'true');
    await expect(seg('Pin down', 'Top')).toHaveAttribute('aria-pressed', 'true');
    if (shots) await win.screenshot({ path: join(shots, 'free.png') });
    await undo().click();
    await expect.poll(() => css(card('desktop'), 'position')).toBe('static');
    expect(await css(grid('desktop'), 'position')).toBe('static');
    await expect(undo()).toBeDisabled();
    await seg('Position', 'Free').click();
    await expect.poll(() => css(card('desktop'), 'position')).toBe('absolute');
  });

  test('pinned right: it does not move; then 0 from the right puts it at the right edge', async () => {
    const before = await at(card('desktop'));
    await seg('Pin across', 'Right').click();
    await expect(seg('Pin across', 'Right')).toHaveAttribute('aria-pressed', 'true');
    const after = await at(card('desktop'));
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    const input = win.getByLabel('From the right', { exact: true });
    await expect(input).toHaveValue(String(before.room - before.x - before.width));
    await input.fill('0');
    await input.press('Enter');
    await expect.poll(async () => { const a = await at(card('desktop')); return a.room - a.x - a.width; }).toBe(0);
    // On a narrower tablet it stays at the right edge.
    const t = await at(card('tablet'));
    expect(Math.abs(t.room - t.x - t.width)).toBeLessThanOrEqual(1);
  });

  test('pinned to the centre: it stays put, and keeps to the middle of a narrower box', async () => {
    const before = await at(card('desktop'));
    await seg('Pin across', 'Centre').click();
    const after = await at(card('desktop'));
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    // The field shows the distance from the centre now, not the one typed for the right side.
    await expect(win.getByLabel('From the centre across', { exact: true })).toHaveValue(String(Math.round(after.x + after.width / 2 - after.room / 2)));
    await win.getByLabel('From the centre across', { exact: true }).fill('0');
    await win.getByLabel('From the centre across', { exact: true }).press('Enter');
    for (const d of DEVICES) {
      await expect.poll(async () => { const a = await at(card(d)); return Math.round(Math.abs(a.x + a.width / 2 - a.room / 2)); }, d).toBeLessThanOrEqual(1);
    }
  });

  test('pinned to the bottom: it stays put', async () => {
    const before = await at(card('desktop'));
    await seg('Pin down', 'Bottom').click();
    await expect(seg('Pin down', 'Bottom')).toHaveAttribute('aria-pressed', 'true');
    const after = await at(card('desktop'));
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    await expect(win.getByLabel('From the bottom', { exact: true })).toBeVisible();
  });

  test('In the flow on Mobile: back in the grid on phones only', async () => {
    await device('Mobile');
    await expect(seg('Position', 'Free')).toHaveAttribute('aria-pressed', 'true');
    await seg('Position', 'In the flow').click();
    await expect.poll(() => css(card('mobile'), 'position')).toBe('relative');
    // No distance from Desktop moves it there: it lines up with the next card.
    expect((await at(card('mobile'))).x).toBe((await at(card('mobile', 'Second thing'))).x);
    expect(await css(card('desktop'), 'position')).toBe('absolute');
    expect(await css(card('tablet'), 'position')).toBe('absolute');
    // It is the first card again there, above the second.
    const [a, b] = await Promise.all([card('mobile').boundingBox(), card('mobile', 'Second thing').boundingBox()]);
    expect(a!.y).toBeLessThan(b!.y);
    await device('Desktop');
  });

  test('the exported page keeps it', async () => {
    const target = join(work, 'free.html');
    await exportPage(app, win, target);
    const html = readFileSync(target, 'utf8');
    const id = await card('desktop').getAttribute('id');
    expect(html).toMatch(new RegExp(`#${id}\\{[^}]*position:absolute`));
    expect(html).toMatch(new RegExp(`@media \\(max-width: 480px\\)\\{[^@]*#${id}\\{[^}]*position:relative`));
    await undoAll();
    expect(await css(card('desktop'), 'position')).toBe('static');
  });

  // ---- Moving by hand (update 2) ----

  /** A point of an element on the screen; `at` is a fraction of its box. */
  const point = (l: Locator, at = { x: 0.5, y: 0.5 }) => l.evaluate((el, at) => {
    const r = el.getBoundingClientRect();
    const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
    const b = f.getBoundingClientRect();
    const k = b.width / f.offsetWidth;
    return { x: b.x + (r.x + r.width * at.x) * k, y: b.y + (r.y + r.height * at.y) * k, k };
  }, at);
  /** Drag on the screen from a point of an element by a distance in page pixels. */
  /** Drag on the screen from a point of an element by a distance in page pixels. */
  async function dragBy(l: Locator, dx: number, dy: number, during?: () => Promise<void>, exactly = false) {
    const a = await point(l, { x: 0.5, y: 0.2 });
    await win.mouse.move(a.x, a.y);
    await win.mouse.down();
    await win.mouse.move(a.x + 3, a.y, { steps: 2 });
    if (exactly) await win.keyboard.down('Control'); // once moving: Ctrl at the press is for selecting
    await win.mouse.move(a.x + dx * a.k, a.y + dy * a.k, { steps: 8 });
    await during?.();
    await win.mouse.up();
    if (exactly) await win.keyboard.up('Control');
    await win.waitForTimeout(200);
  }
  /** Exactly by that distance: Ctrl turns snapping off. */
  const dragExactly = (l: Locator, dx: number, dy: number, during?: () => Promise<void>) => dragBy(l, dx, dy, during, true);
  const freeFirstCard = async () => {
    await card('desktop').click({ position: { x: 4, y: 4 } });
    await seg('Position', 'Free').click();
    await expect.poll(() => css(card('desktop'), 'position')).toBe('absolute');
    await win.waitForTimeout(600);
  };

  test('dragging a free element moves it by hand; one undo step', async () => {
    await freeFirstCard();
    const before = await at(card('desktop'));
    const second = await at(card('desktop', 'Second thing'));
    await dragExactly(card('desktop').locator('h3'), 60, 40);
    const after = await at(card('desktop'));
    expect(Math.abs(after.x - before.x - 60)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.y - before.y - 40)).toBeLessThanOrEqual(2);
    // Nothing else moved, and it is still where it was in the page.
    expect(await at(card('desktop', 'Second thing'))).toEqual(second);
    await expect(win.getByLabel('From the left', { exact: true })).toHaveValue(String(after.x));
    await undo().click();
    await expect.poll(async () => (await at(card('desktop'))).x).toBe(before.x);
    expect((await at(card('desktop'))).y).toBe(before.y);
  });

  test('Escape while dragging puts it back', async () => {
    const before = await at(card('desktop'));
    await dragExactly(card('desktop').locator('h3'), 80, 30, () => win.keyboard.press('Escape'));
    expect(await at(card('desktop'))).toEqual(before);
  });

  test('pinned right, it moves the same way and keeps the pin', async () => {
    await seg('Pin across', 'Right').click();
    const before = await at(card('desktop'));
    await dragExactly(card('desktop').locator('h3'), 30, 0);
    const after = await at(card('desktop'));
    expect(Math.abs(after.x - before.x - 30)).toBeLessThanOrEqual(2);
    await expect(seg('Pin across', 'Right')).toHaveAttribute('aria-pressed', 'true');
    await expect(win.getByLabel('From the right', { exact: true })).toHaveValue(String(after.room - after.x - after.width));
  });

  test('arrow keys: 1 pixel, 10 with Shift; quick presses are one undo step', async () => {
    await win.mouse.move(5, 5);
    await win.waitForTimeout(600);
    const before = await at(card('desktop'));
    await win.keyboard.press('ArrowLeft');
    await win.keyboard.press('ArrowLeft');
    await win.keyboard.press('Shift+ArrowDown');
    await expect.poll(async () => (await at(card('desktop'))).y).toBe(before.y + 10);
    expect((await at(card('desktop'))).x).toBe(before.x - 2);
    await win.waitForTimeout(600);
    await undo().click();
    await expect.poll(async () => (await at(card('desktop'))).y).toBe(before.y);
    expect((await at(card('desktop'))).x).toBe(before.x);
  });

  // ---- Snap guides (update 3) ----

  const guides = () => win.locator('.ov-guide');

  test('dragged near its box\'s left edge it snaps onto it, with a guide while dragging', async () => {
    await seg('Pin across', 'Left').click();
    await win.getByLabel('From the left', { exact: true }).fill('30');
    await win.getByLabel('From the left', { exact: true }).press('Enter');
    await expect.poll(async () => (await at(card('desktop'))).x).toBe(30);
    let shown = 0;
    await dragBy(card('desktop').locator('h3'), -26, 0, async () => {
      shown = await guides().count();
      await expect(win.locator('.ov-hovered')).toHaveCount(0); // what is under the mouse is not offered meanwhile
      if (shots) await win.screenshot({ path: join(shots, 'snap.png') });
    });
    expect(shown).toBeGreaterThan(0);
    await expect(guides()).toHaveCount(0);
    expect((await at(card('desktop'))).x).toBe(0);
  });

  test('with Ctrl held it goes exactly where the mouse says', async () => {
    // At 40 its right edge would be 16 from the third card's left: close enough to snap at this zoom.
    await dragExactly(card('desktop').locator('h3'), 40, 0, async () => expect(guides()).toHaveCount(0));
    expect((await at(card('desktop'))).x).toBe(40);
  });

  test('its centre snaps to its box\'s centre', async () => {
    const a = await at(card('desktop'));
    const to = a.room / 2 + 5 - (a.x + a.width / 2);
    await dragBy(card('desktop').locator('h3'), to, 0);
    const b = await at(card('desktop'));
    expect(Math.abs(b.x + b.width / 2 - b.room / 2)).toBeLessThanOrEqual(1);
    await undo().click(); await undo().click(); await undo().click();
    await win.waitForTimeout(300);
  });

  test('dragged in the phone frame, it moves on phones only', async () => {
    // Pinned right at a desktop distance it is off the narrow phone box (update 5 warns of that): pin it left.
    await seg('Pin across', 'Left').click();
    await expect.poll(async () => (await at(card('mobile'))).x).toBeGreaterThanOrEqual(0);
    const desktop = await at(card('desktop'));
    const phone = await at(card('mobile'));
    await dragExactly(card('mobile').locator('h3'), 20, 15);
    const moved = await at(card('mobile'));
    expect(Math.abs(moved.y - phone.y - 15)).toBeLessThanOrEqual(2);
    expect(await at(card('desktop'))).toEqual(desktop);
    await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name: 'Desktop', exact: true }).click();
    await undoAll();
    expect(await css(card('desktop'), 'position')).toBe('static');
  });

  test('an element in the flow is still dragged to a new place in the order', async () => {
    await dragBy(card('desktop', 'First thing').locator('h3'), 0, 0); // a press, not a move
    const first = card('desktop', 'First thing');
    const third = await point(card('desktop', 'Third thing'), { x: 0.9, y: 0.5 });
    const a = await point(first, { x: 0.5, y: 0.2 });
    await win.mouse.move(a.x, a.y);
    await win.mouse.down();
    await win.mouse.move(a.x + 5, a.y, { steps: 2 });
    await win.mouse.move(third.x, third.y, { steps: 10 });
    await win.mouse.up();
    await expect.poll(() => frame('desktop').locator('h3').allTextContents()).toEqual(['Second thing', 'Third thing', 'First thing']);
    await undoAll();
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
