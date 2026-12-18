// Phase 5: the Layers panel in Design mode. Update 1: hovering a row shows the element; double-click renames.
// Update 2: lock.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('layers');
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const frame = (d = 'desktop') => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const heading = () => frame().locator('h2', { hasText: 'What we do' });
const row = (name: string) => win.getByRole('treeitem').filter({ hasText: new RegExp(`^${name}$`) });
const selectedRow = () => win.locator('[role="treeitem"][aria-selected="true"]');
const card = () => win.locator('.sel-card .name');
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
const redo = () => win.getByRole('button', { name: 'Redo', exact: true });

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Design' }).click();
  await expect(win.locator('.gjs-frame')).toHaveCount(3);
  await win.waitForTimeout(800);
  await win.getByRole('tab', { name: 'Design', exact: true }).click();
  await win.getByRole('tab', { name: 'Layers', exact: true }).click();
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('hovering a row outlines the element in every frame, with its name', async () => {
  await row('Three features').hover();
  await expect(win.locator('.ov-hovered')).toHaveCount(3);
  await expect(win.locator('.ov-name')).toHaveText('Three features');
  await win.mouse.move(5, 300); // still over the left panel, off the rows
  await expect(win.locator('.ov-hovered')).toHaveCount(0);
});

test('double-click a name to rename it; one undo step', async () => {
  await heading().click();
  await expect(selectedRow()).toHaveText('Heading');
  await selectedRow().locator('.tree-name').dblclick();
  const input = win.getByRole('textbox', { name: 'Name', exact: true });
  await expect(input).toBeFocused();
  await input.fill('Main title');
  await input.press('Enter');
  await expect(selectedRow()).toHaveText('Main title');
  await expect(card()).toHaveText('Main title');
  await undo().click();
  await expect(selectedRow()).toHaveText('Heading');
  await redo().click();
  await expect(selectedRow()).toHaveText('Main title');
});

test('Escape keeps the name; keys typed in the field do not reach the canvas', async () => {
  await selectedRow().locator('.tree-name').dblclick();
  const input = win.getByRole('textbox', { name: 'Name', exact: true });
  await input.press('Delete'); // the selected words, not the element
  await input.press('ArrowLeft');
  await input.pressSequentially('x');
  await input.press('Escape');
  await expect(selectedRow()).toHaveText('Main title');
  await expect(heading()).toBeVisible();
});

test('an empty name goes back to the usual one', async () => {
  await selectedRow().locator('.tree-name').dblclick();
  const input = win.getByRole('textbox', { name: 'Name', exact: true });
  await input.fill('');
  await input.press('Enter');
  await expect(selectedRow()).toHaveText('Heading');
  await expect(card()).toHaveText('Heading');
});

test('double-click on the row (not the name) still shows the element, without renaming', async () => {
  await selectedRow().locator('.tree-icon').dblclick();
  await expect(win.getByRole('textbox', { name: 'Name', exact: true })).toHaveCount(0);
});

// ---- Lock (update 2) ----

const cardIn = (d = 'desktop') => frame(d).locator('h3', { hasText: 'First thing' }).locator('xpath=..');
const handles = () => win.locator('.ov-handle:not([hidden])');
/** Click where an element is on the screen, whatever takes the click (a locked element does not). */
const clickOver = async (l: ReturnType<typeof frame>['locator'] extends (...a: never[]) => infer L ? L : never, at?: { x: number; y: number }) => {
  const r = await l.evaluate((el, at) => {
    const b = el.getBoundingClientRect();
    const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
    const fb = f.getBoundingClientRect();
    const k = fb.width / f.offsetWidth;
    return { x: fb.x + (b.x + (at ? at.x : b.width / 2)) * k, y: fb.y + (b.y + (at ? at.y : b.height / 2)) * k };
  }, at);
  await win.mouse.click(r.x, r.y);
  await win.waitForTimeout(200);
};
const lockBtn = () => selectedRow().getByRole('button', { name: 'Lock', exact: true });
const unlockBtn = () => selectedRow().getByRole('button', { name: 'Unlock', exact: true });

test('a locked element: clicks on the canvas go through it, in every frame', async () => {
  await cardIn().click({ position: { x: 4, y: 4 } });
  await expect(card()).toHaveText('Box');
  const depth = () => selectedRow().evaluate((el) => (el as HTMLElement).style.paddingLeft);
  const cardDepth = await depth();
  await lockBtn().click();
  await expect(unlockBtn()).toHaveAttribute('aria-pressed', 'true');
  await expect(unlockBtn()).toHaveCSS('opacity', '1'); // shown without hovering
  for (const d of ['desktop', 'tablet']) {
    await clickOver(cardIn(d), { x: 4, y: 4 });
    await expect.poll(depth, d).not.toBe(cardDepth); // its box, not it
    // What it holds is locked too.
    await clickOver(cardIn(d).locator('h3'));
    await expect(win.locator('.sel-card .name'), d).not.toHaveText('Heading');
  }
});

test('its row still selects it: no handles, and the arrow keys leave it where it is', async () => {
  const before = await frame().locator('h3').allTextContents();
  await win.getByRole('treeitem').filter({ has: win.getByRole('button', { name: 'Unlock' }) }).click();
  await expect(unlockBtn()).toBeVisible();
  await win.waitForTimeout(300);
  await expect(handles()).toHaveCount(0);
  await win.mouse.move(700, 400);
  await win.keyboard.press('ArrowRight');
  await win.waitForTimeout(300);
  expect(await frame().locator('h3').allTextContents()).toEqual(before);
});

test('the exported page is the same; unlock is one undo step back', async () => {
  const target = join(work, 'locked.html');
  await exportPage(app, win, target);
  expect(readFileSync(target, 'utf8')).not.toMatch(/no-pointer|locked/);
  await unlockBtn().click();
  await expect(lockBtn()).toBeVisible();
  await expect(handles()).not.toHaveCount(0);
  // Undo locks it again (and, as the engine does, brings back the selection of the time).
  const anyUnlock = () => win.getByRole('treeitem').getByRole('button', { name: 'Unlock' });
  await undo().click();
  await expect(anyUnlock()).toHaveCount(1);
  await anyUnlock().click();
  await expect(anyUnlock()).toHaveCount(0);
  await cardIn().click({ position: { x: 4, y: 4 } });
  await expect(handles()).not.toHaveCount(0); // selectable on the canvas again
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
