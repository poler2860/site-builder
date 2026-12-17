import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const root = join(__dirname, '..');
export const tempDir = (prefix: string) => mkdtempSync(join(tmpdir(), `sb-${prefix}-`));

export interface Launched {
  app: ElectronApplication;
  win: Page;
}

/** Start the app with its own data folder (recent files, recovery, single-instance lock). */
export async function launch(userData: string, files: string[] = [], extraEnv: Record<string, string> = {}): Promise<Launched> {
  // APP_EXECUTABLE=release/linux-unpacked/site-builder tests the packaged app instead of the build.
  const exe = process.env.APP_EXECUTABLE;
  const env = { ...process.env, SITE_BUILDER_USER_DATA: userData, SITE_BUILDER_AUTOSAVE_SECONDS: '1', ...extraEnv } as Record<string, string>;
  const app = exe
    ? await electron.launch({ executablePath: exe, args: files, env })
    : await electron.launch({ args: ['.', ...files], cwd: root, env });
  const win = await app.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  return { app, win };
}

/** Click a native menu item, e.g. menu(app, 'File', 'Save'). */
export async function menu(app: ElectronApplication, top: string, item: string) {
  await app.evaluate(({ Menu, BrowserWindow }, [top, item]) => {
    const sub = Menu.getApplicationMenu()!.items.find((i) => i.label === top)!.submenu!;
    const entry = sub.items.find((i) => i.label === item);
    if (!entry) throw new Error(`No menu item ${top} > ${item}`);
    entry.click(undefined, BrowserWindow.getAllWindows()[0], undefined as never);
  }, [top, item] as const);
}

export const windowTitle = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle() ?? '');

/** Answer the next native message boxes with this button index (0 Save, 1 Don't Save, 2 Cancel). */
export async function answerMessageBox(app: ElectronApplication, response: number) {
  await app.evaluate(({ dialog }, response) => {
    (globalThis as Record<string, unknown>).__asked = 0;
    dialog.showMessageBox = (async () => {
      (globalThis as unknown as Record<string, number>).__asked++;
      return { response, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
  }, response);
}

export async function answerSaveDialog(app: ElectronApplication, filePath: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog;
  }, filePath);
}

/** Answer the next "Choose a folder" dialogs with this folder. */
export async function answerFolderDialog(app: ElectronApplication, folder: string) {
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as typeof dialog.showOpenDialog;
  }, folder);
}

export const exportDialog = (win: Page) => win.getByRole('dialog', { name: 'Export' });

/** Export the page on screen through the export dialog; the file is copied to `path`. Returns its HTML. */
export async function exportPage(app: ElectronApplication, win: Page, path: string) {
  const folder = tempDir('export');
  await answerFolderDialog(app, folder);
  await menu(app, 'File', 'Export…');
  const dialog = exportDialog(win);
  await expect(dialog).toBeVisible();
  const thisPage = dialog.getByRole('radio', { name: /^This page/ });
  if (await thisPage.count()) await thisPage.check();
  await dialog.getByRole('button', { name: 'Choose folder and export' }).click();
  await expect(dialog).toBeHidden();
  const [file] = readdirSync(folder);
  await expect(win.locator('.toast', { hasText: `Exported ${file}` })).toBeVisible();
  copyFileSync(join(folder, file), path);
  return file;
}

/** Make an edit: add a Heading element from the Insert panel. */
export async function addHeading(win: Page) {
  await win.getByRole('button', { name: 'Elements', exact: true }).click();
  await win.locator('.block-tile', { hasText: /^Heading$/ }).click();
}

export const headingCount = (win: Page) => win.frameLocator('.gjs-frame').locator('h2', { hasText: /^Heading$/ }).count();

/** Close the app without the "Save changes?" question blocking it. */
export async function closeApp(app: ElectronApplication) {
  await answerMessageBox(app, 1).catch(() => {});
  await app.close();
}

export async function openTemplate(win: Page, name = /Team website/) {
  await win.getByRole('button', { name }).click();
  await expect(win.frameLocator('.gjs-frame >> nth=0').locator('body')).toBeVisible();
}
