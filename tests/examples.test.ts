import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { EXAMPLES } from '@shared/templates';
import { scripts } from '../packages/compiler/test/helpers';
import { CryptBot } from './crypt-bot';
import { buildFolder, exampleFolder, seededRandom } from './example';
import { Game } from './vm';

const folders: string[] = [];
afterAll(() => folders.forEach((f) => rmSync(f, { recursive: true, force: true })));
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
    for (const id of ['dreadmoor-manor', 'dreadmoor-crypt']) {
      const blocks = scripts({ project: await buildFolder(exampleFolder(id)) }, 'Game');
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

  it('Dreadmoor Manor: every manor can be finished', async () => {
    // The same game, started by a script that builds one manor after the other.
    const folder = mkdtempSync(join(tmpdir(), 'pyrite-manor-'));
    folders.push(folder);
    cpSync(exampleFolder('dreadmoor-manor'), folder, { recursive: true });
    const main = [
      '# pyrite: sprite=Game',
      'import math',
      'import manor_test',
      '@when_flag_clicked',
      'def build_manors():',
      '    setup_tables()',
      '    while True:',
      '        new_game()',
      '        make_manor()',
      '        manor_test.ready += 1',
      '        wait_until(manor_test.wanted > manor_test.ready)',
    ];
    writeFileSync(join(folder, 'scripts/main.py'), `${main.join('\n')}\n`);
    writeFileSync(join(folder, 'scripts/manor_test.py'), 'ready = 0\nwanted = 0\n');
    const game = (await Game.load(await buildFolder(folder))).start();

    const seeds = new Set<unknown>();
    for (let manor = 1; manor <= 50; manor++) {
      useSeed(manor);
      game.set('manor_test.wanted', manor);
      for (let i = 0; i < 100 && game.get('manor_test.ready') !== manor; i++) game.frames(1);
      expect(game.get('manor_test.ready')).toBe(manor);
      seeds.add(game.get('seed'));
      expect(unreachable(game), `manor ${manor}`).toEqual([]);
    }
    expect(seeds.size).toBe(50);
  }, 120000);

  it('Dreadmoor Crypt: a player with keys only gets through two levels', async () => {
    useSeed(1);
    const game = (await Game.load(await buildFolder(exampleFolder('dreadmoor-crypt')))).start().frames(5);
    const bot = new CryptBot(game);
    for (let i = 0; i < 20 && bot.num('playing') !== 1; i++) bot.tap(' ');
    expect(bot.num('playing')).toBe(1);
    expect(bot.num('lv')).toBe(0);

    bot.playLevel(30 * 240);
    expect(bot.num('won')).toBe(1);
    for (let i = 0; i < 60 && (bot.num('lv') !== 1 || bot.num('playing') !== 1); i++) bot.tap(' ');
    expect(bot.num('lv')).toBe(1);

    bot.playLevel(30 * 300);
    expect(bot.num('hp')).toBeGreaterThan(0);
    expect(bot.num('won')).toBe(1);
  }, 180000);
});

// What the player must be able to walk up to, with every door open.
function unreachable(game: Game): string[] {
  const num = (name: string) => Number(game.get(name));
  const tiles = (game.get('tiles') as unknown[]).map(Number);
  const things = (game.get('obj') as unknown[]).map(Number);
  const width = num('W');
  const isOpen = (i: number) => {
    const floor = (tiles[i] as number) >= 15 && ((tiles[i] as number) < 26 || (tiles[i] as number) > 30);
    const thing = things[i] as number;
    return (floor && (thing <= 0 || [48, 74, 77].includes(thing))) || [27, 28, 29].includes(tiles[i] as number);
  };
  const around = (i: number) => [i + 1, i - 1, i + width, i - width];
  const seen = new Set([num('entry_idx')]);
  for (const i of seen) for (const n of around(i)) if (isOpen(n)) seen.add(n);
  const goals = [
    'crowbar',
    'studykey',
    'vaultkey',
    'studysafe',
    'bigsafe',
    'vault',
    'coffin',
    'studydoor',
    'golddoor',
    'chamberdoor',
  ];
  return goals.filter((g) => ![num(`idx_${g}`), ...around(num(`idx_${g}`))].some((i) => seen.has(i)));
}
