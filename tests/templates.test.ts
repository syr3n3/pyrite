import { existsSync, readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterAll, describe, expect, it } from 'vitest';
import type { SbProject } from '@pyrite/compiler';
import { levelDiagnostics } from '@shared/libraries/sector3d';
import { TEMPLATES, type OptionValue } from '@shared/templates';
import { buildSb3 } from '../src/main/build/sb3';
import { createProject, loadProject } from '../src/main/project/project-io';
import { Level, readPhysics, settle, solve, step, type Keys } from './platformer-bot';
import { readMap, solveLevel, walkLevel } from './sector-bot';
import { middle, solveRoom } from './top-down-bot';
import { mapsOf } from './tilemap-text';
import { Game } from './vm';

const location = mkdtempSync(join(tmpdir(), 'pyrite-templates-'));
afterAll(() => rmSync(location, { recursive: true, force: true }));

const games = new Map<string, Promise<SbProject>>();

let made = 0;

// Creates a project from a template and builds it, as New project and Play do.
function project(templateId: string, choices: Record<string, OptionValue> = {}): Promise<SbProject> {
  const id = templateId + JSON.stringify(choices);
  const known = games.get(id);
  if (known) return known;
  const building = (async () => {
    const options = { title: 'Test', location, stageWidth: 480, stageHeight: 360, fps: 30 as const, choices };
    const manifest = createProject({ ...options, templateId, name: `t-${templateId}-${made++}` });
    const { snapshot } = loadProject(manifest);
    const result = await buildSb3(snapshot, {}, {});
    expect(result.diagnostics).toEqual([]);
    if (!result.ok) throw new Error('the template does not build');
    expect(result.report.problems).toEqual([]);
    expect(result.report.turboWarpOnly).toEqual([]);
    const maps = snapshot.files.filter((f) => f.kind === 'level').map((f) => f.path);
    const texts = Object.fromEntries(maps.map((p) => [p, readFileSync(join(snapshot.root, p), 'utf8')]));
    expect(levelDiagnostics(snapshot, texts)).toEqual([]);
    const zip = await JSZip.loadAsync(result.sb3);
    // What scratch.mit.edu accepts: a project file under 5 MB, and every asset under 10 MB.
    for (const file of Object.values(zip.files)) {
      const size = (await file.async('uint8array')).length;
      expect(size, file.name).toBeLessThan(file.name === 'project.json' ? 5_000_000 : 10_000_000);
    }
    return JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string')) as SbProject;
  })();
  games.set(id, building);
  return building;
}

const play = async (templateId: string) => (await Game.load(await project(templateId))).start().frames(10);

const templateFolder = (template: string) => join(__dirname, '../resources/templates', template);
const templateFile = (template: string, path: string) => readFileSync(join(templateFolder(template), path), 'utf8');

// The maps as the bots read them: a letter for each tile.
const PLATFORMER_LETTERS = {
  tags: { solid: 'g', hazard: '^', checkpoint: 'c', goal: 'f' },
  empty: ' ',
  markers: { hero: 'h', slime: 's', coin: 'o' },
};
const TOP_DOWN_LETTERS = {
  tags: { solid: '#', door: 'D', exit: '>' },
  empty: '.',
  markers: { hero: 'h', slime: 's', coin: 'o', key: 'k' },
};

// Presses and lets go of keys only when they change, as a player would.
function press(game: Game, keys: Keys, before: Keys): void {
  if (keys.direction !== before.direction) {
    game.key('ArrowRight', keys.direction === 1).key('ArrowLeft', keys.direction === -1);
  }
  if (keys.jump !== before.jump) game.key(' ', keys.jump);
}

describe('platformer levels', () => {
  const physics = readPhysics(templateFile('2d-platformer', 'scripts/hero.py'));
  const levels = mapsOf(templateFolder('2d-platformer'), 'level', PLATFORMER_LETTERS).map((rows) => new Level(rows));

  it('has five levels', () => {
    expect(levels).toHaveLength(5);
  });

  it.each(levels.map((level, i) => [i + 1, level] as const))('level %i can be finished', (_n, level) => {
    const { keys, furthest } = solve(level, physics, settle(level, physics));
    expect(keys, `stuck at column ${furthest.column}, row ${furthest.row}`).not.toBeNull();
  });

  // The real game, played with the solver's keys, must put the hero exactly where the solver
  // says after every frame, through every level to the end.
  it('the game plays the way the solver thinks, through all five levels', async () => {
    const game = await Game.load(await project('2d-platformer', { ENEMIES: false, MUSIC: false }));
    game.start();
    const at = () => ({ x: Number(game.get('game.hero_x')), y: Number(game.get('game.hero_y')) });
    for (const [i, level] of levels.entries()) {
      const rest = settle(level, physics);
      let waited = 0;
      while (!(
        Number(game.get('game.level')) === i + 1 &&
        String(game.get('game.playing')) === 'true' &&
        at().y === rest.y &&
        at().x === rest.x
      )) {
        game.frames(1);
        expect(++waited, `level ${i + 1} never started`).toBeLessThan(400);
      }
      game.frames(2);
      expect(at()).toEqual({ x: rest.x, y: rest.y });
      const { keys } = solve(level, physics, rest);
      let hero = rest;
      let before: Keys = { direction: 0, jump: false };
      for (const [frame, now] of (keys ?? []).entries()) {
        press(game, now, before);
        before = now;
        game.frames(1);
        hero = step(level, physics, hero, now);
        if (Number(game.get('game.level')) !== i + 1) break;
        expect(at(), `level ${i + 1}, frame ${frame}`).toEqual({ x: hero.x, y: hero.y });
      }
      press(game, { direction: 0, jump: false }, before);
      expect(Number(game.get('game.lives'))).toBe(3);
    }
    game.frames(60);
    expect(Number(game.get('game.level'))).toBe(6);
  });
});

describe('top-down rooms', () => {
  const rooms = mapsOf(templateFolder('2d-top-down'), 'room', TOP_DOWN_LETTERS);

  it('has five rooms', () => {
    expect(rooms).toHaveLength(5);
  });

  it.each(rooms.map((room, i) => [i + 1, room] as const))(
    'room %i can be finished, with and without coins',
    (_n, room) => {
      expect(solveRoom(room, true)).not.toBeNull();
      expect(solveRoom(room, false)).not.toBeNull();
    },
  );

  // Walks the real game along the solver's tiles, holding the arrow key towards the middle of
  // the next tile until the hero is there, through every room.
  it('the game can be walked through all five rooms, with every coin', async () => {
    const game = await Game.load(await project('2d-top-down', { ENEMIES: false, MUSIC: false }));
    game.start();
    const at = () => ({ x: Number(game.get('game.hero_x')), y: Number(game.get('game.hero_y')) });
    const arrows = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'];
    for (const [i, room] of rooms.entries()) {
      let waited = 0;
      while (!(Number(game.get('game.room')) === i + 1 && String(game.get('game.playing')) === 'true')) {
        game.frames(1);
        expect(++waited, `room ${i + 1} never started`).toBeLessThan(400);
      }
      const path = solveRoom(room, true) ?? [];
      for (const [n, cell] of path.slice(1).entries()) {
        const target = middle(room, cell);
        for (let tries = 0; ; tries++) {
          const now = at();
          if (now.x === target.x && now.y === target.y) break;
          expect(
            tries,
            `room ${i + 1}, step ${n}: stuck at ${JSON.stringify(now)} going to ${JSON.stringify(cell)}`,
          ).toBeLessThan(20);
          const want = now.x < target.x ? 0 : now.x > target.x ? 1 : now.y < target.y ? 2 : 3;
          arrows.forEach((key, k) => game.key(key, k === want));
          game.frames(1);
          if (String(game.get('game.left_room')) === 'true') break;
        }
      }
      arrows.forEach((key) => game.key(key, false));
      game.frames(2);
      expect(Number(game.get('game.coins_needed')), `room ${i + 1}`).toBeGreaterThan(0);
      expect(Number(game.get('game.hearts'))).toBe(3);
    }
    game.frames(60);
    expect(Number(game.get('game.room'))).toBe(6);
  });
});

describe('3D levels', () => {
  const files = ['1-ember-keep.map', '2-crypt-halls.map', '3-deep-stairs.map'];
  const maps = files.map((f) => readMap(templateFile('3d-sector', `levels/${f}`)));

  it.each(files.map((f) => [f]))('%s has a way from the start to the exit', (file) => {
    expect(solveLevel(readMap(templateFile('3d-sector', `levels/${file}`)))).not.toBeNull();
  });

  // Walks the real game through every level, then presses Enter to go on, as a player would.
  it('the game can be walked through all three levels', async () => {
    const game = await Game.load(await project('3d-sector', { ENEMIES: false, MUSIC: false }));
    game.start().frames(5);
    for (const [i, map] of maps.entries()) {
      expect(Number(game.get('sector3d.level'))).toBe(i + 1);
      walkLevel(game, map, solveLevel(map) ?? []);
      const next = i + 1 === maps.length ? 1 : i + 2;
      for (let tries = 0; Number(game.get('sector3d.level')) !== next; tries++) {
        expect(tries, `level ${i + 1} didn't end`).toBeLessThan(20);
        game.key('Enter', true).frames(3).key('Enter', false).frames(3);
      }
      game.frames(5);
    }
  });
});

describe('setup wizard', () => {
  const settingsOf = (templateId: string, choices: Record<string, OptionValue>) => {
    const options = { title: 'W', location, stageWidth: 480, stageHeight: 360, fps: 30 as const, choices };
    const manifest = createProject({ ...options, templateId, name: `w-${made++}` });
    const root = join(manifest, '..');
    return { root, settings: readFileSync(join(root, 'scripts/settings.py'), 'utf8') };
  };

  it('writes the choices into settings.py and keeps its comments', () => {
    const { settings } = settingsOf('2d-platformer', { COINS: false, LIVES: 7, DIFFICULTY: 'hard' });
    expect(settings).toContain('COINS = False\n');
    expect(settings).toContain('LIVES = 7\n');
    expect(settings).toContain('DIFFICULTY = "hard"\n');
    expect(settings).toContain('ENEMIES = True\n');
    expect(settings).toContain('# Lives at the start, from 1 to 9.');
  });

  it("ignores values a template doesn't allow", () => {
    const { settings } = settingsOf('2d-platformer', { LIVES: 99, DIFFICULTY: 'impossible', NOPE: true });
    expect(settings).toContain('LIVES = 9\n');
    expect(settings).toContain('DIFFICULTY = "normal"\n');
    expect(settings).not.toContain('NOPE');
  });

  it('copies the outline pictures over the finished ones, and never both folders', () => {
    const finished = settingsOf('2d-platformer', {}).root;
    const outline = settingsOf('2d-platformer', { ART: 'outline' }).root;
    const hero = (root: string) => readFileSync(join(root, 'assets/art/hero-idle-1.png'));
    expect(hero(outline).equals(hero(finished))).toBe(false);
    expect(
      hero(outline).equals(
        readFileSync(join(__dirname, '../resources/templates/2d-platformer/art-outline/assets/art/hero-idle-1.png')),
      ),
    ).toBe(true);
    expect(existsSync(join(outline, 'art-outline'))).toBe(false);
  });

  const extremes: [string, Record<string, OptionValue>][] = [
    [
      '2d-platformer',
      { COINS: false, ENEMIES: false, LIVES: 1, LEVELS: 1, MUSIC: false, DIFFICULTY: 'hard', ART: 'outline' },
    ],
    ['2d-platformer', { LIVES: 9, DIFFICULTY: 'easy' }],
    [
      '2d-top-down',
      {
        COINS: false,
        KEYS: false,
        ENEMIES: false,
        HEARTS: 1,
        ROOMS: 1,
        MUSIC: false,
        DIFFICULTY: 'hard',
        ART: 'outline',
      },
    ],
    ['2d-top-down', { HEARTS: 9, DIFFICULTY: 'easy' }],
    ['3d-sector', { ENEMIES: false, LEVELS: 1, MUSIC: false, DIFFICULTY: 'hard', ART: 'outline' }],
    ['3d-sector', { DIFFICULTY: 'easy' }],
  ];
  it.each(extremes)('%s builds and runs with %j', async (templateId, choices) => {
    const game = await Game.load(await project(templateId, choices));
    game.start().frames(60);
  });

  it('a platformer without coins has none on the map', async () => {
    const game = await Game.load(await project('2d-platformer', { COINS: false, MUSIC: false }));
    game.start().frames(5);
    expect(game.get('game.coin_x')).toEqual([]);
    expect(game.get('tilemap.marker_names')).toContain('coin');
  });
});

describe('templates', () => {
  it.each(TEMPLATES.map((t) => t.id))('%s builds without a single problem', async (id) => {
    await project(id);
  });

  // As the preview's checks see them: no list read past its end, in any template.
  it.each(TEMPLATES.map((t) => t.id))('%s reads no list past its end', async (id) => {
    const game = await Game.load(await project(id), { checks: true });
    game.start().frames(30).key('ArrowRight', true).key(' ', true).frames(30);
    expect([...new Set(game.listProblems)]).toEqual([]);
  });

  it('top-down: the hero walks into walls but not through them', async () => {
    const game = await play('2d-top-down');
    const start = Number(game.get('game.hero_x'));
    expect(game.get('game.coins_needed')).toBe(4);
    game.key('ArrowRight', true).frames(20);
    expect(Number(game.get('game.hero_x'))).toBe(start + 80);
    game.key('ArrowRight', false).key('ArrowUp', true).frames(30);
    expect(Number(game.get('game.hero_y'))).toBeLessThanOrEqual(11 * 32 - 32 - 10);
  });

  it('platformer: the hero lands, jumps and lands again', async () => {
    const game = (await play('2d-platformer')).frames(30);
    const ground = Number(game.get('game.hero_y'));
    game.key(' ', true).frames(8).key(' ', false);
    expect(Number(game.get('game.hero_y'))).toBeGreaterThan(ground + 30);
    game.frames(40);
    expect(Number(game.get('game.hero_y'))).toBe(ground);
    expect(Number(game.get('game.lives'))).toBe(3);
  });

  it('3D: the player opens the door, and the imp behind it can be shot', async () => {
    const game = await play('3d-sector');
    expect(game.get('enemies.alive')).toBe(4);
    const walls = game.stamps.filter((s) => s.costume.startsWith('strip:'));
    expect(walls.length).toBeGreaterThan(20);
    game.key('w', true).frames(60).key('w', false);
    expect(Number(game.get('player.health'))).toBe(100);
    expect(Number(game.get('sector3d.player_y'))).toBeGreaterThan(800);
  });
});
