// Design mode, phase 3: dragging an element to another place in the order.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, openTemplate, tempDir, type Launched } from './helpers';
import { insertIndex, lineAt } from '../src/renderer/src/canvas/reorder';

test.describe.configure({ mode: 'serial' });

test.describe('rules', () => {
  const col = [{ x: 0, y: 0, width: 100, height: 40 }, { x: 0, y: 50, width: 100, height: 40 }, { x: 0, y: 100, width: 100, height: 40 }];
  const row = [{ x: 0, y: 0, width: 40, height: 30 }, { x: 50, y: 0, width: 40, height: 30 }];
  const grid = [
    { x: 0, y: 0, width: 40, height: 30 }, { x: 50, y: 0, width: 40, height: 30 },
    { x: 0, y: 40, width: 40, height: 30 }, { x: 50, y: 40, width: 40, height: 30 },
  ];

  test('which place a point means', () => {
    expect(insertIndex(col, { x: 50, y: 5 }, 'column')).toBe(0);
    expect(insertIndex(col, { x: 50, y: 30 }, 'column')).toBe(1); // lower half of the first
    expect(insertIndex(col, { x: 50, y: 135 }, 'column')).toBe(3);
    expect(insertIndex(row, { x: 60, y: 10 }, 'row')).toBe(1);
    expect(insertIndex(row, { x: 85, y: 10 }, 'row')).toBe(2);
    expect(insertIndex(grid, { x: 55, y: 50 }, 'wrap')).toBe(3); // second row, left half of the right one
    expect(insertIndex(grid, { x: 88, y: 10 }, 'wrap')).toBe(2); // end of the first row
    expect(insertIndex(grid, { x: 5, y: 200 }, 'wrap')).toBe(2); // below everything: nearest row
    expect(insertIndex([], { x: 5, y: 5 }, 'column')).toBe(0);
  });

  test('where the line is drawn', () => {
    const p = { x: 0, y: 0, width: 100, height: 140 };
    // Between two: in the middle of the gap, 3 wide, a little longer than the boxes.
    expect(lineAt(col, 1, 'column', p)).toEqual({ x: -5, y: 43.5, width: 110, height: 3 });
    expect(lineAt(col, 0, 'column', p)).toEqual({ x: -5, y: -6.5, width: 110, height: 3 }); // above, clear of the edge
    expect(lineAt(col, 3, 'column', p)).toEqual({ x: -5, y: 143.5, width: 110, height: 3 });
    expect(lineAt(row, 1, 'row', p)).toEqual({ x: 43.5, y: -5, width: 3, height: 40 });
    expect(lineAt(grid, 2, 'wrap', p)).toEqual({ x: 93.5, y: -5, width: 3, height: 40 }); // after the first row
    expect(lineAt([], 0, 'column', { x: 10, y: 10, width: 100, height: 50 })).toEqual({ x: 15, y: 15, width: 90, height: 3 });
    // At 50% a screen pixel is two frame pixels: the line stays 3 pixels on the screen.
    expect(lineAt(col, 1, 'column', p, 2)).toEqual({ x: -10, y: 42, width: 120, height: 6 });
  });
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  type Device = 'desktop' | 'tablet' | 'mobile';
  const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
  const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
  const cards = (d: Device) => frame(d).locator('h3');
  const card = (d: Device, n: number) => cards(d).nth(n).locator('xpath=..');
  const order = (d: Device) => cards(d).allTextContents();
  const sections = (d: Device) => frame(d).locator('[data-gjs-type="wrapper"] > section h2').allTextContents();
  const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
  const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
  const line = () => win.locator('.ov-dropline');
  const target = () => win.locator('.ov-target');
  const selected = () => win.locator('.ov-selected');
  const ORIGINAL = ['First thing', 'Second thing', 'Third thing'];

  /** A point of an element on the screen; `at` is a fraction of its box. */
  const point = (l: Locator, at = { x: 0.5, y: 0.5 }) => l.evaluate((el, at) => {
    const r = el.getBoundingClientRect();
    const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
    const b = f.getBoundingClientRect();
    const k = b.width / f.offsetWidth;
    return { x: b.x + (r.x + r.width * at.x) * k, y: b.y + (r.y + r.height * at.y) * k };
  }, at);
  /** Press on one place and let go on another; `during` runs before letting go. */
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, during?: () => Promise<void>) => {
    await win.mouse.move(from.x, from.y);
    await win.mouse.down();
    await win.mouse.move(from.x + 8, from.y + 3, { steps: 2 });
    await win.mouse.move(to.x, to.y, { steps: 6 });
    await win.waitForTimeout(60);
    await during?.();
    await win.mouse.up();
    await win.waitForTimeout(100);
  };
  /** The edge of a card: the card itself, not its words. */
  const cardEdge = (d: Device, n: number) => point(card(d, n), { x: 0.5, y: 0.04 });
  /** Wait until the canvas stops moving (it glides a little after a pan). */
  const settled = async () => {
    let last = '';
    await expect.poll(async () => {
      const now = JSON.stringify(await win.locator('.gjs-frame-wrapper[data-device="desktop"]').boundingBox());
      const same = now === last;
      last = now;
      return same;
    }, { intervals: [250] }).toBe(true);
  };
  /** The engine's buttons are on the top right corner of an element (they once came back on the next card). */
  const barOn = async (l: Locator) => {
    const bar = win.locator('.gjs-toolbar:visible');
    await expect(bar).toHaveCount(1);
    // Placed after the drawing has settled, so wait for it.
    await expect.poll(async () => {
      const [b, c] = [(await bar.boundingBox())!, await point(l, { x: 1, y: 0 })];
      return Math.max(Math.abs(b.x + b.width - c.x), Math.abs(b.y + b.height - c.y));
    }, { timeout: 2000 }).toBeLessThan(4);
  };
  const allOrders = async () => Promise.all(DEVICES.map(order));
  const sameEverywhere = async (expected: string[]) => {
    for (const d of DEVICES) await expect.poll(() => order(d), { message: d }).toEqual(expected);
  };

  test.beforeAll(async () => {
    ({ app, win } = await launch(join(tempDir('reorder'), 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
    win.on('pageerror', (e) => errors.push(e.message));
    await openTemplate(win);
    await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Design' }).click();
    await expect(win.locator('.gjs-frame')).toHaveCount(3);
    await win.waitForTimeout(800);
  });
  test.afterAll(async () => {
    if (app) await closeApp(app);
  });

  test('a card dragged before the first one moves in every frame; one undo step', async () => {
    expect(await allOrders()).toEqual([ORIGINAL, ORIGINAL, ORIGINAL]);
    await expect(undo()).toBeDisabled();
    await drag(await cardEdge('desktop', 1), await point(card('desktop', 0), { x: 0.15, y: 0.5 }), async () => {
      await expect(line()).toHaveCount(1);
      await expect(target()).toHaveCount(1);
      for (const d of DEVICES) await expect(card(d, 1), d).toHaveClass(/sb-dragging/);
      await expect(win.locator('.gjs-toolbar:visible')).toHaveCount(0); // no buttons in the way
      if (shots) await win.screenshot({ path: join(shots, 'reorder-drag.png') });
    });
    await sameEverywhere(['Second thing', 'First thing', 'Third thing']);
    await expect(line()).toHaveCount(0);
    await expect(target()).toHaveCount(0);
    await expect(frame('desktop').locator('.sb-dragging')).toHaveCount(0);
    // The moved card stays selected, not what was under the mouse.
    await expect(selected()).toHaveCount(1);
    await expect(card('desktop', 0)).toHaveClass(/gjs-selected/);
    await barOn(card('desktop', 0));
    await undo().click();
    await sameEverywhere(ORIGINAL);
    await expect(undo()).toBeDisabled();
    await redo().click();
    await sameEverywhere(['Second thing', 'First thing', 'Third thing']);
    await undo().click();
    await sameEverywhere(ORIGINAL);
  });

  test('to the end of the row', async () => {
    await drag(await cardEdge('desktop', 0), await point(card('desktop', 2), { x: 0.9, y: 0.5 }));
    await sameEverywhere(['Second thing', 'Third thing', 'First thing']);
    await undo().click();
    await sameEverywhere(ORIGINAL);
  });

  test('on the phone, where the cards are under each other', async () => {
    await drag(await cardEdge('mobile', 2), await point(card('mobile', 0), { x: 0.5, y: 0.2 }));
    await expect(win.getByRole('button', { name: 'Mobile', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
    await sameEverywhere(['Third thing', 'First thing', 'Second thing']);
    await undo().click();
    await sameEverywhere(ORIGINAL);
  });

  test('Escape cancels; letting go where it is changes nothing', async () => {
    await drag(await cardEdge('desktop', 1), await point(card('desktop', 0), { x: 0.15, y: 0.5 }), async () => {
      await win.keyboard.press('Escape');
      await expect(line()).toHaveCount(0);
      await expect(frame('desktop').locator('.sb-dragging')).toHaveCount(0);
    });
    await sameEverywhere(ORIGINAL);
    await expect(undo()).toBeDisabled();
    // Over itself, and just past its own edge: it stays.
    await drag(await cardEdge('desktop', 1), await point(card('desktop', 1), { x: 0.6, y: 0.6 }));
    await drag(await cardEdge('desktop', 1), await point(card('desktop', 0), { x: 0.95, y: 0.5 }));
    await sameEverywhere(ORIGINAL);
    await barOn(card('desktop', 1));
    await expect(undo()).toBeDisabled();
  });

  test('a click without moving still just selects', async () => {
    const at = await point(cards('desktop').nth(2));
    await win.mouse.move(at.x, at.y);
    await win.mouse.down();
    await win.mouse.move(at.x + 1, at.y + 1); // a shaky hand is not a drag
    await win.mouse.up();
    await expect(cards('desktop').nth(2)).toHaveClass(/gjs-selected/);
    await expect(undo()).toBeDisabled();
  });

  test('a heading dragged into the card next door goes inside it', async () => {
    await drag(await point(cards('desktop').nth(1), { x: 0.3, y: 0.5 }), await point(card('desktop', 0), { x: 0.5, y: 0.85 }));
    await expect(card('desktop', 0).locator('h3')).toHaveCount(2);
    for (const d of DEVICES) await expect(frame(d).locator('h3')).toHaveCount(3);
    await undo().click();
    await sameEverywhere(ORIGINAL);
    await expect(card('desktop', 0).locator('h3')).toHaveCount(1);
  });

  test('neighbours are solid; with Ctrl a card goes inside the next one', async () => {
    const into = await point(card('desktop', 0), { x: 0.5, y: 0.6 });
    await drag(await cardEdge('desktop', 2), into);
    await expect(card('desktop', 0).locator('h3')).toHaveCount(1); // reordered, not nested
    await undo().click();
    await sameEverywhere(ORIGINAL);
    const from = await cardEdge('desktop', 2);
    await win.mouse.move(from.x, from.y);
    await win.mouse.down();
    await win.mouse.move(from.x + 8, from.y + 3, { steps: 2 });
    await win.keyboard.down('Control');
    await win.mouse.move(into.x, into.y, { steps: 6 });
    await win.mouse.move(into.x + 1, into.y + 1);
    await win.waitForTimeout(60);
    await win.mouse.up();
    await win.keyboard.up('Control');
    await expect(frame('desktop').locator('h3').nth(0).locator('xpath=..').locator('h3')).toHaveCount(2);
    await undo().click();
    await sameEverywhere(ORIGINAL);
  });

  test('a heading dragged onto the cards box next to it goes in among the cards', async () => {
    const section = frame('desktop').locator('section', { hasText: 'What we do' }).first();
    const heading = section.locator('h2');
    const grid = card('desktop', 0).locator('xpath=..');
    // Not the same kind as the heading: the box takes it in. Let go in the gap between the first two cards.
    await drag(await point(heading, { x: 0.3, y: 0.5 }), await point(card('desktop', 0), { x: 1.03, y: 0.5 }));
    await expect(grid.locator(':scope > h2')).toHaveCount(1);
    expect(await grid.evaluate((el) => [...el.children].map((c) => c.tagName.toLowerCase()))).toEqual(['div', 'h2', 'div', 'div']);
    await undo().click();
    await expect(section.locator(':scope > h2')).toHaveCount(1);
    await expect(undo()).toBeDisabled();
  });

  test('nothing goes inside text: over a heading it lands beside it', async () => {
    const heading = frame('desktop').locator('h2', { hasText: 'What we do' });
    const words = await heading.innerHTML();
    await drag(await cardEdge('desktop', 2), await point(heading, { x: 0.5, y: 0.3 }));
    await expect(heading).toHaveCount(1);
    expect(await heading.innerHTML()).toBe(words);
    const section = heading.locator('xpath=..');
    await expect(section.locator(':scope > div', { hasText: 'Third thing' }).first()).toBeVisible();
    await undo().click();
    await sameEverywhere(ORIGINAL);
  });

  test('sections can be put in another order', async () => {
    const before = await sections('desktop');
    const what = frame('desktop').locator('section', { hasText: 'What we do' }).first();
    const next = what.locator('xpath=following-sibling::section[1]');
    await drag(await point(what, { x: 0.03, y: 0.06 }), await point(next, { x: 0.5, y: 0.9 }));
    const after = await sections('desktop');
    expect(after).not.toEqual(before);
    expect(after.indexOf('What we do')).toBe(before.indexOf('What we do') + 1);
    for (const d of DEVICES) await expect.poll(() => sections(d)).toEqual(after);
    await undo().click();
    await expect.poll(() => sections('desktop')).toEqual(before);
  });

  test('the engine has no move button in Design mode; Simple mode keeps it', async () => {
    await win.mouse.click(...Object.values(await cardEdge('desktop', 0)) as [number, number]);
    const move = win.locator('.gjs-toolbar-item[draggable="true"]');
    await expect(move).toBeHidden();
    await expect(win.locator('.gjs-toolbar-item').first()).toBeVisible(); // the others stay
    await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Simple' }).click();
    const only = win.frameLocator('.gjs-frame').locator('h3').first().locator('xpath=..');
    await only.click({ position: { x: 10, y: 4 } });
    await expect(move).toBeVisible();
    await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Design' }).click();
    await expect(win.locator('.gjs-frame')).toHaveCount(3);
    await win.waitForTimeout(500);
  });

  test('with the Hand tool a drag moves the canvas, not the element', async () => {
    await win.keyboard.press('h');
    const [from, to] = [await cardEdge('desktop', 1), await point(card('desktop', 0), { x: 0.15, y: 0.5 })];
    await drag(from, to);
    await sameEverywhere(ORIGINAL);
    await expect(undo()).toBeDisabled();
    await drag(to, from); // and back, so the next tests find everything where it was
    await win.keyboard.press('v');
    await expect(win.locator('.canvas-area')).not.toHaveAttribute('data-pan');
    await settled();
  });

  test('dragging over words being typed selects words, not the element', async () => {
    const heading = cards('desktop').nth(0);
    const at = await point(heading, { x: 0.2, y: 0.5 });
    await win.mouse.dblclick(at.x, at.y);
    await win.waitForTimeout(300);
    await expect(heading).toHaveAttribute('contenteditable', 'true');
    await drag(at, await point(heading, { x: 0.8, y: 0.5 }));
    await sameEverywhere(ORIGINAL);
    await expect(heading).toHaveAttribute('contenteditable', 'true');
    await win.keyboard.press('Escape');
    await expect(heading).not.toHaveAttribute('contenteditable', 'true');
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
