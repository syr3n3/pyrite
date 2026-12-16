import { expect, test } from '@playwright/test';
import { launchApp, projectRoot } from './app';

for (const name of ['Rocket Shooter', 'Dreadmoor Manor', 'Dreadmoor Crypt']) {
  test(`${name} opens as a copy and plays`, async () => {
    const { app, page } = await launchApp();
    await page.getByRole('button', { name: 'Examples' }).click();
    await expect(page.getByRole('img', { name: `${name} being played` })).toBeVisible();
    await page.getByRole('button', { name: `Open ${name}` }).click();
    await page.getByTestId('project-panel').waitFor();
    expect(await projectRoot(page)).toContain(`${name}`);
    await page.keyboard.press('F5');
    await page.getByRole('tab', { name: 'Performance' }).click();
    await expect(page.getByText(/^(29|30|31) fps$/)).toBeVisible({ timeout: 20000 });

    // The list on the main page shows the game as it looked.
    await page.waitForTimeout(3500);
    await page.getByRole('button', { name: 'Close the project and go to the main page' }).click();
    const recent = page.getByRole('list', { name: 'Recent projects' });
    await expect(recent.locator('img')).toHaveAttribute('src', /^data:image\/jpeg/);
    await page.screenshot({ path: test.info().outputPath('recent.png') });
    await app.close();
  });
}
