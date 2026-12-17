import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { codeText, createProject, launchApp, openScript, projectRoot } from './app';

// 4 by 3 tiles of 16 pixels: a 3 by 3 ground box on the left, then a ladder at the top right.
async function tilesPicture(): Promise<Buffer> {
  const width = 64;
  const data = Buffer.alloc(width * 48 * 4);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < width; x++) {
      const column = Math.floor(x / 16);
      const row = Math.floor(y / 16);
      if (column === 3 && row > 0) continue;
      const edge = x % 16 === 0 || y % 16 === 0;
      const colour = column === 3 ? [200, 140, 60] : edge ? [40, 90, 40] : [70, 150 + row * 20, 70];
      data.set([...colour, 255], (y * width + x) * 4);
    }
  }
  return sharp(data, { raw: { width, height: 48, channels: 4 } })
    .png()
    .toBuffer();
}

// The middle of a cell of a grid drawn on a canvas, in page pixels.
async function cellPoint(canvas: Locator, column: number, row: number, size: number) {
  const box = (await canvas.boundingBox())!;
  return { x: box.x + (column + 0.5) * size, y: box.y + (row + 0.5) * size };
}

async function dragCells(page: Page, canvas: Locator, size: number, from: [number, number], to: [number, number]) {
  const a = await cellPoint(canvas, from[0], from[1], size);
  const b = await cellPoint(canvas, to[0], to[1], size);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}

const GAME = `# pyrite: sprite=Pyro
import tilemap

@when_flag_clicked
def start():
    hide()
    print("loaded", tilemap.load("level-1"))
    print("ground", tilemap.is_solid(80, 16), tilemap.tile_on("art", 80, 16))
    print("hazard", tilemap.is_hazard(144, 112))
    print("ladder", tilemap.is_ladder(272, 48))
    print("start", tilemap.start_x(), tilemap.start_y())
    print("enemy", tilemap.marker_name("enemy", 0))
    tilemap.look_at(0, 0)
    tilemap.draw()
`;

test('a tilemap with autotiles, collision and markers that a game loads', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Tiles');
  const root = await projectRoot(page);

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Tilemap...' }).click();
  const dialog = page.getByTestId('new-tilemap-dialog');
  await expect(dialog.getByLabel('Tileset')).toHaveValue('');
  await dialog
    .getByTestId('tiles-input')
    .setInputFiles({ name: 'Ground.png', mimeType: 'image/png', buffer: await tilesPicture() });
  await expect(dialog.getByLabel('Picture of tiles')).toHaveValue('assets/tiles/ground.png');
  await dialog.getByLabel('Columns').fill('10');
  await dialog.getByLabel('Rows').fill('6');
  await dialog.getByRole('button', { name: 'Create' }).click();
  const editor = page.getByTestId('tilemap-editor');
  await expect(editor).toBeVisible();

  // The tileset: the box is solid ground, and the last tile on the top row is a ladder.
  await editor.getByRole('button', { name: 'Tileset', exact: true }).click();
  const tileset = page.getByTestId('tileset-editor');
  const picture = tileset.getByTestId('tileset-canvas');
  await expect(picture).toBeVisible();
  // The picture is 4 tiles across, at whatever zoom fits.
  const tile = (await picture.boundingBox())!.width / 4;
  await dragCells(page, picture, tile, [0, 0], [2, 2]);
  await expect(tileset.getByRole('heading', { name: '9 tiles' })).toBeVisible();
  await tileset.getByLabel('Tag', { exact: true }).selectOption('solid');
  const first = await cellPoint(picture, 0, 0, tile);
  await page.mouse.click(first.x, first.y);
  await tileset.getByLabel('Layout').selectOption('9');
  await tileset.getByRole('button', { name: 'Add a group from tile 1' }).click();
  const ladder = await cellPoint(picture, 3, 0, tile);
  await page.mouse.click(ladder.x, ladder.y);
  await tileset.getByLabel('Tag', { exact: true }).selectOption('ladder');
  await page.keyboard.press('Control+s');
  const set = JSON.parse(readFileSync(join(root, 'tilesets/ground.tileset.json'), 'utf8'));
  expect(set).toMatchObject({
    image: 'assets/tiles/ground.png',
    tileSize: 16,
    autotiles: [{ name: 'ground', layout: 9, first: 0 }],
  });
  expect(set.tags).toEqual({
    0: 'solid',
    1: 'solid',
    2: 'solid',
    3: 'ladder',
    4: 'solid',
    5: 'solid',
    6: 'solid',
    8: 'solid',
    9: 'solid',
    10: 'solid',
  });

  // The map: ground along the bottom two rows, a ladder, lava-like hazard, and markers.
  await page.getByRole('tab', { name: /level-1/ }).click();
  const map = editor.getByTestId('tilemap-canvas');
  await editor.getByRole('radio', { name: 'ground' }).click();
  await editor.getByRole('button', { name: 'Box (R)' }).click();
  await dragCells(page, map, 32, [0, 4], [9, 5]);
  const palette = editor.getByTestId('tile-palette');
  const paletteBox = (await palette.boundingBox())!;
  await page.mouse.click(paletteBox.x + paletteBox.width * (3.5 / 4), paletteBox.y + paletteBox.height / 6);
  await editor.getByRole('button', { name: 'Paint (B)' }).click();
  const rung = await cellPoint(map, 8, 4, 32);
  await page.mouse.click(rung.x, rung.y);
  await editor.getByRole('button', { name: /^Collision/ }).click();
  await editor.getByRole('radio', { name: 'hazard' }).click();
  const hazard = await cellPoint(map, 4, 2, 32);
  await page.mouse.click(hazard.x, hazard.y);
  await editor.getByRole('button', { name: /^Markers/ }).click();
  const start = await cellPoint(map, 1, 3, 32);
  await page.mouse.click(start.x, start.y);
  await editor.getByRole('radio', { name: 'Enemy' }).click();
  await editor.getByLabel('Name for new markers').fill('slime');
  const enemy = await cellPoint(map, 6, 3, 32);
  await page.mouse.click(enemy.x, enemy.y);
  await page.keyboard.press('Control+s');

  const saved = JSON.parse(readFileSync(join(root, 'levels/level-1.tilemap.json'), 'utf8'));
  // Off the map counts as ground, so the bottom row is the box's middle (tile 6, as the picture
  // is 4 tiles across) and the row above it the top (tile 2). The ground beside the ladder ends
  // there, and the cell under it gets a top.
  expect(saved.layers[1].cells).toEqual([40, 0, 7, 2, 1, 3, 1, 4, 1, 1, 8, 6, 1, 2, 1, 6]);
  expect(saved.collision).toEqual([24, 0, 1, 3, 35, 0]);
  expect(saved.markers).toEqual([
    { kind: 'player', column: 1, row: 3, name: '' },
    { kind: 'enemy', column: 6, row: 3, name: 'slime' },
  ]);

  writeFileSync(join(root, 'scripts/pyro.py'), GAME);
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('tilemap.load');
  await page.keyboard.press('F5');
  await page.getByRole('tab', { name: 'Output' }).click();
  const output = page.getByTestId('output');
  await expect(output).toContainText('enemy slime');
  await expect(output).toContainText('loaded true');
  await expect(output).toContainText('ground true 6');
  await expect(output).toContainText('hazard true');
  await expect(output).toContainText('ladder true');
  await expect(output).toContainText('start 48 80');
  await app.close();
});
