import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createProject, launchApp } from './app';

const PLAYS = [
  { name: '2D Top-down', keys: ['ArrowRight', 'ArrowDown'] },
  { name: '2D Platformer', keys: ['ArrowRight', 'ArrowRight'] },
  { name: '3D Sector', keys: ['w', 'ArrowLeft'] },
];

for (const { name, keys } of PLAYS) {
  test(`${name} plays the moment it's created`, async () => {
    const { app, page } = await launchApp();
    await page.getByRole('radio', { name }).click();
    await createProject(page, 'Starter');
    await page.keyboard.press('F5');
    const output = page.getByTestId('output');
    await expect(output).toContainText('Running', { timeout: 30_000 });
    const canvas = page.frameLocator('iframe').locator('canvas').first();
    await canvas.click({ position: { x: 5, y: 5 } });
    await page.waitForTimeout(800);
    await page.screenshot({ path: test.info().outputPath('start.png') });
    for (const key of keys) {
      await page.keyboard.down(key);
      await page.waitForTimeout(900);
      await page.keyboard.up(key);
    }
    await page.screenshot({ path: test.info().outputPath('later.png') });
    // The only line is "Running": no warnings about lists, clones or anything else.
    await expect(output).toHaveText(/^Built in \d+ ms\. Running\.$/);
    await page.getByRole('tab', { name: 'Performance' }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: test.info().outputPath('speed.png') });
    await app.close();
  });
}

test('the setup wizard puts the choices in settings.py', async () => {
  const { app, page, userData } = await launchApp();
  await page.getByRole('radio', { name: '2D Platformer' }).click();
  await createProject(page, 'Wizard', async (p) => {
    await expect(p.getByRole('heading', { name: 'Set up 2D Platformer' })).toBeVisible();
    await p.getByRole('radiogroup', { name: 'Enemies' }).getByRole('radio', { name: 'Off' }).click();
    await p.getByRole('radiogroup', { name: 'Lives' }).getByRole('radio', { name: '5' }).click();
    await p.getByRole('radiogroup', { name: 'Difficulty' }).getByRole('radio', { name: 'Hard' }).click();
    // Back keeps what was chosen.
    await p.getByRole('button', { name: 'Back' }).click();
    await p.getByRole('button', { name: 'Next' }).click();
    await expect(p.getByRole('radiogroup', { name: 'Lives' }).getByRole('radio', { name: '5' })).toBeChecked();
  });
  const { defaultProjectFolder } = JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8')) as {
    defaultProjectFolder: string;
  };
  const settings = readFileSync(join(defaultProjectFolder, 'Wizard', 'scripts', 'settings.py'), 'utf8');
  expect(settings).toContain('ENEMIES = False');
  expect(settings).toContain('LIVES = 5');
  expect(settings).toContain('DIFFICULTY = "hard"');
  await app.close();
});
