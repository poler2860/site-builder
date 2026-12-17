// How links look (underlined or plain), and boxes that are links. (The link settings themselves: links.spec.ts.)
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, exportPage, launch, openTemplate, tempDir, type Launched } from './helpers';
import { linkLookCss } from '../src/renderer/src/editor/linkLook';

test.describe.configure({ mode: 'serial' });

test('plain links and box links in the site CSS', () => {
  const css = linkLookCss();
  expect(css).toContain('.sb-links-plain a:not(.btn),a.sb-links-plain:not(.btn){color:inherit;text-decoration:none;}');
  expect(css).toContain(':hover{color:var(--color-primary);}');
  // No stronger than the site's rule for links, so a card's own class keeps its layout.
  expect(css).toContain('a:where(.sb-box-link){display:block;color:inherit;text-decoration:none;}');
});

test.describe('app', () => {
  const shots = process.env.SHOTS_DIR;
  const work = tempDir('link-look');
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  type Device = 'desktop' | 'tablet' | 'mobile';
  const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
  const frame = (d: Device) => win.frameLocator(`.gjs-frame-wrapper[data-device="${d}"] .gjs-frame`);
  const email = (d: Device = 'desktop') => frame(d).locator('p', { hasText: 'Email:' });
  const card = (d: Device = 'desktop') => frame(d).locator('h3', { hasText: 'First thing' }).locator('xpath=..');
  const links = () => win.getByRole('group', { name: 'Links', exact: true });
  const goesTo = () => win.getByLabel('Link goes to');
  const undo = () => win.getByRole('button', { name: 'Undo', exact: true });
  const redo = () => win.getByRole('button', { name: 'Redo', exact: true });
  const parent = () => win.locator('.gjs-toolbar:visible .gjs-toolbar-item').first().click();
  const look = (l: ReturnType<typeof email>) => l.evaluate((el) => {
    const s = getComputedStyle(el);
    return { color: s.color, line: s.textDecorationLine };
  });
  const undoAll = async () => {
    for (let i = 0; i < 20; i++) {
      await win.waitForTimeout(150);
      if (!(await undo().isEnabled())) return;
      await undo().click({ timeout: 2000 }).catch(() => undefined);
    }
    throw new Error('Undo stayed on');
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

  test('text with a link: Underlined to start with; Plain takes the text colour, no line', async () => {
    await email().click({ position: { x: 4, y: 4 } });
    await win.getByRole('tab', { name: 'Design', exact: true }).click();
    await expect(links().getByRole('button', { name: 'Underlined' })).toHaveAttribute('aria-pressed', 'true');
    const a = email().locator('a');
    const words = await look(email());
    expect((await look(a)).line).toBe('underline');
    await links().getByRole('button', { name: 'Plain' }).click();
    await expect.poll(async () => (await look(a)).line).toBe('none');
    expect((await look(a)).color).toBe(words.color);
    for (const d of DEVICES) expect((await look(email(d).locator('a'))).line).toBe('none');
    await expect(links().getByRole('button', { name: 'Plain' })).toHaveAttribute('aria-pressed', 'true');
    // Pointed at: the main colour.
    await a.hover();
    await expect.poll(async () => (await look(a)).color).not.toBe(words.color);
    await win.mouse.move(5, 5);
    if (shots) await win.screenshot({ path: join(shots, 'links-plain.png') });
    // One undo step.
    await undo().click();
    await expect.poll(async () => (await look(a)).line).toBe('underline');
    await expect(undo()).toBeDisabled();
    await redo().click();
    await expect.poll(async () => (await look(a)).line).toBe('none');
    await undoAll();
  });

  test('set on a box, every link in it is plain; the text inside says so', async () => {
    await email().click({ position: { x: 4, y: 4 } });
    await parent();
    await links().getByRole('button', { name: 'Plain' }).click();
    await expect.poll(async () => (await look(email().locator('a'))).line).toBe('none');
    await email().click({ position: { x: 4, y: 4 } });
    await expect(links()).toHaveCount(0);
    await expect(win.getByText('Plain, as set on the box around it')).toBeVisible();
    await undoAll();
  });

  test('no Links setting where there are no links', async () => {
    await frame('desktop').locator('h2', { hasText: 'What we do' }).click();
    await expect(win.getByRole('heading', { name: 'Heading' }).or(win.getByText('Double-click to edit the words'))).toBeVisible();
    await expect(links()).toHaveCount(0);
  });

  test('a box becomes a link to a page, in every frame; its words keep their look; one undo step', async () => {
    const title = card().locator('h3');
    const before = { display: await card().evaluate((el) => getComputedStyle(el).display), ...(await look(title)) };
    await card().click({ position: { x: 4, y: 4 } });
    await expect(goesTo()).toHaveValue('none');
    await expect(win.getByText('Pick where it goes to make the whole box a link.')).toBeVisible();
    await goesTo().selectOption('page');
    for (const d of DEVICES) {
      await expect(card(d)).toHaveJSProperty('tagName', 'A');
      await expect(card(d)).toHaveAttribute('href', /^page:/);
      await expect(card(d)).toHaveClass(/sb-box-link/);
    }
    expect(await card().evaluate((el) => getComputedStyle(el).display)).toBe(before.display);
    expect(await look(title)).toEqual({ color: before.color, line: before.line });
    // Still selected, with the page settings.
    await expect(win.getByLabel('Linked page')).toBeVisible();
    await undo().click();
    for (const d of DEVICES) await expect(card(d)).toHaveJSProperty('tagName', 'DIV');
    await expect(card()).not.toHaveAttribute('href', /./);
    await expect(undo()).toBeDisabled();
    await redo().click();
    await expect(card()).toHaveJSProperty('tagName', 'A');
  });

  test('the exported page has the box as a link', async () => {
    const target = join(work, 'link-look.html');
    await exportPage(app, win, target);
    const html = readFileSync(target, 'utf8');
    expect(html).toMatch(/<a [^>]*class="[^"]*sb-box-link[^"]*"[^>]*><h3[^>]*>First thing<\/h3>/);
    expect(html).toContain('a:where(.sb-box-link)');
    const tag = html.match(/<a [^>]*sb-box-link[^>]*>/)?.[0] ?? '';
    expect(tag).toMatch(/href="[^"]+\.html"/);
  });

  test('Nothing makes it a box again', async () => {
    await card().click({ position: { x: 4, y: 4 } });
    await goesTo().selectOption('none');
    for (const d of DEVICES) await expect(card(d)).toHaveJSProperty('tagName', 'DIV');
    await expect(card()).not.toHaveClass(/sb-box-link/);
    await expect(card()).not.toHaveAttribute('href', /./);
    await undoAll();
  });

  test('a box with a button in it cannot be a link', async () => {
    await frame('desktop').locator('p', { hasText: 'Use this space to explain' }).click({ position: { x: 4, y: 4 } });
    await parent();
    await expect(win.locator('.ov-selected')).toHaveCount(1);
    await expect(goesTo()).toHaveCount(0);
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
