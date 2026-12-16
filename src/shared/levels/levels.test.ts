import { describe, expect, it } from 'vitest';
import { buildLevels, sectorsOf, wallsOf } from './build';
import { byLevelOrder, formatLevel, parseLevel } from './format';
import { checkGeometry, validateLevel } from './validate';

const map = (rows: string[], things: string[], extra: string[] = []) =>
  [
    'name: Test',
    'materials:',
    '. wall=stone',
    'D door=normal wall=door',
    'K door=key wall=door',
    ...extra,
    'map:',
    ...rows,
    'things:',
    ...things,
  ].join('\n');
const level = (...args: Parameters<typeof map>) => parseLevel(map(...args)).level;
const messages = (...args: Parameters<typeof map>) => validateLevel(level(...args)).map((p) => p.message);

const ROOMS = ['#######', '#..D..#', '#..####', '#.....#', '#######'];

describe('map files', () => {
  it('keep everything when read and written again', () => {
    const text = formatLevel(
      level(ROOMS, ['player 1 1 angle=90', 'bat 2 3 offset=10,-4'], ['s kind=spikes floor=-24']),
    );
    expect(parseLevel(text).problems).toEqual([]);
    expect(formatLevel(parseLevel(text).level)).toBe(text);
  });

  it('report mistakes with their line', () => {
    const { problems } = parseLevel('materials:\n. flor=3\n# wall=x\nmap:\n..\nthings:\nbat x 2\n');
    expect(problems.map((p) => p.line)).toEqual([2, 3, 7]);
  });

  it('fill short rows with rock and sort by number', () => {
    expect(parseLevel('map:\n...\n.\n').level.rows).toEqual(['...', '.##']);
    expect(['10-a.map', '2-b.map'].sort(byLevelOrder)).toEqual(['2-b.map', '10-a.map']);
  });
});

describe('building sectors', () => {
  it('merges cells and links every shared edge both ways', () => {
    const sectors = sectorsOf(level(ROOMS, []));
    expect(sectors.map((s) => [s.column, s.row, s.width, s.height])).toEqual([
      [1, 1, 2, 3],
      [3, 1, 1, 1],
      [4, 1, 2, 1],
      [3, 3, 3, 1],
    ]);
    const links = wallsOf(sectors).map((list) => list.map((w) => w.neighbour).filter((n) => n >= 0));
    expect(links).toEqual([[3, 1], [2, 0], [1], [0]]);
  });

  it('makes sound geometry for any map', () => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const row = () => Array.from({ length: 11 }, () => '#..,,'[Math.floor(random() * 5)]).join('');
    for (let n = 0; n < 200; n++) {
      const sectors = sectorsOf(level(Array.from({ length: 9 }, row), [], [', floor=16 wall=stone']));
      expect(checkGeometry(sectors, wallsOf(sectors))).toEqual([]);
    }
  });

  it('lays levels out one after another', () => {
    const one = level(ROOMS, ['player 1 1 angle=90']);
    const data = buildLevels([one, one], ['stone', 'door']);
    expect(data.level_first_sector).toEqual([0, 4]);
    expect(data.placed_sector).toEqual([0, 4]);
    expect([data.placed_x[0], data.placed_y[0]]).toEqual([96, 224]);
    expect(Math.max(...(data.wall_next as number[]))).toBe(7);
    // A door shows its own texture to the room beside it, and opens to that room's ceiling.
    expect(data.wall_texture).toContain(1);
    expect(data.sector_door_height[1]).toBe(128);
  });
});

describe('checking levels', () => {
  it('accepts a level that can be finished', () => {
    expect(messages(ROOMS, ['player 1 1', 'exit 5 1'])).toEqual([]);
  });

  it('needs a start and an exit, in the open', () => {
    expect(messages(ROOMS, []).join()).toMatch(/player start.*no exit/);
    expect(messages(ROOMS, ['player 0 0', 'exit 5 1'])).toEqual(['The player start is inside solid rock.']);
    expect(messages(ROOMS, ['player 1 1', 'exit 5 1', 'bat 3 1'])).toEqual(['"bat" is inside a door.']);
  });

  it('knows a key door needs its key on the near side', () => {
    const rows = ['######', '#..K.#', '######'];
    expect(messages(rows, ['player 1 1', 'key 2 1', 'exit 4 1'])).toEqual([]);
    expect(messages(rows, ['player 1 1', 'key 4 1', 'exit 4 1'])).toEqual([
      "The player can't get from the start to the exit.",
      'The player can\'t reach "key".',
    ]);
  });

  it('knows how high the player can step', () => {
    const at = (floor: number) =>
      messages(['..a.'], ['player 0 0', 'exit 3 0'], [`a floor=${floor} ceiling=200 wall=stone`]);
    expect(at(24)).toEqual([]);
    expect(at(25)[0]).toContain("can't get from the start");
  });

  it('names symbols and textures that do not exist', () => {
    expect(messages(['.?.'], ['player 0 0', 'exit 2 0'])[0]).toContain('no material called "?"');
    const found = validateLevel(level(['..'], ['player 0 0', 'exit 1 0']), ['brick']);
    expect(found[0]?.message).toContain('texture "stone"');
  });
});
