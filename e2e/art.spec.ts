import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProject, launchApp, projectRoot } from './app';

// The width and height written in a PNG's header.
const pngSize = (file: string) => {
  const bytes = readFileSync(file);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

// Clicks the middle of an art pixel.
async function clickPixel(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const canvas = page.getByTestId('art-canvas');
  const box = (await canvas.boundingBox())!;
  const width = Number(await canvas.evaluate((c: HTMLCanvasElement) => c.width));
  const zoom = width / 16;
  await page.mouse.click(box.x + (x + 0.5) * zoom, box.y + (y + 0.5) * zoom, { button });
}

async function dragPixels(page: Page, from: [number, number], to: [number, number]) {
  const canvas = page.getByTestId('art-canvas');
  const box = (await canvas.boundingBox())!;
  const zoom = Number(await canvas.evaluate((c: HTMLCanvasElement) => c.width)) / 16;
  await page.mouse.move(box.x + (from[0] + 0.5) * zoom, box.y + (from[1] + 0.5) * zoom);
  await page.mouse.down();
  await page.mouse.move(box.x + (to[0] + 0.5) * zoom, box.y + (to[1] + 0.5) * zoom, { steps: 6 });
  await page.mouse.up();
}

test('drawing pixel art that becomes costumes and an animation', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Drawn');
  const root = await projectRoot(page);
  const art = () => JSON.parse(readFileSync(join(root, 'art/blob.pyart'), 'utf8'));
  const pyro = () => JSON.parse(readFileSync(join(root, 'sprites/Pyro/sprite.json'), 'utf8'));

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Pixel art...' }).click();
  const dialog = page.getByTestId('new-art-dialog');
  await dialog.getByLabel('Name').fill('Blob');
  await dialog.getByRole('radio', { name: '16' }).click();
  await dialog.getByLabel('Costumes for').selectOption('Pyro');
  await dialog.getByRole('button', { name: 'Create' }).click();
  const editor = page.getByTestId('art-editor');
  await expect(editor).toBeVisible();
  await expect(page.getByRole('treeitem', { name: 'blob.pyart' })).toBeVisible();

  // A dot, a line, and a filled-in box.
  await clickPixel(page, 1, 1);
  await editor.getByRole('button', { name: 'Line (L)' }).click();
  await dragPixels(page, [0, 15], [15, 15]);
  await editor.getByRole('button', { name: 'Rectangle (R)' }).click();
  await dragPixels(page, [4, 4], [8, 8]);
  await editor.getByRole('button', { name: 'Fill (G)' }).click();
  await editor.getByRole('option', { name: '#e5534b' }).click();
  await clickPixel(page, 6, 6);
  await editor.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await editor.getByRole('button', { name: 'Redo (Ctrl+Y)' }).click();

  // A second frame, copied from the first and moved over.
  await editor.getByRole('button', { name: 'Copy this frame' }).click();
  await expect(editor.getByRole('button', { name: /^Frame \d$/ })).toHaveCount(2);
  await editor.getByRole('button', { name: 'Move (V)' }).click();
  await dragPixels(page, [6, 6], [9, 6]);
  await editor.getByLabel('Frame duration in milliseconds').fill('250');
  await page.keyboard.press('Control+s');

  await expect.poll(() => existsSync(join(root, 'assets/art/blob-2.png'))).toBe(true);
  const saved = art();
  expect(saved).toMatchObject({ width: 16, height: 16, sprite: 'Pyro' });
  expect(saved.frames.map((f: { duration: number }) => f.duration)).toEqual([125, 250]);
  // Drawn at the project's 2x: each pixel is two pixels across.
  expect(pngSize(join(root, 'assets/art/blob-1.png'))).toEqual([32, 32]);
  await expect.poll(() => pyro().costumes.map((c: { name: string }) => c.name)).toEqual(['pyro', 'blob-1', 'blob-2']);
  expect(pyro().animations).toEqual([{ name: 'blob', frames: ['blob-1', 'blob-2', 'blob-2'], fps: 8, mode: 'loop' }]);

  // Another palette recolours the drawing.
  await editor.getByTestId('palette-input').setInputFiles({
    name: 'tiny.hex',
    mimeType: 'text/plain',
    buffer: Buffer.from('000000\nffffff\n'),
  });
  await expect(editor.getByRole('listbox', { name: 'Palette' }).getByRole('option')).toHaveCount(3);

  // A bigger pixel size draws every costume again.
  await page.getByRole('button', { name: 'Build' }).click();
  await page.getByRole('menuitem', { name: 'Build settings' }).click();
  await page.getByTestId('build-settings').getByLabel('Pixel art size').selectOption('3');
  await page.keyboard.press('Escape');
  await expect.poll(() => pngSize(join(root, 'assets/art/blob-1.png'))).toEqual([48, 48]);
  await expect.poll(() => pyro().costumes[1].rotationCenterX).toBe(24);

  await page.keyboard.press('Control+s');
  await page.keyboard.press('F5');
  await expect(page.getByTestId('output')).toContainText(/Built in/);
  await app.close();
});

test('opening a costume as pixel art', async () => {
  const { app, page } = await launchApp();
  // The 3D template's pictures are plain PNGs, three screen pixels to each of theirs.
  await page.getByRole('radio', { name: '3D Sector' }).click();
  await createProject(page, 'Redraw');
  const root = await projectRoot(page);
  const game = page.getByRole('treeitem', { name: 'Game', exact: true }).first();
  await game.click();
  if ((await game.getAttribute('aria-expanded')) === 'false') await game.press('ArrowRight');
  await page.getByRole('treeitem', { name: /^Costumes \d+$/ }).click();
  await page.getByRole('treeitem', { name: 'candle', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Edit as pixel art' }).click();
  const editor = page.getByTestId('art-editor');
  await expect(editor).toBeVisible();
  // Kept at the size it was, so the hero doesn't grow.
  await expect(editor.getByLabel('How big each pixel is on the stage')).toHaveValue('1');
  await page.keyboard.press('Control+s');
  const sprite = () => JSON.parse(readFileSync(join(root, 'sprites/Game/sprite.json'), 'utf8'));
  const candle = () => sprite().costumes.find((c: { name: string }) => c.name === 'candle');
  await expect.poll(() => candle().file).toBe('assets/art/candle.png');
  expect(pngSize(join(root, 'assets/art/candle.png'))).toEqual(pngSize(join(root, 'assets/candle.png')));
  expect(candle()).toMatchObject({ rotationCenterX: 9, rotationCenterY: 15, pixelArt: true });
  await app.close();
});
