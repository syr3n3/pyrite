import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot, tempDir } from './app';

// Answers the next save dialog, which Playwright can't click.
async function saveTo(app: ElectronApplication, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
  }, path);
}

async function choose(page: Page, item: string) {
  await page.getByRole('button', { name: 'Build' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

const READY = `# pyrite: sprite=Pyro
@when_flag_clicked
def start():
    go_to_xy(120, 60)
`;

test('exports for Scratch and as a web page that plays', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Exported');
  writeFileSync(join(await projectRoot(page), 'scripts/pyro.py'), READY);
  const out = tempDir('export');
  const dialog = page.getByTestId('export-dialog');

  await saveTo(app, join(out, 'game.sb3'));
  await choose(page, 'Export for Scratch (.sb3)');
  await expect(dialog).toContainText('Scratch-compatible');
  expect(readFileSync(join(out, 'game.sb3')).subarray(0, 2).toString()).toBe('PK');
  await dialog.getByRole('button', { name: 'Done' }).click();

  await choose(page, 'Build settings');
  const settings = page.getByTestId('build-settings');
  await settings.getByLabel('Title').fill('Space Trip');
  await settings.getByText('60 frames per second').click();
  await expect(settings.getByTestId('compatibility')).toContainText('60 frames per second');
  await page.keyboard.press('Escape');

  await saveTo(app, join(out, 'game.html'));
  await choose(page, 'Export web page (.html)');
  await expect(dialog).toContainText('Only in TurboWarp and exported games', { timeout: 30_000 });
  expect(readFileSync(join(out, 'game.html'), 'utf8')).toContain('<title>Space Trip</title>');
  await app.close();
});

test('an export with errors says where they are', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Faulty');
  writeFileSync(join(await projectRoot(page), 'scripts/pyro.py'), `${READY}    mvoe(10)\n`);
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('mvoe');
  await saveTo(app, join(tempDir('export'), 'game.sb3'));
  await choose(page, 'Export for Scratch (.sb3)');
  const dialog = page.getByTestId('export-dialog');
  await expect(dialog).toContainText('scripts/pyro.py:5');
  await dialog.getByRole('button', { name: 'Show problems' }).click();
  await expect(page.getByRole('tab', { name: 'Problems' })).toHaveAttribute('aria-selected', 'true');
  await app.close();
});

test('generator scripts only run before exports once allowed', async () => {
  const { app, page } = await launchApp({ settings: { pythonPath: 'python' } });
  await createProject(page, 'Generated');
  const root = await projectRoot(page);
  mkdirSync(join(root, 'generators'));
  writeFileSync(join(root, 'generators/level.py'), 'open("level.json", "w").write("[1, 2]")\nprint("made a level")\n');
  const out = tempDir('export');
  const dialog = page.getByTestId('export-dialog');
  await expect(page.getByRole('treeitem', { name: 'Assets 1' })).toBeVisible();

  await saveTo(app, join(out, 'one.sb3'));
  await choose(page, 'Export for Scratch (.sb3)');
  await dialog.getByRole('button', { name: 'Done' }).click();
  expect(existsSync(join(root, 'level.json'))).toBe(false);

  await choose(page, 'Build settings');
  await page.getByText('Run generators/level.py before every export').click();
  await page.keyboard.press('Escape');
  await choose(page, 'Export for Scratch (.sb3)');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('output')).toContainText('made a level');
  await expect(page.getByTestId('output')).toContainText('Changed: level.json');
  await app.close();
});

// Needs the 92 MB player, so it only runs when PYRITE_PLAYER_CACHE holds one.
test('a Windows game opens and draws', async () => {
  const cache = process.env['PYRITE_PLAYER_CACHE'];
  test.skip(!cache, 'PYRITE_PLAYER_CACHE is not set');
  test.setTimeout(240_000);
  const { app, page, userData } = await launchApp();
  mkdirSync(join(userData, 'player'));
  const file = 'electron-v22.3.27-win32-x64.zip';
  writeFileSync(join(userData, 'player', file), readFileSync(join(cache as string, file)));
  await createProject(page, 'Playable');
  await choose(page, 'Build settings');
  await page.getByLabel('Save as').selectOption('folder');
  await page.keyboard.press('Escape');
  const out = join(tempDir('export'), 'Playable');
  await saveTo(app, out);
  await choose(page, 'Export Windows game (.exe)');
  await expect(page.getByTestId('export-dialog')).toContainText('Export finished', { timeout: 180_000 });
  await app.close();

  const game = await electron.launch({ executablePath: join(out, 'Playable.exe'), args: [] });
  const window = await game.firstWindow();
  await expect(window.locator('canvas').first()).toBeVisible({ timeout: 30_000 });
  expect(await window.title()).toBe('Playable');
  const exited = new Promise((done) => game.process().once('exit', done));
  await window.evaluate(() => window.close()).catch(() => undefined);
  await exited;
});
