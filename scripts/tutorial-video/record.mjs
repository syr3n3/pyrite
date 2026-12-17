// Makes docs/images/tutorial.mp4 and the pictures in the guides, by using the built app the way
// docs/tutorial.md describes. Windows only. FFMPEG is the path of an ffmpeg program:
//   npm run build
//   FFMPEG=C:/tools/ffmpeg.exe node scripts/tutorial-video/record.mjs
// DRY=1 goes through the steps quickly, without waiting for the voice or making a video.
import { _electron as electron } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { Recorder, wait } from './recorder.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const IMAGES = join(ROOT, 'docs/images');
const ffmpeg = process.env.FFMPEG;
if (!ffmpeg) throw new Error('Set FFMPEG to the path of ffmpeg.');

const WALK = `# pyrite: sprite=Pyro

SPEED = 5

@when_flag_clicked
def walk():
    while timer() < 30:
        if key_pressed("right arrow"):
            change_x_by(SPEED)
        if key_pressed("left arrow"):
            change_x_by(-SPEED)
        if key_pressed("up arrow"):
            change_y_by(SPEED)
        if key_pressed("down arrow"):
            change_y_by(-SPEED)`;

const COIN = `# pyrite: sprite=Coin
import random

score = 0

@when_flag_clicked
def play():
    global score
    show_variable("score")
    while timer() < 30:
        if touching("Pyro"):
            score += 1
            go_to_xy(random.randint(-200, 200), random.randint(-140, 140))
    say(f"Time's up! You caught {score}.")`;

const work = mkdtempSync(join(tmpdir(), 'pyrite-video-'));
// Short and neutral, because it can be read in the video.
const projects = mkdtempSync(join(process.env.PUBLIC ?? tmpdir(), 'Games-'));
const userData = mkdtempSync(join(tmpdir(), 'pyrite-video-data-'));
writeFileSync(
  join(userData, 'settings.json'),
  JSON.stringify({ theme: 'dark', defaultProjectFolder: projects, autosaveSeconds: 5 }),
);
const app = await electron.launch({
  args: ['--force-device-scale-factor=1.5', ROOT],
  env: { ...process.env, PYRITE_USER_DATA: userData, NODE_ENV: 'production' },
});
const page = await app.firstWindow();
page.setDefaultTimeout(15000);
await page.waitForLoadState('domcontentloaded');

const r = new Recorder(app, page, work);
r.icon = `data:image/png;base64,${readFileSync(join(ROOT, 'resources/icon.png')).toString('base64')}`;

const button = (name) => page.getByRole('button', { name, exact: true });
const tree = (name) => page.getByRole('treeitem', { name, exact: !name.includes('.') }).first();
const tab = (name) => page.getByRole('tab', { name }).first();
const game = page.locator('iframe');
const code = page.locator('[data-testid=code-editor] .view-lines');
const keys = page.keyboard;

async function picture(name) {
  const file = join(work, `${name}.png`);
  await r.picture(file);
  await sharp(file)
    .resize(1440)
    .png({ palette: true, quality: 90 })
    .toFile(join(IMAGES, `${name}.png`));
}

async function hold(key, ms) {
  await keys.down(key);
  await wait(ms);
  await keys.up(key);
}

// Types a whole script into the open editor. Monaco indents new lines itself, so that is
// replaced by the indentation written here.
async function typeScript(text) {
  await r.click(code, { x: 0.4, y: 0.2 });
  await keys.press('Control+A');
  await keys.press('Delete');
  for (const [i, line] of text.split('\n').entries()) {
    if (i > 0) {
      await keys.press('Escape');
      await keys.press('Enter');
      await keys.press('Shift+Home');
      if (!line) await keys.press('Delete');
    }
    for (const part of line.match(/^ +|.{1,2}/g) ?? []) {
      await keys.insertText(part);
      await wait(26);
    }
  }
  await keys.press('Escape');
}

// Where most pixels of a colour are in the preview, in pixels.
async function find([red, green, blue], besides) {
  const image = sharp(await game.screenshot({ scale: 'css' }))
    .removeAlpha()
    .raw();
  const { data, info } = await image.toBuffer({ resolveWithObject: true });
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < data.length; i += 3) {
    const off = Math.abs(data[i] - red) + Math.abs(data[i + 1] - green) + Math.abs(data[i + 2] - blue);
    if (off > 40) continue;
    const x = (i / 3) % info.width;
    const y = Math.floor(i / 3 / info.width);
    if (besides && Math.hypot(x - besides.x, y - besides.y) < 42) continue;
    count++;
    sumX += x;
    sumY += y;
  }
  return count > 8 ? { x: sumX / count, y: sumY / count } : null;
}

// Only Pyro's shaded side has this colour. The coin's is on Pyro too.
const GOLD = [164, 126, 27];
const COIN_COLOR = [224, 179, 65];

// Walks to the coin again and again, as a player would.
async function catchCoins(ms) {
  const until = Date.now() + ms;
  const down = new Set();
  const set = async (key, on) => {
    if (on === down.has(key)) return;
    await (on ? keys.down(key) : keys.up(key));
    if (on) down.add(key);
    else down.delete(key);
  };
  while (Date.now() < until) {
    const pyro = await find(GOLD);
    const coin = await find(COIN_COLOR, pyro);
    const dx = pyro && coin ? coin.x - pyro.x : 0;
    const dy = pyro && coin ? coin.y - pyro.y : 0;
    await set('ArrowRight', dx > 8);
    await set('ArrowLeft', dx < -8);
    await set('ArrowDown', dy > 8);
    await set('ArrowUp', dy < -8);
  }
  for (const key of [...down]) await set(key, false);
}

async function cell(column, row) {
  const box = await page.getByTestId('map-canvas').boundingBox();
  const size = box.width / 18;
  return { x: box.x + (column + 0.5) * size, y: box.y + (row + 0.5) * size };
}

const top = { captionOnTop: true };

const steps = [
  [
    'Welcome to Pyrite. You write games in Python, and they run on Scratch.',
    () => r.card('Pyrite', 'Make Scratch games in Python'),
  ],
  ['This video goes through the whole app, and makes a small game on the way.'],
  [
    'This is the main page. The house button always brings you back here.',
    async () => {
      await r.card();
      await r.over(button('Projects'));
    },
  ],
  [
    'Examples has three finished games. Opening one makes a copy, so you can change anything.',
    async () => {
      await r.click(button('Examples'));
      await r.over(page.getByRole('img', { name: /Manor/ }));
      await wait(900);
      await picture('examples');
    },
  ],
  [
    'Learn has every guide, and works without internet.',
    async () => {
      await r.click(button('Learn'));
      await wait(600);
      await r.over(page.getByRole('navigation', { name: 'Help pages' }));
    },
  ],
  [
    "What's new lists the changes in each version. Pyrite updates itself from GitHub.",
    () => r.click(page.getByRole('navigation', { name: 'Main page' }).getByRole('button', { name: /What's new/ })),
  ],
  [
    "Let's make a project. Choose Blank 2D, and give it a name.",
    async () => {
      await r.click(button('Projects'));
      await r.click(page.getByRole('radio', { name: /Blank 2D/ }));
      await r.click(page.getByLabel('Project name'));
      await keys.press('Control+A');
      await r.type('CoinCatcher', 70);
    },
  ],
  [
    'Then press Create project.',
    async () => {
      await r.click(button('Create project'));
      await page.getByTestId('project-panel').waitFor();
    },
  ],
  [
    'On the left are your sprites, scripts and files.',
    () => r.over(page.getByTestId('project-panel'), 700, { y: 0.3 }),
  ],
  [
    'The game runs on the right. Below it, the Inspector changes the sprite you selected.',
    async () => {
      await r.over(game);
      await wait(900);
      await r.click(tree('Pyro'));
      await r.over(page.getByLabel('Rotation style'));
    },
    top,
  ],
  [
    'Drag the lines between panels to resize them, and double-click to put them back.',
    async () => {
      const line = page.getByRole('separator').first();
      await r.over(line);
      await r.drag({ x: 380, y: 380 });
      await wait(300);
      await r.drag({ x: 250, y: 380 });
      await r.click(undefined, { twice: true });
    },
    top,
  ],
  [
    'These buttons hide and show the panels.',
    async () => {
      for (const name of [
        'Bottom panel (Ctrl+J)',
        'Project panel (Ctrl+B)',
        'Project panel (Ctrl+B)',
        'Bottom panel (Ctrl+J)',
      ])
        await r.click(button(name));
    },
  ],
  [
    'Press F5, or the play button, to start the game. Pyro walks with the arrow keys.',
    async () => {
      await r.click(button('Play (F5)'));
      await wait(1500);
      await r.click(game, { x: 0.3, y: 0.8 });
      await hold('ArrowRight', 900);
      await hold('ArrowLeft', 900);
    },
  ],
  [
    'Now some Python. Double-click a script to open it.',
    async () => {
      await r.click(button('Stop (Shift+F5)'));
      await r.click(tree('pyro.py'), { twice: true });
      await code.waitFor();
    },
  ],
  [
    'This loop runs once for every frame, for thirty seconds, and moves Pyro while a key is held.',
    () => typeScript(WALK),
    top,
  ],
  [
    'Suggestions appear while you type. Hold the mouse over a name to see what it does, and which block it becomes.',
    async () => {
      await r.over(code.getByText('change_x_by').first(), 700, { x: 0.3 });
      await wait(2500);
      await picture('hover');
    },
    top,
  ],
  [
    'Play it again, and walk in every direction.',
    async () => {
      await keys.press('F5');
      await wait(1200);
      await r.click(game, { x: 0.8, y: 0.85 });
      await hold('ArrowUp', 600);
      await hold('ArrowRight', 600);
      await hold('ArrowDown', 900);
      await hold('ArrowLeft', 900);
    },
  ],
  [
    'Press Split to see the same script as blocks and Python, side by side.',
    async () => {
      await keys.press('Shift+F5');
      await r.click(page.getByRole('radio', { name: 'Split' }).or(button('Split')).or(tab('Split')).first());
      await page.locator('.blocklyBlockCanvas .blocklyDraggable').first().waitFor();
      await wait(800);
      await picture('split');
    },
    top,
  ],
  [
    'You can change either one. Make the speed eight in the blocks, and the Python follows.',
    async () => {
      const five = page.locator('.blocklyBlockCanvas text').filter({ hasText: /^5$/ }).first();
      await r.click(five);
      await wait(300);
      await keys.press('Control+A');
      await r.type('8', 200);
      await keys.press('Enter');
      await wait(700);
      await r.over(code.getByText('SPEED').first());
    },
    top,
  ],
  [
    'Now a coin to catch. Press plus, choose Sprite, and call it Coin.',
    async () => {
      await r.click(page.getByRole('radio', { name: 'Python' }).or(button('Python')).or(tab('Python')).first());
      await r.click(button('Add to project'));
      await r.click(page.getByRole('menuitem', { name: 'Sprite...' }));
      await wait(300);
      await keys.press('Control+A');
      await r.type('Coin', 110);
      await r.click(button('Add'));
    },
    top,
  ],
  ['To use your own picture or sound, drag the file from Explorer onto the sprite.', () => r.over(tree('Coin'))],
  [
    'When Pyro touches the coin, the score goes up and the coin jumps to another place.',
    async () => {
      await r.cut(async () => {
        await page.getByRole('treeitem', { name: 'coin.py' }).last().dblclick();
        await tab('coin.py').waitFor();
        await wait(700);
      });
      await typeScript(COIN);
    },
    top,
  ],
  [
    "Let's play it.",
    async () => {
      await keys.press('F5');
      await wait(1300);
      await r.click(game, { x: 0.92, y: 0.9 });
    },
  ],
  [
    'That is a whole game: walk to the coin, score a point, and find it again before the time is up.',
    () => catchCoins(11000),
  ],
  [
    'Variables shows every value while the game runs. Performance shows if it keeps up with its frame rate.',
    async () => {
      await r.click(tab('Variables'));
      await wait(2200);
      await r.click(tab('Performance'));
      await wait(2200);
      await picture('editor');
    },
    top,
  ],
  [
    'Select the coin, and change its size in the Inspector. No code needed.',
    async () => {
      await keys.press('Shift+F5');
      await r.click(tree('Coin'));
      const size = page.getByRole('spinbutton', { name: /Size/ }).or(page.getByLabel(/^Size/)).first();
      await r.click(size);
      await keys.press('Control+A');
      await r.type('60', 150);
      await keys.press('Enter');
    },
    top,
  ],
  [
    "If something is wrong, it's underlined, and Problems explains it. Often there is a fix to click.",
    async () => {
      await r.click(tab('pyro.py'));
      await r.click(code.getByText('change_y_by').first(), { twice: true, x: 0.3 });
      await r.type('chnge_y_by', 70);
      await keys.press('Escape');
      await r.click(tab(/Problems/));
      await wait(1200);
      await picture('problems');
    },
    top,
  ],
  [
    'Control Z takes it back.',
    async () => {
      await r.cut(async () => {
        await code.getByText('chnge_y_by').first().click();
        const fixed = async () => (await code.innerText()).match(/change_y_by\(/g)?.length === 2;
        for (let i = 0; i < 30 && !(await fixed()); i++) {
          await keys.press('Control+Z');
          await wait(120);
        }
        if (!(await fixed())) throw new Error('The script was not put back.');
      });
    },
    top,
  ],
  [
    'Control Shift P finds any command, and Control P any file.',
    async () => {
      await keys.press('Control+Shift+P');
      await wait(400);
      await r.type('export', 110);
      await wait(900);
      await keys.press('Escape');
    },
  ],
  [
    'Templates start you off with a whole game. Go back to the main page and choose 2D Platformer.',
    async () => {
      await r.click(button('Close the project and go to the main page'));
      await page.getByLabel('Project name').waitFor();
      await wait(400);
      await picture('hub');
      await r.click(page.getByRole('radio', { name: /2D Platformer/ }));
      await r.click(page.getByLabel('Project name'));
      await keys.press('Control+A');
      await r.type('Jumper', 90);
    },
  ],
  [
    'Next asks a few questions, like how many lives, and whether there is music.',
    async () => {
      await r.click(button('Next'));
      await r.click(page.getByLabel('Lives'));
      await keys.press('Control+A');
      await r.type('5', 90);
      await r.click(button('Create project'));
      await page.getByTestId('project-panel').waitFor();
    },
  ],
  [
    'Press F5 and play. The hero, the slimes and the levels are all yours to change.',
    async () => {
      await keys.press('F5');
      await page
        .getByTestId('output')
        .getByText(/Running/)
        .waitFor({ timeout: 30_000 });
      await r.click(page.frameLocator('iframe').locator('canvas').first());
      await hold('ArrowRight', 1200);
      await keys.down('ArrowRight');
      await hold(' ', 400);
      await wait(700);
      await keys.up('ArrowRight');
      await wait(600);
      await keys.press('Shift+F5');
    },
  ],
  [
    'Pyrite makes 3D games too. Go back to the main page and choose 3D Sector.',
    async () => {
      await r.click(button('Close the project and go to the main page'));
      await page.getByLabel('Project name').waitFor();
      await r.click(page.getByRole('radio', { name: /3D Sector/ }));
      await r.click(page.getByLabel('Project name'));
      await keys.press('Control+A');
      await r.type('Keep', 90);
      await r.click(button('Next'));
      await r.click(button('Create project'));
      await page.getByTestId('project-panel').waitFor();
    },
  ],
  [
    'Levels are drawn in the map editor.',
    async () => {
      await r.click(tree('1-ember-keep.map'), { twice: true });
      await page.getByTestId('map-canvas').waitFor();
      await r.click(button('Fit to window'));
      await picture('map');
    },
    top,
  ],
  [
    'Pick a material and paint with it. Here is a new room, in a few strokes.',
    async () => {
      await r.click(
        page
          .getByRole('radio', { name: /Draw a box/ })
          .or(page.getByRole('button', { name: /Draw a box/ }))
          .first(),
      );
      const from = await cell(13, 11);
      await r.glide(from.x, from.y);
      await r.drag(await cell(16, 14));
    },
    top,
  ],
  [
    'Things are enemies, pickups and decorations. Choose one, and click the map.',
    async () => {
      await keys.press('t');
      await r.click(page.getByRole('button', { name: 'medkit', exact: true }));
      const at = await cell(3, 3);
      await r.glide(at.x, at.y);
      await r.click();
    },
    top,
  ],
  [
    'Play from here starts the game in any cell.',
    async () => {
      await keys.press('p');
      const at = await cell(3, 2);
      await r.glide(at.x, at.y);
      await r.click();
      await wait(2500);
    },
    top,
  ],
  [
    'Walk with W, A, S and D, and fire with the space bar.',
    async () => {
      await r.click(game, { x: 0.9, y: 0.4 });
      await hold('w', 1000);
      await hold('d', 500);
      await hold('w', 700);
      await hold(' ', 300);
      await hold('a', 900);
      await hold('w', 1200);
      await picture('3d');
    },
  ],
  [
    'When your game is ready, open the Build menu.',
    async () => {
      await keys.press('Shift+F5');
      await r.click(page.getByRole('button', { name: /^Build/ }));
    },
  ],
  [
    'Export it for Scratch, as a web page that runs anywhere, or as a Windows game.',
    async () => {
      for (const name of [/Scratch/, /web page/, /Windows game/]) {
        await r.over(page.getByRole('menuitem', { name }).first(), 400);
        await wait(700);
      }
      await app.evaluate(
        ({ dialog }, filePath) => {
          dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
        },
        join(projects, 'Keep.sb3'),
      );
      await r.click(page.getByRole('menuitem', { name: /Scratch/ }).first());
      await page.getByText('Export finished').waitFor({ timeout: 60000 });
    },
  ],
  [
    'On Scratch, make a project, choose File, and load this file from your computer.',
    async () => {
      await wait(800);
      await picture('export');
    },
  ],
  [
    'In Settings you can change the theme, the size of everything, and automatic updates.',
    async () => {
      await keys.press('Escape');
      await wait(300);
      await r.click(button('Settings (Ctrl+,)'));
      await wait(500);
      await r.click(page.getByRole('radio', { name: 'Light' }).or(button('Light')).first());
      await wait(900);
      await r.over(page.getByText('Get new versions from GitHub automatically'));
      await wait(600);
      await picture('settings');
    },
  ],
  [
    'When an update is ready, a button appears at the bottom. Pyrite restarts with the new version.',
    async () => {
      await keys.press('Escape');
      await r.over(page.getByTestId('status-bar'));
    },
    top,
  ],
  [
    'Press F1 for help at any time. The tutorial there has all of this in writing.',
    async () => {
      await keys.press('F1');
      await wait(1600);
    },
  ],
  ['Now go and make something.', () => r.card('Pyrite', 'Now make something')],
];

try {
  await r.play(steps);
  if (!process.env.DRY) await r.finish(ffmpeg, join(IMAGES, 'tutorial.mp4'));
} catch (err) {
  await page.screenshot({ path: join(work, 'failed.png') }).catch(() => undefined);
  console.error(`Stopped. See ${join(work, 'failed.png')}`);
  throw err;
} finally {
  await app.close();
  for (const folder of [projects, userData]) rmSync(folder, { recursive: true, force: true });
}
console.warn(`Frames and pictures are in ${work}`);
