import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { goldenFile, goldenGames } from '../packages/compiler/test/golden';
import { codeText, launchApp, openScript, tempDir } from './app';

async function importFile(app: ElectronApplication, page: Page, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
  await page.getByRole('button', { name: 'Import .sb3...' }).click();
  await page.getByTestId('project-panel').waitFor({ timeout: 60_000 });
}

const hat = { opcode: 'event_whenflagclicked', next: 'set', inputs: {}, fields: {}, topLevel: true, parent: null };
const set = {
  opcode: 'data_setvariableto',
  next: 'odd',
  inputs: { VALUE: [1, [10, '41']] },
  fields: { VARIABLE: ['my score', 'v'] },
};
const odd = { opcode: 'lazyextension_jump', next: 'change', inputs: {}, fields: {} };
const change = {
  opcode: 'data_changevariableby',
  next: null,
  inputs: { VALUE: [1, [4, '1']] },
  fields: { VARIABLE: ['my score', 'v'] },
};

async function smallProject(): Promise<string> {
  const costume = {
    name: 'c',
    assetId: 'a',
    md5ext: 'a.svg',
    dataFormat: 'svg',
    rotationCenterX: 5,
    rotationCenterY: 5,
  };
  const base = { variables: {}, lists: {}, broadcasts: {}, blocks: {}, comments: {}, costumes: [costume], sounds: [] };
  const zip = new JSZip();
  const targets = [
    { ...base, isStage: true, name: 'Stage', variables: { v: ['my score', 0] } },
    { ...base, isStage: false, name: 'Sprite 1', layerOrder: 1, blocks: { hat, set, odd, change } },
  ];
  zip.file('project.json', JSON.stringify({ targets, monitors: [], extensions: [], meta: { semver: '3.0.0' } }));
  zip.file(
    'a.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="9" height="9"/></svg>',
  );
  const path = join(tempDir('sb3'), 'Small.sb3');
  writeFileSync(path, await zip.generateAsync({ type: 'uint8array' }));
  return path;
}

test('imports a Scratch project, says what changed, and plays it', async () => {
  const { app, page } = await launchApp();
  await importFile(app, page, await smallProject());
  const dialog = page.getByTestId('import-dialog');
  await expect(dialog).toContainText('The sprite is called Sprite_1 in Python.');
  await expect(dialog).toContainText('lazyextension_jump');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toBeHidden();

  await openScript(page, 'sprite_1.py');
  await expect.poll(() => codeText(page)).toContain('my_score += 1');
  await page.keyboard.press('F5');
  await page.getByRole('tab', { name: 'Variables' }).click();
  await expect(page.getByTestId('variables')).toContainText('42', { timeout: 20_000 });
  await app.close();
});

test('a file that is not a Scratch project leaves the Hub as it was', async () => {
  const { app, page } = await launchApp();
  const path = join(tempDir('sb3'), 'junk.sb3');
  writeFileSync(path, 'junk');
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
  await page.getByRole('button', { name: 'Import .sb3...' }).click();
  await expect(page.getByRole('alert')).toContainText("isn't a Scratch project");
  await app.close();
});

for (const game of goldenGames) {
  test(`${game} imports without changes and runs`, async () => {
    test.setTimeout(180_000);
    const { app, page } = await launchApp();
    await importFile(app, page, goldenFile(game));
    await expect(page.getByTestId('import-dialog')).toBeHidden();
    await page.keyboard.press('F5');
    await expect(page.getByRole('button', { name: /^Stop/ })).toBeEnabled({ timeout: 60_000 });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: test.info().outputPath(`${game}.png`) });
    await page.getByRole('tab', { name: 'Output' }).click();
    await expect(page.getByTestId('output')).not.toContainText(/error/i);
    await app.close();
  });
}
