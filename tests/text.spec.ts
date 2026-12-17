import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeSiteFile } from '../src/main/siteFile';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';
import { cleanLink } from '../src/renderer/src/editor/links';

test.describe.configure({ mode: 'serial' });

const work = tempDir('text');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const text = () => win.frameLocator('.gjs-frame').locator('.sb-hero-text');
const tool = (title: string) => win.locator(`.gjs-rte-action[title="${title}"]`);

/** Real mouse double-click on a word, at its place on the screen (the canvas may be zoomed). */
async function editWord(word: string) {
  const at = await win.evaluate((w) => {
    const frame = document.querySelector('.gjs-frame') as HTMLIFrameElement;
    const doc = frame.contentDocument!;
    const walker = doc.createTreeWalker(doc.querySelector('.sb-hero-text')!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const i = walker.currentNode.textContent!.indexOf(w);
      if (i < 0) continue;
      const range = doc.createRange();
      range.setStart(walker.currentNode, i);
      range.setEnd(walker.currentNode, i + w.length);
      const r = range.getBoundingClientRect();
      const f = frame.getBoundingClientRect();
      const scale = f.width / frame.offsetWidth;
      return { x: f.x + (r.x + r.width / 2) * scale, y: f.y + (r.y + r.height / 2) * scale };
    }
    throw new Error('word not found');
  }, word);
  await win.mouse.dblclick(at.x, at.y);
  await expect(tool('Bold')).toBeVisible();
  // The word itself is selected, also when the text already has bold words or links in it.
  await expect.poll(() => text().evaluate((el) => el.ownerDocument.getSelection()!.toString())).toBe(word);
}
const stopEditing = async () => {
  await win.locator('.topbar-center').click({ position: { x: 2, y: 2 } });
  await expect(tool('Bold')).toBeHidden();
};

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1250, 800));
  await expect.poll(() => win.evaluate(() => window.innerWidth)).toBeLessThan(1300);
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('link addresses', () => {
  expect(cleanLink('example.com/a')).toBe('https://example.com/a');
  expect(cleanLink('me@example.com')).toBe('mailto:me@example.com');
  expect(cleanLink('about.html')).toBe('about.html');
  expect(cleanLink('#contact')).toBe('#contact');
  expect(cleanLink('javascript:alert(1)')).toBeNull();
  expect(cleanLink('hello')).toBeNull();
});

test('a site opened in a small window is really zoomed to fit', async () => {
  const { frame, area } = await win.evaluate(() => ({
    frame: document.querySelector('.gjs-frame')!.getBoundingClientRect().width,
    area: document.querySelector('.canvas-area')!.getBoundingClientRect().width,
  }));
  expect(Math.abs(frame - area)).toBeLessThan(3);
});

test('double-click selects the word, and Bold acts on it', async () => {
  await editWord('sentences');
  await tool('Bold').hover();
  if (shots) await win.screenshot({ path: join(shots, '15-text-toolbar.png') });
  await tool('Bold').click();
  await expect(text().locator('b, strong')).toHaveText('sentences');
  await stopEditing();
  await expect(text().locator('b, strong')).toHaveText('sentences');
});

test('link: asks for the address, can be changed and removed', async () => {
  await editWord('team');
  await tool('Link').click();
  const box = win.getByLabel('Link address');
  await box.fill('javascript:alert(1)');
  await box.press('Enter');
  await expect(text().locator('a')).toHaveCount(0);
  await box.fill('example.com');
  // The box does not cover the words being linked.
  const [bar, line] = await win.evaluate(() => {
    const frame = document.querySelector('.gjs-frame') as HTMLIFrameElement;
    const f = frame.getBoundingClientRect();
    const r = frame.contentDocument!.querySelector('.sb-hero-text')!.getBoundingClientRect();
    return [document.querySelector('.gjs-rte-toolbar')!.getBoundingClientRect().bottom, f.y + (r.y * f.width) / frame.offsetWidth];
  });
  expect(bar).toBeLessThanOrEqual(line + 2);
  if (shots) await win.screenshot({ path: join(shots, '16-link.png') });
  await win.getByRole('button', { name: 'Add link' }).click();
  await expect(text().locator('a')).toHaveText('team');
  await expect(text().locator('a')).toHaveAttribute('href', 'https://example.com');
  await expect(tool('Bold')).toBeVisible(); // still editing
  await stopEditing();
  await expect(text().locator('a')).toHaveAttribute('href', 'https://example.com');

  await editWord('matters');
  await text().evaluate((el) => el.ownerDocument.getSelection()!.setPosition(el.querySelector('a')!.firstChild, 1));
  await tool('Link').click();
  await expect(box).toHaveValue('https://example.com');
  await box.fill('me@example.com');
  await win.getByRole('button', { name: 'Update' }).click();
  await expect(text().locator('a')).toHaveAttribute('href', 'mailto:me@example.com');
  await tool('Link').click();
  await win.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(text().locator('a')).toHaveCount(0);
  await stopEditing();
  await expect(text()).toHaveText('One or two sentences that say what your team does and why it matters.');
});

test('style only some words', async () => {
  await editWord('matters');
  await tool('Style these words').click();
  await expect(win.getByRole('tab', { name: 'Design' })).toHaveAttribute('aria-selected', 'true');
  await expect(text().locator('span')).toHaveText('matters');
  const size = win.getByLabel('Text size', { exact: true });
  await win.waitForTimeout(150);
  await size.fill('40');
  await size.press('Enter');
  await expect(text().locator('span')).toHaveCSS('font-size', '40px');
  await expect(text()).not.toHaveCSS('font-size', '40px');
});

test('typing is not interrupted by autosave, and Save includes the last words', async () => {
  await editWord('matters');
  await win.keyboard.type('is ');
  await win.waitForTimeout(2300); // tests autosave every second
  await win.keyboard.type('great');
  await expect(text()).toContainText('why it is great');
  const file = join(work, 'Typed.site');
  await answerSaveDialog(app, file);
  await menu(app, 'File', 'Save'); // still typing
  await expect(win.getByRole('status')).toContainText('Saved Typed');
  expect(JSON.stringify(decodeSiteFile(new Uint8Array(readFileSync(file))).data)).toContain('is great');
});

test('spaces can be typed in a button on a zoomed page', async () => {
  const button = win.frameLocator('.gjs-frame').locator('.sb-hero .btn');
  await button.dblclick();
  await expect(tool('Bold')).toBeVisible();
  await win.keyboard.press('Control+A');
  await win.keyboard.type('Say hello to us');
  await stopEditing();
  await expect(button).toHaveText('Say hello to us');
});

test('Escape finishes typing: words kept, text still selected, one undo step', async () => {
  const before = await text().innerText();
  await editWord('team');
  await win.keyboard.type('crew');
  await win.keyboard.press('Escape');
  await expect(tool('Bold')).toBeHidden();
  await expect(text()).not.toHaveAttribute('contenteditable', 'true');
  await expect(text()).toContainText('your crew does');
  await expect(text()).toHaveClass(/gjs-selected/);
  const undo = win.getByRole('button', { name: 'Undo', exact: true });
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(text()).toHaveText(before);
  await win.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(text()).toContainText('your crew does');
  await undo.click();
  await expect(text()).toHaveText(before);
});

test('Escape in the link box only closes the box', async () => {
  await editWord('team');
  await tool('Link').click();
  const box = win.getByLabel('Link address');
  await box.press('Escape');
  await expect(box).toBeHidden();
  await expect(tool('Bold')).toBeVisible(); // still typing
  await win.keyboard.press('Escape');
  await expect(tool('Bold')).toBeHidden();
  await expect(text().locator('a')).toHaveCount(0);
});

test('Update without a change keeps the address and closes the box', async () => {
  await editWord('team');
  await tool('Link').click();
  const box = win.getByLabel('Link address');
  await box.fill('example.com');
  await box.press('Enter');
  await expect(text().locator('a')).toHaveAttribute('href', 'https://example.com');
  await tool('Link').click();
  await expect(box).toHaveValue('https://example.com');
  await win.getByRole('button', { name: 'Update' }).click();
  await expect(box).toBeHidden();
  await expect(tool('Bold')).toBeVisible(); // still typing
  await expect(text().locator('a')).toHaveAttribute('href', 'https://example.com');
  await expect(text().locator('a')).toHaveText('team');
  await tool('Link').click();
  await win.getByRole('button', { name: 'Remove', exact: true }).click();
  await win.keyboard.press('Escape');
  await expect(text().locator('a')).toHaveCount(0);
});
