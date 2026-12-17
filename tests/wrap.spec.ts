// Design mode, phase 3: wrap in a stack (Shift+A), group (Ctrl+G) and ungroup (Ctrl+Shift+G).
import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';
import { arrangement, changedFrom, groupStyles, itemStyles, stackStyles, trackCount, type Layout } from '../src/renderer/src/canvas/wrapRules';

test.describe.configure({ mode: 'serial' });

test.describe('rules', () => {
  const layout = (over: Partial<Layout>): Layout => ({
    display: 'block', flexDirection: 'row', flexWrap: 'nowrap', rowGap: 'normal', columnGap: 'normal',
    alignItems: 'normal', justifyContent: 'normal', gridTemplateColumns: 'none', ...over,
  });

  test('which way elements sit, and the room between them', () => {
    const row = [{ x: 0, y: 0, width: 100, height: 50 }, { x: 124, y: 10, width: 100, height: 50 }, { x: 248, y: 0, width: 100, height: 60 }];
    expect(arrangement(row)).toEqual({ direction: 'row', gap: 24 });
    expect(arrangement([...row].reverse())).toEqual({ direction: 'row', gap: 24 }); // order of selecting does not matter
    const column = [{ x: 0, y: 0, width: 300, height: 40 }, { x: 20, y: 52, width: 100, height: 40 }];
    expect(arrangement(column)).toEqual({ direction: 'column', gap: 12 });
    expect(arrangement([row[0]])).toEqual({ direction: 'column', gap: 16 });
    // Overlapping boxes are not side by side.
    expect(arrangement([{ x: 0, y: 0, width: 100, height: 50 }, { x: 50, y: 60, width: 100, height: 50 }]).direction).toBe('column');
  });

  test('columns of a grid', () => {
    expect(trackCount('357px 357px 357px')).toBe(3);
    expect(trackCount('repeat(3, 1fr)')).toBe(3);
    expect(trackCount('minmax(0px, 1fr) 200px')).toBe(2);
    expect(trackCount('676px')).toBe(1);
    expect(trackCount('none')).toBe(1);
  });

  test('a group lays out its elements like their old box did', () => {
    const grid = layout({ display: 'grid', gridTemplateColumns: '357px 357px 357px', rowGap: '24px', columnGap: '24px' });
    expect(groupStyles(grid, 2, true)).toMatchObject({
      display: 'grid', 'grid-template-columns': 'repeat(2, minmax(0, 1fr))', 'column-gap': '24px', 'grid-column': 'span 2',
    });
    expect(groupStyles(layout({ display: 'grid', gridTemplateColumns: '676px' }), 2, true)).toMatchObject({
      'grid-template-columns': 'repeat(1, minmax(0, 1fr))', 'grid-column': 'auto',
    });
    const row = layout({ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', columnGap: '8px' });
    expect(groupStyles(row, 3, true)).toMatchObject({ display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', flex: '3 1 0%' });
    expect(itemStyles(row, 3, false)).toEqual({ flex: '0 0 auto' }); // keeps its size, never squeezed
    expect(groupStyles(layout({}), 2, false)).toEqual({ display: 'block' });
  });

  test('a stack, and what smaller sizes need', () => {
    expect(stackStyles('row', 24, true)).toEqual({ display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', 'align-items': 'stretch', gap: '24px' });
    // A logo and its name: no wrapping, centred across.
    expect(stackStyles('row', 12)).toEqual({ display: 'flex', 'flex-direction': 'row', 'align-items': 'center', gap: '12px' });
    expect(stackStyles('column', 0)).toEqual({ display: 'flex', 'flex-direction': 'column', 'align-items': 'flex-start', gap: '0px' });
    expect(changedFrom({ display: 'grid', gap: '24px' }, { display: 'grid', gap: '12px' })).toEqual({ gap: '12px' });
  });
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  const work = tempDir('wrap');
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  type Device = 'desktop' | 'tablet' | 'mobile';
  const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
  const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
  const features = (d: Device) => frame(d).locator('section', { hasText: 'What we do' }).first();
  const grid = (d: Device) => features(d).locator(':scope > div').first();
  const card = (d: Device, n: number) => frame(d).locator('h3').nth(n).locator('xpath=..');
  const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
  const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
  const toast = () => win.getByRole('status');
  /** Where every card is in every frame, rounded. */
  const cardBoxes = async () => Promise.all(DEVICES.map((d) => frame(d).locator('h3').evaluateAll((els) => els.map((e) => {
    const r = e.parentElement!.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map(Math.round);
  }))));
  /** The tags inside the cards' box: a "div" with two "div"s in it is a new box around two cards. */
  const shape = (d: Device) => grid(d).evaluate((el) => [...el.children].map((c) => c.classList.contains('sb-card') ? 'card' : `box(${[...c.children].length})`));
  const box = (d: Device) => grid(d).locator(':scope > div:not(.sb-card)').first();
  const selectCards = async (...n: number[]) => {
    await card('desktop', n[0]).click({ position: { x: 4, y: 4 } });
    for (const i of n.slice(1)) await card('desktop', i).click({ position: { x: 4, y: 4 }, modifiers: ['Shift'] });
    await expect(win.locator('.ov-selected')).toHaveCount(n.length);
  };
  const undoAll = async () => {
    for (let i = 0; i < 20; i++) {
      await win.waitForTimeout(150);
      if (!(await undo().isEnabled())) return;
      await undo().click({ timeout: 2000 }).catch(() => undefined);
    }
    throw new Error('Undo stayed on');
  };
  const boxOf = (l: Locator) => l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });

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

  test('the Edit menu has the three, with their keys', async () => {
    const items = await app.evaluate(({ Menu }) => {
      const edit = Menu.getApplicationMenu()!.items.find((i) => i.label === 'Edit')!.submenu!.items;
      return edit.filter((i) => ['Wrap in Stack', 'Group', 'Ungroup'].includes(i.label)).map((i) => `${i.label} ${i.accelerator}`);
    });
    expect(items).toEqual(['Wrap in Stack Shift+A', 'Group CmdOrCtrl+G', 'Ungroup CmdOrCtrl+Shift+G']);
  });

  test('Ctrl+G groups two cards; nothing moves at any size; one undo step', async () => {
    const before = await cardBoxes();
    await selectCards(0, 1);
    await win.keyboard.press('Control+g');
    for (const d of DEVICES) await expect.poll(() => shape(d), { message: d }).toEqual(['box(2)', 'card']);
    expect(await cardBoxes()).toEqual(before);
    await expect(box('desktop')).toHaveClass(/gjs-selected/);
    await win.getByRole('tab', { name: 'Layers' }).click();
    await expect(win.getByRole('treeitem', { name: /Group/ }).first()).toBeVisible();
    if (shots) await win.screenshot({ path: join(shots, 'wrap-group.png') });
    await undo().click();
    for (const d of DEVICES) await expect.poll(() => shape(d), { message: d }).toEqual(['card', 'card', 'card']);
    await expect(undo()).toBeDisabled();
    await redo().click();
    await expect.poll(() => shape('desktop')).toEqual(['box(2)', 'card']);
    expect(await cardBoxes()).toEqual(before);
    await undoAll();
  });

  test('Ctrl+Shift+G takes them out again, in place, and selects them', async () => {
    const before = await cardBoxes();
    await selectCards(1, 2);
    await win.keyboard.press('Control+g');
    await expect.poll(() => shape('desktop')).toEqual(['card', 'box(2)']);
    await win.keyboard.press('Control+Shift+g');
    for (const d of DEVICES) await expect.poll(() => shape(d), { message: d }).toEqual(['card', 'card', 'card']);
    expect(await cardBoxes()).toEqual(before);
    await expect(win.locator('.ov-selected')).toHaveCount(2);
    await expect(card('desktop', 1)).toHaveClass(/gjs-selected/);
    await expect(card('desktop', 2)).toHaveClass(/gjs-selected/);
    await undo().click(); // the ungroup only
    await expect.poll(() => shape('desktop')).toEqual(['card', 'box(2)']);
    await undoAll();
    await expect.poll(() => shape('desktop')).toEqual(['card', 'card', 'card']);
  });

  test('two commands right after each other are still two undo steps', async () => {
    await selectCards(1, 2);
    // Both keys in one go, before the engine's timer can mark the end of the first.
    await win.evaluate(() => {
      const key = (shiftKey: boolean) => new KeyboardEvent('keydown', { key: shiftKey ? 'G' : 'g', code: 'KeyG', ctrlKey: true, shiftKey, bubbles: true });
      window.dispatchEvent(key(false));
      window.dispatchEvent(key(true));
    });
    await expect.poll(() => shape('desktop')).toEqual(['card', 'card', 'card']);
    await undo().click();
    await expect.poll(() => shape('desktop')).toEqual(['card', 'box(2)']); // only the ungroup is taken back
    await undo().click();
    await expect.poll(() => shape('desktop')).toEqual(['card', 'card', 'card']);
    await expect(undo()).toBeDisabled();
  });

  test('Shift+A: cards side by side become a row stack with the same gap; on a phone they go under each other', async () => {
    const [a, b] = [await boxOf(card('desktop', 0)), await boxOf(card('desktop', 1))];
    const gap = Math.round(b.x - a.x - a.width); // page pixels: measured inside the frame
    await selectCards(0, 1);
    await win.keyboard.press('Shift+A');
    await expect.poll(() => shape('desktop')).toEqual(['box(2)', 'card']);
    const stack = box('desktop');
    await expect(stack).toHaveCSS('display', 'flex');
    await expect(stack).toHaveCSS('flex-direction', 'row');
    await expect(stack).toHaveCSS('column-gap', `${gap}px`);
    const [a2, b2] = [await boxOf(card('desktop', 0)), await boxOf(card('desktop', 1))];
    expect(Math.abs(a2.y - b2.y)).toBeLessThan(1); // still side by side
    expect(Math.abs(a2.width - a.width)).toBeLessThan(2); // and as wide
    await win.getByRole('tab', { name: 'Layers' }).click();
    await expect(win.getByRole('treeitem', { name: /Stack/ }).first()).toBeVisible();
    const [m1, m2] = [await boxOf(card('mobile', 0)), await boxOf(card('mobile', 1))];
    expect(m2.y).toBeGreaterThan(m1.y + m1.height - 1);
    const room = await features('mobile').evaluate((el) => el.getBoundingClientRect().width);
    expect(m1.width).toBeLessThanOrEqual(room);
    await undo().click();
    await expect.poll(() => shape('desktop')).toEqual(['card', 'card', 'card']);
    await expect(undo()).toBeDisabled(); // one step, also for the cards' new widths
  });

  test('Shift+A on words side by side: a row that hugs them, never wraps or squeezes them', async () => {
    // A frame set to Across, with two words in it (like a logo and its name).
    await win.keyboard.press('f');
    const g = await boxOf(grid('desktop'));
    const k = await frame('desktop').locator('body').evaluate((el) => {
      const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
      return f.getBoundingClientRect().width / f.offsetWidth;
    });
    const origin = await grid('desktop').evaluate((el) => {
      const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
      const b = f.getBoundingClientRect();
      return { x: b.x, y: b.y };
    });
    const at = { x: origin.x + (g.x + 10) * k, y: origin.y + (g.y + g.height + 20) * k };
    await win.mouse.move(at.x, at.y);
    await win.mouse.down();
    await win.mouse.move(at.x + 600 * k, at.y + 80 * k, { steps: 5 });
    await win.mouse.up();
    const row = features('desktop').locator(':scope > div').last();
    await win.getByRole('tab', { name: 'Design', exact: true }).click();
    await win.getByRole('group', { name: 'Arrange items', exact: true }).getByRole('button', { name: 'Across', exact: true }).click();
    for (const word of ['Logo', 'Name']) {
      await win.keyboard.press('t');
      const end = await row.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.right - 20, y: r.top + r.height / 2 }; });
      await win.mouse.click(origin.x + end.x * k, origin.y + end.y * k);
      await win.keyboard.type(word);
      await win.keyboard.press('Escape');
    }
    const words = row.locator(':scope > p');
    await expect(words).toHaveCount(2);
    const before = await Promise.all([boxOf(words.nth(0)), boxOf(words.nth(1))]);
    await words.nth(0).click({ position: { x: 2, y: 2 } });
    await words.nth(1).click({ position: { x: 2, y: 2 }, modifiers: ['Shift'] });
    await expect(win.locator('.ov-selected')).toHaveCount(2);
    await win.keyboard.press('Shift+A');
    const stack = row.locator(':scope > div');
    await expect(stack.locator(':scope > p')).toHaveCount(2);
    await expect(stack).toHaveCSS('flex-direction', 'row');
    await expect(stack).toHaveCSS('flex-wrap', 'nowrap');
    await expect(stack).toHaveCSS('align-items', 'center');
    await expect(stack).toHaveCSS('flex-grow', '0');
    await expect(stack).toHaveCSS('flex-shrink', '0'); // never squeezed below its words
    const after = await Promise.all([boxOf(stack.locator('p').nth(0)), boxOf(stack.locator('p').nth(1))]);
    expect(Math.abs(after[0].width - before[0].width)).toBeLessThan(1);
    expect(Math.abs(after[1].width - before[1].width)).toBeLessThan(1);
    await expect(stack.locator('p').first()).toHaveCSS('flex-grow', '0');
    await undoAll();
    await expect(features('desktop').locator(':scope > div')).toHaveCount(1);
  });

  test('Shift+A on things under each other makes a column stack; one element gets the usual gap', async () => {
    const heading = features('desktop').locator('h2');
    // The cards fill their box, so it is selected from a card: the engine's "select parent" button.
    await card('desktop', 0).click({ position: { x: 4, y: 4 } });
    await win.locator('.gjs-toolbar:visible .gjs-toolbar-item').first().click();
    await expect(grid('desktop')).toHaveClass(/gjs-selected/);
    await heading.click({ position: { x: 4, y: 4 }, modifiers: ['Shift'] });
    await expect(win.locator('.ov-selected')).toHaveCount(2);
    await win.keyboard.press('Shift+A');
    const stack = features('desktop').locator(':scope > div').first();
    await expect(stack.locator(':scope > h2')).toHaveCount(1);
    await expect(stack).toHaveCSS('flex-direction', 'column');
    await undoAll();
    await card('desktop', 2).click({ position: { x: 4, y: 4 } });
    await win.keyboard.press('Shift+A');
    await expect.poll(() => shape('desktop')).toEqual(['card', 'card', 'box(1)']);
    await expect(box('desktop')).toHaveCSS('row-gap', '16px');
    await undoAll();
  });

  test('elements from different boxes are not wrapped; nothing changes', async () => {
    await card('desktop', 0).click({ position: { x: 4, y: 4 } });
    await features('desktop').locator('h2').click({ position: { x: 4, y: 4 }, modifiers: ['Shift'] });
    await expect(win.locator('.ov-selected')).toHaveCount(2);
    await win.keyboard.press('Control+g');
    await expect(toast()).toContainText('Select elements that are in the same box.');
    await win.keyboard.press('Shift+A');
    await expect(undo()).toBeDisabled();
    expect(await shape('desktop')).toEqual(['card', 'card', 'card']);
  });

  test('a text cannot be ungrouped', async () => {
    await features('desktop').locator('h2').click({ position: { x: 4, y: 4 } });
    await win.keyboard.press('Control+Shift+g');
    await expect(toast()).toContainText('Only a box with elements in it can be ungrouped.');
    await expect(undo()).toBeDisabled();
  });

  test('while typing, the keys type and wrap nothing', async () => {
    const heading = features('desktop').locator('h2');
    await heading.dblclick();
    await expect(heading).toHaveAttribute('contenteditable', 'true');
    await win.keyboard.press('End');
    await win.keyboard.press('Shift+A');
    await win.keyboard.press('Control+g');
    await win.keyboard.press('Escape');
    await expect(heading).toHaveText('What we doA');
    expect(await features('desktop').evaluate((el) => [...el.children].map((c) => c.tagName.toLowerCase()))).toEqual(['h2', 'div']);
    await undoAll();
    await expect(heading).toHaveText('What we do');
  });

  test('the exported page keeps the group right at every size', async () => {
    await selectCards(0, 1);
    await win.keyboard.press('Control+g');
    const id = await box('desktop').getAttribute('id');
    const target = join(work, 'grouped.html');
    await exportPage(app, win, target);
    const html = readFileSync(target, 'utf8');
    expect(html).toMatch(new RegExp(`#${id}\\{[^}]*grid-column:span 2`));
    // Where the cards are under each other, the group is one column wide.
    expect(html).toMatch(new RegExp(`@media[^{]*\\{[^@]*#${id}\\{[^}]*grid-column:auto`));
    await undoAll();
  });

  test('Simple mode says where it works', async () => {
    await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Simple' }).click();
    const only = win.frameLocator('.gjs-frame').locator('h3').first().locator('xpath=..');
    await only.click({ position: { x: 4, y: 4 } });
    await win.keyboard.press('Control+g');
    await expect(toast()).toContainText('Wrapping and grouping work in Design mode.');
    await expect(undo()).toBeDisabled();
    await win.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Design' }).click();
    await expect(win.locator('.gjs-frame')).toHaveCount(3);
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
