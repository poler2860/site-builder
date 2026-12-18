import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerFolderDialog, closeApp, exportDialog, exportPage, launch, menu, openTemplate, tempDir, type Launched } from './helpers';

test.describe.configure({ mode: 'serial' });

const work = tempDir('export-checks');
const shots = process.env.SHOTS_DIR;
let app: Launched['app'];
let win: Page;
const errors: string[] = [];
const dialog = () => exportDialog(win);
const canvas = () => win.frameLocator('.gjs-frame');
const tab = (name: string) => win.getByRole('tab', { name, exact: true }).click();
const tile = (name: string) => win.locator('.block-tile', { has: win.locator('.block-label', { hasText: new RegExp(`^${name}$`) }) });
const row = (name: string) => win.locator('.page-row').filter({ has: win.locator('.tree-name').getByText(name, { exact: true }) });
const checks = () => dialog().getByRole('region', { name: 'Things to check' });
const items = () => checks().locator('li');
const item = (text: string | RegExp) => items().filter({ hasText: text });
const ok = () => dialog().locator('.export-ok');
const radio = (name: RegExp) => dialog().getByRole('radio', { name });
const undo = () => win.getByRole('button', { name: 'Undo', exact: true });

const openDialog = async () => {
  await menu(app, 'File', 'Export…');
  await expect(dialog()).toBeVisible();
  await expect(dialog().getByText('Measuring…')).toHaveCount(0);
};
const closeDialog = async () => {
  await dialog().getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog()).toBeHidden();
};
/** The things to check, as the dialog lists them. */
const found = async () => {
  await openDialog();
  const list = (await ok().count()) ? [] : await checks().locator('.export-problem').allTextContents();
  await closeDialog();
  return list;
};
const insert = async (name: string) => {
  await tab('Insert');
  for (const kind of ['Sections', 'Elements']) {
    if (await tile(name).count()) break;
    await win.getByRole('group', { name: 'What to add' }).getByRole('button', { name: kind, exact: true }).click();
  }
  await tile(name).click();
  await win.waitForTimeout(100);
  await tab('Design');
};
const field = async (label: string, value: string) => {
  const input = win.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.blur();
};
const openPage = async (name: string) => {
  await tab('Pages');
  await row(name).click();
  await win.waitForTimeout(400);
};
const addPage = async (name: string) => {
  await tab('Pages');
  await win.getByRole('button', { name: 'Add page' }).first().click();
  await win.waitForTimeout(400);
  await win.locator('.page-row .tree-name').last().dblclick();
  await win.locator('.page-row input').fill(name);
  await win.locator('.page-row input').press('Enter');
  await expect(row(name)).toBeVisible();
};
const picture = () => canvas().locator('img').first();

test.beforeAll(async () => {
  ({ app, win } = await launch(join(work, 'data')));
  win.on('pageerror', (e) => errors.push(e.message));
  await openTemplate(win);
  await win.waitForTimeout(500);
});
test.afterAll(async () => {
  if (app) await closeApp(app);
});

test('a new site only has its sample picture to check', async () => {
  await openDialog();
  await expect(checks().getByRole('heading')).toHaveText('1 thing to check');
  await expect(checks()).toContainText('Visitors would notice these. You can still export.');
  await expect(items()).toHaveCount(1);
  await expect(item('A sample picture is still there').locator('.export-where')).toHaveText('On “Home”. Select it and use “Replace picture” in the Design tab.');
  // Warnings only: both ways to export still work.
  await expect(dialog().getByRole('button', { name: 'Choose folder and export' })).toBeEnabled();
  await expect(dialog().getByRole('button', { name: 'Save as ZIP…' })).toBeEnabled();
  if (shots) await win.waitForTimeout(300);
  if (shots) await win.screenshot({ path: join(shots, 'checks-one.png') });
  await closeDialog();
});

test('Show closes the dialog and selects the picture', async () => {
  await openDialog();
  await item('A sample picture').getByRole('button', { name: 'Show: A sample picture is still there' }).click();
  await expect(dialog()).toBeHidden();
  await expect(picture()).toHaveClass(/gjs-selected/);
  await expect(win.getByRole('button', { name: 'Replace picture…' })).toBeVisible();
  await expect(win.getByText('A sample picture is still there.')).toBeVisible(); // in the Design tab too
});

test('a picture of your own still needs a real description', async () => {
  await win.getByLabel('Picture file').setInputFiles(join(__dirname, '../build/icon.png'));
  await expect(picture()).toHaveAttribute('src', /^data:image\/webp;base64,/);
  expect(await found()).toEqual(['A picture still has the sample description “Describe the image”']);
  await picture().click();
  await tab('Design');
  await field('Description', '  The team   at work ');
  await expect(picture()).toHaveAttribute('alt', 'The team at work');
  expect(await found()).toEqual([]);
  await openDialog();
  await expect(ok()).toHaveText('No problems found: links, forms and pictures are ready.');
  if (shots) await win.screenshot({ path: join(shots, 'checks-none.png') });
  await closeDialog();
});

test('replacing the picture is one undo step', async () => {
  const before = await picture().getAttribute('src');
  await picture().click();
  await tab('Design');
  await win.getByLabel('Picture file').setInputFiles({ name: 'red.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="red"/></svg>') });
  await expect(picture()).not.toHaveAttribute('src', before!);
  await win.waitForTimeout(600);
  await undo().click();
  await expect(picture()).toHaveAttribute('src', before!);
});

test('a picture without description, then marked as decoration', async () => {
  await picture().click();
  await tab('Design');
  await field('Description', '');
  await expect(win.getByText('A picture has no description.')).toBeVisible();
  expect(await found()).toEqual(['A picture has no description']);
  await picture().click();
  await tab('Design');
  await win.getByRole('switch', { name: 'Decoration only' }).click();
  await expect(win.getByLabel('Description', { exact: true })).toHaveCount(0);
  await expect(picture()).toHaveAttribute('role', 'presentation');
  expect(await found()).toEqual([]);
  const html = readFileSync(join(work, (await exportPage(app, win, join(work, 'deco.html')), 'deco.html')), 'utf8');
  expect(html).toMatch(/<img [^>]*role="presentation"/);
  // Turning it off asks for a description again.
  await picture().click();
  await tab('Design');
  await win.getByRole('switch', { name: 'Decoration only' }).click();
  await expect(picture()).not.toHaveAttribute('role', 'presentation');
  await expect(win.getByLabel('Description', { exact: true })).toBeVisible();
  await field('Description', 'The team at work');
  expect(await found()).toEqual([]);
});

test('a form without “Send to”', async () => {
  await insert('Form');
  expect(await found()).toEqual(['A form does not send anywhere']);
  await openDialog();
  await expect(item('A form').locator('.export-where')).toHaveText('On “Home”. Select it and fill in “Send to” in the Design tab.');
  await item('A form').getByRole('button', { name: /^Show/ }).click();
  await expect(canvas().locator('form.sb-form')).toHaveClass(/gjs-selected/);
  await field('Send to', 'me@example.com');
  expect(await found()).toEqual([]);
});

test('buttons that go nowhere are counted', async () => {
  await insert('Button');
  await insert('Button');
  await openDialog();
  await expect(items()).toHaveCount(1);
  await expect(checks().getByRole('heading')).toHaveText('2 things to check');
  await expect(item('“Button” goes nowhere').locator('.export-where')).toHaveText('On “Home” · 2 times. Select it and choose where it goes in the Design tab.');
  await closeDialog();
});

test('links to pages left out of the export', async () => {
  await addPage('About us');
  await openPage('Home');
  // One of the two buttons goes to About us.
  await canvas().locator('a.btn', { hasText: /^Button$/ }).last().click();
  await tab('Design');
  await win.getByLabel('Link goes to').selectOption('page');
  await win.getByLabel('Linked page').selectOption({ label: 'About us' });
  await openDialog();
  await expect(item('“Button” goes nowhere').locator('.export-where')).toHaveText('On “Home”. Select it and choose where it goes in the Design tab.');
  await expect(item('About us')).toHaveCount(0); // all pages are exported
  await radio(/^This page/).check();
  await expect(item('“Button” goes to “About us”, which is not in this export').locator('.export-where')).toHaveText(
    'On “Home”. Export that page too, or give it a published address in its page settings.'
  );
  if (shots) await win.screenshot({ path: join(shots, 'checks-left-out.png') });
  await radio(/^All pages/).check();
  await expect(item('which is not in this export')).toHaveCount(0);
  await closeDialog();
});

test('a page with a published address can be left out', async () => {
  await tab('Pages');
  await row('About us').hover();
  await win.getByRole('button', { name: 'Settings of About us', exact: true }).click();
  await win.getByLabel('Published address (optional)').fill('https://example.com/about');
  await win.getByRole('dialog', { name: 'Page settings' }).getByRole('button', { name: 'Save' }).click();
  await openPage('Home');
  await openDialog();
  await radio(/^This page/).check();
  await expect(item('which is not in this export')).toHaveCount(0);
  await closeDialog();
});

test('only the pages being exported are checked', async () => {
  await openPage('About us');
  await insert('Form');
  await openDialog();
  await expect(item('A form does not send anywhere').locator('.export-where')).toHaveText(/^On “About us”\./);
  await radio(/^This page/).check(); // About us
  await expect(item('goes nowhere')).toHaveCount(0);
  await expect(item('A form')).toHaveCount(1);
  await dialog().getByRole('radio', { name: /^Choose pages/ }).check();
  await dialog().locator('.export-list li', { hasText: 'About us' }).getByRole('checkbox').uncheck();
  await dialog().locator('.export-list li', { hasText: 'Home' }).getByRole('checkbox').check();
  await expect(item('A form')).toHaveCount(0);
  await expect(item('goes nowhere')).toHaveCount(1);
  await closeDialog();
});

test('Show opens the other page first', async () => {
  await openPage('Home');
  await openDialog();
  await item('A form').getByRole('button', { name: /^Show/ }).click();
  await expect(dialog()).toBeHidden();
  await expect(win.getByRole('button', { name: 'Switch page' })).toContainText('About us');
  await expect(canvas().locator('form.sb-form')).toHaveClass(/gjs-selected/);
  await field('Send to', 'me@example.com');
});

test('a link to a deleted page', async () => {
  await win.evaluate(() => { window.confirm = () => true; });
  await tab('Pages');
  await row('About us').hover();
  await row('About us').getByRole('button', { name: 'Delete page' }).click();
  await expect(row('About us')).toHaveCount(0);
  expect(await found()).toContain('“Button” goes to a page that was deleted');
  await undo().click();
  await expect(row('About us')).toBeVisible();
  expect(await found()).not.toContain('“Button” goes to a page that was deleted');
});

test('a link to a section that is gone', async () => {
  await openPage('Home');
  const about = canvas().locator('a', { hasText: /^About$/ }).first();
  await expect(about).toHaveAttribute('href', '#about');
  const before = await found();
  expect(before.some((m) => m.includes('“About”'))).toBe(false);
  // Delete the section the header link goes to.
  const section = canvas().locator('#about');
  await section.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await section.click({ position: { x: 6, y: 6 } });
  await expect(section).toHaveClass(/gjs-selected/);
  await win.keyboard.press('Delete');
  await expect(canvas().locator('#about')).toHaveCount(0);
  expect(await found()).toContain('“About” goes to a part of this page that is gone');
  await undo().click();
  await expect(canvas().locator('#about')).toHaveCount(1);
  expect(await found()).toEqual(before);
});

test('a language switch without the other language', async () => {
  await insert('Languages');
  const list = await found();
  expect(list).toContain('“ΕΛ” goes to this page in Greek, which does not exist yet');
  expect(list.some((m) => m.startsWith('“EN”'))).toBe(false); // this page is in English
  await openDialog();
  await expect(item('“ΕΛ”').locator('.export-where')).toHaveText('On “Home”. Create a translation of this page (Pages list), or remove the link.');
  await closeDialog();
});

test('links first, then forms, then pictures', async () => {
  await picture().click();
  await tab('Design');
  await field('Description', '');
  await openPage('About us');
  await insert('Form');
  await openPage('Home');
  await openDialog();
  const kinds = await checks().locator('.export-problem').allTextContents();
  const order = kinds.map((m) => (m.startsWith('A form') ? 1 : m.startsWith('A picture') ? 2 : 0));
  expect(order).toEqual([...order].sort());
  expect(order).toContain(1);
  expect(order).toContain(2);
  if (shots) await win.waitForTimeout(400);
  if (shots) await win.screenshot({ path: join(shots, 'checks-many.png') });
  // The export still works, with everything in it.
  await answerFolderDialog(app, tempDir('checks-out'));
  await dialog().getByRole('button', { name: 'Choose folder and export' }).click();
  await expect(dialog()).toBeHidden();
  await expect(win.getByRole('status')).toContainText('Exported 2 pages');
});

test('no errors on the page', () => {
  expect(errors).toEqual([]);
});
