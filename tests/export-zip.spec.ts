import { test, expect, type Page } from '@playwright/test';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { zipFileName, zipPages } from '../src/main/exportZip';
import { answerFolderDialog, closeApp, exportDialog, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('rules', () => {
  test('the zip is named after the site', () => {
    expect(zipFileName('SenseLab')).toBe('SenseLab.zip');
    expect(zipFileName('Εργαστήριο Αισθήσεων')).toBe('Εργαστήριο Αισθήσεων.zip');
    expect(zipFileName('Club site.zip')).toBe('Club site.zip');
    expect(zipFileName('a/b\\c:d*e?"f"<g>|h')).toBe('a-b-c-d-e-f-g-h.zip');
    expect(zipFileName('..hidden')).toBe('hidden.zip');
    expect(zipFileName('  ')).toBe('Website.zip');
    expect(zipFileName(undefined)).toBe('Website.zip');
    expect(zipFileName('tab\there')).toBe('tab-here.zip');
  });

  test('pages sit at the top of the zip, unchanged', () => {
    const files = [
      { name: 'index.html', content: '<!DOCTYPE html><title>Αρχική</title>' },
      { name: 'about-us.html', content: 'x'.repeat(50_000) },
    ];
    const zip = zipPages(files);
    expect(zip.length).toBeLessThan(1_000); // repeated text packs small
    const back = unzipSync(zip);
    expect(Object.keys(back)).toEqual(['index.html', 'about-us.html']);
    for (const f of files) expect(strFromU8(back[f.name])).toBe(f.content);
  });
});

test.describe('app', () => {
  const work = tempDir('export-zip');
  const shots = process.env.SHOTS_DIR;
  let app: Launched['app'];
  let win: Page;
  const errors: string[] = [];
  const dialog = () => exportDialog(win);
  const zipButton = () => dialog().getByRole('button', { name: 'Save as ZIP…' });
  const radio = (name: RegExp) => dialog().getByRole('radio', { name });
  const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
  const listRow = (name: string) => dialog().locator('.export-list li').filter({ has: win.locator('.export-name').getByText(name, { exact: true }) });
  let dirs = 0;
  const newDir = () => {
    const dir = join(work, `out-${++dirs}`);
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
  /** Answer the next save dialogs with this path, and remember what they were asked with. */
  const answerSave = (filePath: string | null) =>
    app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = (async (...args: unknown[]) => {
        const opts = args.find((a) => a && typeof a === 'object' && 'filters' in (a as object));
        (globalThis as Record<string, unknown>).__saveOpts = opts;
        return filePath ? { canceled: false, filePath } : { canceled: true, filePath: '' };
      }) as typeof dialog.showSaveDialog;
    }, filePath);
  const saveOpts = () => app.evaluate(() => (globalThis as Record<string, unknown>).__saveOpts as Electron.SaveDialogOptions);
  const unzip = (path: string) => Object.fromEntries(Object.entries(unzipSync(readFileSync(path))).map(([k, v]) => [k, strFromU8(v)]));
  const addPage = async (name: string) => {
    await win.getByRole('tab', { name: 'Pages' }).click();
    await win.getByRole('button', { name: 'Add page' }).first().click();
    await win.waitForTimeout(400);
    await win.locator('.page-row .tree-name').last().dblclick();
    await win.locator('.page-row input').fill(name);
    await win.locator('.page-row input').press('Enter');
    await expect(row(name)).toBeVisible();
  };

  test.beforeAll(async () => {
    ({ app, win } = await launch(join(work, 'data')));
    win.on('pageerror', (e) => errors.push(e.message));
    await openTemplate(win);
    await win.waitForTimeout(500);
    await addPage('About us');
    await addPage('Επικοινωνία');
    await win.getByRole('tab', { name: 'Pages' }).click();
    await row('Home').click();
    await win.waitForTimeout(400);
  });
  test.afterAll(async () => {
    if (app) await closeApp(app);
  });

  test('Save as ZIP puts every chosen page in one file', async () => {
    const dir = newDir();
    const path = join(dir, 'site.zip');
    await answerSave(path);
    await openDialog();
    await expect(zipButton()).toBeEnabled();
    if (shots) await win.waitForTimeout(300);
    if (shots) await win.screenshot({ path: join(shots, 'export-zip.png') });
    await zipButton().click();
    await expect(dialog()).toBeHidden();
    await expect(win.getByRole('status')).toContainText('Exported 3 pages in “site.zip”');
    expect(readdirSync(dir)).toEqual(['site.zip']); // nothing left over
    const pages = unzip(path);
    expect(Object.keys(pages)).toEqual(['index.html', 'about-us.html', 'epikoinonia.html']);
    for (const html of Object.values(pages)) expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(pages['epikoinonia.html']).toContain('<title>Επικοινωνία</title>');
  });

  test('the save dialog suggests the site name and asks before replacing', async () => {
    const opts = await saveOpts();
    expect(opts.defaultPath).toMatch(/[\\/]Untitled site\.zip$/);
    expect(opts.filters).toEqual([{ name: 'ZIP file', extensions: ['zip'] }]);
    expect(opts.properties).toEqual(expect.arrayContaining(['showOverwriteConfirmation', 'createDirectory']));
  });

  test('the next ZIP is suggested in the folder used last', async () => {
    await answerSave(null);
    await openDialog();
    await zipButton().click();
    await expect(zipButton()).toBeEnabled();
    expect((await saveOpts()).defaultPath).toBe(join(work, 'out-1', 'Untitled site.zip'));
    await closeDialog();
  });

  test('the files in the zip are the same as a folder export', async () => {
    const folder = newDir();
    await answerFolderDialog(app, folder);
    await openDialog();
    await dialog().getByRole('button', { name: 'Choose folder and export' }).click();
    await expect(dialog()).toBeHidden();
    const zipped = unzip(join(work, 'out-1', 'site.zip'));
    for (const f of readdirSync(folder)) expect(zipped[f], f).toBe(readFileSync(join(folder, f), 'utf8'));
  });

  test('only the chosen pages go in', async () => {
    const dir = newDir();
    await answerSave(join(dir, 'one.zip'));
    await openDialog();
    await radio(/^This page/).check();
    await zipButton().click();
    await expect(dialog()).toBeHidden();
    await expect(win.getByRole('status')).toContainText('Exported index.html in “one.zip”');
    expect(Object.keys(unzip(join(dir, 'one.zip')))).toEqual(['index.html']);

    await answerSave(join(dir, 'two.zip'));
    await openDialog();
    await listRow('About us').getByRole('checkbox').uncheck();
    await zipButton().click();
    await expect(dialog()).toBeHidden();
    expect(Object.keys(unzip(join(dir, 'two.zip')))).toEqual(['index.html', 'epikoinonia.html']);
  });

  test('a name typed without .zip gets it', async () => {
    const dir = newDir();
    await answerSave(join(dir, 'My site'));
    await openDialog();
    await zipButton().click();
    await expect(dialog()).toBeHidden();
    expect(readdirSync(dir)).toEqual(['My site.zip']);
  });

  test('cancelling keeps the dialog open and writes nothing', async () => {
    const dir = newDir();
    await answerSave(null);
    await openDialog();
    await zipButton().click();
    await expect(zipButton()).toBeEnabled();
    await expect(dialog()).toBeVisible();
    expect(readdirSync(dir)).toEqual([]);
    await closeDialog();
  });

  test('an old zip is replaced in one go', async () => {
    const dir = newDir();
    const path = join(dir, 'site.zip');
    writeFileSync(path, 'old');
    await answerSave(path); // the system dialog already asked
    await openDialog();
    await zipButton().click();
    await expect(dialog()).toBeHidden();
    expect(Object.keys(unzip(path))).toHaveLength(3);
    expect(readdirSync(dir)).toEqual(['site.zip']);
  });

  test('a folder that cannot be written to leaves the old zip and no leftovers', async () => {
    test.skip(process.getuid?.() === 0, 'root can write anywhere');
    const dir = newDir();
    const path = join(dir, 'site.zip');
    writeFileSync(path, 'old');
    chmodSync(dir, 0o555);
    try {
      await answerSave(path);
      await openDialog();
      await zipButton().click();
      await expect(dialog().getByRole('alert')).toHaveText('Could not save “site.zip”. Check that the folder can be written to.');
      expect(readFileSync(path, 'utf8')).toBe('old');
      expect(readdirSync(dir)).toEqual(['site.zip']);
      // Choosing another place clears the message.
      const ok = newDir();
      await answerSave(join(ok, 'site.zip'));
      await zipButton().click();
      await expect(dialog()).toBeHidden();
      expect(existsSync(join(ok, 'site.zip'))).toBe(true);
    } finally {
      chmodSync(dir, 0o755);
    }
  });

  test('no pages chosen: ZIP is off too', async () => {
    await openDialog();
    for (const name of ['Home', 'About us', 'Επικοινωνία']) await listRow(name).getByRole('checkbox').uncheck();
    await expect(zipButton()).toBeDisabled();
    await closeDialog();
  });

  test('the zip is named after the saved site', async () => {
    const dir = newDir();
    await answerSave(join(dir, 'Club site.site'));
    await menu(app, 'File', 'Save As…');
    await expect(win.getByRole('banner')).toContainText('Club site');
    await answerSave(join(dir, 'whatever.zip'));
    await openDialog();
    await zipButton().click();
    await expect(dialog()).toBeHidden();
    expect(basename((await saveOpts()).defaultPath!)).toBe('Club site.zip');
  });

  test('only plain, different page names can be zipped', async () => {
    const dir = newDir();
    await answerSave(join(dir, 'bad.zip'));
    const bad = [
      [{ name: '../x.html', content: '' }],
      [{ name: 'a/b.html', content: '' }],
      [{ name: 'x.exe', content: '' }],
      [{ name: 'a.html', content: '1' }, { name: 'A.html', content: '2' }],
      [],
    ];
    for (const files of bad) {
      expect(await win.evaluate((f) => window.platform!.exportZip(f, 'x'), files), JSON.stringify(files)).toEqual({
        ok: false, error: 'These pages could not be exported.',
      });
    }
    expect(readdirSync(dir)).toEqual([]);
  });

  test('no errors on the page', () => {
    expect(errors).toEqual([]);
  });
});
