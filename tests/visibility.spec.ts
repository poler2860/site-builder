// Show on: hiding an element on some screen sizes.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';
import { visibilityCss } from '../src/renderer/src/editor/visibility';

test.describe.configure({ mode: 'serial' });

test('each size hides in its own width range only', () => {
  const css = visibilityCss();
  expect(css).toContain('@media (width > 992px){.sb-hide-desktop{display:none!important;}}');
  expect(css).toContain('@media (480px < width <= 992px){.sb-hide-tablet{display:none!important;}}');
  expect(css).toContain('@media (width <= 480px){.sb-hide-mobile{display:none!important;}}');
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  const work = tempDir('visibility');
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  type Device = 'desktop' | 'tablet' | 'mobile';
  const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
  const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
  const heading = (d: Device) => frame(d).locator('h2', { hasText: 'What we do' });
  const grid = (d: Device) => frame(d).locator('h3').first().locator('xpath=../..');
  const showOn = () => win.getByRole('group', { name: 'Show on', exact: true });
  const size = (name: string) => showOn().getByRole('button', { name: `Show on ${name}` });
  const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
  const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
  /** Which frames show it. */
  const shown = (l: (d: Device) => ReturnType<typeof heading>) => Promise.all(DEVICES.map((d) => l(d).isVisible()));
  const undoAll = async () => {
    for (let i = 0; i < 20; i++) {
      await win.waitForTimeout(150);
      if (!(await undo().isEnabled())) return;
      await undo().click({ timeout: 2000 }).catch(() => undefined);
    }
    throw new Error('Undo stayed on');
  };
  /** Open an exported page in a window of its own, at a width. */
  const visit = async (file: string, width: number) => {
    const opened = app.waitForEvent('window');
    await app.evaluate(({ BrowserWindow }, [file, width]) => {
      void new BrowserWindow({ width, height: 800, useContentSize: true, webPreferences: { sandbox: true } }).loadFile(file);
    }, [file, width] as const);
    const page = await opened;
    await page.waitForLoadState('load');
    return page;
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

  test('shown on every size to start with', async () => {
    await heading('desktop').click();
    await win.getByRole('tab', { name: 'Design', exact: true }).click();
    for (const name of ['Desktop', 'Tablet', 'Mobile']) await expect(size(name)).toHaveAttribute('aria-pressed', 'true');
    expect(await shown(heading)).toEqual([true, true, true]);
  });

  test('hidden on Mobile: gone from the phone only; one undo step', async () => {
    await size('Mobile').click();
    await expect(heading('mobile')).toBeHidden();
    expect(await shown(heading)).toEqual([true, true, false]);
    await expect(size('Mobile')).toHaveAttribute('aria-pressed', 'false');
    await expect(size('Desktop')).toHaveAttribute('aria-pressed', 'true');
    if (shots) await win.screenshot({ path: join(shots, 'hide-mobile.png') });
    await undo().click();
    await expect(heading('mobile')).toBeVisible();
    await expect(size('Mobile')).toHaveAttribute('aria-pressed', 'true');
    await expect(undo()).toBeDisabled();
    await redo().click();
    await expect(heading('mobile')).toBeHidden();
    await undoAll();
  });

  test('hidden on Tablet only: the phone still shows it', async () => {
    await size('Tablet').click();
    await expect(heading('tablet')).toBeHidden();
    expect(await shown(heading)).toEqual([true, false, true]);
    await undoAll();
  });

  test('a note says so while editing a size it is hidden on', async () => {
    await size('Mobile').click();
    await expect(win.locator('.hidden-note')).toHaveCount(0); // editing Desktop
    await win.getByRole('button', { name: 'Mobile', exact: true }).first().click();
    await expect(win.locator('.hidden-note')).toHaveText('Hidden on Mobile. Visitors on Desktop and Tablet see it.');
    await size('Desktop').click();
    await size('Tablet').click();
    await expect(win.locator('.hidden-note')).toHaveText('Hidden on every screen size.');
    // Shown again: the note goes.
    await size('Mobile').click();
    await expect(win.locator('.hidden-note')).toHaveCount(0);
    await win.getByRole('button', { name: 'Desktop', exact: true }).first().click();
    await undoAll();
    expect(await shown(heading)).toEqual([true, true, true]);
  });

  test("a box hidden on Desktop keeps its own layout on the other sizes", async () => {
    const before = await Promise.all(DEVICES.map((d) => grid(d).evaluate((el) => getComputedStyle(el).display)));
    expect(before[1]).toBe('grid');
    // A card, then its box: the toolbar's select parent button.
    await frame('desktop').locator('h3').first().locator('xpath=..').click({ position: { x: 4, y: 4 } });
    await win.locator('.gjs-toolbar:visible .gjs-toolbar-item').first().click();
    await size('Desktop').click();
    await expect(grid('desktop')).toBeHidden();
    for (const d of ['tablet', 'mobile'] as const) {
      await expect(grid(d)).toBeVisible();
      expect(await grid(d).evaluate((el) => getComputedStyle(el).display)).toBe('grid');
    }
    await undoAll();
    await expect(grid('desktop')).toBeVisible();
  });

  test('the exported page hides it at the same widths', async () => {
    await heading('desktop').click();
    await size('Mobile').click();
    await expect(heading('mobile')).toBeHidden();
    const target = join(work, 'hidden.html');
    await exportPage(app, win, target);
    for (const [width, visible] of [[1200, true], [800, true], [400, false]] as const) {
      const page = await visit(target, width);
      const h = page.locator('h2', { hasText: 'What we do' });
      if (visible) await expect(h).toBeVisible();
      else await expect(h).toBeHidden();
      await page.close();
    }
    await undoAll();
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
