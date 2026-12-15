import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerSaveDialog, closeApp, launch, menu, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('theme');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;

const canvas = () => win.frameLocator('.gjs-frame');
const bodyBackground = () => canvas().locator('body').evaluate((b) => getComputedStyle(b).backgroundColor);
const heroBackground = () => canvas().locator('.sb-hero').evaluate((el) => getComputedStyle(el).backgroundImage);
const headingFont = () => canvas().locator('h1').first().evaluate((el) => getComputedStyle(el).fontFamily);

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
});

test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('a new site opens Site styles with the default theme in the canvas', async () => {
  await win.getByRole('button', { name: /Team website/ }).click();
  await expect(win.getByRole('tab', { name: 'Site styles' })).toHaveAttribute('aria-selected', 'true');
  await expect(win.getByRole('button', { name: 'Violet theme' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(bodyBackground).toBe('rgb(255, 255, 255)');
  await expect.poll(headingFont).toContain('Inter');
  // The bundled font file is really loaded in the canvas (not a system fallback).
  await expect
    .poll(() => canvas().locator('body').evaluate(() => document.fonts.check("700 40px 'Inter'") && [...document.fonts].some((f) => f.family.includes('Inter') && f.status === 'loaded')))
    .toBe(true);
  if (shots) await win.screenshot({ path: join(shots, '6-site-styles.png') });
});

test('a preset restyles the page, and undo brings the old look back', async () => {
  await win.getByRole('button', { name: 'Midnight theme' }).click();
  await expect.poll(bodyBackground).toBe('rgb(14, 16, 32)');
  await expect.poll(headingFont).toContain('Space Grotesk');
  if (shots) await win.screenshot({ path: join(shots, '7-midnight.png') });
  await menu(app, 'Edit', 'Undo');
  await expect.poll(bodyBackground).toBe('rgb(255, 255, 255)');
  await expect(win.getByRole('button', { name: 'Violet theme' })).toHaveAttribute('aria-pressed', 'true');
  await menu(app, 'Edit', 'Redo');
  await expect.poll(bodyBackground).toBe('rgb(14, 16, 32)');
});

test('editing a colour updates sections live and is one undo step', async () => {
  await win.getByRole('button', { name: /^Primary/ }).click();
  const hex = win.getByLabel('Primary hex code');
  await hex.fill('ff0000');
  await expect.poll(heroBackground).toContain('rgb(255, 0, 0)');
  await hex.fill('00aa00');
  await expect.poll(heroBackground).toContain('rgb(0, 170, 0)');
  await win.keyboard.press('Escape');
  await win.waitForTimeout(700); // the burst of edits becomes one undo step
  await menu(app, 'Edit', 'Undo');
  await expect.poll(heroBackground).toContain('rgb(124, 140, 255)'); // Midnight primary, not the red in between
  await menu(app, 'Edit', 'Redo');
  await expect.poll(heroBackground).toContain('rgb(0, 170, 0)');
});

test('choosing a heading font', async () => {
  await win.getByRole('button', { name: 'Heading font' }).click();
  await win.getByPlaceholder('Search fonts').fill('playfair');
  await win.getByRole('option', { name: /Playfair Display/ }).click();
  await expect.poll(headingFont).toContain('Playfair Display');
});

test('the theme is saved in the project file', async () => {
  const file = join(work, 'Themed.site');
  await answerSaveDialog(app, file);
  await menu(app, 'File', 'Save');
  await expect(win.getByRole('status')).toContainText('Saved Themed');
  await menu(app, 'File', 'New Site…');
  await win.getByRole('button', { name: /^Themed/ }).click();
  await expect.poll(bodyBackground).toBe('rgb(14, 16, 32)');
  await expect.poll(headingFont).toContain('Playfair Display');
  await expect(win.getByRole('tab', { name: 'Site styles' })).toBeVisible();
});

test('export embeds the theme and only the font files the page needs', async () => {
  const target = join(work, 'index.html');
  await answerSaveDialog(app, target);
  await menu(app, 'File', 'Export…');
  await expect(win.getByRole('status')).toContainText('Exported index.html');
  const html = readFileSync(target, 'utf8');
  expect(html).toContain('--color-background:#0e1020');
  expect(html).toContain("--font-heading:'Playfair Display'");
  const faces = html.match(/@font-face\{[^}]*\}/g) ?? [];
  const families = faces.map((f) => /font-family:'([^']+)'/.exec(f)![1]);
  expect(new Set(families)).toEqual(new Set(['Playfair Display', 'Inter'])); // heading + body (Midnight body font)
  expect(faces.every((f) => f.includes('src:url(data:font/woff2;base64,'))).toBe(true);
  // English text only: no Greek or Cyrillic files embedded.
  expect(faces.some((f) => f.includes('U+0370'))).toBe(false);
  expect(html).not.toMatch(/url\((?!data:)/);
});
