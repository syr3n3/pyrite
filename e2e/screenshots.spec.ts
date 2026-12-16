import { test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { launchApp } from './app';

const outDir = resolve(__dirname, '../docs/screenshots');

async function setTheme(page: Page, theme: 'dark' | 'light') {
  await page.evaluate((t) => window.pyrite.invoke('settings:update', { theme: t }), theme);
  await page.reload();
  await page.waitForSelector(`html[data-theme="${theme}"]`);
  // Let fonts settle so screenshots don't capture fallback glyphs.
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${outDir}/${name}.png` });

for (const theme of ['dark', 'light'] as const) {
  test(`screenshots in ${theme} theme`, async () => {
    const { app, page } = await launchApp();
    await setTheme(page, theme);
    await shot(page, `hub-${theme}`);

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByTestId('settings-dialog').waitFor();
    await shot(page, `settings-${theme}`);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByTestId('project-panel').waitFor();
    await shot(page, `editor-${theme}`);
    await app.close();
  });
}
