import { describe, expect, it } from 'vitest';
import { LIBRARIES } from '@shared/libraries';
import { FONT_LETTERS } from '@shared/libraries/font';
import { tilemapLists } from '@shared/libraries/tilemap';
import type { ProjectSnapshot } from '@shared/project';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

const modules = Object.fromEntries(Object.entries(LIBRARIES).map(([name, l]) => [name, l.source]));
const FONT = ['costume1', 'pyrite:big', 'tile #', 'tile .', ...FONT_LETTERS.map((l) => `font:${l}`)];

// A project with no tilemap files, for the lists the tilemap library loads.
const NO_TILEMAPS = tilemapLists(
  { files: [], manifest: { settings: { pixelScale: 2 } } } as unknown as ProjectSnapshot,
  {},
);

// Compiles a sprite's script with the libraries and runs it until it has had time to finish.
async function run(source: string, frames = 5): Promise<Game> {
  const result = build({ sprites: { Sprite1: source }, modules, costumes: FONT, data: NO_TILEMAPS });
  expect(errors(result)).toEqual([]);
  return (await Game.load(result.project)).start().frames(frames);
}

const script = (imports: string, body: string[]) =>
  `import ${imports}\n\nout = []\n\n@when_flag_clicked\ndef start():\n${body.map((l) => `    ${l}`).join('\n')}\n`;

describe('text', () => {
  it('stamps one costume per letter and leaves the sprite as it was', async () => {
    const game = await run(
      script('text', [
        'set_size_to(50)',
        'text.draw("Hi a", 0, 20)',
        'out.append(size())',
        'out.append(costume_number())',
      ]),
    );
    expect(game.stamps).toEqual([
      { costume: 'font:H', x: 5, y: 20, size: 100 },
      { costume: 'font:i', x: 17, y: 20, size: 100 },
      { costume: 'font:a', x: 41, y: 20, size: 100 },
    ]);
    expect(game.get('out')).toEqual([50, 1]);
  });

  it('centres, aligns right and scales', async () => {
    const centred = await run(script('text', ['text.draw_centered("ABC", 0, 0)']));
    expect(centred.stamps.map((s) => s.x)).toEqual([-12, 0, 12]);
    const right = await run(script('text', ['text.set_scale(2)', 'text.draw_right("AB", 100, 0)']));
    expect(right.stamps).toEqual([
      { costume: 'font:A', x: 66, y: 0, size: 200 },
      { costume: 'font:B', x: 90, y: 0, size: 200 },
    ]);
  });

  it('wraps between words', async () => {
    const game = await run(script('text', ['out.append(text.draw_wrapped("one two three", 0, 0, 84))']));
    expect(game.get('out')).toEqual([2]);
    expect(
      game.stamps
        .filter((s) => s.y === -20)
        .map((s) => s.costume.slice(5))
        .join(''),
    ).toBe('three');
  });
});

describe('save', () => {
  it('gives back the numbers that went in', async () => {
    const numbers = [0, 7, 8, -1, 255, -4096, 2147483646, 15];
    const game = await run(
      script('save', [
        'save.begin()',
        ...numbers.map((n) => `save.add(${n})`),
        'code = save.finish()',
        'out.append(code)',
        'out.append(save.load(code))',
        `for i in range(${numbers.length + 1}):`,
        '    out.append(save.take())',
      ]),
    );
    const [code, ok, ...back] = game.get('out') as unknown[];
    expect(code).toMatch(/^([A-HJ-NP-Z2-9]{4}-)*[A-HJ-NP-Z2-9]{1,4}$/);
    expect([String(ok), ...back.map(Number)]).toEqual(['true', ...numbers, 0]);
  });

  it('accepts small letters and refuses mistakes', async () => {
    const make = ['save.begin()', 'save.add(1234)', 'save.add(5)', 'code = save.finish()', 'out.append(code)'];
    const code = String(((await run(script('save', make))).get('out') as string[])[0]);
    const swapped = (code[0] === 'A' ? 'B' : 'A') + code.slice(1);
    const tries = [code.toLowerCase(), swapped, '', '0000', code.slice(0, -1)];
    const game = await run(
      script(
        'save',
        tries.map((t) => `out.append(save.load("${t}"))`),
      ),
    );
    expect((game.get('out') as unknown[]).map(String)).toEqual(['true', 'false', 'false', 'false', 'false']);
  });
});

describe('tilemap', () => {
  const MAP = ['tilemap.begin(40)', ...['#####', '#.# #', '#   #', '#####'].map((r) => `tilemap.add_row("${r}")`)];

  it('finds tiles, walls and clear lines', async () => {
    const game = await run(
      script('tilemap', [
        ...MAP,
        'tilemap.set_solid("#")',
        'out.append(tilemap.tile_at(60, 100))',
        'out.append(tilemap.is_solid(100, 100))',
        'out.append(tilemap.is_solid(100, 60))',
        'out.append(tilemap.is_solid(-5, 60))',
        'out.append(tilemap.is_blocked(100, 60, 40, 40))',
        'out.append(tilemap.is_blocked(101, 61, 40, 40))',
        'out.append(tilemap.can_see(60, 60, 140, 60))',
        'out.append(tilemap.can_see(60, 100, 140, 100))',
        'tilemap.set_tile_at(100, 100, " ")',
        'out.append(tilemap.can_see(60, 100, 140, 100))',
      ]),
    );
    const want = ['.', true, false, true, false, true, true, false, true];
    expect((game.get('out') as unknown[]).map(String)).toEqual(want.map(String));
  });

  it('draws the tiles the camera sees', async () => {
    const game = await run(script('tilemap', [...MAP, 'tilemap.look_at(0, 0)', 'tilemap.draw()']));
    expect(game.stamps).toHaveLength(16);
    expect(game.stamps[0]).toEqual({ costume: 'tile #', x: -80, y: -60, size: 100 });
    const wide = ['tilemap.begin(40)', ...Array.from({ length: 20 }, () => `tilemap.add_row("${'#'.repeat(40)}")`)];
    const big = await run(script('tilemap', [...wide, 'tilemap.look_at(700, 10)', 'tilemap.draw()']));
    // 12 columns and 9 rows fill the stage, and the camera stops at the bottom of the map.
    expect(Math.min(...big.stamps.map((s) => s.y))).toBe(-160);
    expect(big.stamps.length).toBeLessThanOrEqual(13 * 10);
  });
});

describe('ui', () => {
  const menu = script('ui', [
    'ui.add_item("Play")',
    'ui.add_item("Help")',
    'ui.add_item("Quit")',
    'out.append(ui.choose(0, 0))',
  ]);

  it('chooses with the keyboard, one step for each press', async () => {
    const game = await run(menu);
    game.key('ArrowDown', true).frames(5).key('ArrowDown', false).frames(3);
    game.key('ArrowDown', true).frames(5).key('ArrowDown', false).frames(3);
    expect(game.get('out')).toEqual([]);
    // Space goes down in the same frame the arrow comes up.
    game.key('ArrowUp', true).frames(2).key('ArrowUp', false).key(' ', true).frames(3);
    expect(game.get('out')).toEqual([1]);
  });

  it('chooses with the mouse', async () => {
    const game = (await run(menu)).mouse(0, -34, false).frames(3).mouse(0, -34, true).frames(3);
    expect(game.get('out')).toEqual([1]);
  });
});

describe('leaderboard', () => {
  it('keeps the best score of each player in order', async () => {
    const game = await run(
      script('leaderboard', [
        'out.append(leaderboard.submit_as("Ann", 50))',
        'out.append(leaderboard.submit_as("bob_2", 70))',
        'out.append(leaderboard.submit_as("Ann", 90))',
        'out.append(leaderboard.submit_as("Ann", 10))',
        'out.append(leaderboard.submit_as("!!", 99))',
        'for i in range(9):',
        '    leaderboard.submit_as("longer-name-" + str(i), 1000 + i)',
        '    leaderboard.submit_as(str(i) + "abcdefghijklmn", 1000 + i)',
        'leaderboard.refresh()',
      ]),
    );
    expect((game.get('out') as unknown[]).map(Number)).toEqual([1, 1, 1, 1, 0]);
    expect((game.get('leaderboard.scores') as unknown[]).map(Number)).toEqual([
      1008, 1008, 1007, 1006, 1005, 1004, 1003,
    ]);
    expect((game.get('leaderboard.names') as string[])[0]).toBe('LONGER-NAME-');
    expect(String(game.get('☁ leaderboard.board')).length).toBeLessThanOrEqual(256);
  });

  it('ignores a table that makes no sense', async () => {
    const game = await run(
      script('leaderboard', ['leaderboard.board = 19999999', 'out.append(leaderboard.submit_as("Ann", 5))']),
    );
    expect((game.get('out') as unknown[]).map(Number)).toEqual([1]);
  });
});
