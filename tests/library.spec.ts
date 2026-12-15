import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerSaveDialog, closeApp, launch, menu, openTemplate, tempDir, type Launched } from './helpers';
import { parseVideo } from '../src/renderer/src/library/components';

test.describe.configure({ mode: 'serial' });

const work = tempDir('library');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const errors: string[] = [];

const BODY = '[data-gjs-type="wrapper"]';
const canvas = () => win.frameLocator('.gjs-frame');
const tile = (name: string) => win.locator('.block-tile', { has: win.locator('.block-label', { hasText: new RegExp(`^${name}$`) }) });
const tab = (name: string) => win.getByRole('tab', { name, exact: true }).click();
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: join(shots, name) }); };
const settle = () => win.waitForTimeout(600); // a burst of edits becomes one undo step

async function insert(name: string) {
  await tab('Insert');
  if (!(await tile(name).count())) {
    const other = win.getByRole('group', { name: 'What to add' }).locator('button[aria-pressed="false"]');
    await other.click();
  }
  await tile(name).click();
  await win.waitForTimeout(60);
}
/** Select an element from the page structure, like clicking it in Layers. */
async function select(selector: string) {
  const id = await canvas().locator(selector).first().evaluate((el) => el.id);
  await tab('Design');
  await canvas().locator(selector).first().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await canvas().locator(`#${id}`).click({ position: { x: 8, y: 8 } });
  await win.waitForTimeout(120);
}
async function field(label: string, value: string) {
  const input = win.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.blur();
}
async function exportHtml(name: string) {
  const target = join(work, name);
  await answerSaveDialog(app, target);
  await menu(app, 'File', 'Export…');
  await expect(win.getByRole('status')).toContainText(`Exported ${name}`);
  return { target, html: readFileSync(target, 'utf8') };
}
/** Open an exported page in a plain window, like a visitor's browser. */
async function visit(target: string, width: number, height = 900) {
  const opened = app.waitForEvent('window');
  await app.evaluate(({ BrowserWindow }, [target, width, height]) => {
    void new BrowserWindow({ width, height, useContentSize: true, webPreferences: { sandbox: true } }).loadFile(target);
  }, [target, width, height] as const);
  const page = await opened;
  page.on('pageerror', (e) => errors.push(`exported page: ${e.message}`));
  await page.waitForLoadState('load');
  return page;
}
const newPage = async (name: string) => {
  await tab('Pages');
  await win.getByRole('button', { name: 'Add page' }).first().click();
  await expect(win.locator('.page-row.selected')).toContainText(name);
  await expect(canvas().locator('body')).toBeVisible();
  await win.waitForTimeout(400);
};

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  win.on('pageerror', (e) => errors.push(e.message));
  await shot(win, '20-start.png');
  await openTemplate(win, /Blank page/);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('video addresses', () => {
  const id = 'dQw4w9WgXcQ';
  for (const v of [`https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?t=4`, `youtube.com/shorts/${id}`, `https://www.youtube.com/watch?list=abc&v=${id}`])
    expect(parseVideo(v)?.src).toBe(`https://www.youtube-nocookie.com/embed/${id}`);
  expect(parseVideo('https://vimeo.com/123456')?.src).toBe('https://player.vimeo.com/video/123456');
  expect(parseVideo('https://example.com/a.mp4')?.kind).toBe('file');
  expect(parseVideo('https://example.com/"onload="x.mp4')).toBeNull();
  expect(parseVideo('https://example.com')).toBeNull();
});

test('every section can be added and exported', async () => {
  const names = await win.locator('.block-label').allInnerTexts();
  expect(names.length).toBeGreaterThanOrEqual(25);
  await win.waitForTimeout(500);
  await shot(win, '21-insert.png');
  for (const name of names) await insert(name);
  await expect(canvas().locator(`${BODY} > :is(header, section, footer)`)).toHaveCount(names.length);
  const { target, html } = await exportHtml('all.html');
  expect(html).not.toMatch(/data-gjs|gjs-|<script[^>]+src=|<link/);
  expect(html.match(/<svg/g)!.length).toBeGreaterThan(20);
  for (const [width, name] of [[1280, 'desktop'], [768, 'tablet'], [390, 'mobile']] as const) {
    const page = await visit(target, width);
    const wide = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(wide[0], `${name} must not scroll sideways`).toBeLessThanOrEqual(wide[1]);
    if (shots) {
      // Half size, so a screenshot shows twice as much.
      const height = await page.evaluate(() => {
        const h = document.body.scrollHeight;
        document.body.style.cssText = 'transform:scale(.5);transform-origin:0 0';
        return h / 2;
      });
      for (let y = 0, i = 0; y < height; y += 880, i++) {
        await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), y);
        await page.screenshot({ path: join(shots, `22-${name}-${i}.png`), clip: { x: 0, y: 0, width: width / 2, height: 890 } });
      }
    }
    await page.close();
  }
  expect(errors).toEqual([]);
});

test('menu, tabs, questions, slideshow and gallery work in the exported page', async () => {
  const page = await visit(join(work, 'all.html'), 390);
  const header = page.locator('header').first();
  await expect(header.locator('.sb-menu')).toBeHidden();
  await header.getByRole('button', { name: 'Menu' }).click();
  await expect(header.locator('.sb-menu')).toBeVisible();
  await expect(header.locator('.sb-menu-btn')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(header.locator('.sb-menu')).toBeHidden();

  const panels = page.locator('.sb-tab-panel');
  await expect(panels.nth(0)).toBeVisible();
  await expect(panels.nth(1)).toBeHidden();
  await page.getByRole('button', { name: 'Second tab' }).click();
  await expect(panels.nth(1)).toBeVisible();
  await expect(panels.nth(0)).toBeHidden();

  const answers = page.locator('.sb-faq-a');
  await expect(answers.nth(1)).toBeHidden();
  await page.locator('summary').nth(1).click();
  await expect(answers.nth(1)).toBeVisible();

  const slide = () => page.locator('.sb-track').evaluate((t) => Math.round(t.scrollLeft / t.clientWidth));
  await page.getByRole('button', { name: 'Next' }).click();
  await expect.poll(slide).toBe(1);
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect.poll(slide).toBe(0);

  await page.locator('.sb-gallery-img').nth(1).click();
  const box = page.locator('.sb-lightbox');
  await expect(box.locator('img')).toHaveAttribute('alt', 'Picture 2');
  await page.keyboard.press('ArrowRight');
  await expect(box.locator('img')).toHaveAttribute('alt', 'Picture 3');
  await shot(page, '23-lightbox.png');
  const edge = await box.getByRole('button', { name: 'Next' }).evaluate((b) => b.getBoundingClientRect().right - document.documentElement.clientWidth);
  expect(edge).toBeLessThanOrEqual(0);
  await box.getByRole('button', { name: 'Close' }).click();
  await expect(box).toHaveCount(0);
  await page.close();
  expect(errors).toEqual([]);
});

test('parts work in Preview, and editing gets them back as they were', async () => {
  await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name: 'Mobile' }).click();
  await win.waitForTimeout(450);
  await win.getByRole('button', { name: 'Preview' }).click();
  const header = canvas().locator('header').first();
  await header.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect(header.locator('.sb-menu')).toBeHidden();
  await header.locator('.sb-menu-btn').click();
  await expect(header.locator('.sb-menu')).toBeVisible();
  await header.locator('.sb-menu a').first().click(); // must not leave the page
  await expect(canvas().locator('header').first()).toBeVisible();
  await win.getByRole('button', { name: /Exit preview/ }).click();
  await win.getByRole('group', { name: 'Screen size' }).getByRole('button', { name: 'Desktop' }).click();
  await win.waitForTimeout(450);
  // While editing, every answer is open and a tab opens when selected.
  await expect(canvas().locator('.sb-faq-text').nth(2)).toBeVisible();
  await select('.sb-tab >> nth=2');
  await expect(canvas().locator('.sb-tab-panel').nth(2)).toBeVisible();
  await expect(canvas().locator('.sb-tab-panel').nth(0)).toBeHidden();
});

test('words of a question can be typed, with spaces', async () => {
  await canvas().locator('summary span').first().scrollIntoViewIfNeeded();
  await canvas().locator('summary span').first().dblclick();
  await win.waitForTimeout(250);
  await win.keyboard.press('Control+A');
  await win.keyboard.type('Is it any good');
  await win.locator('.topbar-center').click({ position: { x: 2, y: 2 } });
  await expect(canvas().locator('summary').first()).toHaveText('Is it any good');
});

test('icon, video, map, code and form settings reach the exported page', async () => {
  await newPage('Page 2');
  await insert('Icon');
  await tab('Design');
  await win.getByRole('button', { name: 'Change icon' }).click();
  await win.getByLabel('Search icons').fill('coff');
  await shot(win, '24-icons.png');
  await win.locator('.icon-grid button').first().click();
  await expect(canvas().locator('.sb-icon')).toHaveAttribute('data-sb-icon', 'coffee');
  await field('Icon size', '50');
  await expect(canvas().locator('.sb-icon')).toHaveCSS('font-size', '50px');

  await insert('Video');
  await tab('Design');
  await field('Video address', 'nonsense');
  await expect(win.getByRole('alert')).toBeVisible();
  await field('Video address', 'https://youtu.be/dQw4w9WgXcQ');
  await expect(canvas().locator('.sb-placeholder').first()).toContainText('youtu.be');
  await insert('Map only');
  await tab('Design');
  await field('Place', 'Main St 1 & Co');
  await insert('Embed code');
  await tab('Design');
  await field('Code', '<script>window.fromEmbed = 1 < 2</script><i class="mine">hi</i>');

  await insert('Contact form');
  await select('.sb-form');
  await expect(win.getByText('does not send anything yet')).toBeVisible();
  await field('Send to', 'me@example.com');
  await expect(win.getByText('does not send anything yet')).toBeHidden();
  await select('.sb-field >> nth=1');
  await shot(win, '25-field.png');
  await win.getByLabel('Kind of answer').selectOption('choice');
  await field('Choices', 'Red\nGreen & blue');
  await expect(canvas().locator('.sb-field select option')).toHaveText(['Red', 'Green & blue']);

  expect(await canvas().locator('iframe').count()).toBe(0); // nothing from the internet in the editor
  const { html, target } = await exportHtml('parts.html');
  expect(html).toContain('<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
  expect(html).toContain('maps?q=Main%20St%201%20%26%20Co&amp;output=embed');
  expect(html).toContain('<script>window.fromEmbed = 1 < 2</script><i class="mine">hi</i>');
  expect(html).toContain('action="mailto:me@example.com"');
  expect(html).not.toContain('sb-placeholder');
  expect(html).not.toContain('data-sb-carousel'); // only the parts this page uses
  const page = await visit(target, 1000);
  expect(await page.evaluate(() => [...document.querySelectorAll('.sb-form [name]')].map((e) => `${e.tagName} ${e.getAttribute('name')} ${(e as HTMLInputElement).required}`)))
    .toEqual(['INPUT Name true', 'SELECT Email true', 'TEXTAREA Message true']);
  await page.close();
});

test('elements go into the selected box, then after each other', async () => {
  await newPage('Page 3');
  await insert('Image and text');
  await insert('Stack');
  await expect(canvas().locator(`${BODY} > div`)).toHaveCount(1); // a section was selected: below it
  await insert('Heading');
  await expect(canvas().locator(`${BODY} > h2`)).toHaveCount(1);
  await select('.sb-split-text');
  await insert('Icon');
  await insert('Button');
  expect(await canvas().locator('.sb-split-body').evaluate((el) => [...el.children].map((c) => c.className.split(' ')[0]))).toEqual(['sb-split-title', 'sb-split-text', 'sb-icon', 'btn', 'btn']);
});

test('a section can be dragged onto the page', async () => {
  await tab('Insert');
  await win.getByRole('button', { name: 'Sections', exact: true }).click();
  const from = (await tile('Hero banner').boundingBox())!;
  const on = (await canvas().locator('.sb-split').boundingBox())!;
  await win.mouse.move(from.x + 40, from.y + 30);
  await win.mouse.down();
  await win.mouse.move(from.x + 60, from.y + 35, { steps: 3 });
  await win.mouse.move(on.x + on.width / 2, on.y + 60, { steps: 10 });
  await win.waitForTimeout(150);
  await win.mouse.move(on.x + on.width / 2, on.y + 30, { steps: 5 });
  await win.waitForTimeout(150);
  await win.mouse.up();
  await expect(canvas().locator(`${BODY} > .sb-hero`)).toHaveCount(1); // next to the section, not inside it
});

test('a header shared by all pages changes everywhere', async () => {
  await tab('Pages');
  await win.locator('.page-row', { hasText: 'Page 3' }).click();
  await win.waitForTimeout(400);
  await insert('Header with button');
  expect(await canvas().locator(`${BODY} > *`).first().evaluate((el) => el.tagName)).toBe('HEADER'); // goes to the top
  await select('header');
  await win.getByRole('button', { name: 'Use this header on every page' }).click();
  await expect(win.getByText('Shared header.')).toBeVisible();
  await shot(win, '26-shared.png');
  await menu(app, 'Edit', 'Undo');
  await expect(win.getByRole('button', { name: 'Use this header on every page' })).toBeVisible(); // not shared any more
  await menu(app, 'Edit', 'Redo');
  await expect(win.getByText('Shared header.')).toBeVisible();
  const headers = () => canvas().locator(`${BODY} > header`);
  const open = async (name: string) => {
    await tab('Pages');
    await win.locator('.page-row', { hasText: name }).click();
    await win.waitForTimeout(400);
  };
  await open('Page 2');
  await expect(headers()).toHaveCount(1);
  expect(await canvas().locator(`${BODY} > *`).first().evaluate((el) => el.tagName)).toBe('HEADER');
  // Words and styles changed here…
  await canvas().locator('.sb-logo').dblclick();
  await win.waitForTimeout(250);
  await win.keyboard.press('Control+A');
  await win.keyboard.type('Our Bakery');
  await win.locator('.topbar-center').click({ position: { x: 2, y: 2 } });
  await select('.sb-logo');
  await field('Text size', '31');
  await settle();
  // …show on another page, and on a new one.
  await open('Page 3');
  await expect(canvas().locator('.sb-logo')).toHaveText('Our Bakery');
  await expect(canvas().locator('.sb-logo')).toHaveCSS('font-size', '31px');
  await newPage('Page 4');
  await expect(canvas().locator('.sb-logo')).toHaveText('Our Bakery');
  await expect(canvas().locator('.sb-logo')).toHaveCSS('font-size', '31px');
  // A separate copy no longer follows.
  await select('header');
  await win.getByRole('button', { name: 'Make this one separate' }).click();
  await select('.sb-logo');
  await field('Text size', '19');
  await settle();
  await open('Page 3');
  await expect(canvas().locator('.sb-logo')).toHaveCSS('font-size', '31px');
});

test('My sections: save, insert a copy, remove and undo', async () => {
  await select('.sb-split-title');
  await field('Text size', '44');
  await settle();
  await select('.sb-split');
  await win.getByRole('button', { name: 'Save to My sections' }).click();
  await win.getByLabel('Section name').fill('Our story');
  await win.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(tile('Our story')).toBeVisible();
  await win.waitForTimeout(300);
  await shot(win, '27-my-sections.png');
  await newPage('Page 5');
  await insert('Our story');
  await expect(canvas().locator('.sb-split-title')).toHaveCSS('font-size', '44px');
  // The copy stands alone.
  await select('.sb-split-title');
  await field('Text size', '20');
  await settle();
  await tab('Pages');
  await win.locator('.page-row', { hasText: 'Page 3' }).click();
  await expect(canvas().locator('.sb-split-title')).toHaveCSS('font-size', '44px');
  await tab('Insert');
  await expect(tile('Our story')).toBeVisible();
  await tile('Our story').hover();
  await win.getByRole('button', { name: 'Remove “Our story” from My sections' }).click();
  await expect(tile('Our story')).toHaveCount(0);
  await menu(app, 'Edit', 'Undo');
  await expect(tile('Our story')).toBeVisible();
});

test('everything is there after saving and opening again', async () => {
  const file = join(work, 'Library.site');
  await answerSaveDialog(app, file);
  await menu(app, 'File', 'Save');
  await expect(win.getByRole('status')).toContainText('Saved Library');
  await closeApp(app);
  ({ app, win } = await launch(join(work, 'data2'), [file]));
  win.on('pageerror', (e) => errors.push(e.message));
  await expect(canvas().locator('body')).toBeVisible();
  await win.waitForTimeout(600);
  await tab('Insert');
  await expect(tile('Our story')).toBeVisible();
  await tab('Pages');
  await win.locator('.page-row', { hasText: 'Page 2' }).click();
  await win.waitForTimeout(400);
  await expect(canvas().locator('.sb-icon').first()).toHaveAttribute('data-sb-icon', /.+/);
  await expect(canvas().locator('.sb-placeholder').first()).toContainText('youtu.be');
  await select('.sb-logo');
  await field('Text size', '27');
  await settle();
  await tab('Pages');
  await win.locator('.page-row', { hasText: 'Page 3' }).click();
  await expect(canvas().locator('.sb-logo')).toHaveCSS('font-size', '27px'); // still shared
  await menu(app, 'Edit', 'Undo'); // back to the page where it was changed
  await menu(app, 'Edit', 'Undo');
  await expect(canvas().locator('.sb-logo')).toHaveCSS('font-size', '31px');
  await win.locator('.page-row', { hasText: 'Page 3' }).click();
  await expect(canvas().locator('.sb-logo')).toHaveCSS('font-size', '31px');
  expect(errors).toEqual([]);
});
