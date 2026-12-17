import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot } from './app';

test('the backpack carries things between projects', async () => {
  const first = await launchApp();
  let page = first.page;
  await createProject(page, 'Packer');

  // A sprite and a script from the tree, and two lines of code from the editor.
  await page.getByRole('treeitem', { name: 'Pyro', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Put in backpack' }).click();
  await page.getByRole('treeitem', { name: /^pyro\.py/ }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Put in backpack' }).click();
  await openScript(page);
  await page.getByTestId('code-editor').locator('.view-lines').click();
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page
    .getByTestId('code-editor')
    .locator('.view-lines')
    .click({ button: 'right', position: { x: 60, y: 81 } });
  // Monaco ignores clicks in the first moments after its menu opens.
  await page.waitForTimeout(500);
  await page.getByRole('menuitem', { name: 'Put in backpack' }).click();

  await page.getByRole('tab', { name: 'Backpack' }).click();
  const backpack = page.getByTestId('backpack');
  await expect(backpack.getByTestId('backpack-item')).toHaveCount(3);
  await expect(backpack.getByRole('status')).toHaveText(/^Put .* in the backpack\.$/);
  await first.app.close();

  // Another project, the same backpack.
  const second = await launchApp({ userData: first.userData });
  page = second.page;
  await createProject(page, 'Unpacker');
  const root = await projectRoot(page);
  await page.getByRole('tab', { name: 'Backpack' }).click();
  const items = page.getByTestId('backpack').getByTestId('backpack-item');
  await expect(items).toHaveCount(3);

  await page.getByRole('button', { name: 'Add Pyro', exact: true }).click();
  await expect(page.getByRole('treeitem', { name: 'Pyro2', exact: true })).toBeVisible();
  await expect.poll(() => existsSync(join(root, 'sprites/Pyro2/sprite.json'))).toBe(true);
  const copied = JSON.parse(readFileSync(join(root, 'sprites/Pyro2/sprite.json'), 'utf8'));
  expect(copied.costumes).toHaveLength(1);
  expect(existsSync(join(root, copied.costumes[0].file))).toBe(true);
  await expect.poll(() => existsSync(join(root, 'scripts/pyro_2.py'))).toBe(true);
  expect(readFileSync(join(root, 'scripts/pyro_2.py'), 'utf8')).toMatch(/^# pyrite: sprite=Pyro2\n/);

  // A ready-made script for the selected sprite, and the code put back into a script.
  await page.getByRole('treeitem', { name: 'Pyro', exact: true }).click();
  await page.getByRole('button', { name: 'Add Platformer movement to Pyro' }).click();
  await expect.poll(() => existsSync(join(root, 'scripts/platformer.py'))).toBe(true);
  expect(readFileSync(join(root, 'scripts/platformer.py'), 'utf8')).toMatch(
    /^# pyrite: sprite=Pyro\n# Platformer movement/,
  );
  await page.getByRole('button', { name: 'Add Health and lives to the project' }).click();
  await expect.poll(() => existsSync(join(root, 'scripts/health.py'))).toBe(true);

  await openScript(page);
  await page.getByTestId('code-editor').locator('.view-lines').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.getByRole('tab', { name: 'Backpack' }).click();
  await page.getByRole('button', { name: /^Add def start/ }).click();
  await expect
    .poll(() => codeText(page))
    .toMatch(/say_for_secs\("Hello from Pyrite!", 2\)\n(.|\n)*def start\(\):\n {4}go_to_xy\(0, 0\)$/);
  await expect(page.getByText('No problems')).toBeVisible();

  // Taking an item out.
  await page.getByRole('button', { name: 'Take pyro out of the backpack', exact: true }).click();
  await expect(items).toHaveCount(2);
  await page.keyboard.press('Control+s');
  await second.app.close();
});
