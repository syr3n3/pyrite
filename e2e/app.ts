import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  userData: string;
}

// Every launch gets a fresh userData folder so tests never see each other's settings or recents.
export async function launchApp(userData = mkdtempSync(join(tmpdir(), 'pyrite-e2e-'))): Promise<LaunchedApp> {
  const app = await electron.launch({
    args: [resolve(__dirname, '..')],
    env: { ...process.env, PYRITE_USER_DATA: userData, NODE_ENV: 'production' },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.setViewportSize({ width: 1280, height: 800 });
  return { app, page, userData };
}
