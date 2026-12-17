// Draws the 3D template's pictures, and makes the templates' sounds and those of the Rocket
// Shooter example. The 2D templates' pictures come from npm run art. Run it after changing
// anything here: node scripts/template-art.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../resources/templates');

const COLORS = {
  k: '#1d1a22',
  w: '#f4efe4',
  s: '#e8b98c',
  b: '#3f6fb5',
  B: '#2b4c80',
  g: '#57a64a',
  G: '#3a7a35',
  l: '#a5dd6b',
  y: '#f2c94c',
  Y: '#b98a1f',
  r: '#d2453d',
  R: '#8c2a2a',
  n: '#7a5236',
  N: '#4f3424',
  c: '#b9bcc6',
  C: '#7b7f8c',
  D: '#50535f',
  o: '#f08a3c',
  p: '#8a5fc4',
  P: '#5b3a8c',
  t: '#4fb3c9',
};

function random(seed) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const times = (color, k) => color.map((v) => clamp(v * k));

function save(file, bytes) {
  const path = join(ROOT, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

async function writePixels(file, width, height, pixelAt, scale) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = pixelAt(x, y);
      if (c) pixels.set([...c, 255], (y * width + x) * 4);
    }
  }
  const image = sharp(pixels, { raw: { width, height, channels: 4 } });
  save(
    file,
    await image
      .resize(width * scale, height * scale, { kernel: 'nearest' })
      .png({ compressionLevel: 9 })
      .toBuffer(),
  );
}

// Every picture also gets a plain version for the "outlines" art style: the same shape, light
// inside and outlined in the dark colour, to draw over. "x/assets/a.png" goes to
// "x/art-outline/assets/a.png", which a new project copies over the finished one.
async function savePixels(file, width, height, pixelAt, scale = 1) {
  await writePixels(file, width, height, pixelAt, scale);
  const filled = (x, y) => x >= 0 && y >= 0 && x < width && y < height && !!pixelAt(x, y);
  const edge = (x, y) => !filled(x - 1, y) || !filled(x + 1, y) || !filled(x, y - 1) || !filled(x, y + 1);
  const plain = (x, y) => (!filled(x, y) ? null : edge(x, y) ? rgb(COLORS.k) : rgb(COLORS.w));
  await writePixels(file.replace('/assets/', '/art-outline/assets/'), width, height, plain, scale);
}

// A picture written as rows of letters from COLORS. A dark outline is added around it.
async function saveDrawing(file, rows, { scale = 2, outline = true } = {}) {
  const width = Math.max(...rows.map((r) => r.length)) + (outline ? 2 : 0);
  const height = rows.length + (outline ? 2 : 0);
  const shift = outline ? 1 : 0;
  const at = (x, y) => COLORS[rows[y - shift]?.[x - shift]];
  await savePixels(
    file,
    width,
    height,
    (x, y) => {
      const c = at(x, y);
      if (c) return rgb(c);
      const beside = at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1);
      return outline && beside ? rgb(COLORS.k) : null;
    },
    scale,
  );
}

// --- Wall textures and tiles ---

function noise(seed, size) {
  const next = random(seed);
  const cells = Array.from({ length: size * size }, next);
  return (x, y) => cells[(Math.floor(y) % size) * size + (Math.floor(x) % size)] - 0.5;
}

const bricks = (color, mortar, high, wide, seed) => {
  const tone = noise(seed, 32);
  const grain = noise(seed + 1, 32);
  return (x, y) => {
    const row = Math.floor(y / high);
    const across = (x + (row % 2) * (wide / 2)) % 32;
    const [ix, iy] = [across % wide, y % high];
    if (ix === wide - 1 || iy === high - 1) return times(rgb(mortar), 1 + grain(x, y) * 0.3);
    let k = 1 + tone(Math.floor(across / wide), row) * 0.3 + grain(x, y) * 0.18;
    if (iy === 0) k *= 1.2;
    else if (ix === 0) k *= 1.1;
    else if (iy === high - 2 || ix === wide - 2) k *= 0.84;
    return times(rgb(color), k);
  };
};

const planks = (color, seed) => {
  const grain = noise(seed, 32);
  return (x, y) => {
    const edge = x % 8;
    const wave = Math.sin(edge * 1.4 + y * 0.35 + Math.floor(x / 8) * 2) * 0.1;
    const k = edge === 0 ? 0.35 : edge === 1 ? 1.2 : edge === 7 ? 0.8 : 1;
    return times(rgb(color), k * (1 + wave + grain(x, y) * 0.15));
  };
};

const door = (color, strap, badge) => {
  const wood = planks(color, 5);
  return (x, y) => {
    if (badge && Math.hypot(x - 15.5, y - 15.5) < 5) return rgb(badge);
    if (badge && Math.hypot(x - 15.5, y - 15.5) < 6.5) return rgb(COLORS.k);
    for (const top of [4, 24]) {
      if (y >= top && y < top + 4)
        return times(rgb(strap), x % 8 === 4 && y === top + 1 ? 1.6 : [1.2, 1, 0.8, 0.5][y - top]);
    }
    if (!badge && Math.hypot(x - 25, y - 16) < 2) return rgb(COLORS.y);
    return wood(x, y);
  };
};

// --- Sounds ---

function saveSound(file, seconds, sample) {
  const rate = 22050;
  const count = Math.floor(seconds * rate);
  const data = Buffer.alloc(44 + count * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + count * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(count * 2, 40);
  let phase = 0;
  const hiss = random(9);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const { pitch, loud, rough = 0 } = sample(t);
    phase += pitch / rate;
    const tone = phase % 1 < 0.5 ? 1 : -1;
    const v = (tone * (1 - rough) + (hiss() * 2 - 1) * rough) * loud * 0.35;
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2);
  }
  save(file, data);
}

const fade = (t) => (1 - t) ** 2;
const SOUNDS = {
  pickup: [0.2, (t) => ({ pitch: t < 0.4 ? 660 : 990, loud: fade(t) })],
  hurt: [0.25, (t) => ({ pitch: 240 - 140 * t, loud: fade(t), rough: 0.3 })],
  jump: [0.18, (t) => ({ pitch: 260 + 380 * t, loud: fade(t) })],
  shoot: [0.28, (t) => ({ pitch: 160 - 110 * t, loud: fade(t) * 1.6, rough: 0.8 })],
  door: [0.5, (t) => ({ pitch: 60 + 25 * t, loud: 0.8 * Math.sin(Math.PI * t), rough: 0.35 })],
  crash: [0.8, (t) => ({ pitch: 90 - 60 * t, loud: fade(t) * 1.8, rough: 0.85 })],
  boom: [0.35, (t) => ({ pitch: 120 - 80 * t, loud: fade(t) * 1.4, rough: 0.9 })],
  win: [0.7, (t) => ({ pitch: [523, 659, 784, 1047][Math.min(3, Math.floor(t * 4))], loud: fade(t) })],
};
// A short tune that loops, from voices written as notes like "C5", one per eighth note. "-" holds
// the note before and "." is quiet.
function saveMusic(file, bpm, voices) {
  const rate = 22050;
  const eighth = 30 / bpm;
  const length = Math.max(...voices.map((v) => v.notes.trim().split(/\s+/).length));
  const count = Math.round(length * eighth * rate);
  const mix = new Float32Array(count);
  const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pitch = (note) => {
    const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(note);
    return 440 * 2 ** ((names[letter] + (sharp ? 1 : 0) + (Number(octave) - 4) * 12 - 9) / 12);
  };
  const hiss = random(21);
  for (const { wave, notes, loud } of voices) {
    const steps = notes.trim().split(/\s+/);
    for (let i = 0; i < steps.length; i++) {
      if (steps[i] === '-' || steps[i] === '.') continue;
      let held = 1;
      while (steps[i + held] === '-') held++;
      const start = Math.round(i * eighth * rate);
      const end = Math.min(count, Math.round((i + held) * eighth * rate));
      const freq = wave === 'noise' ? 0 : pitch(steps[i]);
      for (let n = start; n < end; n++) {
        const t = (n - start) / rate;
        const left = (end - n) / rate;
        const envelope =
          Math.min(1, t / 0.005) *
          Math.min(1, left / 0.02) *
          (wave === 'noise' ? Math.exp(-t * 30) : 0.6 + 0.4 * Math.exp(-t * 6));
        const phase = (t * freq) % 1;
        const v =
          wave === 'square'
            ? (phase < 0.5 ? 1 : -1) * 0.5
            : wave === 'pulse'
              ? (phase < 0.25 ? 1 : -1) * 0.45
              : wave === 'triangle'
                ? 1 - 4 * Math.abs(phase - 0.5)
                : hiss() * 2 - 1;
        mix[n] += v * envelope * loud;
      }
    }
  }
  const data = Buffer.alloc(44 + count * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + count * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++)
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mix[i] * 0.3)) * 32767), 44 + i * 2);
  save(file, data);
}

const TUNES = {
  bright: [
    150,
    [
      {
        wave: 'pulse',
        loud: 0.8,
        notes:
          'E5 - G5 - C6 - B5 A5 G5 - E5 - D5 - C5 - D5 - E5 - G5 - A5 - G5 - E5 - D5 - E5 - G5 - C6 - D6 - E6 - D6 C6 B5 - G5 - A5 - B5 - C6 - - - . - . -',
      },
      {
        wave: 'triangle',
        loud: 1,
        notes:
          'C3 - C4 - G3 - C4 - A2 - A3 - E3 - A3 - F2 - F3 - C3 - F3 - G2 - G3 - D3 - G3 - C3 - C4 - G3 - C4 - A2 - A3 - E3 - A3 - F2 - F3 - G2 - G3 - C3 - G2 - C3 - . -',
      },
      {
        wave: 'noise',
        loud: 0.5,
        notes:
          'C4 . C4 . C4 . C4 C4 C4 . C4 . C4 . C4 C4 C4 . C4 . C4 . C4 C4 C4 . C4 . C4 . C4 C4 C4 . C4 . C4 . C4 C4 C4 . C4 . C4 . C4 C4 C4 . C4 . C4 . C4 C4 C4 . C4 . C4 C4 C4 C4',
      },
    ],
  ],
  calm: [
    110,
    [
      {
        wave: 'square',
        loud: 0.55,
        notes:
          'F5 - A5 - C6 - A5 - G5 - - - E5 - C5 - D5 - F5 - A5 - G5 - F5 - - - C5 - - - F5 - A5 - C6 - D6 - C6 - A5 - G5 - - - A5 - G5 - E5 - F5 - - - - - . -',
      },
      {
        wave: 'triangle',
        loud: 1,
        notes:
          'F3 - - - C4 - - - C3 - - - G3 - - - D3 - - - A3 - - - C3 - - - G3 - - - F3 - - - C4 - - - D3 - - - A3 - - - C3 - - - G3 - - - F3 - - - C3 - - -',
      },
    ],
  ],
  dark: [
    96,
    [
      {
        wave: 'pulse',
        loud: 0.5,
        notes:
          'A4 - - - C5 - B4 - A4 - - - E4 - - - F4 - - - E4 - D4 - E4 - - - - - - - A4 - - - C5 - D5 - E5 - - - F5 - E5 - D5 - - - C5 - B4 - A4 - - - - - . -',
      },
      {
        wave: 'triangle',
        loud: 1,
        notes:
          'A2 - A2 - A2 - A2 - A2 - A2 - A2 - A2 - F2 - F2 - F2 - F2 - E2 - E2 - E2 - E2 - A2 - A2 - A2 - A2 - D2 - D2 - D2 - D2 - F2 - F2 - E2 - E2 - A2 - A2 - A2 - A2',
      },
      {
        wave: 'noise',
        loud: 0.35,
        notes:
          'C4 . . . . . . . C4 . . . . . C4 . C4 . . . . . . . C4 . . . . . C4 . C4 . . . . . . . C4 . . . . . C4 . C4 . . . . . . . C4 . . . C4 . C4 .',
      },
    ],
  ],
};

const saveSounds = (template, names) => {
  for (const name of names) saveSound(`${template}/assets/sounds/${name}.wav`, ...SOUNDS[name]);
};

// --- 2D templates ---
// Their pictures are .pyart files in each template's art folder, made into pictures by
// npm run art. Only their sounds are made here.

function topDown() {
  saveSounds('2d-top-down', ['pickup', 'hurt', 'door', 'win']);
  saveMusic('2d-top-down/assets/sounds/music.wav', ...TUNES.calm);
}

function platformer() {
  saveSounds('2d-platformer', ['pickup', 'hurt', 'jump', 'win']);
  saveMusic('2d-platformer/assets/sounds/music.wav', ...TUNES.bright);
}

// --- 3D sector ---

const IMP = [
  '...r........r...',
  '...rr......rr...',
  '....rooooooR....',
  '...roooooooor...',
  '...okyoooykoR...',
  '...okkoookkoR...',
  '...ooooooooor...',
  '....okwkwkoR....',
  '.....oooooR.....',
  '..oooooooooooR..',
  '.ooooooooooooRR.',
  '.oo.oyyyyyoR.oR.',
  '.oo.oyyyyyoR.oR.',
  '.oo.ooyyyooR.oR.',
  '.ww.oooooooR.ww.',
  '....ooooooR.....',
  '....oor.ooR.....',
  '....oo...oR.....',
  '....oo...oR.....',
  '...ooo...ooR....',
  '...www...www....',
];
const IMP_STEP = [
  ...IMP.slice(0, 16),
  '...oor...ooR....',
  '..ooo.....ooR...',
  '..oo.......oR...',
  '..www.....www...',
  '................',
];
const IMP_ATTACK = [
  'ww.r........r.ww',
  'oo.rr......rr.oR',
  ...IMP.slice(2, 7).map((r) => `oo${r.slice(2, 14)}oR`),
  '.oo.okkkkkoR.oR.',
  '..oookrrrkoooR..',
  '..oooooooooooR..',
  ...IMP.slice(15),
].map((r) => r);
const IMP_HURT = IMP.map((r) => r.replace(/[or]/g, 'w').replace(/R/g, 'c'));
const IMP_DEAD = [
  '................',
  '......r...r.....',
  '..ooooooooooooR.',
  '.ookoyyyyooooooR',
  'RoooooRRRRoooRRR',
  '.RRRRRRRRRRRRRR.',
];
const CANDLE = [
  '...y...',
  '..yyo..',
  '..ywo..',
  '...o...',
  '..www..',
  '..wwc..',
  '..wwc..',
  '..wwc..',
  '..wwc..',
  '.CCCCC.',
  '...C...',
  '...C...',
  '..CCC..',
];
const MEDKIT = [
  '...CCCC...',
  '..C....C..',
  'wwwwwwwwww',
  'wwwwrrwwwc',
  'wwrrrrrrwc',
  'wwrrrrrrwc',
  'wwwwrrwwwc',
  'wwwwwwwwwc',
  'cccccccccc',
];
const KEY_ROWS = ['.yyy..........', 'yy.yy.........', 'y...yyyyyyyyyy', 'yy.yyYYYYYyYyY', '.yyy......y.y.'];
const BLASTER = [
  '.........DD.........',
  '........DccD........',
  '........DccD........',
  '.......DCccCD.......',
  '.......DCccCD.......',
  '.......DCccCD.......',
  '......DCCccCCD......',
  '......DCotoCCD......',
  '.....DDCotoCCDD.....',
  '.....DCCCCCCCCD.....',
  '....ssDDDDDDDDss....',
  '...ssssDNNNNDssss...',
  '...sssssNNNNsssss...',
  '..bbsssssNNsssssbb..',
  '..bbbbsssNNsssbbbb..',
  '.bbbbbb..NN..bbbbbb.',
];
const FLASH = [
  '......y......',
  '..y...y...y..',
  '...yywwwyy...',
  '....wwwww....',
  'yyywwwwwwwyyy',
  '....wwwww....',
  '...yywwwyy...',
  '..y...y...y..',
  '......y......',
];

async function sector() {
  const dir = '3d-sector/assets';
  const stone = bricks('#86858f', '#37363f', 8, 16, 11);
  const brick = bricks('#96503f', '#3a2420', 4, 8, 12);
  const moss = noise(13, 32);
  await savePixels(`${dir}/textures/stone.png`, 32, 32, stone);
  await savePixels(`${dir}/textures/brick.png`, 32, 32, brick);
  await savePixels(`${dir}/textures/moss.png`, 32, 32, (x, y) =>
    moss(x / 3, y / 3) + y / 60 > 0.35 ? times(rgb('#5d8a4c'), 1 + moss(x, y) * 0.3) : stone(x, y),
  );
  await savePixels(`${dir}/textures/door.png`, 32, 32, door('#8a5a35', '#8a8d99'));
  await savePixels(`${dir}/textures/keydoor.png`, 32, 32, door('#5c6070', '#9a9dab', COLORS.y));
  await savePixels(`${dir}/textures/step.png`, 32, 32, (x, y) =>
    times(rgb('#77767f'), [1.35, 1.1, 1, 1, 1, 1, 0.9, 0.5][y % 8] * (1 + moss(x, y) * 0.2)),
  );
  const pictures = {
    'imp-1': IMP,
    'imp-2': IMP_STEP,
    'imp-attack': IMP_ATTACK,
    'imp-hurt': IMP_HURT,
    'imp-dead': IMP_DEAD,
  };
  for (const [name, rows] of Object.entries(pictures)) await saveDrawing(`${dir}/${name}.png`, rows, { scale: 3 });
  await saveDrawing(`${dir}/candle.png`, CANDLE);
  await saveDrawing(`${dir}/medkit.png`, MEDKIT);
  await saveDrawing(`${dir}/key.png`, KEY_ROWS);
  await saveDrawing(`${dir}/blaster.png`, BLASTER, { scale: 6 });
  await saveDrawing(`${dir}/flash.png`, FLASH, { scale: 6, outline: false });
  saveSounds('3d-sector', ['pickup', 'hurt', 'shoot', 'door', 'win']);
  saveMusic('3d-sector/assets/sounds/music.wav', ...TUNES.dark);
}

await topDown();
await platformer();
await sector();
saveSounds('../../examples/rocket-shooter', ['shoot', 'boom', 'crash']);
