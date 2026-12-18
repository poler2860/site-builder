// Design mode, phase 3: drawing tools (Frame, Text, Image, Rectangle, Ellipse).
import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const shots = process.env.SHOTS_DIR;
const work = tempDir('draw');
let app: Launched['app'];
let win: Page;
const errors: string[] = [];

type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const tools = () => win.getByRole('toolbar', { name: 'Tools' });
const tool = (name: string) => tools().getByRole('button', { name, exact: true });
const pressed = () => tools().locator('[aria-pressed="true"]');
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
const features = (d: Device) => frame(d).locator('section', { hasText: 'What we do' }).first();
const grid = (d: Device) => features(d).locator(':scope > div').first();
/** What a section holds, one word each: the tags of its children. */
const kids = (l: Locator) => l.evaluate((el) => [...el.children].map((c) => c.tagName.toLowerCase()));

/** A point of an element on the screen; `at` is a fraction of its box. */
const point = (l: Locator, at = { x: 0.5, y: 0.5 }) => l.evaluate((el, at) => {
  const r = el.getBoundingClientRect();
  const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
  const b = f.getBoundingClientRect();
  const k = b.width / f.offsetWidth;
  return { x: b.x + (r.x + r.width * at.x) * k, y: b.y + (r.y + r.height * at.y) * k };
}, at);
/** How many screen pixels one page pixel is in a frame. */
const scale = (d: Device) => frame(d).locator('body').evaluate((el) => {
  const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
  return f.getBoundingClientRect().width / f.offsetWidth;
});
/** Drag on the screen from a point by a distance in page pixels. */
const drawFrom = async (from: { x: number; y: number }, width: number, height: number, d: Device = 'desktop', during?: () => Promise<void>) => {
  const k = await scale(d);
  await win.mouse.move(from.x, from.y);
  await win.mouse.down();
  await win.mouse.move(from.x + width * k, from.y + height * k, { steps: 6 });
  await win.waitForTimeout(60);
  await during?.();
  await win.mouse.up();
  await win.waitForTimeout(150);
};
const size = (l: Locator) => l.evaluate((el) => {
  const r = el.getBoundingClientRect();
  return { width: r.width, height: r.height };
});
/** Below the cards, inside the features section: the place for a new element at the end of it. */
const belowCards = async () => {
  const g = await point(grid('desktop'), { x: 0.05, y: 1 });
  return { x: g.x, y: g.y + 12 * (await scale('desktop')) };
};
/** Undo everything; the button follows a moment after each step. */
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
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('the toolbar has every tool, with its key', async () => {
  await expect(tools().getByRole('button')).toHaveCount(7);
  const names = await tools().getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(names).toEqual(['Select', 'Frame', 'Text', 'Image', 'Rectangle', 'Ellipse', 'Hand']);
  for (const [key, name] of [['f', 'Frame'], ['t', 'Text'], ['r', 'Rectangle'], ['o', 'Ellipse'], ['v', 'Select']] as const) {
    await win.keyboard.press(key);
    await expect(pressed(), key).toHaveAttribute('aria-label', name);
  }
  await tool('Image').click();
  await expect(pressed()).toHaveAttribute('aria-label', 'Image');
  await expect(win.locator('.canvas-area')).toHaveAttribute('data-draw', '');
  await expect(frame('desktop').locator('html')).toHaveClass(/sb-draw/);
  await expect(frame('desktop').locator('body')).toHaveCSS('cursor', 'crosshair');
  // Escape puts it away.
  await win.keyboard.press('Escape');
  await expect(pressed()).toHaveAttribute('aria-label', 'Select');
  await expect(win.locator('.canvas-area')).not.toHaveAttribute('data-draw');
  await expect(frame('desktop').locator('html')).not.toHaveClass(/sb-draw/);
});

test('a rectangle is drawn at the size dragged, in every frame; one undo step', async () => {
  const before = await kids(features('desktop'));
  await win.keyboard.press('r');
  await drawFrom(await belowCards(), 200, 120, 'desktop', async () => {
    await expect(win.locator('.ov-box')).toHaveCount(1);
    await expect(win.locator('.ov-dropline')).toHaveCount(1);
    await expect(win.locator('.ov-size')).toHaveText(/^\d+ × \d+$/);
    if (shots) await win.screenshot({ path: join(shots, 'draw-rectangle.png') });
  });
  await expect(win.locator('.ov-box')).toHaveCount(0);
  for (const d of DEVICES) await expect.poll(() => kids(features(d)), { message: d }).toEqual([...before, 'div']);
  const made = features('desktop').locator(':scope > div').last();
  const s = await size(made);
  expect(Math.abs(s.width - 200)).toBeLessThan(3);
  expect(Math.abs(s.height - 120)).toBeLessThan(3);
  await expect(made).toHaveCSS('background-color', /rgb/);
  // Selected, and the tool is back to Select.
  await expect(made).toHaveClass(/gjs-selected/);
  await expect(pressed()).toHaveAttribute('aria-label', 'Select');
  await win.getByRole('tab', { name: 'Layers' }).click();
  await expect(win.getByRole('treeitem', { name: /Rectangle/ }).first()).toBeVisible();
  await undo().click();
  for (const d of DEVICES) await expect.poll(() => kids(features(d)), { message: d }).toEqual(before);
  await expect(undo()).toBeDisabled();
  await redo().click();
  await expect.poll(() => kids(features('desktop'))).toEqual([...before, 'div']);
  await undoAll();
});

test('a click draws the usual size; an ellipse is round', async () => {
  await win.keyboard.press('o');
  const at = await belowCards();
  await win.mouse.click(at.x, at.y);
  const made = features('desktop').locator(':scope > div').last();
  await expect(made).toHaveCSS('border-radius', '50%');
  const s = await size(made);
  expect(s).toEqual({ width: 120, height: 120 });
  await undoAll();
});

test('never wider than its box: on the phone it fits', async () => {
  await win.keyboard.press('r');
  await drawFrom(await belowCards(), 900, 60);
  const desktop = await size(features('desktop').locator(':scope > div').last());
  expect(Math.abs(desktop.width - 900)).toBeLessThan(3);
  const phone = features('mobile').locator(':scope > div').last();
  const room = await features('mobile').evaluate((el) => el.clientWidth);
  expect((await size(phone)).width).toBeLessThanOrEqual(room);
  await undoAll();
});

test('a frame is a stack; what is drawn in it goes inside', async () => {
  await win.keyboard.press('f');
  await drawFrom(await belowCards(), 400, 200);
  const made = features('desktop').locator(':scope > div').last();
  await expect(made).toHaveCSS('display', 'flex');
  await expect(made).toHaveCSS('flex-direction', 'column');
  expect(Math.abs((await size(made)).height - 200)).toBeLessThan(3);
  await win.keyboard.press('r');
  await drawFrom(await point(made, { x: 0.3, y: 0.5 }), 80, 40);
  await expect(made.locator(':scope > div')).toHaveCount(1);
  await win.keyboard.press('o');
  const at = await point(made, { x: 0.3, y: 0.85 });
  await win.mouse.click(at.x, at.y);
  await expect(made.locator(':scope > div')).toHaveCount(2); // under the rectangle
  await expect(made.locator(':scope > div').last()).toHaveCSS('border-radius', '50%');
  for (const d of ['tablet', 'mobile'] as const) {
    await expect(features(d).locator(':scope > div').last().locator(':scope > div'), d).toHaveCount(2);
  }
  await undoAll();
});

test('a picture: the placeholder at the drawn size, cropped to fit', async () => {
  await tool('Image').click();
  await drawFrom(await belowCards(), 300, 150);
  const img = features('desktop').locator(':scope > img').last();
  await expect(img).toHaveAttribute('src', /^data:image\//);
  await expect(img).toHaveCSS('object-fit', 'cover');
  const s = await size(img);
  expect(Math.abs(s.width - 300)).toBeLessThan(3);
  expect(Math.abs(s.height - 150)).toBeLessThan(3);
  await win.getByRole('tab', { name: 'Design' }).click();
  await expect(win.getByRole('button', { name: 'Replace picture…' })).toBeVisible();
  await undoAll();
});

test('text: a click adds it and starts typing; what is typed replaces it', async () => {
  await win.keyboard.press('t');
  const heading = features('desktop').locator('h2');
  await win.mouse.click(...Object.values(await point(heading, { x: 0.5, y: 0.95 })) as [number, number]);
  const text = features('desktop').locator('p').first();
  await expect(text).toHaveAttribute('contenteditable', 'true');
  await win.keyboard.type('Hello from the Text tool');
  await win.keyboard.press('Escape');
  await expect(text).not.toHaveAttribute('contenteditable', 'true');
  for (const d of DEVICES) await expect(features(d).locator('p').first(), d).toHaveText('Hello from the Text tool');
  expect(await kids(features('desktop'))).toEqual(['h2', 'p', 'div']); // after the heading, before the cards
  // No paragraph spacing of its own, in any size (the site gives a paragraph 1em below).
  for (const d of DEVICES) expect(await features(d).locator('p').first().evaluate((el) => getComputedStyle(el).margin), d).toBe('0px');
  await undoAll();
  await expect(features('desktop').locator(':scope > p')).toHaveCount(0);
});

test('a drawn width makes text wrap there', async () => {
  await win.keyboard.press('t');
  await drawFrom(await belowCards(), 240, 10);
  const text = features('desktop').locator(':scope > p').last();
  await expect(text).toHaveAttribute('contenteditable', 'true');
  await win.keyboard.type('A sentence long enough to need more than one line when it is this narrow');
  await win.keyboard.press('Escape');
  const s = await size(text);
  expect(Math.abs(s.width - 240)).toBeLessThan(3);
  expect(s.height).toBeGreaterThan(40);
  expect(await text.evaluate((el) => getComputedStyle(el).margin)).toBe('0px');
  await undoAll();
});

test('Escape while drawing cancels; the tool stays until Escape again', async () => {
  const before = await kids(features('desktop'));
  await win.keyboard.press('r');
  await drawFrom(await belowCards(), 200, 100, 'desktop', async () => {
    await win.keyboard.press('Escape');
    await expect(win.locator('.ov-box')).toHaveCount(0);
  });
  expect(await kids(features('desktop'))).toEqual(before);
  await expect(undo()).toBeDisabled();
  await expect(pressed()).toHaveAttribute('aria-label', 'Rectangle');
  await win.keyboard.press('Escape');
  await expect(pressed()).toHaveAttribute('aria-label', 'Select');
});

test('drawing on words puts the shape beside them, not inside', async () => {
  const heading = features('desktop').locator('h2');
  const words = await heading.innerHTML();
  await win.keyboard.press('r');
  await drawFrom(await point(heading, { x: 0.5, y: 0.2 }), 60, 30);
  expect(await heading.innerHTML()).toBe(words);
  expect(await kids(features('desktop'))).toEqual(['div', 'h2', 'div']);
  await undoAll();
});

test('a drawing tool does not select or resize what is under it', async () => {
  // Select a card, then draw over its corner where a handle is.
  await win.keyboard.press('v');
  const card = grid('desktop').locator(':scope > div').first();
  await card.click({ position: { x: 4, y: 4 } });
  await expect(card).toHaveClass(/gjs-selected/);
  await expect(win.locator('.ov-handle.ov-se')).toBeVisible();
  const cardSize = await size(card);
  await win.keyboard.press('r');
  await expect(win.locator('.ov-handle:visible')).toHaveCount(0);
  await drawFrom(await point(card, { x: 1, y: 1 }), 40, 30);
  expect(await size(card)).toEqual(cardSize);
  await undoAll();
});

test('typing a tool key in text does not pick the tool', async () => {
  await win.keyboard.press('v');
  const heading = features('desktop').locator('h2');
  const at = await point(heading, { x: 0.5, y: 0.5 });
  await win.mouse.dblclick(at.x, at.y);
  await expect(heading).toHaveAttribute('contenteditable', 'true');
  await win.keyboard.press('End');
  await win.keyboard.type('frto');
  await expect(pressed()).toHaveAttribute('aria-label', 'Select');
  await win.keyboard.press('Escape');
  await expect(heading).toHaveText('What we dofrto');
  await undoAll();
  await expect(heading).toHaveText('What we do');
});

test('the exported page has the drawn shapes, sized to fit any screen', async () => {
  await win.keyboard.press('o');
  await drawFrom(await belowCards(), 150, 150);
  const target = join(work, 'drawn.html');
  await exportPage(app, win, target);
  const html = readFileSync(target, 'utf8');
  const id = await features('desktop').locator(':scope > div').last().getAttribute('id');
  const rule = html.match(new RegExp(`#${id}\\{([^}]*)\\}`))?.[1] ?? '';
  expect(rule).toContain('width:150px');
  expect(rule).toContain('max-width:100%');
  expect(rule).toContain('border-radius:50%');
  await undoAll();
});

test('on an empty page a frame is drawn on the page itself, in every frame', async () => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.getByRole('button', { name: 'Add page' }).click();
  await expect(frame('desktop').locator('[data-gjs-type="wrapper"] > *')).toHaveCount(0);
  await win.waitForTimeout(1200);
  const body = frame('desktop').locator('[data-gjs-type="wrapper"]');
  await tool('Frame').click();
  // The empty page has no height: press a little below its top, where there is nothing at all.
  const top = await point(body, { x: 0.1, y: 0 });
  await drawFrom({ x: top.x, y: top.y + 20 * (await scale('desktop')) }, 400, 90);
  for (const d of DEVICES) await expect(frame(d).locator('[data-gjs-type="wrapper"] > div')).toHaveCount(1);
  const drawn = await size(body.locator(':scope > div'));
  expect(Math.abs(drawn.width - 400)).toBeLessThan(3);
  expect(Math.abs(drawn.height - 90)).toBeLessThan(3);
  await undo().click();
  await expect(body.locator(':scope > *')).toHaveCount(0);
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
