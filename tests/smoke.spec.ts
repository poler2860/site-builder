import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerFolderDialog, closeApp, launch, tempDir } from './helpers';

// Runs the built app (npm run build first).
let app: ElectronApplication;
let win: Page;
const shots = process.env.SHOTS_DIR;

test.beforeAll(async () => {
  ({ app, win } = await launch(tempDir('smoke')));
});

test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('window is locked down', async () => {
  const prefs = await app.evaluate(({ BrowserWindow }) => {
    // Electron has it, but its types leave it out.
    const contents = BrowserWindow.getAllWindows()[0].webContents as unknown as { getLastWebPreferences(): Electron.WebPreferences };
    const p = contents.getLastWebPreferences();
    return { contextIsolation: p.contextIsolation, sandbox: p.sandbox, nodeIntegration: p.nodeIntegration };
  });
  expect(prefs).toEqual({ contextIsolation: true, sandbox: true, nodeIntegration: false });
  expect(await win.evaluate(() => typeof (window as unknown as { require?: unknown }).require)).toBe('undefined');
  expect(await win.evaluate(() => typeof window.platform?.getAppInfo)).toBe('function');
});

test('native menu has the main commands', async () => {
  const labels = await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()!.items.map((i) => [i.label, i.submenu?.items.map((s) => s.label).filter(Boolean)])
  );
  const file = labels.find(([l]) => l === 'File')![1] as string[];
  expect(file).toEqual(expect.arrayContaining(['New Site…', 'Open…', 'Open Recent', 'Save', 'Save As…', 'Export…']));
});

test('start screen opens a template in the editor', async () => {
  await expect(win.getByText('Start a new site')).toBeVisible();
  if (shots) await win.screenshot({ path: join(shots, '1-start.png') });
  await win.getByRole('button', { name: /Team website/ }).click();
  const frame = win.frameLocator('.gjs-frame');
  await expect(frame.getByText('A big, clear headline')).toBeVisible();
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()))
    .toMatch(/Untitled site/);
  if (shots) await win.screenshot({ path: join(shots, '2-editor.png') });
});

test('devices and preview', async () => {
  await win.getByRole('button', { name: 'Mobile' }).click();
  await expect(win.locator('.gjs-frame-wrapper')).toHaveCSS('width', /375px|3\d\dpx/);
  if (shots) await win.screenshot({ path: join(shots, '3-mobile.png') });
  await win.getByRole('button', { name: 'Desktop' }).click();
  await win.getByRole('button', { name: 'Preview' }).click();
  await expect(win.getByRole('button', { name: /Exit preview/ })).toBeVisible();
  await win.keyboard.press('Escape');
  await expect(win.getByRole('button', { name: /Exit preview/ })).toBeHidden();
});

test('export writes one self-contained HTML file', async () => {
  const dir = tempDir('export');
  const target = join(dir, 'index.html');
  await answerFolderDialog(app, dir);
  await win.getByRole('button', { name: 'Export…' }).click();
  await win.getByRole('dialog', { name: 'Export' }).getByRole('button', { name: 'Choose folder and export' }).click();
  await expect(win.getByRole('status')).toContainText('Exported index.html');
  const html = readFileSync(target, 'utf8');
  expect(html).toMatch(/^<!DOCTYPE html>/);
  expect(html).toContain('<style>');
  expect(html).toContain('A big, clear headline');
  expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href="http/);
  expect(html).not.toContain('data-gjs');
});
