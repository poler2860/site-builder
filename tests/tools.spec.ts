import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { closeApp, launch, openTemplate, tempDir, windowTitle, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const errors: string[] = [];

type Device = 'desktop' | 'tablet' | 'mobile';
const wrapper = (d: Device) => win.locator(`.gjs-frame-wrapper[data-device="${d}"]`);
const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
const title = (d: Device) => frame(d).locator('h1').first();
const mode = (name: string) => win.getByRole('group', { name: 'Mode' }).getByRole('button', { name });
const tools = () => win.getByRole('toolbar', { name: 'Tools' });
const tool = (name: 'Select' | 'Hand') => tools().getByRole('button', { name, exact: true });
const area = () => win.locator('.canvas-area');
const selected = () => win.locator('.ov-selected');
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
const box = async (d: Device) => (await wrapper(d).boundingBox())!;

/** Middle of the page title on the screen (the frames are zoomed). */
const titleAt = (d: Device) => title(d).evaluate((el) => {
  const r = el.getBoundingClientRect();
  const f = el.ownerDocument.defaultView!.frameElement as HTMLElement;
  const b = f.getBoundingClientRect();
  const k = b.width / f.offsetWidth;
  return { x: b.x + (r.x + Math.min(r.width, 200) / 2) * k, y: b.y + (r.y + r.height / 2) * k };
});
const drag = async (from: { x: number; y: number }, dx: number, dy: number, during?: () => Promise<void>) => {
  await win.mouse.move(from.x, from.y);
  await win.mouse.down();
  await win.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 });
  await win.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
  await during?.();
  await win.mouse.up();
};
/** The canvas has stopped moving (it fits the pages once their heights are known). */
const settled = async () => {
  let last = '';
  await expect.poll(async () => {
    const now = JSON.stringify(await box('desktop'));
    const same = now === last;
    last = now;
    return same;
  }, { intervals: [250] }).toBe(true);
  return box('desktop');
};
const moved = async (before: { x: number; y: number }) => {
  const now = await box('desktop');
  return { x: Math.round(now.x - before.x), y: Math.round(now.y - before.y) };
};
const clickTitle = async () => {
  const at = await titleAt('desktop');
  await win.mouse.click(at.x, at.y);
};
const deselect = async () => {
  await win.keyboard.press('Escape');
  await win.waitForTimeout(100);
};

test.beforeAll(async () => {
  ({ app, win } = await launch(join(tempDir('tools'), 'data'), [], { SITE_BUILDER_DESIGN_MODE: '1' }));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('Simple mode has no tools; Design mode starts with Select', async () => {
  await expect(tools()).toHaveCount(0);
  await mode('Design').click();
  await expect(title('mobile')).toBeVisible();
  await expect(tools()).toBeVisible();
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(tool('Hand')).toHaveAttribute('aria-pressed', 'false');
  await expect(area()).not.toHaveAttribute('data-pan', '');
  // At the bottom, in the middle of the canvas, clear of the first-steps hint.
  const bar = (await tools().boundingBox())!;
  const canvas = (await area().boundingBox())!;
  expect(Math.abs(bar.x + bar.width / 2 - (canvas.x + canvas.width / 2))).toBeLessThan(2);
  expect(canvas.y + canvas.height - (bar.y + bar.height)).toBeCloseTo(16, 0);
  const hint = (await win.locator('.canvas-hint').boundingBox())!;
  expect(hint.y + hint.height).toBeLessThan(bar.y);
  if (shots) await win.screenshot({ path: join(shots, 'tools.png') });
});

test('Hand: dragging on the page moves the canvas and selects nothing', async () => {
  await tool('Hand').click();
  await expect(tool('Hand')).toHaveAttribute('aria-pressed', 'true');
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'false');
  await expect(area()).toHaveAttribute('data-pan', '');
  await expect(area()).toHaveCSS('cursor', 'grab');
  const before = await settled();
  await drag(await titleAt('desktop'), 60, 40, async () => {
    await expect(area()).toHaveAttribute('data-panning', '');
    await expect(area()).toHaveCSS('cursor', 'grabbing');
  });
  expect(await moved(before)).toEqual({ x: 60, y: 40 });
  await expect(area()).not.toHaveAttribute('data-panning', '');
  await expect(selected()).toHaveCount(0);
  await expect(undo()).toBeDisabled();
  expect(await windowTitle(app)).not.toMatch(/^•/);
});

test('Hand: a click selects nothing, also on another frame', async () => {
  const at = await titleAt('mobile');
  await win.mouse.click(at.x, at.y);
  await expect(selected()).toHaveCount(0);
  await expect(win.getByRole('group', { name: 'Frames' }).locator('[data-active]')).toHaveCount(1);
});

test('Hand: dragging beside the pages moves the canvas too', async () => {
  const d = await settled();
  const before = d;
  await drag({ x: d.x + 20, y: d.y - 12 }, -30, 25);
  expect(await moved(before)).toEqual({ x: -30, y: 25 });
});

test('the toolbar still works while Hand is on', async () => {
  const before = await settled();
  await tool('Select').click();
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  expect(await moved(before)).toEqual({ x: 0, y: 0 });
  await expect(area()).not.toHaveAttribute('data-pan', '');
});

test('Select: clicking selects again', async () => {
  await clickTitle();
  await expect(selected()).toHaveCount(1);
  await deselect();
});

test('H and V switch tools, from the panels and from inside a page', async () => {
  await win.locator('.topbar').click({ position: { x: 400, y: 20 } }); // keyboard in the app window
  await win.keyboard.press('h');
  await expect(tool('Hand')).toHaveAttribute('aria-pressed', 'true');
  await win.keyboard.press('v');
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  // Inside a page: its frame has the keyboard after a click.
  await clickTitle();
  await expect(selected()).toHaveCount(1);
  await win.keyboard.press('h');
  await expect(tool('Hand')).toHaveAttribute('aria-pressed', 'true');
  await win.keyboard.press('v');
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await deselect();
});

test('keys with Ctrl, Alt or Shift do not switch tools', async () => {
  for (const key of ['Control+h', 'Alt+h', 'Shift+H']) {
    await win.keyboard.press(key);
    await expect(tool('Select'), key).toHaveAttribute('aria-pressed', 'true');
  }
});

test('typing h and v in a page or a panel stays text', async () => {
  const heading = title('desktop');
  const before = await heading.textContent();
  const at = await titleAt('desktop');
  await win.mouse.dblclick(at.x, at.y);
  await win.waitForTimeout(200);
  await win.keyboard.press('End');
  await win.keyboard.type(' hv');
  await expect(heading).toContainText('hv');
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await win.locator('.topbar').click({ position: { x: 400, y: 20 } }); // closes the text
  await undo().click();
  await expect(heading).toHaveText(before!);
  // A text box in a panel.
  await win.getByRole('tab', { name: 'Pages', exact: true }).click();
  await win.locator('.page-row .tree-name').first().dblclick();
  const name = win.locator('.page-row input');
  await name.press('End');
  await name.type('hv');
  await expect(name).toHaveValue(/hv$/);
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await name.press('Escape');
});

test('Space pans for as long as it is held, then the tool is back', async () => {
  await win.mouse.move(5, 5);
  const at = await titleAt('desktop');
  await win.mouse.move(at.x, at.y);
  const before = await settled();
  const selection = await selected().count();
  await win.keyboard.down('Space');
  await expect(area()).toHaveAttribute('data-pan', '');
  await drag(at, 25, 15);
  await win.keyboard.up('Space');
  expect(await moved(before)).toEqual({ x: 25, y: 15 });
  await expect(area()).not.toHaveAttribute('data-pan', '');
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(selected()).toHaveCount(selection); // panning changes no selection
  // With Hand on, letting go of Space keeps Hand.
  await tool('Hand').click();
  await win.mouse.move(at.x, at.y);
  await win.keyboard.down('Space');
  await win.keyboard.up('Space');
  await expect(area()).toHaveAttribute('data-pan', '');
  await expect(tool('Hand')).toHaveAttribute('aria-pressed', 'true');
});

test('Preview hides the tools and works as usual', async () => {
  await win.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(tools()).toHaveCount(0);
  await expect(area()).not.toHaveAttribute('data-pan', '');
  await win.keyboard.press('h'); // nothing to switch
  await win.getByRole('button', { name: /Exit preview/ }).click();
  await expect(tools()).toBeVisible();
});

test('Design mode starts with Select again; Simple mode is untouched', async () => {
  await tool('Hand').click();
  await mode('Simple').click();
  await expect(tools()).toHaveCount(0);
  await expect(area()).not.toHaveAttribute('data-pan', '');
  await win.keyboard.press('h');
  const h1 = win.frameLocator('.gjs-frame').locator('h1').first();
  await h1.click();
  await expect(h1).toHaveClass(/gjs-selected/);
  await win.keyboard.press('Escape');
  await mode('Design').click();
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await expect(area()).not.toHaveAttribute('data-pan', '');
});


test('Escape finishes typing in any frame, and all sizes show the words', async () => {
  const before = (await title('desktop').innerText()).trim();
  const at = await titleAt('tablet');
  await win.mouse.dblclick(at.x, at.y);
  await win.waitForTimeout(300);
  await win.keyboard.press('Control+A');
  await win.keyboard.type('Escaped');
  await win.keyboard.press('Escape');
  await expect(frame('tablet').locator('h1').first()).not.toHaveAttribute('contenteditable', 'true');
  for (const d of ['desktop', 'tablet', 'mobile'] as Device[]) await expect(title(d)).toHaveText('Escaped');
  await expect(selected()).toHaveCount(1);
  await expect(tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await undo().click();
  for (const d of ['desktop', 'tablet', 'mobile'] as Device[]) await expect(title(d)).toHaveText(before);
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
