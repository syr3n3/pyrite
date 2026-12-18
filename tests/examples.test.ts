import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLES } from '@shared/templates';
import { scripts } from '../packages/compiler/test/helpers';
import { ManorBot, floorText } from './manor-bot';
import { readMap, solveLevel, walkLevel } from './sector-bot';
import { buildFolder, exampleFolder, seededRandom } from './example';
import { Game } from './vm';

const CRYPT_LEVELS = ['1-crypt-gate.map', '2-bone-halls.map', '3-deep-vault.map'];
const cryptLevel = (file: string) => readFileSync(join(exampleFolder('crypt-run'), 'levels', file), 'utf8');
afterEach(() => vi.restoreAllMocks());

function useSeed(seed: number): void {
  vi.spyOn(Math, 'random').mockImplementation(seededRandom(seed));
}

describe('example games', () => {
  it.each(EXAMPLES.map((e) => e.id))(
    '%s builds without problems',
    async (id) => {
      const project = await buildFolder(exampleFolder(id));
      expect(project.targets.length).toBeGreaterThan(1);
    },
    60000,
  );

  // Any change to the compiler that changes these games shows up here.
  it('compile to the same blocks as before', async () => {
    const rocket = await buildFolder(exampleFolder('rocket-shooter'));
    const sprites = ['Screen', 'Rock', 'Bullet', 'Rocket'];
    expect(sprites.map((s) => [s, ...scripts({ project: rocket }, s)].join('\n\n'))).toMatchSnapshot();
    for (const [id, sprite] of [
      ['creaky-manor', 'Butler'],
      ['crypt-run', 'Game'],
    ]) {
      const blocks = scripts({ project: await buildFolder(exampleFolder(id as string)) }, sprite as string);
      const hash = createHash('sha256').update(blocks.join('\n')).digest('hex').slice(0, 16);
      expect({ id, scripts: blocks.length, hash }).toMatchSnapshot();
    }
  }, 60000);

  it('Rocket Shooter: hitting a rock scores, and being hit ends the game', async () => {
    useSeed(3);
    const game = (await Game.load(await buildFolder(exampleFolder('rocket-shooter')))).start().frames(5);
    expect(game.get('game.playing')).not.toBe(true);
    game.key(' ', true).frames(4);
    expect(game.clones('Rock')).toHaveLength(3);
    expect(game.get('game.score')).toBe(0);

    // Put a rock in the bullet's way. It's far enough from the rocket.
    const rock = game.clones('Rock')[0] as { x: number; y: number };
    game.touchDistance = 30;
    for (let i = 0; i < 60 && game.get('game.score') === 0; i++) {
      Object.assign(rock, { x: 0, y: 110 });
      game.frames(1);
    }
    expect(Number(game.get('game.score'))).toBeGreaterThan(0);
    expect(Number(game.get('game.rock_speed'))).toBeGreaterThan(1.5);

    game.key(' ', false);
    game.touchDistance = 1000;
    game.frames(5);
    expect(String(game.get('game.playing'))).not.toBe('true');
    expect(Number(game.get('game.best'))).toBeGreaterThan(0);
  });

  it('Creaky Manor: every floor can be finished', async () => {
    const game = (await Game.load(await buildFolder(exampleFolder('creaky-manor')), { checks: true }))
      .start()
      .frames(5);
    const bot = new ManorBot(game);
    for (const floor of [1, 2, 3]) {
      expect(Number(game.get('game.floor'))).toBe(floor);
      expect(String(game.get('game.has_key'))).toBe('false');
      expect(bot.playFloor(floor), `floor ${floor}`).toBe(true);
      expect(String(game.get('game.has_key'))).toBe('true');
      // The way down to the next floor takes a moment.
      game.frames(1);
      for (let i = 0; i < 300 && floor < 3 && String(game.get('game.playing')) !== 'true'; i++) game.frames(1);
    }
    expect(Number(game.get('game.floor'))).toBe(4);
    expect(Number(game.get('game.lives'))).toBe(3);
    expect(game.listProblems).toEqual([]);
  }, 60000);

  it('Creaky Manor: the butler hears footsteps, but not tiptoes', async () => {
    const rows = floorText(1);
    expect(rows[2]?.[9]).toBe('.');
    const game = (await Game.load(await buildFolder(exampleFolder('creaky-manor')))).start().frames(5);
    // The hero is in the hall, three tiles from the butler and behind the wall of the parlour.
    const place = () =>
      game
        .set('game.hero_x', 9.5 * 32)
        .set('game.hero_y', (rows.length - 2.5) * 32)
        .set('game.butler_x', 6.5 * 32)
        .set('game.butler_y', (rows.length - 2.5) * 32)
        .set('mood', 'wander');
    place().key('z', true).key('ArrowUp', true).frames(3);
    expect(game.get('game.noise')).toBe(0);
    expect(game.get('mood')).toBe('wander');
    game.key('z', false).frames(3);
    expect(game.get('game.noise')).toBeGreaterThan(0);
    expect(game.get('mood')).toBe('hunt');
    expect(String(game.get('game.caught'))).toBe('false');
  });

  it('Creaky Manor: the butler cannot catch the hero in a wardrobe', async () => {
    const rows = floorText(1);
    // The wardrobe in the parlour, and the tile below it.
    expect(rows[2]?.[6]).toBe('#');
    const game = (await Game.load(await buildFolder(exampleFolder('creaky-manor')))).start().frames(5);
    game
      .set('game.hero_x', 6.5 * 32)
      .set('game.hero_y', (rows.length - 3.5) * 32)
      .frames(2);
    game.key(' ', true).frames(2).key(' ', false);
    expect(String(game.get('game.hiding'))).toBe('true');
    expect(game.sprite('Hero').visible).toBe(false);
    for (let i = 0; i < 60; i++)
      game
        .set('game.butler_x', 6.5 * 32)
        .set('game.butler_y', (rows.length - 3.5) * 32)
        .frames(1);
    expect(String(game.get('game.caught'))).toBe('false');
    // Coming out next to him is another matter.
    game.key(' ', true).frames(1);
    expect(String(game.get('game.hiding'))).toBe('false');
    expect(String(game.get('game.caught'))).toBe('true');
  });

  it.each(CRYPT_LEVELS)('Crypt Run: %s has a way from the start to the exit', (file) => {
    expect(solveLevel(readMap(cryptLevel(file)))).not.toBeNull();
  });

  // The bot walks the shortest way through each level, past the enemies, as a player who
  // can't be hurt. Enter goes on to the next level.
  it('Crypt Run: every level can be walked through', async () => {
    const game = (await Game.load(await buildFolder(exampleFolder('crypt-run')), { checks: true })).start().frames(5);
    for (const [i, file] of CRYPT_LEVELS.entries()) {
      expect(Number(game.get('sector3d.level'))).toBe(i + 1);
      const map = readMap(cryptLevel(file));
      walkLevel(game, map, solveLevel(map) ?? [], () => game.set('player.health', 100));
      const next = i + 1 === CRYPT_LEVELS.length ? 1 : i + 2;
      for (let tries = 0; Number(game.get('sector3d.level')) !== next; tries++) {
        expect(tries, `level ${i + 1} didn't end`).toBeLessThan(20);
        game.key('Enter', true).frames(3).key('Enter', false).frames(3);
      }
      game.frames(5);
    }
    expect(game.listProblems).toEqual([]);
  }, 120000);

  it('Crypt Run: the revolver fires six shots, loads from the pocket, and knocks enemies down', async () => {
    const game = (await Game.load(await buildFolder(exampleFolder('crypt-run')))).start().frames(5);
    const shoot = () => game.key(' ', true).frames(2).key(' ', false).frames(14);
    for (let i = 0; i < 6; i++) shoot();
    expect(Number(game.get('revolver.loaded'))).toBe(0);
    expect(Number(game.get('revolver.pocket'))).toBe(12);
    // Firing with an empty revolver loads it.
    shoot();
    game.frames(40);
    expect(Number(game.get('revolver.loaded'))).toBe(6);
    expect(Number(game.get('revolver.pocket'))).toBe(6);

    // Through the door into the hall of skulls, where the ghouls are.
    const map = readMap(cryptLevel(CRYPT_LEVELS[0] as string));
    const way = solveLevel(map) ?? [];
    walkLevel(game, map, way.slice(0, way.findIndex((c) => c.column === 7) + 1));
    // Shoot the first ghoul, which goes down at the next hit.
    const kinds = game.get('sector3d.sprite_kind') as string[];
    const ghoul = kinds.indexOf('ghoul');
    const alive = Number(game.get('enemies.alive'));
    game.set(
      'enemies.hp',
      (game.get('enemies.hp') as unknown[]).map((hp, i) => (i === ghoul ? 1 : hp)),
    );
    game.set(
      'enemies.awake',
      (game.get('enemies.awake') as unknown[]).map(() => false),
    );
    const before = Number(game.get('revolver.loaded'));
    for (let i = 0; i < 30 && Number(game.get('enemies.alive')) === alive; i++) {
      // Face the ghoul and fire.
      const x = Number((game.get('sector3d.sprite_x') as unknown[])[ghoul]);
      const y = Number((game.get('sector3d.sprite_y') as unknown[])[ghoul]);
      const angle =
        (Math.atan2(y - Number(game.get('sector3d.player_y')), x - Number(game.get('sector3d.player_x'))) * 180) /
        Math.PI;
      game.set('sector3d.player_angle', angle);
      shoot();
    }
    expect(Number(game.get('enemies.alive'))).toBe(alive - 1);
    expect(Number(game.get('revolver.loaded'))).toBeLessThan(before);
  });
});
