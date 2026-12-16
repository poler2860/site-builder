// Design mode, phase 1: frame names, hiding frames, zoom, going to frames, remembered view.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';
import { fitBox, frameX, framesWidth, keepInView, zoomStop } from '../src/renderer/src/canvas/geometry';

test.describe.configure({ mode: 'serial' });

const work = tempDir('frames');
const shots = process.env.SHOTS_DIR;
const ENV = { SITE_BUILDER_DESIGN_MODE: '1' };
let app: Launched['app'];
let win: Page;

type Device = 'desktop' | 'tablet' | 'mobile';
const wrapper = (d: Device) => win.locator(`.gjs-frame-wrapper[data-device="${d}"]`);
const title = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`).locator('h1').first();
const box = async (d: Device) => (await wrapper(d).boundingBox())!;
const area = async () => (await win.locator('.canvas-area').boundingBox())!;
const mode = (name: string) => win.getByRole('group', { name: 'Mode' }).getByRole('button', { name });
const device = (name: string) => win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name });
const labels = () => win.getByRole('group', { name: 'Frames' });
const label = (name: string) => labels().getByRole('button', { name: new RegExp(`^${name} \\d`) });
const zoom = () => win.getByRole('button', { name: 'Zoom', exact: true });
const inView = async (d: Device) => {
  const [a, b] = [await area(), await box(d)];
  return b.x >= a.x - 1 && b.x + b.width <= a.x + a.width + 1;
};

const start = async () => {
  ({ app, win } = await launch(join(work, 'data'), [], ENV));
  await openTemplate(win);
};
test.beforeAll(start);
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('frame and camera maths', () => {
  expect(frameX('mobile', ['desktop', 'mobile'])).toBe(1520);
  expect(framesWidth(['desktop', 'mobile'])).toBe(1440 + 80 + 390);
  expect([zoomStop(42, 1), zoomStop(42, -1), zoomStop(400, 1), zoomStop(5, -1)]).toEqual([50, 33, 400, 5]);
  const size = { width: 1000, height: 600 };
  expect(fitBox(size, { x: 100, y: 100, width: 10, height: 10 })).toEqual({ zoom: 1, x: 395, y: 195 });
  expect(fitBox(size, { x: 0, y: 0, width: 1744, height: 10 }).zoom).toBe(0.5);
  const page = { width: 2000, height: 4000 };
  expect(keepInView({ zoom: 1, x: 9999, y: -9999 }, size, page)).toEqual({ zoom: 1, x: 920, y: -3920 });
  expect(keepInView({ zoom: 1, x: 10, y: -10 }, size, page)).toEqual({ zoom: 1, x: 10, y: -10 });
});

test('names above the frames choose the screen size', async () => {
  await mode('Design').click();
  for (const [name, d] of [['Desktop', 'desktop'], ['Tablet', 'tablet'], ['Mobile', 'mobile']] as const) {
    const at = (await label(name).boundingBox())!;
    const f = await box(d);
    expect(Math.abs(at.x - f.x)).toBeLessThan(2);
    expect(at.y + at.height).toBeLessThanOrEqual(f.y);
  }
  await label('Tablet').click();
  await expect(device('Tablet')).toHaveAttribute('aria-pressed', 'true');
  await expect(wrapper('tablet')).toHaveAttribute('data-active', '');
  await expect(label('Tablet')).toHaveAttribute('aria-pressed', 'true');
  if (shots) await win.screenshot({ path: join(shots, 'frames.png') });
});

test('names stay in sight while the page scrolls by', async () => {
  const a = await area();
  await win.mouse.move(a.x + 300, a.y + 300);
  await win.mouse.wheel(0, 400);
  await expect.poll(async () => (await box('desktop')).y).toBeLessThan(a.y);
  expect((await label('Desktop').boundingBox())!.y).toBeCloseTo(a.y + 6, 0);
  // The canvas cannot be lost.
  for (let i = 0; i < 12; i++) await win.mouse.wheel(0, 3000);
  const bottom = async () => {
    const all = await Promise.all((['desktop', 'tablet', 'mobile'] as const).map(box));
    return Math.round(Math.max(...all.map((b) => b.y + b.height)) - a.y);
  };
  await expect.poll(bottom).toBe(80);
  await win.locator('.topbar-center').click({ position: { x: 1, y: 1 } });
  await win.keyboard.press('Shift+Digit1');
  await expect.poll(async () => Math.round((await box('desktop')).y - a.y)).toBe(48);
});

test('zooming with the menu: even steps, up to 400%', async () => {
  await menu(app, 'View', 'Zoom to 100%');
  await expect(zoom()).toContainText('100%');
  for (const next of ['125%', '150%', '200%', '300%', '400%', '400%']) {
    await menu(app, 'View', 'Zoom In');
    await expect(zoom()).toContainText(next);
  }
  expect((await box('mobile')).width).toBeCloseTo(1560, 0);
  for (let i = 0; i < 20; i++) await menu(app, 'View', 'Zoom Out');
  await expect(zoom()).toContainText('5%');
  expect((await box('mobile')).width).toBeCloseTo(19.5, 0);
});

test('screen size buttons bring their frame into view', async () => {
  await menu(app, 'View', 'Zoom to 100%');
  await device('Mobile').click();
  await expect.poll(() => inView('mobile')).toBe(true);
  await expect(zoom()).toContainText('100%');
  await menu(app, 'View', 'Tablet');
  await expect(device('Tablet')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => inView('tablet')).toBe(true);
});

test('zoom to the selected element', async () => {
  await menu(app, 'View', 'Fit to Window');
  await win.waitForTimeout(400);
  const at = await title('mobile').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
    const b = f.getBoundingClientRect();
    const k = b.width / f.offsetWidth;
    return { x: b.x + (r.x + r.width / 2) * k, y: b.y + (r.y + r.height / 2) * k };
  });
  await win.mouse.move(at.x, at.y);
  await win.mouse.click(at.x, at.y);
  await expect(device('Mobile')).toHaveAttribute('aria-pressed', 'true');
  await win.keyboard.press('Shift+Digit2');
  await expect(zoom()).toContainText('100%');
  const a = await area();
  const off = await title('mobile').evaluate((el) => {
    const r = el.getBoundingClientRect();
    const b = el.ownerDocument.defaultView!.frameElement!.getBoundingClientRect();
    return { x: b.x + r.x + r.width / 2, y: b.y + r.y + r.height / 2 };
  });
  expect(Math.abs(off.x - (a.x + a.width / 2))).toBeLessThan(2);
  expect(Math.abs(off.y - (a.y + a.height / 2))).toBeLessThan(2);
  if (shots) await win.screenshot({ path: join(shots, 'selection.png') });
});

test('"!" and "@" can be typed on the page without zooming', async () => {
  const before = await zoom().innerText();
  await title('mobile').dblclick();
  await win.waitForTimeout(400);
  await win.keyboard.press('Control+A');
  await win.keyboard.press('Shift+Digit1');
  await win.keyboard.press('Shift+Digit2');
  await win.keyboard.type(' hello');
  expect(await zoom().innerText()).toBe(before);
  // Hiding the frame that is typed in keeps the words.
  await win.getByRole('button', { name: 'Hide Mobile' }).click({ force: true });
  await expect(wrapper('mobile')).toHaveCount(0);
  await expect(title('desktop')).toHaveText('!@ hello');
  await expect(device('Desktop')).toHaveAttribute('aria-pressed', 'true');
});

test('hidden frames take no room, and come back', async () => {
  await menu(app, 'View', 'Fit to Window');
  const wide = (await box('desktop')).width;
  await zoom().click();
  await win.getByRole('menuitemcheckbox', { name: 'Show Tablet' }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  await menu(app, 'View', 'Fit to Window');
  await expect.poll(async () => (await box('desktop')).width).toBeGreaterThan(wide);
  // Editing and undo still work, and hiding is not an undo step.
  await win.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(title('desktop')).not.toHaveText('!@ hello');
  await win.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(title('desktop')).toHaveText('!@ hello');
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  // A button of a hidden size shows it again.
  await device('Mobile').click();
  await expect(title('mobile')).toHaveText('!@ hello');
  await expect.poll(() => inView('mobile')).toBe(true);
  const [d, m] = [await box('desktop'), await box('mobile')];
  expect((m.x - d.x) / (d.width / 1440)).toBeCloseTo(1520, 0);
  // Showing the tablet moves the phone frame over, but not on the screen.
  await zoom().click();
  await win.getByRole('menuitemcheckbox', { name: 'Show Tablet' }).click();
  await expect(title('tablet')).toBeVisible();
  await expect(device('Tablet')).toHaveAttribute('aria-pressed', 'true');
  await win.getByRole('button', { name: 'Hide Tablet' }).click({ force: true });
  await expect(win.locator('.gjs-frame')).toHaveCount(2);
  await expect.poll(() => inView('desktop')).toBe(true); // the frame that is now active
});

test('the panel says which screen sizes change', async () => {
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
  await label('Desktop').click();
  await win.getByRole('tab', { name: 'Layers' }).click();
  await win.locator('.tree-row').nth(1).click();
  await expect(win.getByText('Changes here show on all screen sizes')).toBeVisible();
  await device('Mobile').click();
  await expect(win.getByText('Changes here show on phones only.')).toBeVisible();
});

test('each page keeps its own view, also after Preview', async () => {
  await menu(app, 'View', 'Zoom to 100%');
  const seen = await box('desktop');
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.getByRole('button', { name: /Add page/ }).first().click();
  await expect(zoom()).not.toContainText('100%'); // a new page starts fitted
  await win.locator('.page-row').first().click();
  await expect(zoom()).toContainText('100%');
  await expect.poll(async () => Math.round((await box('desktop')).x)).toBe(Math.round(seen.x));
  await win.getByRole('button', { name: /^Preview/ }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  await expect(labels()).toHaveCount(0);
  await win.keyboard.press('Escape');
  await expect(win.locator('.gjs-frame')).toHaveCount(2);
  await expect.poll(async () => Math.round((await box('desktop')).x)).toBe(Math.round(seen.x));
});

test('Preview has its own bar, and closes the text being typed in', async () => {
  const bar = win.locator('.topbar');
  const button = (name: string | RegExp) => bar.getByRole('button', { name });
  for (const m of ['Design', 'Simple']) {
    await mode(m).click();
    await win.waitForTimeout(400);
    await menu(app, 'View', 'Fit to Window');
    const heading = win.frameLocator('.gjs-frame >> nth=0').locator('h1').first();
    await heading.dblclick();
    await win.waitForTimeout(400);
    await win.keyboard.press('Control+A');
    await win.keyboard.type(`Seen in ${m}`);
    await menu(app, 'View', 'Preview');
    await expect(button(/Exit preview/)).toBeVisible();
    await expect(win.locator('.gjs-frame')).toHaveCount(1);
    await expect(heading).toHaveText(`Seen in ${m}`);
    await expect(win.frameLocator('.gjs-frame').locator('[contenteditable="true"]')).toHaveCount(0);
    await expect(win.locator('.gjs-rte-toolbar')).toBeHidden();
    // Only what is useful while looking: page, screen size, zoom.
    await expect(win.getByRole('group', { name: 'Mode' })).toHaveCount(0);
    for (const name of [/^Preview/, 'Undo', 'Redo', /Export/]) await expect(button(name)).toHaveCount(0);
    await device('Mobile').click();
    await expect.poll(async () => Math.round((await win.locator('.gjs-frame-wrapper').boundingBox())!.width)).toBe(375);
    if (shots) await win.screenshot({ path: join(shots, `preview-${m}.png`) });
    await button(/Exit preview/).click();
    await expect(button(/^Preview/)).toBeVisible();
    await expect(mode(m)).toHaveAttribute('aria-pressed', 'true');
    await device('Desktop').click();
  }
  await mode('Design').click();
});

test('the app remembers the mode and the hidden frames', async () => {
  await closeApp(app);
  await start();
  await expect(mode('Design')).toHaveAttribute('aria-pressed', 'true');
  await expect(win.locator('.gjs-frame')).toHaveCount(2);
  await expect(title('mobile')).toBeVisible();
  await expect(win.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  if (shots) await win.screenshot({ path: join(shots, 'remembered.png') });
  await closeApp(app);
  // Without the trial the app stays in Simple mode.
  ({ app, win } = await launch(join(work, 'data')));
  await openTemplate(win);
  await win.waitForTimeout(500);
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  await expect(win.getByRole('group', { name: 'Mode' })).toHaveCount(0);
});
