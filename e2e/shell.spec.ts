import { expect, test } from '@playwright/test';
import { launchApp } from './app';

test('hub opens quickly and leads to the editor', async () => {
  const started = Date.now();
  const { app, page } = await launchApp();
  await expect(page.getByRole('heading', { name: 'New project' })).toBeVisible();
  expect(Date.now() - started).toBeLessThan(5_000);

  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByTestId('project-panel')).toBeVisible();
  await expect(page.getByTestId('inspector-panel')).toBeVisible();
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await app.close();
});

test('theme toggle switches the document theme', async () => {
  const { app, page } = await launchApp();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await app.close();
});
