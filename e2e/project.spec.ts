import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProject, launchApp, projectRoot } from './app';

const editor = (page: Page) => page.getByRole('textbox', { name: /^Editing / });

async function openScript(page: Page, name = 'pyro.py') {
  await page.getByRole('treeitem', { name }).first().dblclick();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

test('creates a project from the template and saves edits with Ctrl+S', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Saver');
  const root = await projectRoot(page);
  expect(existsSync(join(root, 'Saver.pyrite'))).toBe(true);

  await expect(page.getByRole('treeitem', { name: 'Pyro', exact: true })).toBeVisible();
  await openScript(page);
  await expect(editor(page)).toHaveValue(/@when_flag_clicked/);

  await editor(page).press('Control+End');
  await editor(page).pressSequentially('\n# edited in the test\n');
  await expect(page.getByRole('button', { name: /unsaved changes/ })).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('button', { name: 'Close pyro.py' })).toBeAttached();
  expect(readFileSync(join(root, 'scripts/pyro.py'), 'utf8')).toContain('# edited in the test');
  await app.close();
});

test('reloads files changed outside Pyrite, and asks when there are unsaved edits', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Watcher');
  const root = await projectRoot(page);
  const file = join(root, 'scripts/pyro.py');
  await openScript(page);

  writeFileSync(file, '# pyrite: sprite=Pyro\n# changed outside\n');
  await expect(editor(page)).toHaveValue('# pyrite: sprite=Pyro\n# changed outside\n');

  await editor(page).press('Control+End');
  await editor(page).pressSequentially('# mine\n');
  writeFileSync(file, '# pyrite: sprite=Pyro\n# theirs\n');
  await expect(page.getByRole('alert')).toContainText('changed by another program');
  await page.getByRole('button', { name: 'Keep mine' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => readFileSync(file, 'utf8')).toContain('# mine');
  await app.close();
});

test('lists the project in Recent projects and reopens it', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Returner');
  await page.getByRole('button', { name: 'Close project and go to the Hub' }).click();

  const recent = page.getByRole('list', { name: 'Recent projects' });
  await expect(recent).toContainText('Returner');
  await recent.getByRole('button', { name: /Returner/ }).click();
  await expect(page.getByRole('treeitem', { name: 'Pyro', exact: true })).toBeVisible();
  await app.close();
});

test('offers to recover unsaved edits after a crash', async () => {
  const first = await launchApp();
  await createProject(first.page, 'Crasher');
  const root = await projectRoot(first.page);
  await openScript(first.page);
  await editor(first.page).press('Control+End');
  await editor(first.page).pressSequentially('# not saved yet\n');
  // The journal is written shortly after typing stops.
  await first.page.waitForTimeout(2500);
  first.app.process().kill('SIGKILL');

  const second = await launchApp({ userData: first.userData });
  await second.page
    .getByRole('list', { name: 'Recent projects' })
    .getByRole('button', { name: /Crasher/ })
    .click();
  const dialog = second.page.getByTestId('recovery-dialog');
  await expect(dialog).toContainText('scripts/pyro.py');
  await dialog.getByRole('button', { name: 'Recover' }).click();
  await expect(editor(second.page)).toHaveValue(/# not saved yet/);
  await expect(second.page.getByRole('button', { name: /unsaved changes/ })).toBeVisible();
  expect(readFileSync(join(root, 'scripts/pyro.py'), 'utf8')).not.toContain('# not saved yet');
  await second.app.close();
});

test('autosaves after the delay set in Settings', async () => {
  const { app, page } = await launchApp({ settings: { autosaveSeconds: 1 } });
  await createProject(page, 'Autosaver');
  const root = await projectRoot(page);
  await openScript(page);
  await editor(page).press('Control+End');
  await editor(page).pressSequentially('# autosaved\n');
  await expect
    .poll(() => readFileSync(join(root, 'scripts/pyro.py'), 'utf8'), { timeout: 5000 })
    .toContain('# autosaved');
  await app.close();
});

test('creates a new script for a sprite', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Scripter');
  const root = await projectRoot(page);
  await page.getByRole('button', { name: 'New script' }).click();
  const dialog = page.getByTestId('new-script-dialog');
  await dialog.getByLabel('File name').fill('enemy_ai');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('tab', { name: 'enemy_ai.py' })).toBeVisible();
  expect(readFileSync(join(root, 'scripts/enemy_ai.py'), 'utf8')).toMatch(/^# pyrite: sprite=Pyro\n/);
  await app.close();
});
