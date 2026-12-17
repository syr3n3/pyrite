import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { createProject, launchApp, projectRoot } from './app';

// A 4-frame strip of 8 by 8 frames, each a different colour, with the last one left empty.
async function strip(): Promise<Buffer> {
  const width = 32;
  const data = Buffer.alloc(width * 8 * 4);
  const colours = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
  ];
  for (let y = 1; y < 7; y++) {
    for (let x = 0; x < 24; x++) {
      const [r, g, b] = colours[Math.floor(x / 8)] as number[];
      if (x % 8 === 0 || x % 8 === 7) continue;
      data.set([r as number, g as number, b as number, 255], (y * width + x) * 4);
    }
  }
  return sharp(data, { raw: { width, height: 8, channels: 4 } })
    .png()
    .toBuffer();
}

const pngSize = (file: string) => {
  const bytes = readFileSync(file);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

test('slicing a sprite sheet into an animation and into pixel art', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Sliced');
  const root = await projectRoot(page);
  const pyro = () => JSON.parse(readFileSync(join(root, 'sprites/Pyro/sprite.json'), 'utf8'));
  const sheet = { name: 'walk.png', mimeType: 'image/png', buffer: await strip() };

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Frames from a sprite sheet...' }).click();
  const dialog = page.getByTestId('slicer-dialog');
  await dialog.getByTestId('sheet-input').setInputFiles(sheet);
  // A one-row strip is cut into squares, and the empty frame is left out.
  await expect(dialog.getByLabel('Frame width')).toHaveValue('8');
  await expect(dialog).toContainText('3 of 4 frames picked');

  // Clicking the second frame leaves it out.
  const canvas = dialog.getByTestId('sheet-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * (1.5 / 4), box.y + box.height / 2);
  await expect(dialog).toContainText('2 of 4 frames picked');

  await dialog.getByLabel('Frames per second').fill('12');
  await dialog.getByLabel('Plays').selectOption('ping-pong');
  await dialog.getByRole('button', { name: 'Add the animation' }).click();
  await expect(dialog).toBeHidden();

  await expect
    .poll(() => pyro().animations?.[0])
    .toEqual({
      name: 'walk',
      frames: ['walk-1', 'walk-2'],
      fps: 12,
      mode: 'ping-pong',
    });
  expect(pyro().costumes.slice(1)).toEqual([
    { name: 'walk-1', file: 'assets/sheets/walk-1.png', rotationCenterX: 8, rotationCenterY: 8, pixelArt: true },
    { name: 'walk-2', file: 'assets/sheets/walk-2.png', rotationCenterX: 8, rotationCenterY: 8, pixelArt: true },
  ]);
  // Drawn at the project's 2x.
  expect(pngSize(join(root, 'assets/sheets/walk-1.png'))).toEqual([16, 16]);
  // The second costume is the blue frame, since the green one was left out.
  const { data } = await sharp(join(root, 'assets/sheets/walk-2.png')).raw().toBuffer({ resolveWithObject: true });
  expect([...data.subarray((4 * 16 + 4) * 4, (4 * 16 + 4) * 4 + 4)]).toEqual([0, 0, 255, 255]);

  // The same sheet as a pixel art file, with no sprite.
  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Frames from a sprite sheet...' }).click();
  await dialog.getByTestId('sheet-input').setInputFiles(sheet);
  await dialog.getByRole('radio', { name: 'Pixel art' }).click();
  await dialog.getByLabel('Costumes for').selectOption('');
  await dialog.getByRole('button', { name: 'Make the art file' }).click();
  await expect(page.getByTestId('art-editor')).toBeVisible();
  const art = JSON.parse(readFileSync(join(root, 'art/walk.pyart'), 'utf8'));
  expect(art).toMatchObject({ width: 8, height: 8, palette: ['#ff0000', '#00ff00', '#0000ff'] });
  expect(art.frames).toHaveLength(3);
  expect(existsSync(join(root, 'assets/art'))).toBe(false);
  await app.close();
});
