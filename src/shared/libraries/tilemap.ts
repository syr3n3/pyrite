import type { DataValue } from '../data-file';
import type { CostumeEntry, ProjectSnapshot } from '../project';
import { autotileTable, groupTiles } from '../tilemap/autotile';
import { parseTilemap, parseTileset, tagsOf, type Tilemap, type Tileset } from '../tilemap/format';

// What libraries/tilemap.py needs from the project: every tilemap and tileset as lists, and a
// costume for every tile it can stamp.

// The size of a tileset's picture in tiles, and which tiles have something in them. Only the
// build can read pictures, so the editor's checks go without.
export interface TilesetPicture {
  columns: number;
  rows: number;
  filled: boolean[];
}

export const TILE_FOLDER = 'pyrite:tile/';

// A costume file for one tile: which tile, how big a tile is, how much bigger to draw it, and
// the picture. The build cuts it out.
export const tileFile = (tile: number, tileSize: number, scale: number, image: string): string =>
  `${TILE_FOLDER}${tile}/${tileSize}/${scale}/${image}`;

export function parseTileFile(file: string): { tile: number; tileSize: number; scale: number; image: string } | null {
  const m = /^pyrite:tile\/(\d+)\/(\d+)\/(\d+)\/(.+)$/.exec(file);
  return m ? { tile: Number(m[1]), tileSize: Number(m[2]), scale: Number(m[3]), image: m[4] as string } : null;
}

export const TILEMAP_LISTS = [
  'set_first_tag',
  'tag_names',
  'set_tile_size',
  'set_first_tile',
  'set_first_group',
  'tile_tags',
  'tile_groups',
  'group_names',
  'group_sets',
  'autotile_table',
  'map_names',
  'map_sets',
  'map_columns',
  'map_rows',
  'map_layer_count',
  'map_first_layer',
  'layer_names',
  'map_first_cell',
  'cells',
  'map_first_collision',
  'collision',
  'map_first_marker',
  'map_marker_count',
  'marker_kinds',
  'marker_x',
  'marker_y',
  'marker_names',
] as const;

type Lists = Record<(typeof TILEMAP_LISTS)[number], DataValue[]>;

const baseName = (path: string, ending: RegExp) => path.slice(path.lastIndexOf('/') + 1).replace(ending, '');
export const mapName = (path: string): string => baseName(path, /\.tilemap\.json$/i);

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

interface Read<T> {
  path: string;
  value: T;
}

function readAll<T>(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  kind: 'tilemap' | 'tileset',
  parse: (t: string) => T,
): Read<T>[] {
  return snapshot.files
    .filter((f) => f.kind === kind)
    .map((f) => f.path)
    .sort(byName)
    .flatMap((path) => {
      const text = texts[path];
      if (text === undefined) return [];
      try {
        return [{ path, value: parse(text) }];
      } catch {
        // The editor shows what's wrong with the file. The game goes on without it.
        return [];
      }
    });
}

export const tilesetsOf = (snapshot: ProjectSnapshot, texts: Record<string, string>): Read<Tileset>[] =>
  readAll(snapshot, texts, 'tileset', parseTileset);

export const tilemapsOf = (snapshot: ProjectSnapshot, texts: Record<string, string>): Read<Tilemap>[] =>
  readAll(snapshot, texts, 'tilemap', parseTilemap);

export function tilemapLists(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  pictures: Record<string, TilesetPicture> = {},
): Record<string, DataValue[]> {
  const scale = snapshot.manifest.settings.pixelScale;
  const lists = Object.fromEntries(TILEMAP_LISTS.map((name) => [name, []])) as unknown as Lists;
  const sets = tilesetsOf(snapshot, texts);
  const setIndex = new Map(sets.map((s, i) => [s.path, i]));

  sets.forEach(({ value: set }, s) => {
    const picture = pictures[set.image];
    const columns = picture?.columns ?? 1;
    const count = columns * (picture?.rows ?? 1);
    const tags = tagsOf(set);
    lists.set_first_tag.push(lists.tag_names.length);
    lists.tag_names.push(...tags);
    lists.set_tile_size.push(set.tileSize * scale);
    lists.set_first_tile.push(lists.tile_tags.length);
    lists.set_first_group.push(lists.group_names.length);
    const groupOf = new Map<number, number>();
    for (const group of set.autotiles) {
      lists.group_names.push(group.name);
      lists.group_sets.push(s + 1);
      for (const tile of groupTiles(group, columns)) groupOf.set(tile, lists.group_names.length);
      lists.autotile_table.push(...autotileTable(group, columns));
    }
    for (let tile = 0; tile < count; tile++) {
      const tag = set.tags[tile];
      lists.tile_tags.push(tag ? tags.indexOf(tag) + 1 : 0);
      lists.tile_groups.push(groupOf.get(tile) ?? 0);
    }
  });

  for (const { path, value: map } of tilemapsOf(snapshot, texts)) {
    const s = setIndex.get(map.tileset);
    if (s === undefined) continue;
    const size = (sets[s] as Read<Tileset>).value.tileSize * scale;
    lists.map_names.push(mapName(path));
    lists.map_sets.push(s + 1);
    lists.map_columns.push(map.columns);
    lists.map_rows.push(map.rows);
    lists.map_layer_count.push(map.layers.length);
    lists.map_first_layer.push(lists.layer_names.length);
    lists.layer_names.push(...map.layers.map((l) => l.name));
    lists.map_first_cell.push(lists.cells.length);
    for (const layer of map.layers) lists.cells.push(...layer.cells);
    lists.map_first_collision.push(lists.collision.length);
    lists.collision.push(...map.collision);
    lists.map_first_marker.push(lists.marker_kinds.length);
    lists.map_marker_count.push(map.markers.length);
    for (const m of map.markers) {
      lists.marker_kinds.push(m.kind);
      lists.marker_x.push((m.column + 0.5) * size);
      lists.marker_y.push((map.rows - m.row - 0.5) * size);
      lists.marker_names.push(m.name);
    }
  }
  return Object.fromEntries(TILEMAP_LISTS.map((name) => [`pyrite:tilemaps/${name}`, lists[name]]));
}

// A costume for each tile with something in it, named "tile:" and the tileset and tile numbers,
// both from 1.
export function tileCostumes(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  pictures: Record<string, TilesetPicture>,
): CostumeEntry[] {
  const scale = snapshot.manifest.settings.pixelScale;
  return tilesetsOf(snapshot, texts).flatMap(({ value: set }, s) => {
    const picture = pictures[set.image];
    if (!picture) return [];
    const half = (set.tileSize * scale) / 2;
    return picture.filled.flatMap((filled, tile): CostumeEntry[] =>
      filled
        ? [
            {
              name: `tile:${s + 1}:${tile + 1}`,
              file: tileFile(tile, set.tileSize, scale, set.image),
              rotationCenterX: half,
              rotationCenterY: half,
              pixelArt: true,
            },
          ]
        : [],
    );
  });
}
