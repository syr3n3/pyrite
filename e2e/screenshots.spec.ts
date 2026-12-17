import { expect, test, type Page } from '@playwright/test';
import axeCore from 'axe-core';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { encodeWav } from '../src/renderer/assets/audio';
import {
  codeText,
  createProject,
  launchApp,
  openScript,
  pickFile,
  projectRoot,
  typeAtEnd,
  weatherExtension,
} from './app';
import { formatTilemap, formatTileset, newTilemap, type MapLayer } from '../src/shared/tilemap/format';

// A falling, fading tone, so the waveform has some shape.
function zap(): Buffer {
  const data = new Float32Array(44100).map((_, i) => {
    const t = i / 44100;
    return 0.8 * Math.exp(-3 * t) * Math.sin(2 * Math.PI * (900 * t - 350 * t * t)) * (1 + 0.3 * Math.sin(60 * t));
  });
  return Buffer.from(encodeWav({ data, rate: 44100 }));
}

const outDir = resolve(__dirname, '../docs/screenshots');

async function setTheme(page: Page, theme: 'dark' | 'light') {
  await page.evaluate((t) => window.pyrite.invoke('settings:update', { theme: t }), theme);
  await page.reload();
  await page.waitForSelector(`html[data-theme="${theme}"]`);
  // Let fonts settle so screenshots don't capture fallback glyphs.
  await page.evaluate(() => document.fonts.ready);
}

// What axe finds wrong on the screen: contrast, names, roles, focus. Monaco and Blockly look after
// themselves, and the game's frame belongs to the game.
async function accessibilityProblems(page: Page): Promise<string[]> {
  await page.evaluate(axeCore.source);
  return page.evaluate(async () => {
    const { violations } = await (window as unknown as { axe: typeof axeCore }).axe.run(
      { exclude: [['.monaco-editor'], ['.injectionDiv'], ['iframe']] },
      { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'], iframes: false },
    );
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} ${n.failureSummary ?? ''}`));
  });
}

// Waits for pictures, and for open/close transitions so a dialog isn't captured halfway through fading in.
// The platformer's characters in a 4 by 2 grid of 28-pixel frames, 2 pixels apart.
async function characterSheet(): Promise<Buffer> {
  const assets = resolve('resources/templates/2d-platformer/assets');
  const frames = ['hero-1', 'hero-2', 'hero-jump', 'hero-1', 'slime-1', 'slime-2', 'coin'];
  return sharp({ create: { width: 122, height: 62, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(
      frames.map((f, i) => ({
        input: join(assets, `${f}.png`),
        left: 2 + (i % 4) * 30,
        top: 2 + Math.floor(i / 4) * 30 + (f === 'coin' ? 4 : f.startsWith('slime') ? 6 : 0),
      })),
    )
    .png()
    .toBuffer();
}

// A tileset of the platformer's pictures and a small level drawn with it, written straight to
// the project.
async function writeTilemapLevel(root: string): Promise<void> {
  const assets = resolve('resources/templates/2d-platformer/assets');
  const names = ['grass', 'dirt', 'brick', 'spikes', 'coin', 'flag'];
  const picture = await sharp({
    create: { width: 192, height: 32, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(
      names.map((n, i) => ({
        input: join(assets, `${n}.png`),
        left: i * 32 + (n === 'coin' ? 6 : n === 'flag' ? 2 : 0),
        top: n === 'coin' ? 6 : 0,
      })),
    )
    .png()
    .toBuffer();
  for (const folder of ['assets/tiles', 'tilesets', 'levels']) mkdirSync(join(root, folder), { recursive: true });
  writeFileSync(join(root, 'assets/tiles/platformer.png'), picture);
  writeFileSync(
    join(root, 'tilesets/platformer.tileset.json'),
    formatTileset({
      image: 'assets/tiles/platformer.png',
      tileSize: 32,
      tags: { 0: 'solid', 1: 'solid', 3: 'hazard', 4: 'coin' },
      customTags: ['coin'],
      autotiles: [],
    }),
  );
  const map = newTilemap('tilesets/platformer.tileset.json', 20, 10);
  const [background, art] = map.layers as [MapLayer, MapLayer];
  const put = (cells: number[], column: number, row: number, tile: number) => (cells[row * 20 + column] = tile);
  for (let c = 0; c < 20; c++) {
    put(art.cells, c, 8, c === 10 || c === 11 ? 0 : 1);
    put(art.cells, c, 9, 2);
  }
  put(art.cells, 10, 9, 4);
  put(art.cells, 11, 9, 4);
  for (let r = 3; r < 8; r++) for (let c = 14; c < 18; c++) put(background.cells, c, r, 3);
  for (let c = 4; c < 9; c++) {
    put(art.cells, c, 5, 3);
    map.collision[5 * 20 + c] = 2;
  }
  for (let c = 5; c < 8; c++) put(art.cells, c, 4, 5);
  put(art.cells, 18, 7, 6);
  map.markers.push(
    { kind: 'player', column: 1, row: 7, name: '' },
    { kind: 'enemy', column: 12, row: 7, name: 'slime' },
    { kind: 'enemy', column: 6, row: 3, name: 'bat' },
  );
  writeFileSync(join(root, 'levels/castle.tilemap.json'), formatTilemap(map));
}

async function shot(page: Page, name: string) {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete || i.loading === 'lazy'));
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
  await page.screenshot({ path: `${outDir}/${name}.png` });
  expect.soft(await accessibilityProblems(page), name).toEqual([]);
}

for (const theme of ['dark', 'light'] as const) {
  test(`screenshots in ${theme} theme`, async () => {
    // These paths are in the pictures, so they shouldn't have anybody's name in them.
    const projects = mkdtempSync(join(process.env['PUBLIC'] ?? tmpdir(), 'Games-'));
    const { app, page } = await launchApp({ settings: { defaultProjectFolder: projects } });
    await setTheme(page, theme);
    await shot(page, `hub-${theme}`);
    for (const name of ['Examples', 'Learn', "What's new"]) {
      await page.getByRole('navigation', { name: 'Main page' }).getByRole('button', { name }).click();
      await shot(page, `${name.toLowerCase().replace(/\W+/g, '-')}-${theme}`);
    }
    await page.getByRole('button', { name: 'Projects' }).click();

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByTestId('settings-dialog').waitFor();
    await shot(page, `settings-${theme}`);
    await page.keyboard.press('Escape');

    await page.getByRole('radio', { name: '2D Platformer' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await shot(page, `setup-wizard-${theme}`);
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('radio', { name: 'Blank 2D' }).click();

    await createProject(page);
    await openScript(page);
    await page.keyboard.press('Control+Shift+P');
    await shot(page, `commands-${theme}`);
    await page.keyboard.press('Escape');
    await shot(page, `editor-${theme}`);

    // A typo, with its problem listed and the block's documentation open.
    await typeAtEnd(page, 'mvoe(5)');
    await page.getByTestId('problems').waitFor();
    await page
      .locator('[data-testid=code-editor] .view-line span span', { hasText: /^say_for_secs$/ })
      .first()
      .hover();
    await page.locator('.monaco-hover:not(.hidden) img').waitFor();
    await shot(page, `editor-hover-${theme}`);
    // Typing is undone in word-sized steps.
    for (let i = 0; i < 10 && (await codeText(page)).includes('mvoe'); i++) await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+s');

    // The starter game running, with its speech bubble on the stage.
    await page.keyboard.press('F5');
    await page
      .getByTestId('output')
      .getByText(/Built in/)
      .waitFor();
    // The speech bubble is drawn on the stage canvas, which has nothing to wait on.
    await page.waitForTimeout(700);
    await shot(page, `preview-${theme}`);
    await page.getByRole('tab', { name: 'Performance' }).click();
    await page.getByTestId('performance').waitFor();
    await page.waitForTimeout(1500);
    await shot(page, `performance-${theme}`);
    await page.keyboard.press('Shift+F5');

    // The same script as blocks, and side by side with the toolbox open.
    await page.getByRole('radio', { name: 'Blocks', exact: true }).click();
    await page.locator('.blocklySvg .blocklyDraggable').first().waitFor();
    await shot(page, `blocks-${theme}`);
    await page.getByRole('radio', { name: 'Split', exact: true }).click();
    await page.locator('.blocklyToolboxCategory', { hasText: 'Control' }).click();
    await shot(page, `split-${theme}`);
    await page.getByRole('radio', { name: 'Python', exact: true }).click();

    await page.getByRole('button', { name: 'Build' }).click();
    await shot(page, `build-menu-${theme}`);
    await page.getByRole('menuitem', { name: 'Build settings' }).click();
    await shot(page, `build-settings-${theme}`);
    await page.keyboard.press('Escape');
    const exported = join(projects, 'My Game.sb3');
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, exported);
    await page.getByRole('button', { name: 'Build' }).click();
    await page.getByRole('menuitem', { name: 'Export for Scratch (.sb3)' }).click();
    await page.getByTestId('export-dialog').getByRole('button', { name: 'Done' }).waitFor();
    await shot(page, `export-${theme}`);
    await page.keyboard.press('Escape');

    // A costume with its sprite in the Inspector, and the menu for adding more.
    const row = (name: string) => page.getByRole('treeitem', { name, exact: true }).first();
    await row('Costumes 1').click();
    await row('pyro').dblclick();
    await page.getByTestId('costume-image').locator('img').waitFor();
    await shot(page, `costume-${theme}`);
    await row('Pyro').click({ button: 'right' });
    await shot(page, `sprite-menu-${theme}`);
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('menuitem', { name: 'Add sound...' }).click();
    await (await picker).setFiles({ name: 'zap.wav', mimeType: 'audio/wav', buffer: zap() });
    await row('Sounds 1').click();
    await row('zap').dblclick();
    const wave = (await page.getByRole('img', { name: 'Waveform' }).boundingBox())!;
    await page.mouse.move(wave.x + wave.width * 0.1, wave.y + 20);
    await page.mouse.down();
    await page.mouse.move(wave.x + wave.width * 0.45, wave.y + 20);
    await page.mouse.up();
    await shot(page, `sound-${theme}`);

    await page.getByRole('button', { name: 'Close the project and go to the main page' }).click();
    await page.getByRole('list', { name: 'Recent projects' }).waitFor();
    await shot(page, `hub-recent-${theme}`);

    await page.getByRole('radio', { name: '3D Sector' }).click();
    await createProject(page, 'Keep');
    await page.getByRole('treeitem', { name: '1-ember-keep.map' }).dblclick();
    await page.getByRole('button', { name: 'Fit to window' }).click();
    await shot(page, `map-editor-${theme}`);
    await page
      .getByTestId('map-editor')
      .getByRole('button', { name: /^Things/ })
      .click();
    await shot(page, `map-things-${theme}`);

    // A platformer hero's run animation, open in the Inspector.
    await page.getByRole('button', { name: 'Close the project and go to the main page' }).click();
    await page.getByRole('radio', { name: '2D Platformer' }).click();
    await createProject(page, 'Jumper');
    await page.getByRole('treeitem', { name: 'Hero', exact: true }).first().click();
    const inspector = page.getByTestId('inspector-panel');
    await inspector.getByRole('button', { name: 'Add an animation' }).click();
    await inspector.getByLabel('Animation name').fill('run');
    await inspector.getByLabel('Animation name').press('Enter');
    await inspector.getByLabel('Add a frame').selectOption('hero-2');
    await inspector.getByLabel('Frames per second').fill('10');
    await inspector.getByRole('heading', { name: 'Animations' }).evaluate((h) => h.scrollIntoView({ block: 'start' }));
    await shot(page, `animations-${theme}`);

    // The hero's costume opened in the art editor, with a second frame faintly behind.
    const hero = page.getByRole('treeitem', { name: 'Hero', exact: true }).first();
    if ((await hero.getAttribute('aria-expanded')) === 'false') await hero.press('ArrowRight');
    await page.getByRole('treeitem', { name: 'Costumes 3', exact: true }).click();
    await page.getByRole('treeitem', { name: 'hero-2', exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Edit as pixel art' }).click();
    const art = page.getByTestId('art-editor');
    await art.getByRole('button', { name: 'Copy this frame' }).click();
    await art.getByRole('button', { name: 'Show the frame before, faintly' }).click();
    await art.getByRole('button', { name: 'Move (V)' }).click();
    const canvas = (await art.getByTestId('art-canvas').boundingBox())!;
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    await page.mouse.down();
    await page.mouse.move(canvas.x + canvas.width / 2 + canvas.width / 10, canvas.y + canvas.height / 2, { steps: 4 });
    await page.mouse.up();
    await art.getByRole('button', { name: 'Pencil (B)' }).click();
    await shot(page, `art-editor-${theme}`);
    // Saved, or closing the app would ask about the changes.
    await page.keyboard.press('Control+s');

    // A sprite sheet of the template's characters, with the grid guessed and one frame left out.
    await page.getByRole('button', { name: 'Add to project' }).click();
    await page.getByRole('menuitem', { name: 'Frames from a sprite sheet...' }).click();
    const slicer = page.getByTestId('slicer-dialog');
    await slicer
      .getByTestId('sheet-input')
      .setInputFiles({ name: 'characters.png', mimeType: 'image/png', buffer: await characterSheet() });
    const sheetBox = (await slicer.getByTestId('sheet-canvas').boundingBox())!;
    await page.mouse.click(sheetBox.x + sheetBox.width * 0.9, sheetBox.y + sheetBox.height * 0.25);
    await shot(page, `slicer-${theme}`);
    await page.keyboard.press('Escape');

    // A level drawn with the template's tiles, with the collision layer and markers showing.
    await writeTilemapLevel(await projectRoot(page));
    await page.getByRole('treeitem', { name: 'castle', exact: true }).dblclick();
    const tilemap = page.getByTestId('tilemap-editor');
    await expect(tilemap.getByTestId('tile-palette')).toBeVisible();
    await shot(page, `tilemap-${theme}`);
    await tilemap.getByRole('button', { name: 'Tileset', exact: true }).click();
    const tileset = page.getByTestId('tileset-editor');
    const tiles = (await tileset.getByTestId('tileset-canvas').boundingBox())!;
    await page.mouse.click(tiles.x + tiles.width * (3.5 / 6), tiles.y + tiles.height / 2);
    await shot(page, `tileset-${theme}`);

    // The sound effect maker on a power-up, and the music editor on one of the library's loops.
    await page.getByRole('button', { name: 'Add to project' }).click();
    await page.getByRole('menuitem', { name: 'Sound effect...' }).click();
    const maker = page.getByTestId('sound-maker');
    await maker.getByRole('radio', { name: 'Power-up' }).click();
    await shot(page, `sounds-${theme}`);
    await maker.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Add to project' }).click();
    await page.getByRole('menuitem', { name: 'Music...' }).click();
    const newSong = page.getByTestId('new-song-dialog');
    await newSong.getByLabel('Name').fill('adventure');
    await newSong.getByLabel('Start from').selectOption({ label: 'The adventure loop' });
    await newSong.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByTestId('song-roll')).toBeVisible();
    await shot(page, `music-${theme}`);

    // The backpack with the hero, a costume and a script in it, beside the ready-made scripts.
    for (const name of [/^Hero$/, /^hero-jump$/, /^hero\.py/]) {
      await page.getByRole('treeitem', { name }).first().click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Put in backpack' }).click();
    }
    await page.getByRole('tab', { name: 'Backpack' }).click();
    await expect(page.getByTestId('backpack-item')).toHaveCount(3);
    await shot(page, `backpack-${theme}`);

    // The extensions manager with the example extension installed.
    await pickFile(app, await weatherExtension());
    await page.getByRole('button', { name: 'Extensions' }).click();
    const manager = page.getByTestId('extensions-dialog');
    await manager.getByRole('button', { name: 'Install from a file...' }).click();
    await expect(manager.getByTestId('extension-details')).toContainText('Rainy day');
    await expect(manager.getByTestId('extension-details').locator('img').first()).toBeVisible();
    await shot(page, `extensions-${theme}`);
    await manager.getByRole('button', { name: 'Done' }).click();
    await app.close();
    rmSync(projects, { recursive: true, force: true });
  });
}
