// Preview: no editing tools, and real maps.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const page = () => win.frameLocator('.gjs-frame >> nth=0');
const map = () => page().locator('[data-sb-map]').first();
const preview = () => win.locator('.topbar').getByRole('button', { name: /^Preview/ }).click();
const exit = () => win.getByRole('button', { name: /Exit preview/ }).click();
const asked: string[] = [];
const tile = (name: string) => win.locator('.block-tile', { has: win.locator('.block-label', { hasText: new RegExp(`^${name}$`) }) });

test.beforeAll(async () => {
  ({ app, win } = await launch(join(tempDir('preview'), 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
  // Tests do not depend on the internet. LIVE_MAP=1 loads the real one.
  if (!process.env.LIVE_MAP) {
    await win.route('https://**', (route) => {
      asked.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<p>A map</p>' });
    });
  }
  await openTemplate(win);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

for (const mode of ['Simple', 'Design']) {
  test(`no editing tools in Preview, whatever is zoomed or resized (${mode})`, async () => {
    await win.getByRole('button', { name: mode, exact: true }).click();
    await win.waitForTimeout(500);
    await preview();
    for (const step of [
      async () => {},
      () => win.getByRole('button', { name: 'Mobile' }).click(),
      () => menu(app, 'View', 'Zoom In'),
      () => win.getByRole('button', { name: 'Desktop' }).click(),
    ]) {
      await step();
      await win.waitForTimeout(700); // the engine waits 300 ms after a zoom
      const heading = page().locator('h1').first();
      await heading.hover();
      await heading.click();
      await heading.dblclick();
      await win.waitForTimeout(150);
      await expect(page().locator('.gjs-selected, .gjs-hovered, [contenteditable="true"]')).toHaveCount(0);
      for (const tool of await win.locator('.gjs-toolbar, .gjs-badge, .gjs-highlighter, .gjs-resizer').all()) await expect(tool).toBeHidden();
    }
    await exit();
    // Editing works again.
    await win.waitForTimeout(700);
    await win.getByRole('tab', { name: 'Layers' }).click();
    await page().locator('h1').first().click();
    await expect(page().locator('h1.gjs-selected')).toHaveCount(1);
  });
}

test('the map loads in Preview only', async () => {
  await win.getByRole('button', { name: 'Simple', exact: true }).click();
  await win.getByRole('tab', { name: 'Insert' }).click();
  await win.getByRole('button', { name: 'Sections', exact: true }).click();
  await tile('Map').click();
  await expect(map().locator('.sb-placeholder')).toContainText('Brussels');
  await expect(map().locator('iframe')).toHaveCount(0);
  expect(asked).toEqual([]);
  await preview();
  await map().scrollIntoViewIfNeeded();
  await expect(map().locator('iframe')).toHaveAttribute('src', 'https://www.google.com/maps?q=Brussels&output=embed');
  if (process.env.LIVE_MAP) await win.waitForTimeout(8000);
  else await expect(map().frameLocator('iframe').getByText('A map')).toBeVisible({ timeout: 15000 }); // a frame loads slowly when the machine is busy
  if (shots) await win.screenshot({ path: join(shots, 'map.png') });
  // Another site cannot take the place of the map.
  if (!process.env.LIVE_MAP) {
    await map().locator('iframe').evaluate((el) => el.setAttribute('src', 'https://example.com/'));
    await win.waitForTimeout(400);
    expect(asked.filter((u) => u.includes('example.com'))).toEqual([]);
  }
  await exit();
  await expect(map().locator('iframe')).toHaveCount(0);
  await expect(map().locator('.sb-placeholder')).toBeVisible();
});
