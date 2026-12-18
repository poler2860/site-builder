import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched, exportPage } from './helpers';
import { boxSide, fillStyles, parseFill, splitTop } from '../src/renderer/src/editor/cssValues';

test.describe.configure({ mode: 'serial' });

const work = tempDir('design');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;

const canvas = () => win.frameLocator('.gjs-frame');
const css = (selector: string, prop: string) =>
  canvas().locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
async function device(name: string) {
  await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name }).click();
  await win.waitForTimeout(450); // the canvas animates to the new width and ignores clicks meanwhile
}
const section = (name: string) => win.getByRole('region', { name, exact: true });
const shot = async (name: string) => { if (shots) await win.screenshot({ path: join(shots, name) }); };
/** Select on the canvas, near the corner so a child is not hit. */
async function select(selector: string, position = { x: 4, y: 4 }) {
  await canvas().locator(selector).first().click({ position });
  await expect(win.locator('.sel-card')).toBeVisible();
  await win.waitForTimeout(100); // the panel follows the selection on the next frame
}
async function type(label: string, value: string) {
  const input = win.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.press('Enter');
}
const settle = () => win.waitForTimeout(600); // a burst of edits becomes one undo step
async function exportHtml(name: string) {
  const target = join(work, name);
  await exportPage(app, win, target);
  return readFileSync(target, 'utf8');
}

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  await openTemplate(win);
  await win.getByRole('tab', { name: 'Design' }).click();
});

test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('css value helpers', () => {
  expect(splitTop('linear-gradient(1deg, red, blue), url("data:a;b,c")', ',')).toHaveLength(2);
  expect(boxSide('10px 6%', 'left')).toBe('6%');
  const image = { kind: 'image', url: 'data:image/webp;base64,AAAA', overlay: 'var(--color-text)', overlayAmount: 40 } as const;
  expect(parseFill(fillStyles(image)['background-image'])).toEqual(image);
  expect(parseFill('linear-gradient(135deg,var(--color-primary) 0%,var(--color-secondary) 100%)')).toEqual({
    kind: 'gradient', angle: 135, from: 'var(--color-primary)', to: 'var(--color-secondary)',
  });
});

test('Desktop shows desktop styles, also in a small window', async () => {
  const width = () => canvas().locator('body').evaluate(() => window.innerWidth);
  const columns = async () => (await css('.sb-grid3', 'grid-template-columns')).split(' ').length;
  await expect.poll(width).toBeGreaterThanOrEqual(1200);
  await expect.poll(columns).toBe(3);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1150, 750));
  await expect.poll(() => win.evaluate(() => window.innerWidth)).toBeLessThan(1200);
  await expect.poll(width).toBeGreaterThanOrEqual(1200);
  await expect.poll(columns).toBe(3);
  await shot('8a-small-window.png');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1500, 950));
  await expect.poll(() => win.evaluate(() => window.innerWidth)).toBeGreaterThan(1300);
  // The page is fitted to the new size with a short animation; clicks meanwhile can miss.
  let last = '';
  await expect.poll(async () => {
    const now = JSON.stringify(await win.locator('.gjs-frame').boundingBox());
    const same = now === last;
    last = now;
    return same;
  }, { intervals: [250] }).toBe(true);
});

test('only fitting sections show', async () => {
  await select('h1');
  await expect(section('Text')).toBeVisible();
  await expect(section('Layout')).toHaveCount(0);
  await expect(win.getByLabel('Text style')).toHaveValue('h1');
  await shot('8-design-text.png');
  await select('.sb-split');
  await expect(section('Layout')).toBeVisible();
  await shot('9-design-box.png');
  await select('.sb-split-img', { x: 60, y: 60 });
  await expect(section('Fill')).toHaveCount(0);
  await expect(section('Text')).toHaveCount(0);
});

test('a size changed on Mobile leaves Desktop alone, and can be reset', async () => {
  await select('h1');
  const before = await css('h1', 'font-size');
  await device('Mobile');
  await expect.poll(() => css('h1', 'font-size')).not.toBe(before);
  const themed = await css('h1', 'font-size');
  await type('Text size', '25');
  await expect.poll(() => css('h1', 'font-size')).toBe('25px');
  await shot('10-design-mobile.png');
  await device('Desktop');
  await expect.poll(() => css('h1', 'font-size')).toBe(before);
  await expect(win.getByRole('button', { name: 'Size: Reset to desktop' })).toHaveCount(0);

  const html = await exportHtml('mobile.html');
  expect(html).toMatch(/@media \(max-width: ?480px\) ?\{\s*#[\w-]+ ?\{\s*font-size: ?25px/);

  await device('Mobile');
  await win.getByRole('button', { name: 'Size: Reset to desktop' }).click();
  await expect.poll(() => css('h1', 'font-size')).toBe(themed);
  await device('Desktop');
});

test('dragging a value is one undo step', async () => {
  await select('h1');
  const before = await css('h1', 'font-size');
  const input = win.getByLabel('Text size', { exact: true });
  for (const v of ['40', '41', '42']) await input.fill(v);
  await expect.poll(() => css('h1', 'font-size')).toBe('42px');
  await settle();
  await menu(app, 'Edit', 'Undo');
  await expect.poll(() => css('h1', 'font-size')).toBe(before);
  await menu(app, 'Edit', 'Redo');
  await expect.poll(() => css('h1', 'font-size')).toBe('42px');
  // Undo right away, before the burst is recorded.
  await input.fill('50');
  await menu(app, 'Edit', 'Undo');
  await expect.poll(() => css('h1', 'font-size')).toBe('42px');
});

test('a site colour stays linked to the theme', async () => {
  await select('.sb-cta');
  await win.getByRole('button', { name: 'Background colour' }).click();
  await win.getByRole('button', { name: 'Accent', exact: true }).click();
  await shot('11-design-colour.png');
  await win.keyboard.press('Escape');
  await expect.poll(() => css('.sb-cta', 'background-color')).toBe('rgb(245, 158, 11)');
  await win.getByRole('tab', { name: 'Site styles' }).click();
  await win.getByRole('button', { name: /^Accent/ }).click();
  await win.getByLabel('Accent hex code').fill('008800');
  await win.keyboard.press('Escape');
  await expect.poll(() => css('.sb-cta', 'background-color')).toBe('rgb(0, 136, 0)');
  await win.getByRole('tab', { name: 'Design' }).click();
  await expect(win.getByRole('button', { name: 'Background colour' })).toContainText('Accent');
});

test('gradient, then image with a tint', async () => {
  await win.getByRole('group', { name: 'Background', exact: true }).getByRole('button', { name: 'Gradient' }).click();
  await expect.poll(() => css('.sb-cta', 'background-image')).toContain('linear-gradient(135deg');
  await win.getByLabel('Background image file').setInputFiles(join(__dirname, '../build/icon.png'));
  await expect.poll(() => css('.sb-cta', 'background-image')).toContain('data:image/webp');
  await type('Tint strength in percent', '40');
  await expect.poll(() => css('.sb-cta', 'background-image')).toContain('linear-gradient');
  // Nothing is wider than the panel.
  expect(await win.locator('.right-panel .panel-scroll').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await shot('12-design-image.png');
});

test('layout, columns, alignment and stack on mobile', async () => {
  await select('.sb-split');
  const arrange = win.getByRole('group', { name: 'Arrange items' });
  await arrange.getByRole('button', { name: 'Down' }).click();
  await expect.poll(() => css('.sb-split', 'flex-direction')).toBe('column');
  await arrange.getByRole('button', { name: 'Grid' }).click();
  await type('Columns', '3');
  await expect.poll(async () => (await css('.sb-split', 'grid-template-columns')).split(' ').length).toBe(3);
  await type('Columns', '2');
  await win.getByRole('button', { name: 'Middle centre' }).click();
  await expect.poll(() => css('.sb-split', 'justify-items')).toBe('center');
  await expect(win.getByRole('button', { name: 'Middle centre' })).toHaveAttribute('aria-pressed', 'true');
  const stack = win.getByRole('switch', { name: 'Stack on mobile' });
  await stack.click();
  await expect(stack).toHaveAttribute('aria-checked', 'true');
  expect((await css('.sb-split', 'grid-template-columns')).split(' ')).toHaveLength(2);
  await device('Mobile');
  await expect.poll(async () => (await css('.sb-split', 'grid-template-columns')).split(' ').length).toBe(1);
  await stack.click();
  await expect.poll(async () => (await css('.sb-split', 'grid-template-columns')).split(' ').length).toBe(2);
  await device('Desktop');
  // A section that stacks by itself can be told not to.
  await select('.sb-grid3');
  await expect(stack).toHaveAttribute('aria-checked', 'true');
  await stack.click();
  await expect(stack).toHaveAttribute('aria-checked', 'false');
  await device('Mobile');
  await expect.poll(async () => (await css('.sb-grid3', 'grid-template-columns')).split(' ').length).toBe(3);
  await stack.click();
  await device('Desktop');
});

test('hug, fill and fixed sizes', async () => {
  await select('.sb-split-title');
  const width = win.getByRole('group', { name: 'Width', exact: true });
  await expect(width.getByRole('button', { name: 'Fill' })).toHaveAttribute('aria-pressed', 'true');
  const w = async () => parseFloat(await css('.sb-split-title', 'width'));
  const full = await w();
  await width.getByRole('button', { name: 'Hug' }).click();
  await expect.poll(w).toBeLessThan(full);
  await width.getByRole('button', { name: 'Fixed' }).click();
  await type('Width in pixels', '180');
  await expect.poll(w).toBe(180);
  await width.getByRole('button', { name: 'Fill' }).click();
  await expect.poll(w).toBeGreaterThan(200);
});

test('spacing: one side or all sides', async () => {
  await select('.sb-cta');
  const right = await css('.sb-cta', 'padding-right');
  await type('Inside top', '33');
  await expect.poll(() => css('.sb-cta', 'padding-top')).toBe('33px');
  expect(await css('.sb-cta', 'padding-right')).toBe(right);
  await win.getByRole('button', { name: 'Inside: same on all sides' }).click();
  await type('Inside left', '50');
  await expect.poll(() => css('.sb-cta', 'padding-right')).toBe('50px');
  await expect.poll(() => css('.sb-cta', 'padding-top')).toBe('50px');
});

test('border, corners, shadow and opacity', async () => {
  await win.getByRole('group', { name: 'Border line' }).getByRole('button', { name: 'Dashed' }).click();
  await type('Border thickness', '4');
  await expect.poll(async () => Math.round(parseFloat(await css('.sb-cta', 'border-left-width')))).toBe(4); // rounded to screen pixels when zoomed
  await expect(win.getByLabel('Border thickness')).toHaveValue('4');
  expect(await css('.sb-cta', 'border-top-style')).toBe('dashed');
  await win.getByRole('group', { name: 'Corners' }).getByRole('button', { name: 'Site' }).click();
  await expect.poll(() => css('.sb-cta', 'border-top-left-radius')).toBe('14px');
  await win.getByLabel('Shadow', { exact: true }).selectOption({ label: 'Strong' });
  await expect.poll(() => css('.sb-cta', 'box-shadow')).toContain('rgba');
  await type('Opacity in percent', '80');
  await expect.poll(() => css('.sb-cta', 'opacity')).toBe('0.8');
  // A header has a line on one side only; changing it must not add the others.
  await select('.sb-header');
  await expect(win.getByLabel('Border thickness')).toHaveValue('1');
  await type('Border thickness', '3');
  await expect.poll(async () => Math.round(parseFloat(await css('.sb-header', 'border-bottom-width')))).toBe(3);
  expect(await css('.sb-header', 'border-top-width')).toBe('0px');
});

test('border sides: a line on one side only, the others follow it when turned back on', async () => {
  const side = (name: string) => win.getByRole('group', { name: 'Border sides' }).getByRole('button', { name: `Line on the ${name}` });
  // The header already has a line along the bottom only.
  await select('.sb-header');
  for (const [name, on] of [['top', 'false'], ['right', 'false'], ['bottom', 'true'], ['left', 'false']]) await expect(side(name)).toHaveAttribute('aria-pressed', on);
  // The button from the last test has a dashed line all round; keep the bottom one only.
  await select('.sb-cta');
  for (const name of ['top', 'right', 'bottom', 'left']) await expect(side(name)).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['top', 'right', 'left']) await side(name).click();
  await expect.poll(() => css('.sb-cta', 'border-top-width')).toBe('0px');
  expect(await css('.sb-cta', 'border-left-width')).toBe('0px');
  expect(await css('.sb-cta', 'border-right-width')).toBe('0px');
  expect(await css('.sb-cta', 'border-bottom-style')).toBe('dashed');
  await expect(side('bottom')).toHaveAttribute('aria-pressed', 'true');
  await expect(side('top')).toHaveAttribute('aria-pressed', 'false');
  await win.getByRole('region', { name: 'Border and corners' }).scrollIntoViewIfNeeded();
  await shot('border-sides.png');
  // Thickness and line change the bottom only.
  await type('Border thickness', '2');
  await expect.poll(async () => Math.round(parseFloat(await css('.sb-cta', 'border-bottom-width')))).toBe(2);
  expect(await css('.sb-cta', 'border-top-width')).toBe('0px');
  await win.getByRole('group', { name: 'Border line' }).getByRole('button', { name: 'Solid' }).click();
  await expect.poll(() => css('.sb-cta', 'border-bottom-style')).toBe('solid');
  expect(await css('.sb-cta', 'border-top-style')).toBe('none');
  // Turned back on, a side gets the same line, thickness and colour.
  await side('top').click();
  await expect.poll(() => css('.sb-cta', 'border-top-style')).toBe('solid');
  expect(await css('.sb-cta', 'border-top-width')).toBe(await css('.sb-cta', 'border-bottom-width'));
  expect(await css('.sb-cta', 'border-top-color')).toBe(await css('.sb-cta', 'border-bottom-color'));
  // One undo step each.
  await win.keyboard.press('Control+z');
  await expect.poll(() => css('.sb-cta', 'border-top-width')).toBe('0px');
  // The last side off is no line at all.
  await side('bottom').click();
  await expect.poll(() => css('.sb-cta', 'border-bottom-width')).toBe('0px');
  await expect(win.getByRole('group', { name: 'Border line' }).getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
  await expect(win.getByRole('group', { name: 'Border sides' })).toHaveCount(0);
  // A new line goes all round again.
  await win.getByRole('group', { name: 'Border line' }).getByRole('button', { name: 'Solid' }).click();
  for (const name of ['top', 'right', 'bottom', 'left']) await expect(side(name)).toHaveAttribute('aria-pressed', 'true');
});

test("a button's background from its style shows as a colour, and None takes it away", async () => {
  await select('.sb-cta .btn', { x: 24, y: 12 }); // inside its rounded corners
  await win.mouse.move(5, 5); // not its hover colour (it fades back)
  await win.waitForTimeout(400);
  const bg = () => css('.sb-cta .btn', 'background-color');
  const before = await bg();
  expect(before).not.toBe('rgba(0, 0, 0, 0)');
  const fill = win.getByRole('group', { name: 'Background', exact: true });
  await expect(fill.getByRole('button', { name: 'Colour' })).toHaveAttribute('aria-pressed', 'true');
  await expect(win.getByRole('button', { name: 'Background colour', exact: true })).toBeVisible();
  await fill.getByRole('button', { name: 'None' }).click();
  await expect.poll(bg).toBe('rgba(0, 0, 0, 0)');
  await expect(fill.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
  await win.keyboard.press('Control+z');
  await expect.poll(bg).toBe(before);
});

test('a font picked for one element is loaded and embedded in the export', async () => {
  await select('h1');
  await win.getByRole('button', { name: 'Font', exact: true }).click();
  await win.getByPlaceholder('Search fonts').fill('caveat');
  await win.getByRole('option', { name: /Caveat/ }).click();
  await expect.poll(() => css('h1', 'font-family')).toContain('Caveat');
  await expect.poll(() => canvas().locator('body').evaluate(() => [...document.fonts].some((f) => f.family.includes('Caveat') && f.status === 'loaded'))).toBe(true);
  expect(await exportHtml('font.html')).toMatch(/@font-face\{font-family:'Caveat'/);
});

test('anchor, class, custom CSS and attributes', async () => {
  await select('.sb-cta');
  await section('Advanced').getByRole('button', { name: 'Advanced' }).click();
  await type('Anchor ID', 'contact');
  await expect(win.getByRole('alert')).toContainText('already uses this name');
  await device('Tablet');
  await type('Inside top', '21');
  await device('Desktop');
  await type('Anchor ID', 'join-us');
  await expect(canvas().locator('#join-us')).toBeVisible();
  await expect.poll(() => css('#join-us', 'padding-right')).toBe('50px'); // styles moved along
  await device('Tablet');
  await expect.poll(() => css('#join-us', 'padding-top')).toBe('21px');
  await settle();
  await menu(app, 'Edit', 'Undo');
  await expect(canvas().locator('#join-us')).toHaveCount(0);
  await expect(win.getByLabel('Anchor ID')).toHaveValue('');
  await expect.poll(() => css('.sb-cta', 'padding-top')).toBe('21px');
  await device('Desktop');
  await expect.poll(() => css('.sb-cta', 'padding-right')).toBe('50px');
  await menu(app, 'Edit', 'Redo');
  await expect(canvas().locator('#join-us')).toBeVisible();

  const box = win.getByLabel('Custom CSS');
  const text = await box.inputValue();
  expect(text).not.toContain('data:image'); // pictures stay out of the text box
  await box.fill(text + '\nnonsense: 1;');
  await box.blur();
  await expect(win.getByRole('alert')).toContainText('nonsense');
  await box.fill(text.replace(/opacity: [\d.]+;/, '') + '\nletter-spacing: 3px;');
  await box.blur();
  await expect.poll(() => css('.sb-cta', 'letter-spacing')).toBe('3px');
  expect(await css('.sb-cta', 'opacity')).toBe('1');
  expect(await css('.sb-cta', 'background-image')).toContain('data:image/webp');

  await win.getByLabel('Attribute name').fill('onclick');
  await win.getByRole('button', { name: 'Add attribute' }).click();
  await expect(win.getByRole('alert')).toContainText('cannot be set');
  await win.getByLabel('Attribute name').fill('aria-label');
  await win.getByLabel('Attribute value').fill('Join');
  await win.getByRole('button', { name: 'Add attribute' }).click();
  await expect(canvas().locator('#join-us')).toHaveAttribute('aria-label', 'Join');
  await type('Class name', 'sb-cta special');
  await expect(canvas().locator('.special')).toBeVisible();
  await shot('13-design-advanced.png');
});

test('effects work in the exported page', async () => {
  await section('Effects').getByRole('button', { name: 'Effects' }).click();
  expect(await exportHtml('plain.html')).not.toContain('IntersectionObserver'); // only when used
  await win.getByLabel('Entrance animation').selectOption('up');
  await win.getByLabel('Hover effect').selectOption('lift');
  const html = await exportHtml('effects.html');
  expect(html).toContain('IntersectionObserver');
  expect(html).not.toMatch(/url\(["']?(?!["']?data:)/);

  // Open the exported file by itself.
  const [page] = await Promise.all([
    app.waitForEvent('window'),
    app.evaluate(({ BrowserWindow }, file) => { void new BrowserWindow({ width: 1200, height: 700 }).loadFile(file); }, join(work, 'effects.html')),
  ]);
  const cta = page.locator('#join-us');
  await page.waitForLoadState('load');
  await expect(cta).toHaveCSS('opacity', '0'); // waits below the fold
  await cta.scrollIntoViewIfNeeded();
  await expect(cta).toHaveClass(/sb-in/);
  await expect(cta).toHaveCSS('opacity', '1');
  await cta.hover();
  await expect(cta).toHaveCSS('translate', '0px -4px');
  if (shots) await page.screenshot({ path: join(shots, '14-export.png') });
  await page.close();
});

test('design changes are saved and opened again', async () => {
  const file = join(work, 'Designed.site');
  await device('Desktop');
  await answerSaveDialog(app, file);
  await menu(app, 'File', 'Save');
  await expect(win.getByRole('status')).toContainText('Saved Designed');
  const before = await exportHtml('before.html');
  await menu(app, 'File', 'New Site…');
  await win.getByRole('button', { name: /^Designed/ }).click();
  await expect.poll(() => css('#join-us', 'letter-spacing')).toBe('3px');
  expect(await css('#join-us', 'background-image')).toContain('data:image/webp');
  expect(await css('h1', 'font-family')).toContain('Caveat');
  // Same page; only the order of attributes inside a tag may differ.
  const sorted = (html: string) => html.replace(/<(\w+)((?: [\w-]+="[^"]*")+)/g, (_m, tag, attrs) => `<${tag} ${attrs.match(/[\w-]+="[^"]*"/g).sort().join(' ')}`);
  expect(sorted(await exportHtml('after.html')) === sorted(before)).toBe(true);
});
