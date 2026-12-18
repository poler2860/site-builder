// Phase 5: the Layers panel in Design mode. Update 1: hovering a row shows the element; double-click renames.
// Update 2: lock. Update 3: drag rows to reorder.
// Update 4: the eye hides on the screen size being edited.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';
import { placeFor, zoneAt } from '../src/renderer/src/panels/treeDrop';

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

// ---- Drag to reorder (update 3) ----

test('rules: where a row lands', () => {
  expect([0.1, 0.5, 0.9].map((f) => zoneAt(f, true))).toEqual(['before', 'inside', 'after']);
  expect([0.1, 0.4, 0.6].map((f) => zoneAt(f, false))).toEqual(['before', 'before', 'after']);
  const row = { index: 3, childCount: 2, open: false };
  expect(placeFor('before', row)).toEqual({ into: 'parent', index: 3 });
  expect(placeFor('after', row)).toEqual({ into: 'parent', index: 4 });
  expect(placeFor('inside', row)).toEqual({ into: 'row', index: 2 });
  expect(placeFor('after', { ...row, open: true })).toEqual({ into: 'row', index: 0 }); // first of what shows below it
});

/** Drag a row to a point of another row (`at` is how far down it, 0 to 1); `during` runs before letting go. */
async function dragRow(from: Locator, to: Locator, at: number, during?: () => Promise<void>) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await win.mouse.move(a.x + 60, a.y + a.height / 2);
  await win.mouse.down();
  await win.mouse.move(a.x + 60, a.y + a.height / 2 + 8, { steps: 3 });
  await win.mouse.move(b.x + 60, b.y + b.height * at, { steps: 8 });
  await during?.();
  await win.mouse.up();
  await win.waitForTimeout(250);
}
const rootRows = () => win.locator('[role="treeitem"][style*="padding-left: 4px"]').allTextContents();

test('a section dragged above another moves there; one undo step', async () => {
  const before = await rootRows();
  await dragRow(row('Call to action'), row('Three features'), 0.1, async () => {
    await expect(row('Three features')).toHaveClass(/drop-before/);
  });
  const after = await rootRows();
  expect(after.indexOf('Call to action')).toBe(after.indexOf('Three features') - 1);
  await expect(selectedRow()).toHaveText('Call to action'); // what was dragged, not the row let go over
  await expect.poll(async () => (await frame().locator('section, header, footer').allTextContents()).findIndex((t) => t.includes('Ready to work'))).toBeLessThan(
    (await frame().locator('section, header, footer').allTextContents()).findIndex((t) => t.includes('What we do')));
  await undo().click();
  await expect.poll(rootRows).toEqual(before);
});

test('dropped on the middle of a box it goes inside; Escape cancels', async () => {
  await heading().click();
  const grid = selectedRow().locator('xpath=following-sibling::*[1]'); // the box of cards, right after the heading
  await expect(grid).toHaveText('Box');
  await dragRow(selectedRow(), grid, 0.5, () => win.keyboard.press('Escape'));
  expect(await heading().evaluate((h) => h.parentElement!.tagName)).not.toBe('DIV');
  await dragRow(row('Heading'), grid, 0.5, async () => {
    await expect(grid).toHaveClass(/drop-inside/);
  });
  /** The heading sits with the cards, in their box. */
  const withCards = () => heading().evaluate((h) => [...h.parentElement!.children].some((e) => e.querySelector(':scope > h3')?.textContent === 'First thing'));
  await expect.poll(withCards).toBe(true);
  await undo().click();
  await expect.poll(withCards).toBe(false);
});

test('a box does not go into what it holds', async () => {
  // Under "Three features": the box of cards, then its cards one level deeper.
  const gridRow = win.locator('[role="treeitem"][style*="padding-left: 18px"]').filter({ hasText: /^Box$/ });
  const cardRow = win.locator('[role="treeitem"][style*="padding-left: 32px"]').first();
  await expect(gridRow).toHaveAttribute('aria-expanded', 'true');
  const before = await frame().locator('h3').allTextContents();
  await dragRow(gridRow, cardRow, 0.5, async () => {
    await expect(win.locator('.drop-inside, .drop-before, .drop-after')).toHaveCount(0);
  });
  expect(await frame().locator('h3').allTextContents()).toEqual(before);
});

// ---- Hide per size (update 4) ----

const eye = () => selectedRow().getByRole('button', { name: /^(Hide|Show) on / });
const sizeBtn = (name: string) => win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name, exact: true });
const shownIn = () => Promise.all(['desktop', 'tablet', 'mobile'].map((d) => frame(d).locator('h2', { hasText: 'What we do' }).isVisible()));

test('the eye hides it on the size being edited only; one undo step', async () => {
  await heading().click();
  await expect(eye()).toHaveAccessibleName('Hide on Desktop');
  await eye().click();
  await expect.poll(shownIn).toEqual([false, true, true]);
  await expect(selectedRow()).toHaveClass(/hidden-layer/);
  await expect(eye()).toHaveAccessibleName('Show on Desktop');
  await expect(eye()).toHaveCSS('opacity', '1'); // shown without hovering
  // The Design panel says the same.
  await expect(win.getByRole('group', { name: 'Show on' }).getByRole('button', { name: 'Show on Desktop' })).toHaveAttribute('aria-pressed', 'false');
  await undo().click();
  await expect.poll(shownIn).toEqual([true, true, true]);
  await expect(win.getByRole('treeitem').filter({ hasText: /^Heading$/ }).first()).not.toHaveClass(/hidden-layer/);
});

test('on Mobile it hides on phones; back on Desktop the row is not dimmed', async () => {
  await heading().click();
  await sizeBtn('Mobile').click();
  await expect(eye()).toHaveAccessibleName('Hide on Mobile');
  await eye().click();
  await expect.poll(shownIn).toEqual([true, true, false]);
  await expect(selectedRow()).toHaveClass(/hidden-layer/);
  await sizeBtn('Desktop').click();
  await expect(selectedRow()).not.toHaveClass(/hidden-layer/);
  await expect(eye()).toHaveAccessibleName('Hide on Desktop');
});

test('Show on in the Design panel and the eye agree', async () => {
  await win.getByRole('group', { name: 'Show on' }).getByRole('button', { name: 'Show on Mobile' }).click(); // show it there again
  await expect.poll(shownIn).toEqual([true, true, true]);
  await win.getByRole('group', { name: 'Show on' }).getByRole('button', { name: 'Show on Desktop' }).click();
  await expect(selectedRow()).toHaveClass(/hidden-layer/);
  await eye().click();
  await expect(selectedRow()).not.toHaveClass(/hidden-layer/);
  await expect.poll(shownIn).toEqual([true, true, true]);
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
