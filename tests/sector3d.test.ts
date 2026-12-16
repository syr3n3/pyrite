import { beforeAll, describe, expect, it } from 'vitest';
import { LIBRARIES } from '@shared/libraries';
import { sectorLists, stripCostumes, texturesOf, type PlayFrom } from '@shared/libraries/sector3d';
import type { ProjectFile, ProjectSnapshot } from '@shared/project';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

const MAP = `name: Test
materials:
. floor=0 ceiling=128 wall=stone
u floor=16 ceiling=128 wall=stone
h floor=64 ceiling=128 wall=stone
D door=normal floor=0 wall=stone
K door=key floor=0 wall=stone
c kind=crusher floor=0 ceiling=96 wall=stone
x kind=secret floor=0 ceiling=96 wall=stone
map:
###########
#....D..c.#
#..u.#K####
#..h.#x####
###########
things:
player 1 1
bat 4 1
key 7 1 offset=0,10
exit 9 1
`;

const file = (path: string, kind: ProjectFile['kind']): ProjectFile => ({ path, kind, size: 1, modified: 0 });
const snapshot = {
  files: [file('assets/textures/stone.png', 'image'), file('levels/1-test.map', 'level')],
} as ProjectSnapshot;
const SIZES = [{ name: 'bat', width: 20, height: 30 }];
const COSTUMES = ['bat', ...stripCostumes(texturesOf(snapshot)).map((c) => c.name)];

async function run(lines: string[], frames = 4, playFrom?: PlayFrom): Promise<Game> {
  const body = lines.map((l) => `    ${l}`).join('\n');
  const source = `import sector3d\n\nout = []\n\n@when_flag_clicked\ndef start():\n    sector3d.load_level(1)\n${body}\n`;
  const result = build({
    sprites: { Sprite1: source },
    modules: { sector3d: LIBRARIES['sector3d']?.source ?? '' },
    costumes: COSTUMES,
    data: sectorLists(snapshot, { 'levels/1-test.map': MAP }, SIZES, undefined, playFrom),
  });
  expect(errors(result)).toEqual([]);
  return (await Game.load(result.project)).start().frames(frames);
}

const texts = (game: Game) => (game.get('out') as unknown[]).map(String);
const walk = (times: number, forward: number) => [
  `for i in range(${times}):`,
  `    sector3d.move_player(${forward}, 0)`,
];
const place = ['out.append(round(sector3d.player_x))', 'out.append(round(sector3d.player_y))'];

describe('sector3d', () => {
  beforeAll(() => {
    expect(COSTUMES).toHaveLength(161);
  });

  it('starts the player and the things where the map puts them', async () => {
    const game = await run([...place, 'out.append(sector3d.sprite_kind[0])', 'out.append(sector3d.sprite_height[0])']);
    expect(game.get('out')).toEqual([96, 224, 'bat', 30]);
    expect(game.get('sector3d.sprite_kind')).toEqual(['bat', 'key']);
  });

  it('keeps bodies out of walls, and lets them slide', async () => {
    const west = await run(['sector3d.player_angle = 180', ...walk(20, 4), ...place]);
    const [x, y] = west.get('out') as number[];
    expect(x).toBeGreaterThanOrEqual(80);
    expect(x).toBeLessThan(84);
    expect(y).toBe(224);
    const slide = await run(['sector3d.player_angle = 225', ...walk(10, 4), ...place]);
    expect((slide.get('out') as number[])[1]).toBeLessThan(200);
  });

  it('climbs steps but not ledges', async () => {
    const start = ['sector3d.player_x = 224', 'sector3d.player_angle = 270'];
    const game = await run([...start, ...walk(60, 4), ...place]);
    const [, y] = game.get('out') as number[];
    // Up onto the 16 high step, and stopped by the 64 high ledge behind it.
    expect(y).toBeLessThan(192);
    expect(y).toBeGreaterThanOrEqual(144);
    expect(Number(game.get('sector3d.eye'))).toBeCloseTo(60, 0);
  });

  it('opens doors, and needs the key for locked ones', async () => {
    const wait = ['for i in range(40):', '    sector3d.update_level()'];
    const game = await run([
      'sector3d.player_x = 300',
      'out.append(sector3d.open_door())',
      'out.append(sector3d.open_door())',
      ...walk(10, 4),
      'out.append(sector3d.player_x < 320)',
      ...wait,
      ...walk(38, 4),
      'out.append(sector3d.player_x > 400)',
      'sector3d.player_x = 416',
      'out.append(sector3d.open_door())',
      'sector3d.has_key = True',
      'out.append(sector3d.open_door())',
    ]);
    expect(texts(game)).toEqual(['opened', '', 'true', 'true', 'locked', 'opened']);
  });

  it('sees through openings and not through walls', async () => {
    const see = (x1: number, y1: number, x2: number, y2: number) =>
      `out.append(sector3d.line_of_sight(sector3d.player_sector, ${x1}, ${y1}, 44, ${x2}, ${y2}, 44))`;
    const game = await run([see(96, 224, 280, 224), see(96, 224, 480, 224), see(96, 224, 96, 90)]);
    expect(texts(game)).toEqual(['true', 'false', 'true']);
  });

  it('finds what the player aims at', async () => {
    const game = await run([
      'out.append(sector3d.aim())',
      'sector3d.sprite_target[0] = True',
      'out.append(sector3d.aim())',
      'sector3d.turn_player(90)',
      'out.append(sector3d.aim())',
    ]);
    expect(game.get('out')).toEqual([-1, 0, -1]);
  });

  it('notices crushers, secrets and the exit', async () => {
    const at = (column: number, row: number, body: string) =>
      run(['sector3d.update_level()', `out.append(${body})`], 4, { path: 'levels/1-test.map', column, row });
    expect((await at(6, 3, 'sector3d.secrets_found')).get('out')).toEqual([1]);
    expect(texts(await at(9, 1, 'sector3d.at_exit()'))).toEqual(['true']);
    expect(texts(await at(1, 1, 'sector3d.at_exit()'))).toEqual(['false']);
    const crushed = await run(
      ['for i in range(64):', '    sector3d.update_level()', 'out.append(sector3d.danger)'],
      4,
      { path: 'levels/1-test.map', column: 8, row: 1 },
    );
    expect(crushed.get('out')).toEqual(['crusher']);
  });

  it('stamps walls inside the sizes Scratch allows, far ones first', async () => {
    const game = await run(['sector3d.render()']);
    const walls = game.stamps.filter((s) => s.costume.startsWith('strip:'));
    expect(walls.length).toBeGreaterThan(10);
    for (const s of walls) {
      expect(s.size * 2.56).toBeLessThanOrEqual(537);
      expect(Math.abs(s.x)).toBeLessThanOrEqual(241);
    }
    const bat = game.stamps.find((s) => s.costume === 'bat');
    // 192 ahead, 30 tall, in the middle of the view.
    expect(bat?.x).toBeCloseTo(0);
    expect(bat?.size).toBeCloseTo((240 / 192) * 100);
  });

  it('draws the same from every place in the level without getting stuck', async () => {
    const game = await run(
      [
        'for i in range(len(sector3d.placed_x)):',
        '    sector3d.player_x = sector3d.placed_x[i]',
        '    sector3d.player_y = sector3d.placed_y[i]',
        '    sector3d.player_sector = sector3d.placed_sector[i]',
        '    for turn in range(12):',
        '        sector3d.turn_player(30)',
        '        sector3d.render()',
        'out.append("done")',
      ],
      60,
    );
    expect(game.get('out')).toEqual(['done']);
  });
});
