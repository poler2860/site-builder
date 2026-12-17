import { test, expect, type Page } from '@playwright/test';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { answerFolderDialog, answerMessageBox, closeApp, exportDialog, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('export-dialog');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const dialog = () => exportDialog(win);
const canvas = () => win.frameLocator('.gjs-frame');
const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
const listRow = (name: string) => dialog().locator('.export-list li').filter({ has: win.locator('.export-name').getByText(name, { exact: true }) });
const exportButton = () => dialog().getByRole('button', { name: 'Choose folder and export' });
const radio = (name: RegExp) => dialog().getByRole('radio', { name });
let folders = 0;
const newFolder = () => {
  const dir = join(work, `out-${++folders}`);
  mkdirSync(dir);
  return dir;
};
const openDialog = async () => {
  await menu(app, 'File', 'Export…');
  await expect(dialog()).toBeVisible();
  await expect(dialog().getByText('Measuring…')).toHaveCount(0);
};
const closeDialog = async () => {
  await dialog().getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog()).toBeHidden();
};
const openPage = async (name: string) => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await row(name).click();
  await win.waitForTimeout(400);
};
const addPage = async (name: string) => {
  await win.getByRole('tab', { name: 'Pages' }).click();
  await win.getByRole('button', { name: 'Add page' }).first().click();
  await win.waitForTimeout(400);
  await win.locator('.page-row .tree-name').last().dblclick();
  await win.locator('.page-row input').fill(name);
  await win.locator('.page-row input').press('Enter');
  await expect(row(name)).toBeVisible();
};
/** Same rule as the dialog: 1 KB = 1000 bytes. */
const size = (bytes: number) =>
  bytes < 1000 ? `${bytes} bytes` : bytes < 1_000_000 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
const asked = () => app.evaluate(() => (globalThis as unknown as Record<string, number>).__asked ?? 0);
const toast = () => win.getByRole('status');

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('a one-page site exports index.html without asking which pages', async () => {
  await openDialog();
  await expect(dialog().getByRole('radio')).toHaveCount(0);
  await expect(dialog().getByRole('checkbox')).toHaveCount(0);
  await expect(dialog().locator('.export-list li')).toHaveCount(1);
  await expect(listRow('Home').locator('.export-file')).toHaveText('index.html');
  await expect(dialog().locator('.export-total')).toContainText('1 file,');
  if (shots) await win.screenshot({ path: join(shots, 'export-one.png') });
  const dir = newFolder();
  await answerFolderDialog(app, dir);
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  await expect(toast()).toContainText('Exported index.html');
  expect(readdirSync(dir)).toEqual(['index.html']);
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toMatch(/^<!DOCTYPE html>/);
});

test('the top bar button and the main menu open the dialog, Escape closes it', async () => {
  await win.getByRole('button', { name: 'Export…' }).click();
  await expect(dialog()).toBeVisible();
  await win.keyboard.press('Escape');
  await expect(dialog()).toBeHidden();
  await win.getByRole('button', { name: 'Main menu' }).click();
  await win.getByRole('menuitem', { name: /Export…/ }).click();
  await expect(dialog()).toBeVisible();
  await closeDialog();
});

test('with several pages, all pages are chosen and every size is shown', async () => {
  await addPage('About us');
  await addPage('Επικοινωνία');
  await openPage('Home');
  await openDialog();
  await expect(radio(/^All pages \(3\)/)).toBeChecked();
  await expect(radio(/^This page \(Home\)/)).toBeVisible();
  await expect(dialog().locator('.export-file')).toHaveText(['index.html', 'about-us.html', 'epikoinonia.html']);
  await expect(dialog().getByRole('checkbox')).toHaveCount(3);
  for (const box of await dialog().getByRole('checkbox').all()) await expect(box).toBeChecked();
  await expect(dialog().locator('.export-total')).toContainText(/^3 files, .+ in all$/);
  await expect(dialog().locator('.export-left-out')).toHaveCount(0); // nothing left out
  if (shots) await win.screenshot({ path: join(shots, 'export-all.png') });
  await closeDialog();
});

test('All pages writes one file per page, with the sizes the dialog showed', async () => {
  await openDialog();
  const shown = await dialog().locator('.export-size').allTextContents();
  const total = await dialog().locator('.export-total').textContent();
  const dir = newFolder();
  await answerFolderDialog(app, dir);
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  await expect(toast()).toContainText(`Exported 3 pages to “${basename(dir)}”`);
  const files = ['index.html', 'about-us.html', 'epikoinonia.html'];
  expect(readdirSync(dir).sort()).toEqual([...files].sort());
  const bytes = files.map((f) => statSync(join(dir, f)).size);
  expect(shown).toEqual(bytes.map(size));
  expect(total).toBe(`3 files, ${size(bytes.reduce((a, b) => a + b, 0))} in all`);
  for (const [f, title] of [['index.html', 'Home'], ['about-us.html', 'About us'], ['epikoinonia.html', 'Επικοινωνία']]) {
    const html = readFileSync(join(dir, f), 'utf8');
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain(`<title>${title}</title>`);
    expect(html).not.toContain('data-gjs');
  }
});

test('the files are the same as exporting each page by itself', async () => {
  const all = newFolder();
  await answerFolderDialog(app, all);
  await openDialog();
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  for (const [page, file] of [['Home', 'index.html'], ['About us', 'about-us.html']]) {
    await openPage(page);
    const one = newFolder();
    await answerFolderDialog(app, one);
    await openDialog();
    await radio(/^This page/).check();
    await exportButton().click();
    await expect(dialog()).toBeHidden();
    await expect(toast()).toContainText(`Exported ${file}`);
    expect(readdirSync(one)).toEqual([file]);
    expect(readFileSync(join(one, file), 'utf8')).toBe(readFileSync(join(all, file), 'utf8'));
  }
});

test('This page names the page on screen and exports only it', async () => {
  await openPage('Επικοινωνία');
  await openDialog();
  await radio(/^This page \(Επικοινωνία\)/).check();
  await expect(dialog().locator('.export-total')).toContainText(/^1 file, /);
  await expect(listRow('Επικοινωνία')).not.toHaveClass(/off/);
  await expect(listRow('Home')).toHaveClass(/off/);
  await expect(dialog().locator('.export-left-out')).toContainText('Links to pages you leave out');
  const dir = newFolder();
  await answerFolderDialog(app, dir);
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  expect(readdirSync(dir)).toEqual(['epikoinonia.html']);
});

test('ticking boxes switches to Choose pages; none chosen cannot export', async () => {
  await openPage('Home');
  await openDialog();
  await listRow('About us').getByRole('checkbox').uncheck();
  await expect(radio(/^Choose pages/)).toBeChecked();
  await expect(dialog().locator('.export-total')).toContainText(/^2 files, /);
  await listRow('Home').getByRole('checkbox').uncheck();
  await listRow('Επικοινωνία').getByRole('checkbox').uncheck();
  await expect(dialog().locator('.export-total')).toHaveText('Choose at least one page.');
  await expect(exportButton()).toBeDisabled();
  await listRow('About us').getByRole('checkbox').check();
  await expect(exportButton()).toBeEnabled();
  // Choosing "All pages" and back keeps what was ticked.
  await radio(/^All pages/).check();
  await expect(dialog().locator('.export-total')).toContainText(/^3 files/);
  await radio(/^Choose pages/).check();
  await expect(dialog().locator('.export-total')).toContainText(/^1 file, /);
  const dir = newFolder();
  await answerFolderDialog(app, dir);
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  await expect(toast()).toContainText('Exported about-us.html');
  expect(readdirSync(dir)).toEqual(['about-us.html']);
});

test('ticking a box after "This page" starts from that page', async () => {
  await openDialog();
  await radio(/^This page \(Home\)/).check();
  await listRow('Επικοινωνία').getByRole('checkbox').check();
  await expect(radio(/^Choose pages/)).toBeChecked();
  await expect(listRow('Home').getByRole('checkbox')).toBeChecked();
  await expect(listRow('About us').getByRole('checkbox')).not.toBeChecked();
  await expect(listRow('Επικοινωνία').getByRole('checkbox')).toBeChecked();
  await closeDialog();
});

test('files already in the folder are replaced only after asking', async () => {
  const dir = newFolder();
  writeFileSync(join(dir, 'index.html'), 'old home');
  writeFileSync(join(dir, 'about-us.html'), 'old about');
  writeFileSync(join(dir, 'notes.txt'), 'mine');
  await answerFolderDialog(app, dir);
  // Cancel: nothing changes and the dialog stays open.
  await answerMessageBox(app, 1);
  await openDialog();
  await exportButton().click();
  await expect.poll(asked).toBe(1);
  await expect(dialog()).toBeVisible();
  await expect(exportButton()).toBeEnabled();
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toBe('old home');
  expect(existsSync(join(dir, 'epikoinonia.html'))).toBe(false);
  // Replace.
  await answerMessageBox(app, 0);
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  expect(await asked()).toBe(1);
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toMatch(/^<!DOCTYPE html>/);
  expect(readFileSync(join(dir, 'about-us.html'), 'utf8')).toMatch(/^<!DOCTYPE html>/);
  expect(readFileSync(join(dir, 'notes.txt'), 'utf8')).toBe('mine'); // other files are left alone
});

test('the question names the files that would be replaced', async () => {
  const dir = newFolder();
  writeFileSync(join(dir, 'index.html'), 'old');
  writeFileSync(join(dir, 'epikoinonia.html'), 'old');
  await answerFolderDialog(app, dir);
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const opts = args.find((a) => a && typeof a === 'object' && 'message' in (a as object)) as Electron.MessageBoxOptions;
      (globalThis as Record<string, unknown>).__question = { message: opts.message, detail: opts.detail, buttons: opts.buttons, cancelId: opts.cancelId };
      return { response: 1, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
  });
  await openDialog();
  await exportButton().click();
  await expect.poll(() => app.evaluate(() => (globalThis as Record<string, unknown>).__question)).toEqual({
    message: 'Replace 2 files?',
    detail: `index.html and epikoinonia.html are already in “${basename(dir)}”. The old files will be lost.`,
    buttons: ['Replace', 'Cancel'],
    cancelId: 1,
  });
  await closeDialog();
});

test('no question when the folder has none of the files', async () => {
  const dir = newFolder();
  writeFileSync(join(dir, 'other.html'), 'keep');
  await answerFolderDialog(app, dir);
  await answerMessageBox(app, 1);
  await openDialog();
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  expect(await asked()).toBe(0);
  expect(readdirSync(dir).sort()).toEqual(['about-us.html', 'epikoinonia.html', 'index.html', 'other.html']);
  expect(readFileSync(join(dir, 'other.html'), 'utf8')).toBe('keep');
});

test('cancelling the folder choice keeps the dialog open and writes nothing', async () => {
  await app.evaluate(({ dialog }) => {
    dialog.showOpenDialog = (async () => ({ canceled: true, filePaths: [] })) as typeof dialog.showOpenDialog;
  });
  const before = readdirSync(work).length;
  await openDialog();
  await exportButton().click();
  await expect(exportButton()).toBeEnabled();
  await expect(dialog()).toBeVisible();
  expect(readdirSync(work).length).toBe(before);
  await closeDialog();
});

test('a folder that cannot be written to gives a clear message', async () => {
  test.skip(process.getuid?.() === 0, 'root can write anywhere');
  const dir = newFolder();
  chmodSync(dir, 0o555);
  try {
    await answerFolderDialog(app, dir);
    await openDialog();
    await exportButton().click();
    await expect(dialog().getByRole('alert')).toHaveText(`Could not write to “${basename(dir)}”. Check that the folder can be written to.`);
    await expect(dialog()).toBeVisible();
    if (shots) await win.screenshot({ path: join(shots, 'export-error.png') });
    // Trying again into a folder that works clears the message.
    await answerFolderDialog(app, newFolder());
    await exportButton().click();
    await expect(dialog()).toBeHidden();
  } finally {
    chmodSync(dir, 0o755);
  }
});

test('words still being typed are in the export', async () => {
  await openPage('Home');
  const heading = canvas().locator('h1').first();
  await heading.dblclick();
  await win.keyboard.press('ControlOrMeta+a');
  await win.keyboard.type('Typed just before export');
  const dir = newFolder();
  await answerFolderDialog(app, dir);
  await menu(app, 'File', 'Export…'); // Ctrl+E
  await expect(dialog()).toBeVisible();
  await radio(/^This page/).check();
  await expect(dialog().getByText('Measuring…')).toHaveCount(0);
  await exportButton().click();
  await expect(dialog()).toBeHidden();
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('Typed just before export');
});

test('only plain page names can be written', async () => {
  const dir = newFolder();
  await answerFolderDialog(app, dir);
  for (const name of ['../escape.html', 'sub/page.html', '.hidden.html', 'page.js', 'C:\\x.html', '']) {
    const res = await win.evaluate((name) => window.platform!.exportFiles([{ name, content: 'x' }]), name);
    expect(res, name).toEqual({ ok: false, error: 'These pages could not be exported.' });
  }
  expect(await win.evaluate(() => window.platform!.exportFiles([]))).toEqual({ ok: false, error: 'These pages could not be exported.' });
  expect(readdirSync(dir)).toEqual([]);
  expect(existsSync(join(work, 'escape.html'))).toBe(false);
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
