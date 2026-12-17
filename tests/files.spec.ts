import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { decodeSiteFile, encodeSiteFile } from '../src/main/siteFile';
import {
  addHeading, answerMessageBox, answerSaveDialog, closeApp, headingCount, launch, menu, openTemplate, root, tempDir, windowTitle,
} from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('files');
const sitePath = join(work, 'Club site.site');
const shots = process.env.SHOTS_DIR;

test('.site format keeps images as binary files', () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const data = { pages: [{ component: `<img src="data:image/png;base64,${png}"><img src="data:image/png;base64,${png}">` }] };
  const bytes = encodeSiteFile({ name: 'x', data, savedAt: 1 }, 'test');
  const files = unzipSync(bytes);
  const assets = Object.keys(files).filter((f) => f.startsWith('assets/'));
  expect(assets).toHaveLength(1); // same image stored once
  expect(strFromU8(files['project.json'])).not.toContain('base64');
  expect(decodeSiteFile(bytes).data).toEqual(data);
  expect(() => decodeSiteFile(new TextEncoder().encode('not a zip'))).toThrow(/not a Site Builder project/);
});

test('save, then reopen from the recent list', async () => {
  const { app, win } = await launch(join(work, 'data-a'));
  await openTemplate(win);
  await addHeading(win);
  await expect.poll(() => windowTitle(app)).toMatch(/^• Untitled site/);

  await answerSaveDialog(app, join(work, 'Club site')); // no extension typed: added automatically
  await menu(app, 'File', 'Save');
  await expect(win.getByRole('status')).toContainText('Saved Club site');
  await expect.poll(() => windowTitle(app)).toBe('Club site — Site Builder');

  const files = unzipSync(new Uint8Array(readFileSync(sitePath)));
  expect(Object.keys(files)).toEqual(expect.arrayContaining(['project.json', 'thumb.png']));
  expect(JSON.parse(strFromU8(files['project.json']))).toMatchObject({ format: 'site-builder-project', version: 2, name: 'Club site' });

  // Back to the start screen (nothing unsaved, so no question), then reopen.
  await menu(app, 'File', 'New Site…');
  const card = win.getByRole('button', { name: /^Club site/ });
  await expect(card).toBeVisible();
  await expect(card.locator('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  if (shots) await win.screenshot({ path: join(shots, '4-start-recent.png') });
  await card.click();
  await expect.poll(() => headingCount(win)).toBe(1);
  await expect.poll(() => windowTitle(app)).toBe('Club site — Site Builder');
  // Page settings survive the round trip.
  await expect(win.getByRole('button', { name: 'Switch page' })).toContainText('Home');
  await closeApp(app);
});

test('closing with unsaved changes asks first', async () => {
  const { app, win } = await launch(join(work, 'data-b'));
  await openTemplate(win);
  await addHeading(win);
  await expect.poll(() => windowTitle(app)).toMatch(/^•/);

  await answerMessageBox(app, 2); // Cancel
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as Record<string, number>).__asked)).toBe(1);
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);

  await answerMessageBox(app, 1); // Don't Save
  const exited = new Promise((r) => app.process().once('exit', r));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await exited;
  // A clean close leaves no recovery copy.
  expect(existsSync(join(work, 'data-b', 'recovery', 'autosave.site'))).toBe(false);
});

test('choosing Save when closing saves, then closes', async () => {
  const { app, win } = await launch(join(work, 'data-e'));
  await openTemplate(win);
  await addHeading(win);
  await expect.poll(() => windowTitle(app)).toMatch(/^•/);
  const target = join(work, 'Saved on close.site');
  await answerSaveDialog(app, target);
  await answerMessageBox(app, 0); // Save
  const exited = new Promise((r) => app.process().once('exit', r));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await exited;
  expect(existsSync(target)).toBe(true);
});

test('unsaved work is offered back after a crash', async () => {
  const data = join(work, 'data-c');
  const first = await launch(data);
  await openTemplate(first.win);
  await addHeading(first.win);
  await expect.poll(() => existsSync(join(data, 'recovery', 'autosave.site')), { timeout: 10_000 }).toBe(true);
  // Kill the app itself: for an AppImage, process() is only its launcher.
  const pid = await first.app.evaluate(() => process.pid);
  const gone = new Promise((r) => first.app.process().once('exit', r));
  process.kill(pid, 'SIGKILL');
  await gone;

  const { app, win } = await launch(data);
  await expect(win.getByRole('alert')).toContainText('Unsaved work was found');
  if (shots) await win.screenshot({ path: join(shots, '5-recovery.png') });
  await win.getByRole('button', { name: 'Restore' }).click();
  await expect.poll(() => headingCount(win)).toBe(1);
  await expect.poll(() => windowTitle(app)).toMatch(/^• Untitled site/);
  await closeApp(app);
});

test('opens a .site file given at launch and from a second launch', async () => {
  const other = join(work, 'Other site.site');
  copyFileSync(sitePath, other);
  const data = join(work, 'data-d');
  const { app, win } = await launch(data, [sitePath]);
  await expect.poll(() => windowTitle(app)).toBe('Club site — Site Builder');
  await expect.poll(() => headingCount(win)).toBe(1);

  // A second launch hands the file to the running app and exits.
  const exe = process.env.APP_EXECUTABLE ?? (require('electron') as unknown as string);
  const args = process.env.APP_EXECUTABLE ? [other] : ['.', other];
  const second = spawn(exe, args, { cwd: root, env: { ...process.env, SITE_BUILDER_USER_DATA: data }, stdio: 'ignore' });
  const code = await new Promise((r) => second.once('exit', r));
  expect(code).toBe(0);
  await expect.poll(() => windowTitle(app)).toBe('Other site — Site Builder');
  await closeApp(app);
});
