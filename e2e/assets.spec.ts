import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { encodeWav } from '../src/renderer/assets/audio';
import { codeText, createProject, launchApp, openScript, projectRoot, tempDir } from './app';

const row = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true }).first();
const sprite = (root: string, name: string) =>
  JSON.parse(readFileSync(join(root, `sprites/${name}/sprite.json`), 'utf8'));

async function pngFile(name: string, width: number, height: number): Promise<string> {
  const file = join(tempDir('files'), name);
  await sharp({ create: { width, height, channels: 4, background: '#3366cc' } })
    .png()
    .toFile(file);
  return file;
}

// A 440 Hz tone, quiet enough for normalising to change it.
function wavFile(name: string, seconds: number): string {
  const file = join(tempDir('files'), name);
  const data = new Float32Array(44100 * seconds).map((_, i) => 0.25 * Math.sin((i * 440 * 2 * Math.PI) / 44100));
  writeFileSync(file, encodeWav({ data, rate: 44100 }));
  return file;
}

async function choose(page: Page, on: string, item: string, file: string) {
  await row(page, on).click({ button: 'right' });
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: item }).click();
  await (await picker).setFiles(file);
}

test('imports a costume, sets its centre, and runs it', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Costumes');
  const root = await projectRoot(page);
  await choose(page, 'Pyro', 'Add costume...', await pngFile('Blue Box.png', 20, 10));
  await expect.poll(() => sprite(root, 'Pyro').costumes.length).toBe(2);
  expect(sprite(root, 'Pyro')).toMatchObject({
    currentCostume: 1,
    costumes: [{}, { name: 'Blue Box', file: 'assets/images/Blue-Box.png', rotationCenterX: 10, rotationCenterY: 5 }],
  });

  await row(page, 'Costumes 2').locator('[aria-hidden]').first().click();
  await row(page, 'Blue Box').dblclick();
  const viewer = page.getByTestId('costume-viewer');
  await expect(viewer).toContainText('20 x 10');
  await page.getByTestId('costume-image').click({ position: { x: 2, y: 2 } });
  await viewer.getByLabel('Pixel art').check();
  await viewer.getByLabel('Centre Y').fill('9');
  await expect.poll(() => sprite(root, 'Pyro').costumes[1]).toMatchObject({ rotationCenterY: 9, pixelArt: true });
  expect(sprite(root, 'Pyro').costumes[1].rotationCenterX).toBeLessThan(1);

  await page.keyboard.press('F5');
  await expect(page.getByTestId('output')).toContainText(/Built in/);
  await app.close();
});

test('imports a sound, normalises, trims and undoes', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Sounds');
  const root = await projectRoot(page);
  await choose(page, 'Pyro', 'Add sound...', wavFile('beep.wav', 1));
  await expect.poll(() => sprite(root, 'Pyro').sounds[0]?.sampleCount).toBe(44100);

  await row(page, 'Sounds 1').locator('[aria-hidden]').first().click();
  await row(page, 'beep').dblclick();
  const viewer = page.getByTestId('sound-viewer');
  await expect(viewer).toContainText('1.00 s');
  const peak = () => {
    const wav = readFileSync(join(root, 'assets/sounds/beep.wav'));
    let max = 0;
    for (let i = 44; i + 1 < wav.length; i += 2) max = Math.max(max, Math.abs(wav.readInt16LE(i)));
    return max / 0x7fff;
  };
  expect(peak()).toBeCloseTo(0.25, 1);
  await viewer.getByRole('button', { name: 'Normalise' }).click();
  await expect.poll(peak).toBeGreaterThan(0.9);

  const box = (await viewer.getByRole('img', { name: 'Waveform' }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + 20);
  await page.mouse.up();
  await viewer.getByRole('button', { name: 'Trim to selection' }).click();
  await expect(viewer).toContainText('0.50 s');
  await expect.poll(() => sprite(root, 'Pyro').sounds[0].sampleCount).toBeLessThan(23000);
  await viewer.getByRole('button', { name: 'Undo sound edit' }).click();
  await expect(viewer).toContainText('1.00 s');
  await app.close();
});

test('adds, edits, renames, reorders and deletes sprites', async () => {
  const { app, page } = await launchApp();
  // Deleting really uses the Recycle Bin; tests move files to a folder of their own instead.
  await app.evaluate(({ shell }) => {
    const fs = process.getBuiltinModule('node:fs');
    shell.trashItem = async (path) => fs.rmSync(path, { recursive: true });
  });
  await createProject(page, 'Sprites');
  const root = await projectRoot(page);

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Sprite...' }).click();
  const dialog = page.getByTestId('name-dialog');
  await dialog.getByLabel('Name').fill('Pyro');
  await expect(dialog).toContainText('already a sprite');
  await dialog.getByLabel('Name').fill('Enemy');
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('tab', { name: 'enemy.py' })).toBeVisible();
  await expect(page.getByTestId('status-bar')).toContainText('No problems');

  const inspector = page.getByTestId('inspector-panel');
  await expect(inspector.getByLabel('Name')).toHaveValue('Enemy');
  await inspector.getByLabel('X', { exact: true }).fill('-120');
  await inspector.getByLabel('Direction').fill('270');
  await inspector.getByLabel('Visible').uncheck();
  await expect.poll(() => sprite(root, 'Enemy')).toMatchObject({ x: -120, direction: -90, visible: false });

  const order = () => JSON.parse(readFileSync(join(root, 'Sprites.pyrite'), 'utf8')).spriteOrder;
  expect(order()).toEqual(['Pyro', 'Enemy']);
  await row(page, 'Pyro').dragTo(row(page, 'Enemy'), { targetPosition: { x: 60, y: 3 } });
  await expect.poll(order).toEqual(['Enemy', 'Pyro']);

  await row(page, 'Pyro').click();
  await page.keyboard.press('F2');
  await dialog.getByLabel('Name').fill('Hero');
  await dialog.getByRole('button', { name: 'Rename' }).click();
  await expect(row(page, 'Hero')).toBeVisible();
  expect(order()).toEqual(['Enemy', 'Hero']);
  expect(sprite(root, 'Hero').costumes[0].file).toBe('sprites/Hero/costumes/pyro.svg');
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await page.keyboard.press('F5');
  await expect(page.getByTestId('output')).toContainText(/Built in/);

  await row(page, 'Enemy').click();
  await page.keyboard.press('Delete');
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row(page, 'Enemy')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'enemy.py' })).toHaveCount(0);
  await expect.poll(order).toEqual(['Hero']);
  expect(existsSync(join(root, 'sprites/Enemy'))).toBe(false);
  expect(existsSync(join(root, 'scripts/enemy.py'))).toBe(false);
  await app.close();
});

test('drags an asset onto a sprite and pastes an image', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Dragging');
  const root = await projectRoot(page);
  await choose(page, 'Assets 0', 'Import files...', await pngFile('rock.png', 8, 8));
  await row(page, 'Assets 1').click();
  await row(page, 'images/rock.png').dragTo(row(page, 'Pyro'));
  await expect.poll(() => sprite(root, 'Pyro').costumes[1]).toMatchObject({ name: 'rock', rotationCenterX: 4 });

  await row(page, 'Pyro').click();
  const bytes = [...readFileSync(await pngFile('clip.png', 6, 6))];
  await page.evaluate((data) => {
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([new Uint8Array(data)], 'image.png', { type: 'image/png' }));
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
  }, bytes);
  await expect.poll(() => sprite(root, 'Pyro').costumes[2]).toMatchObject({ name: 'image', rotationCenterX: 3 });
  await app.close();
});

test('lists variables and adds a list from a CSV file', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Data');
  const root = await projectRoot(page);
  writeFileSync(
    join(root, 'scripts/pyro.py'),
    '# pyrite: sprite=Pyro\n\nscore = 7\nspeed: Local[int] = 3\n\n@when_flag_clicked\ndef start():\n    say(score + speed)\n',
  );
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('score = 7');
  await row(page, 'Pyro').click();
  const variables = page.getByRole('region', { name: 'Variables' });
  await expect(variables.getByRole('button', { name: /score/ })).toContainText('7');
  await expect(variables).toContainText('This sprite');

  const csv = join(tempDir('files'), 'enemy waves.csv');
  writeFileSync(csv, '1,2\n3,4\n');
  await page.getByTestId('list-input').setInputFiles(csv);
  await expect(variables.getByRole('button', { name: /ENEMY_WAVES/ })).toContainText('4');
  await expect.poll(() => codeText(page)).toContain('ENEMY_WAVES = load_list("assets/data/enemy-waves.csv")');
  await expect(page.getByTestId('status-bar')).toContainText('No problems');
  await app.close();
});
