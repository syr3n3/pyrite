import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, pickFile, projectRoot, weatherExtension } from './app';

test('installing an extension, making a game from its template and using what it adds', async () => {
  const { app, page } = await launchApp();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.getByRole('button', { name: 'Extensions' }).click();
  const manager = page.getByTestId('extensions-dialog');
  await expect(manager).toContainText('None of them can run JavaScript');
  await pickFile(app, await weatherExtension());
  await manager.getByRole('button', { name: 'Install from a file...' }).click();
  await expect(manager.getByRole('status').last()).toHaveText('Installed Weather.');
  const details = manager.getByTestId('extension-details');
  await expect(details).toContainText('import weather');
  await expect(details).toContainText('start rain with');
  await expect(details).toContainText('Rainy day');

  // Off, then on again.
  await details.getByLabel('On in every project').uncheck();
  await expect(manager.getByRole('button', { name: /Weather/ })).toContainText('Off');
  await details.getByLabel('On in every project').check();
  await manager.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('radio', { name: /Rainy day/ }).click();
  await createProject(page, 'Rainy');
  const root = await projectRoot(page);
  expect(existsSync(join(root, 'extensions/weather.pyrext'))).toBe(true);
  expect(existsSync(join(root, 'scripts/cloud.py'))).toBe(true);
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await page.keyboard.press('F5');
  await page.getByRole('tab', { name: 'Problems' }).click();
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await page.keyboard.press('Shift+F5');

  // The blocks say what the extension says they do.
  await openScript(page, 'cloud.py');
  await expect.poll(() => codeText(page)).toContain('weather.start_rain(80)');
  await page.getByRole('radio', { name: 'Split', exact: true }).click();
  await expect(page.locator('.blocklySvg .blocklyDraggable', { hasText: 'start rain with' }).first()).toBeVisible();
  await page.locator('.blocklyToolboxCategory', { hasText: 'Extensions' }).click();
  await expect(page.locator('.blocklyFlyout').getByText('clear the sky')).toBeVisible();

  // A picture from the extension, as a costume of the selected sprite.
  await page.getByRole('treeitem', { name: 'Cloud', exact: true }).click();
  await page.getByRole('button', { name: 'Extensions' }).click();
  await expect(manager.getByTestId('extension-details')).toContainText('Kept in this project');
  await manager.getByRole('button', { name: 'Add sun to Cloud' }).click();
  await expect(manager.getByTestId('extension-details').getByRole('status')).toHaveText(
    'Added the costume sun to Cloud.',
  );
  await manager.getByRole('button', { name: 'Done' }).click();
  await expect
    .poll(() =>
      JSON.parse(readFileSync(join(root, 'sprites/Cloud/sprite.json'), 'utf8')).costumes.map(
        (c: { name: string }) => c.name,
      ),
    )
    .toEqual(['cloud', 'sun']);
  expect(errors).toEqual([]);
  await page.keyboard.press('Control+s');
  await app.close();
});
