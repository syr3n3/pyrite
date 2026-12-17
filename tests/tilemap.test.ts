import { describe, expect, it } from 'vitest';
import { LIBRARIES } from '@shared/libraries';
import { tileCostumes, tilemapLists, type TilesetPicture } from '@shared/libraries/tilemap';
import type { ProjectFile, ProjectSnapshot } from '@shared/project';
import { formatTilemap, formatTileset, newTilemap, type Tilemap } from '@shared/tilemap/format';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

// A 3 by 3 tileset of 16-pixel tiles, drawn at 2x. Tiles 1 to 4 (0 to 3 in the picture) are solid,
// one-way, a ladder and lava, and the whole picture is a 9-tile ground group.
const SET = formatTileset({
  image: 'assets/tiles/set.png',
  tileSize: 16,
  tags: { 0: 'solid', 1: 'one-way', 2: 'ladder', 3: 'lava' },
  customTags: ['lava'],
  autotiles: [{ name: 'ground', layout: 9, first: 0 }],
});
const PICTURES: Record<string, TilesetPicture> = {
  'assets/tiles/set.png': { columns: 3, rows: 3, filled: Array<boolean>(9).fill(true) },
};

// 4 columns by 3 rows. Rows count from the top in the file, and y from the bottom in the game.
function level(): Tilemap {
  const map = newTilemap('tilesets/set.tileset.json', 4, 3);
  const art = map.layers[1] as { cells: number[] };
  art.cells = [0, 0, 0, 3, 0, 2, 0, 4, 1, 1, 1, 1];
  // The collision layer makes the top left cell a ladder, over the empty art.
  map.collision[0] = 4;
  map.markers.push(
    { kind: 'player', column: 0, row: 1, name: '' },
    { kind: 'enemy', column: 2, row: 1, name: 'slime' },
    { kind: 'enemy', column: 3, row: 0, name: 'bat' },
  );
  return map;
}

const file = (path: string, kind: ProjectFile['kind']): ProjectFile => ({ path, kind, size: 1, modified: 0 });

function project(map: Tilemap) {
  const snapshot = {
    files: [file('tilesets/set.tileset.json', 'tileset'), file('levels/level-1.tilemap.json', 'tilemap')],
    manifest: { settings: { pixelScale: 2 } },
  } as unknown as ProjectSnapshot;
  const texts = { 'tilesets/set.tileset.json': SET, 'levels/level-1.tilemap.json': formatTilemap(map) };
  return { snapshot, texts };
}

async function run(lines: string[], map = level()): Promise<Game> {
  const { snapshot, texts } = project(map);
  const body = lines.map((l) => `    ${l}`).join('\n');
  const source = `import tilemap\n\nout = []\n\n@when_flag_clicked\ndef start():\n${body}\n`;
  const result = build({
    sprites: { Sprite1: source },
    modules: { tilemap: LIBRARIES['tilemap']?.source ?? '' },
    costumes: ['costume1', 'pyrite:big', ...tileCostumes(snapshot, texts, PICTURES).map((c) => c.name)],
    data: tilemapLists(snapshot, texts, PICTURES),
  });
  expect(errors(result)).toEqual([]);
  return (await Game.load(result.project)).start().frames(5);
}

const out = (game: Game) => (game.get('out') as unknown[]).map(String);

// Tiles are 32 steps, so the middle of column c is 32c + 16, and of row r (from the top) is
// 32 × (2 - r) + 16.
describe('tilemaps from the editor', () => {
  it('loads by name and reads tiles and tags', async () => {
    const game = await run([
      'out.append(tilemap.load("level-2"))',
      'out.append(tilemap.load("level-1"))',
      'out.append(tilemap.width())',
      'out.append(tilemap.tile_on("art", 16, 16))',
      'out.append(tilemap.tile_on(2, 112, 80))',
      'out.append(tilemap.tile_on("background", 16, 16))',
      'out.append(tilemap.tile_at(112, 80))',
      'out.append(tilemap.is_solid(48, 16))',
      'out.append(tilemap.is_solid(48, 48))',
      'out.append(tilemap.is_one_way(48, 48))',
      'out.append(tilemap.is_ladder(16, 80))',
      'out.append(tilemap.is_ladder(112, 80))',
      'out.append(tilemap.tag_at(112, 48))',
      'out.append(tilemap.is_hazard(112, 48))',
      'out.append(tilemap.is_solid(-5, 16))',
    ]);
    expect(out(game)).toEqual([
      'false',
      'true',
      '128',
      '1',
      '3',
      '0',
      '3',
      'true',
      'false',
      'true',
      'true',
      'true',
      'lava',
      'false',
      'true',
    ]);
  });

  it('finds markers by kind', async () => {
    const game = await run([
      'tilemap.load("level-1")',
      'out.append(tilemap.start_x())',
      'out.append(tilemap.start_y())',
      'out.append(tilemap.marker_count("enemy"))',
      'out.append(tilemap.marker_name("enemy", 1))',
      'out.append(tilemap.marker_x("enemy", 1))',
      'out.append(tilemap.marker_y("enemy", 1))',
      'out.append(tilemap.marker_count("item"))',
    ]);
    expect(out(game)).toEqual(['16', '48', '2', 'bat', '112', '80', '0']);
  });

  it('changes tiles, fitting autotiles and tags', async () => {
    const game = await run([
      'tilemap.load("level-1")',
      // Ground above the second cell of the bottom row: it becomes the box's middle.
      'tilemap.set_autotile("art", 48, 48, "ground")',
      'out.append(tilemap.tile_on("art", 48, 48))',
      'out.append(tilemap.tile_on("art", 48, 16))',
      'out.append(tilemap.is_solid(48, 48))',
      'tilemap.set_tile("art", 48, 48, 0)',
      'out.append(tilemap.tile_on("art", 48, 16))',
      'out.append(tilemap.is_solid(48, 48))',
    ]);
    // Tile 2 is the top middle piece, which is one-way here, and 5 the middle.
    expect(out(game)).toEqual(['2', '5', 'false', '2', 'false']);
  });

  it('stamps every layer, bottom first', async () => {
    const game = await run(['tilemap.load("level-1")', 'tilemap.look_at(0, 0)', 'tilemap.draw()']);
    expect(game.stamps.map((s) => s.costume)).toEqual([
      'tile:1:1',
      'tile:1:1',
      'tile:1:1',
      'tile:1:1',
      'tile:1:2',
      'tile:1:4',
      'tile:1:3',
    ]);
    expect(game.stamps[0]).toEqual({ costume: 'tile:1:1', x: -48, y: -32, size: 100 });
  });
});
