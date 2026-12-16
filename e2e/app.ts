import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Settings } from '../src/shared/settings';

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  userData: string;
}

export const tempDir = (prefix: string): string => mkdtempSync(join(tmpdir(), `pyrite-${prefix}-`));

interface LaunchOptions {
  // Reuse a userData folder, to test what survives a restart.
  userData?: string;
  settings?: Partial<Settings>;
}

// Every launch gets a fresh userData folder unless one is passed, so tests never see each
// other's settings or recent projects. New projects go to a temp folder, not Documents.
export async function launchApp(options: LaunchOptions = {}): Promise<LaunchedApp> {
  const userData = options.userData ?? tempDir('e2e');
  if (!options.userData || options.settings) {
    const settings: Partial<Settings> = {
      defaultProjectFolder: tempDir('projects'),
      autosaveSeconds: 0,
      ...options.settings,
    };
    writeFileSync(join(userData, 'settings.json'), JSON.stringify(settings));
  }
  const app = await electron.launch({
    args: [resolve(__dirname, '..')],
    env: { ...process.env, PYRITE_USER_DATA: userData, NODE_ENV: 'production' },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.setViewportSize({ width: 1280, height: 800 });
  return { app, page, userData };
}

export async function createProject(page: Page, name = 'MyGame'): Promise<void> {
  await page.getByLabel('Project name').fill(name);
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByTestId('project-panel').waitFor();
}

// The folder the project was created in, read from the app's own state.
export async function projectRoot(page: Page): Promise<string> {
  return page.evaluate(async () => (await window.pyrite.invoke('project:refresh')).root);
}
