import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeSiteFile } from '../src/main/siteFile';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, windowTitle, type Launched } from './helpers';
import { engineCoords, fitRange, frameX, wheelZoom, zoomAt } from '../src/renderer/src/canvas/geometry';

test.describe.configure({ mode: 'serial' });

const work = tempDir('canvas');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;

type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
const wrapper = (d: Device) => win.locator(`.gjs-frame-wrapper[data-device="${d}"]`);
const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const title = (d: Device) => frame(d).locator('h1').first();
const mode = (name: string) => win.getByRole('group', { name: 'Mode' }).getByRole('button', { name });
const device = (name: string) => win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name });
const color = (d: Device) => title(d).evaluate((el) => getComputedStyle(el).fontSize);
const box = async (d: Device) => (await wrapper(d).boundingBox())!;

/** Middle of an element on the screen, measured by hand because the frames are zoomed. */
async function middle(d: Device) {
  const r = await title(d).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
    const b = f.getBoundingClientRect();
    const k = b.width / f.offsetWidth;
    return { x: b.x + (r.x + Math.min(r.width, 200) / 2) * k, y: b.y + (r.y + r.height / 2) * k };
  });
  return r;
}
const clickTitle = async (d: Device) => {
  const at = await middle(d);
  await win.mouse.move(at.x, at.y);
  await win.mouse.click(at.x, at.y);
};
const save = async (name: string) => {
  const path = join(work, name);
  await answerSaveDialog(app, path);
  await menu(app, 'File', 'Save As…');
  await expect(win.locator('.toast', { hasText: 'Saved' })).toBeVisible();
  return decodeSiteFile(readFileSync(path));
};

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('camera maths', () => {
  const cam = { zoom: 0.5, x: 100, y: 40 };
  const at = { x: 300, y: 200 };
  const next = zoomAt(cam, 2, at);
  const world = (c: typeof cam) => ({ x: (at.x - c.x) / c.zoom, y: (at.y - c.y) / c.zoom });
  expect(world(next)).toEqual(world(cam));
  expect(wheelZoom(1, 10000)).toBeGreaterThan(0.75); // one wheel click is a small step
  expect(wheelZoom(0.05, 100)).toBe(0.05);
  expect(frameX('mobile')).toBe(1440 + 80 + 768 + 80);
  expect(fitRange({ width: 1096, height: 600 }, 0, 2000)).toEqual({ zoom: 0.5, x: 48, y: 48 });
  expect(engineCoords({ zoom: 1, x: 7, y: 8 }, { width: 500, height: 500 })).toEqual({ x: 7, y: 8 });
});

test('shows the page at three screen sizes, without marking it as changed', async () => {
  await mode('Design').click();
  for (const d of DEVICES) await expect(title(d)).toBeVisible();
  const widths = await Promise.all(DEVICES.map((d) => wrapper(d).evaluate((el) => (el as HTMLElement).offsetWidth)));
  expect(widths).toEqual([1440, 768, 390]);
  // Each frame is as tall as its page.
  for (const d of DEVICES) {
    await expect.poll(() => wrapper(d).evaluate((el) => {
      const html = el.querySelector('iframe')!.contentDocument!.documentElement;
      return Math.abs(html.offsetHeight - (el as HTMLElement).offsetHeight);
    })).toBeLessThanOrEqual(1);
  }
  expect(await windowTitle(app)).not.toContain('•');
  await expect(win.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  if (shots) await win.screenshot({ path: join(shots, 'design-mode.png') });
});

test('the theme reaches all frames', async () => {
  const fonts = await Promise.all(DEVICES.map((d) => title(d).evaluate((el) => getComputedStyle(el).fontFamily)));
  expect(new Set(fonts).size).toBe(1);
  for (const d of DEVICES) expect(await frame(d).locator('#sb-theme').count()).toBe(1);
});

test('pan and zoom', async () => {
  const a = await box('desktop');
  const at = { x: a.x + 100, y: a.y + 60 };
  await win.mouse.move(at.x, at.y);
  await win.mouse.wheel(0, 40);
  await expect.poll(async () => Math.round((await box('desktop')).y - a.y)).toBe(-40);
  await win.mouse.wheel(0, -40);
  await expect.poll(async () => Math.round((await box('desktop')).y - a.y)).toBe(0);
  // The point under the cursor stays put.
  await win.keyboard.down('Control');
  await win.mouse.wheel(0, -20);
  await win.keyboard.up('Control');
  await expect.poll(async () => (await box('desktop')).width / a.width).toBeCloseTo(Math.exp(0.2), 2);
  const b = await box('desktop');
  expect((at.x - b.x) / b.width).toBeCloseTo((at.x - a.x) / a.width, 3);
  // Space and drag.
  await win.keyboard.down('Space');
  await win.mouse.down();
  await win.mouse.move(at.x + 50, at.y + 30, { steps: 4 });
  await win.mouse.up();
  await win.keyboard.up('Space');
  // The canvas follows a moment after the mouse.
  await expect.poll(async () => Math.round((await box('desktop')).y - b.y)).toBe(30);
  const c = await box('desktop');
  expect(Math.round(c.x - b.x)).toBe(50);
  await menu(app, 'View', 'Fit to Window');
  await expect.poll(async () => Math.round((await box('desktop')).width)).toBe(Math.round(a.width));
});

test('the clicked frame decides which screen sizes change; one undo step', async () => {
  await clickTitle('mobile');
  await expect(device('Mobile')).toHaveAttribute('aria-pressed', 'true');
  await expect(wrapper('mobile')).toHaveAttribute('data-active', '');
  await win.getByRole('tab', { name: 'Design' }).click();
  const before = await Promise.all(DEVICES.map(color));
  expect(before[0]).not.toBe(before[2]); // the panel must show the phone's own value
  const size = win.getByLabel('Text size', { exact: true });
  await expect(size).toHaveValue(String(Math.round(parseFloat(before[2]))));
  // Moving the mouse over another frame must not change what the panel shows.
  const other = await middle('desktop');
  await win.mouse.move(other.x, other.y);
  await win.waitForTimeout(150);
  await expect(size).toHaveValue(String(Math.round(parseFloat(before[2]))));
  await size.fill('21');
  await size.press('Enter');
  await expect.poll(() => color('mobile')).toBe('21px');
  expect([await color('desktop'), await color('tablet')]).toEqual(before.slice(0, 2));
  await win.waitForTimeout(700); // the edit becomes an undo step
  await win.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(() => color('mobile')).toBe(before[2]);
  await win.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect.poll(() => color('mobile')).toBe('21px');
});

test('typing in one frame shows in all, and survives switching modes with undo', async () => {
  const old = (await title('desktop').innerText()).trim();
  const at = await middle('tablet');
  await win.mouse.dblclick(at.x, at.y);
  await win.waitForTimeout(400);
  await win.keyboard.press('Control+A');
  await win.keyboard.type('Typed once');
  await mode('Simple').click(); // also closes the text
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  const only = win.frameLocator('.gjs-frame').locator('h1').first();
  await expect(only).toHaveText('Typed once');
  await expect.poll(() => only.evaluate((el) => el.ownerDocument.documentElement.className)).not.toContain('sb-design');
  await mode('Design').click();
  for (const d of DEVICES) await expect(title(d)).toHaveText('Typed once');
  await win.getByRole('button', { name: 'Undo', exact: true }).click();
  for (const d of DEVICES) await expect(title(d)).toHaveText(old);
  await win.getByRole('button', { name: 'Redo', exact: true }).click();
  for (const d of DEVICES) await expect(title(d)).toHaveText('Typed once');
});

test('saved files have no extra frames', async () => {
  const data = (await save('design.site')) as unknown as { data?: Record<string, unknown> } & Record<string, unknown>;
  const text = JSON.stringify(data);
  expect(text).toContain('Typed once');
  expect(text).not.toContain('sb-mirror');
  expect(text).not.toContain('refFrame');
  expect(text).not.toContain('sb-design');
  for (const d of DEVICES) await expect(title(d)).toBeVisible();
});

test('pages, adding blocks, and Preview', async () => {
  await win.getByRole('button', { name: 'Elements', exact: true }).click();
  await win.locator('.block-tile', { hasText: /^Heading$/ }).click();
  for (const d of DEVICES) await expect(frame(d).locator('h2', { hasText: /^Heading$/ })).toHaveCount(1);
  await win.getByRole('button', { name: /^Preview/ }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  await win.keyboard.press('Escape');
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  // Another page and back.
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.getByRole('button', { name: /Add page/ }).first().click();
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  for (const d of DEVICES) await expect(frame(d).locator('body')).toBeAttached();
  await win.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  for (const d of DEVICES) await expect(title(d)).toHaveText('Typed once');
});

test('a section dropped on the zoomed phone frame lands in all three', async () => {
  await win.getByRole('tab', { name: 'Insert' }).click();
  await win.getByRole('button', { name: 'Sections', exact: true }).click();
  const before = await frame('desktop').locator('.sb-hero').count();
  const from = (await win.locator('.block-tile', { hasText: 'Hero banner' }).first().boundingBox())!;
  await menu(app, 'View', 'Fit to Window');
  await expect.poll(async () => (await box('mobile')).y).toBeGreaterThan(0);
  const on = await box('mobile');
  await win.waitForTimeout(400); // the engine pauses its tools for 300 ms after zooming
  await win.mouse.move(from.x + 40, from.y + 30);
  await win.mouse.down();
  await win.mouse.move(from.x + 60, from.y + 35, { steps: 3 });
  await win.mouse.move(on.x + on.width / 2, on.y + 80, { steps: 10 });
  // A real drag keeps reporting its position; a simulated one only when the mouse moves.
  for (let y = 80; y >= 10; y -= 10) {
    await win.mouse.move(on.x + on.width / 2, on.y + y);
    await win.waitForTimeout(40);
  }
  if (shots) await win.screenshot({ path: join(shots, 'drop.png') });
  await win.mouse.up();
  for (const d of DEVICES) await expect(frame(d).locator('.sb-hero')).toHaveCount(before + 1);
  await win.getByRole('button', { name: 'Undo', exact: true }).click();
  for (const d of DEVICES) await expect(frame(d).locator('.sb-hero')).toHaveCount(before);
});

test('a shared header changes in every frame and on every page', async () => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.getByRole('button', { name: /Add page/ }).first().click();
  await win.locator('.page-row').first().click();
  await expect(title('mobile')).toHaveText('Typed once');
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  await win.waitForTimeout(400);
  await win.getByRole('tab', { name: 'Layers' }).click();
  await win.locator('.tree-row').first().click();
  await win.getByRole('tab', { name: 'Design' }).click();
  await win.getByRole('button', { name: 'Use this header on every page' }).click();
  await expect(win.getByText('Shared header.')).toBeVisible();
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.locator('.page-row').nth(1).click();
  for (const d of DEVICES) await expect(frame(d).locator('header')).toHaveCount(1);
  await win.locator('.page-row').first().click();
  for (const d of DEVICES) await expect(frame(d).locator('header')).toHaveCount(1);
  await expect(title('mobile')).toHaveText('Typed once');
});

test('a page with window-height parts scrolls inside its frame', async () => {
  const styles = (on: boolean) => win.evaluate((on) => {
    for (const f of document.querySelectorAll<HTMLIFrameElement>('.gjs-frame')) {
      f.contentDocument!.querySelector<HTMLElement>('h1')!.parentElement!.style.minHeight = on ? '100vh' : '';
    }
  }, on);
  await styles(true);
  for (const d of DEVICES) await expect.poll(() => wrapper(d).evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(900);
  const at = await box('desktop');
  await win.mouse.move(at.x + 100, at.y + 100);
  await win.mouse.wheel(0, 60);
  await expect.poll(() => frame('desktop').locator('html').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await box('desktop')).y).toBe(at.y);
  await styles(false);
  for (const d of DEVICES) await expect.poll(() => wrapper(d).evaluate((el) => (el as HTMLElement).offsetHeight)).not.toBe(900);
});

test('back in Simple mode the editor works as before', async () => {
  await mode('Simple').click();
  await expect(win.locator('.gjs-frame')).toHaveCount(1);
  expect(await win.locator('.canvas-area').getAttribute('data-mode')).toBeNull();
  expect(await win.locator('.gjs-frame-wrapper').evaluate((el) => el.style.getPropertyValue('--frame-w'))).toBe('');
  // Switching often leaves nothing behind.
  for (let i = 0; i < 4; i++) {
    await mode('Design').click();
    await expect(win.locator('.gjs-frame')).toHaveCount(3);
    await mode('Simple').click();
    await expect(win.locator('.gjs-frame')).toHaveCount(1);
  }
  const left = await win.frameLocator('.gjs-frame').locator('[data-gjs-type="wrapper"]').evaluate((el) => {
    const model = (el as unknown as { __gjsv: { model: { views: unknown[]; em: { Components: { allById(): Record<string, { get(k: string): string }> }; Pages: { getAll(): unknown[] } } } } }).__gjsv.model;
    return {
      views: model.views.length,
      spare: Object.values(model.em.Components.allById()).filter((c) => c.get('type') === 'wrapper').length - model.em.Pages.getAll().length,
    };
  });
  expect(left.views).toBe(1);
  expect(left.spare).toBeLessThanOrEqual(1); // the page removed by undo is still remembered
  // Editing works on the frame that stayed.
  const heading = win.frameLocator('.gjs-frame').locator('h1').first();
  await heading.dblclick();
  await win.waitForTimeout(300);
  await win.keyboard.press('Control+A');
  await win.keyboard.type('Simple again');
  await win.locator('.topbar-center').click({ position: { x: 2, y: 2 } });
  await expect(heading).toHaveText('Simple again');
});
