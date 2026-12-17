import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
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

// PYRITE_EXE runs the tests on an installed copy instead of on the source code.
const installed = process.env['PYRITE_EXE'];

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
    ...(installed ? { executablePath: installed, args: [] } : { args: [resolve(__dirname, '..')] }),
    env: { ...process.env, PYRITE_USER_DATA: userData, NODE_ENV: 'production' },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.setViewportSize({ width: 1280, height: 800 });
  return { app, page, userData };
}

// Templates with options show the setup wizard after Next. `choose` picks options there.
export async function createProject(
  page: Page,
  name = 'MyGame',
  choose?: (page: Page) => Promise<void>,
): Promise<void> {
  await page.getByLabel('Project name').fill(name);
  const next = page.getByRole('button', { name: 'Next' });
  if (await next.isVisible()) {
    await next.click();
    await choose?.(page);
  }
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByTestId('project-panel').waitFor();
}

export async function openScript(page: Page, name = 'pyro.py'): Promise<void> {
  await page.getByRole('treeitem', { name }).first().dblclick();
  await page.locator('[data-testid=code-editor] .view-lines').waitFor();
}

const NBSP = new RegExp(String.fromCharCode(160), 'g');

// The text Monaco is showing. Monaco renders spaces as non-breaking spaces.
export async function codeText(page: Page): Promise<string> {
  return (await page.locator('[data-testid=code-editor] .view-lines').innerText()).replace(NBSP, ' ');
}

// Types at the end of the open file.
export async function typeAtEnd(page: Page, text: string): Promise<void> {
  await page.locator('[data-testid=code-editor] .view-lines').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(text);
}

// The folder the project was created in, read from the app's own state.
export async function projectRoot(page: Page): Promise<string> {
  return page.evaluate(async () => (await window.pyrite.invoke('project:refresh')).root);
}

// The example extension in examples/extensions, packed into a temp folder.
export async function weatherExtension(): Promise<string> {
  const root = resolve(__dirname, '../examples/extensions/weather');
  const zip = new JSZip();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else zip.file(relative(root, path).replace(/\\/g, '/'), readFileSync(path));
    }
  };
  walk(root);
  const path = join(tempDir('extension'), 'weather.pyrext');
  writeFileSync(path, await zip.generateAsync({ type: 'nodebuffer' }));
  return path;
}

export async function pickFile(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
}
