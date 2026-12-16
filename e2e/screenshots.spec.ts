import { test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { createProject, launchApp } from './app';

const outDir = resolve(__dirname, '../docs/screenshots');

async function setTheme(page: Page, theme: 'dark' | 'light') {
  await page.evaluate((t) => window.pyrite.invoke('settings:update', { theme: t }), theme);
  await page.reload();
  await page.waitForSelector(`html[data-theme="${theme}"]`);
  // Let fonts settle so screenshots don't capture fallback glyphs.
  await page.evaluate(() => document.fonts.ready);
}

// Waits for open/close transitions so a dialog isn't captured halfway through fading in.
async function shot(page: Page, name: string) {
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
  await page.screenshot({ path: `${outDir}/${name}.png` });
}

for (const theme of ['dark', 'light'] as const) {
  test(`screenshots in ${theme} theme`, async () => {
    const { app, page } = await launchApp();
    await setTheme(page, theme);
    await shot(page, `hub-${theme}`);

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByTestId('settings-dialog').waitFor();
    await shot(page, `settings-${theme}`);
    await page.keyboard.press('Escape');

    await createProject(page);
    await page.getByRole('treeitem', { name: 'pyro.py' }).first().dblclick();
    await page.getByRole('tab', { name: 'pyro.py' }).waitFor();
    await shot(page, `editor-${theme}`);

    await page.getByRole('button', { name: 'Close project and go to the Hub' }).click();
    await page.getByRole('list', { name: 'Recent projects' }).waitFor();
    await shot(page, `hub-recent-${theme}`);
    await app.close();
  });
}
