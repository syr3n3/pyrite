import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeText, createProject, launchApp, openScript, projectRoot } from './app';

// The sample rate and number of samples in a 16-bit mono WAV file.
const wavInfo = (file: string) => {
  const bytes = readFileSync(file);
  return { rate: bytes.readUInt32LE(24), samples: bytes.readUInt32LE(40) / 2 };
};

// Matches the song editor: steps are 18 pixels wide, notes 12 high from C7 down, drums 26.
async function clickNote(page: Page, step: number, row: number, height: number, toStep = step) {
  const box = (await page.getByTestId('song-roll').boundingBox())!;
  const y = box.y + (row + 0.5) * height;
  await page.mouse.move(box.x + (step + 0.5) * 18, y);
  await page.mouse.down();
  await page.mouse.move(box.x + (toStep + 0.5) * 18, y, { steps: 4 });
  await page.mouse.up();
}

const GAME = `# pyrite: sprite=Pyro

@when_flag_clicked
def start():
    start_sound("coin")
    start_sound("laser-1")
    start_sound("theme")
    print("sounds ok")
`;

test('making sound effects and music for a sprite', async () => {
  const { app, page } = await launchApp();
  await createProject(page, 'Noisy');
  const root = await projectRoot(page);
  const pyro = () => JSON.parse(readFileSync(join(root, 'sprites/Pyro/sprite.json'), 'utf8'));
  const sounds = () => pyro().sounds.map((s: { name: string }) => s.name);

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Sound effect...' }).click();
  const maker = page.getByTestId('sound-maker');
  await maker.getByLabel('Add sounds to').selectOption({ label: 'Pyro' });
  await maker.getByRole('radio', { name: 'Coin' }).click();
  await maker.getByRole('radio', { name: 'Sine' }).click();
  await maker.getByLabel('Sound name').fill('coin');
  await maker.getByRole('button', { name: 'Add to Pyro' }).click();
  await expect(maker.getByRole('status')).toHaveText('Added coin to Pyro.');
  await maker.getByRole('radio', { name: 'Library' }).click();
  await maker.getByRole('button', { name: 'Add laser-1' }).click();
  await expect(maker.getByRole('status')).toHaveText('Added laser-1 to Pyro.');
  await maker.getByRole('button', { name: 'Done' }).click();
  await expect.poll(sounds).toEqual(expect.arrayContaining(['coin', 'laser-1']));
  const coin = pyro().sounds.find((s: { name: string }) => s.name === 'coin');
  expect(coin).toMatchObject({ file: 'assets/sounds/coin.wav', rate: 22050 });
  expect(wavInfo(join(root, coin.file))).toEqual({ rate: 22050, samples: coin.sampleCount });

  await page.getByRole('button', { name: 'Add to project' }).click();
  await page.getByRole('menuitem', { name: 'Music...' }).click();
  const dialog = page.getByTestId('new-song-dialog');
  await dialog.getByLabel('Name').fill('Theme');
  await dialog.getByRole('button', { name: 'Create' }).click();
  const editor = page.getByTestId('song-editor');
  await expect(editor).toBeVisible();
  await expect(page.getByRole('treeitem', { name: 'theme' })).toBeVisible();

  // C5 for a beat, then E5 for half a beat; a C5 dragged up to make a G5.
  await clickNote(page, 0, 96 - 72, 12, 3);
  await editor.getByLabel('Length of new notes').selectOption('2');
  await clickNote(page, 4, 96 - 76, 12);
  await clickNote(page, 8, 96 - 72, 12);
  const box = (await page.getByTestId('song-roll').boundingBox())!;
  await page.mouse.move(box.x + 8.5 * 18, box.y + (96 - 72 + 0.5) * 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 8.5 * 18, box.y + (96 - 79 + 0.5) * 12, { steps: 4 });
  await page.mouse.up();

  // Kicks on the beat and a snare, on the drum track.
  await editor.getByRole('button', { name: /^Drums/ }).click();
  await clickNote(page, 0, 0, 26, 0);
  await clickNote(page, 8, 0, 26);
  await clickNote(page, 4, 1, 26);
  await editor.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
  await editor.getByRole('button', { name: 'Redo (Ctrl+Y)' }).click();
  await editor.getByLabel('Tempo in beats a minute').fill('140');
  await editor.getByLabel('Tempo in beats a minute').press('Tab');
  await page.keyboard.press('Control+s');

  await expect.poll(() => existsSync(join(root, 'assets/music/theme.wav'))).toBe(true);
  const song = JSON.parse(readFileSync(join(root, 'music/theme.pysong'), 'utf8'));
  expect(song.tempo).toBe(140);
  expect(song.tracks[0].notes).toEqual([
    [0, 4, 72],
    [4, 2, 76],
    [8, 2, 79],
  ]);
  expect(song.tracks[2].notes).toEqual([
    [0, 1, 0],
    [4, 1, 1],
    [8, 1, 0],
  ]);
  // Four bars at 140 beats a minute.
  expect(wavInfo(join(root, 'assets/music/theme.wav'))).toEqual({
    rate: 22050,
    samples: Math.round(((16 * 60) / 140) * 22050),
  });

  await editor.getByLabel('Add the song to').selectOption({ label: 'Pyro' });
  await editor.getByRole('button', { name: 'Add as a sound' }).click();
  await expect(editor.getByRole('status')).toContainText('start_sound("theme")');
  await expect.poll(sounds).toContain('theme');

  writeFileSync(join(root, 'scripts/pyro.py'), GAME);
  await openScript(page);
  await expect.poll(() => codeText(page)).toContain('start_sound("theme")');
  await page.keyboard.press('F5');
  await page.getByRole('tab', { name: 'Output' }).click();
  await expect(page.getByTestId('output')).toContainText('sounds ok');
  await app.close();
});
