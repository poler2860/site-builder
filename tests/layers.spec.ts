// Phase 5: the Layers panel in Design mode. Update 1: hovering a row shows the element; double-click renames.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, openTemplate, tempDir, type Launched } from './helpers';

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

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
