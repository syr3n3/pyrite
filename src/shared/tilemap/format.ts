// Tilesets and tilemaps, as saved in the project.
//
// A tileset (tilesets/*.tileset.json) is a picture cut into square tiles, numbered from 0 left
// to right and top to bottom, with a tag for some tiles and groups of tiles for autotiling.
// A tilemap (levels/*.tilemap.json) is a grid of cells with layers of tiles, a collision layer
// and markers. Cells hold a tile number plus one, so 0 is empty, as runs of [count, value].

export const TILEMAP_FORMAT = 1;
export const TILE_SIZES = [8, 16, 24, 32, 48] as const;
export const MAX_MAP_SIZE = 512;

// The tags every tileset has. Custom ones come after them.
export const BUILT_IN_TAGS = ['solid', 'one-way', 'hazard', 'ladder'] as const;

export const AUTOTILE_LAYOUTS = [9, 16, 47] as const;
export type AutotileLayout = (typeof AUTOTILE_LAYOUTS)[number];

export interface AutotileGroup {
  name: string;
  layout: AutotileLayout;
  // The tile at the top left of the group's block in the picture.
  first: number;
}

export interface Tileset {
  image: string;
  tileSize: number;
  // A tag for each tile that has one, by tile number.
  tags: Record<number, string>;
  customTags: string[];
  autotiles: AutotileGroup[];
}

export interface MapLayer {
  name: string;
  cells: number[];
}

export const MARKER_KINDS = ['player', 'enemy', 'item', 'other'] as const;
export type MarkerKind = (typeof MARKER_KINDS)[number];

export interface Marker {
  kind: MarkerKind;
  column: number;
  row: number;
  // What it is, such as "slime" or "coin". Free text.
  name: string;
}

export interface Tilemap {
  tileset: string;
  columns: number;
  rows: number;
  // Drawn first to last, so the background comes first.
  layers: MapLayer[];
  // A tag number for each cell: 0 for none, then the tileset's tags from 1. Invisible in games.
  collision: number[];
  markers: Marker[];
}

export class TilemapFormatError extends Error {}

export const isTilemapPath = (path: string): boolean => /\.tilemap\.json$/i.test(path);
export const isTilesetPath = (path: string): boolean => /\.tileset\.json$/i.test(path);

// Every tag a tileset knows, in the order the collision layer numbers them from 1.
export const tagsOf = (set: Pick<Tileset, 'customTags'>): string[] => [...BUILT_IN_TAGS, ...set.customTags];

export function encodeCells(cells: number[]): number[] {
  const runs: number[] = [];
  for (let i = 0; i < cells.length;) {
    const value = cells[i] as number;
    let count = 1;
    while (cells[i + count] === value) count++;
    runs.push(count, value);
    i += count;
  }
  return runs;
}

export function decodeCells(runs: unknown, length: number, what: string): number[] {
  if (!Array.isArray(runs) || runs.length % 2 !== 0 || !runs.every((n) => Number.isInteger(n) && n >= 0)) {
    throw new TilemapFormatError(`${what} should be pairs of whole numbers: how many cells, then what is in them.`);
  }
  const cells: number[] = [];
  for (let i = 0; i < runs.length; i += 2) {
    for (let n = 0; n < (runs[i] as number); n++) cells.push(runs[i + 1] as number);
  }
  if (cells.length !== length) {
    throw new TilemapFormatError(`${what} has ${cells.length} cells, but the map has ${length}.`);
  }
  return cells;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function read(text: string, kind: string): Record<string, unknown> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new TilemapFormatError(`This ${kind} isn't valid JSON: ${(err as Error).message}`);
  }
  if (!isObject(raw)) throw new TilemapFormatError(`A ${kind} should be a JSON object.`);
  if (raw['format'] !== TILEMAP_FORMAT) {
    throw new TilemapFormatError(`This ${kind} was made by a newer Pyrite. Update Pyrite to open it.`);
  }
  return raw;
}

const whole = (raw: Record<string, unknown>, key: string, min: number, max: number, what: string): number => {
  const v = raw[key];
  if (!Number.isInteger(v) || (v as number) < min || (v as number) > max) {
    throw new TilemapFormatError(`${what} should be a whole number from ${min} to ${max}.`);
  }
  return v as number;
};

export function newTileset(image: string, tileSize: number): Tileset {
  return { image, tileSize, tags: {}, customTags: [], autotiles: [] };
}

export function parseTileset(text: string): Tileset {
  const raw = read(text, 'tileset');
  if (typeof raw['image'] !== 'string' || !raw['image']) {
    throw new TilemapFormatError('The tileset needs a picture: "image" is the path of a PNG in the project.');
  }
  const tileSize = raw['tileSize'];
  if (!TILE_SIZES.includes(tileSize as (typeof TILE_SIZES)[number])) {
    throw new TilemapFormatError(`The tile size should be one of ${TILE_SIZES.join(', ')}.`);
  }
  const customTags = Array.isArray(raw['customTags'])
    ? raw['customTags'].filter((t): t is string => typeof t === 'string' && t.trim() !== '')
    : [];
  const known = new Set(tagsOf({ customTags }));
  const tags: Record<number, string> = {};
  if (isObject(raw['tags'])) {
    for (const [key, tag] of Object.entries(raw['tags'])) {
      const tile = Number(key);
      if (Number.isInteger(tile) && tile >= 0 && typeof tag === 'string' && known.has(tag)) tags[tile] = tag;
    }
  }
  const autotiles: AutotileGroup[] = [];
  if (Array.isArray(raw['autotiles'])) {
    for (const g of raw['autotiles']) {
      if (!isObject(g) || typeof g['name'] !== 'string') continue;
      if (!AUTOTILE_LAYOUTS.includes(g['layout'] as AutotileLayout)) continue;
      if (!Number.isInteger(g['first']) || (g['first'] as number) < 0) continue;
      autotiles.push({ name: g['name'], layout: g['layout'] as AutotileLayout, first: g['first'] as number });
    }
  }
  return { image: raw['image'], tileSize: tileSize as number, tags, customTags, autotiles };
}

export function formatTileset(set: Tileset): string {
  const tags = Object.fromEntries(
    Object.entries(set.tags)
      .map(([k, v]) => [Number(k), v] as const)
      .sort((a, b) => a[0] - b[0]),
  );
  const body = {
    format: TILEMAP_FORMAT,
    image: set.image,
    tileSize: set.tileSize,
    tags,
    customTags: set.customTags,
    autotiles: set.autotiles,
  };
  return `${JSON.stringify(body, null, 2)}\n`;
}

export function newTilemap(tileset: string, columns: number, rows: number): Tilemap {
  const empty = () => Array<number>(columns * rows).fill(0);
  return {
    tileset,
    columns,
    rows,
    layers: [
      { name: 'background', cells: empty() },
      { name: 'art', cells: empty() },
    ],
    collision: empty(),
    markers: [],
  };
}

export function parseTilemap(text: string): Tilemap {
  const raw = read(text, 'tilemap');
  if (typeof raw['tileset'] !== 'string' || !raw['tileset']) {
    throw new TilemapFormatError('The map needs a tileset: "tileset" is the path of a .tileset.json file.');
  }
  const columns = whole(raw, 'columns', 1, MAX_MAP_SIZE, 'The number of columns');
  const rows = whole(raw, 'rows', 1, MAX_MAP_SIZE, 'The number of rows');
  const size = columns * rows;
  if (!Array.isArray(raw['layers']) || raw['layers'].length === 0) {
    throw new TilemapFormatError('The map needs at least one layer of tiles.');
  }
  const layers = raw['layers'].map((l, i): MapLayer => {
    if (!isObject(l)) throw new TilemapFormatError(`Layer ${i + 1} should be an object with a name and cells.`);
    const name = typeof l['name'] === 'string' && l['name'] ? l['name'] : `layer ${i + 1}`;
    return { name, cells: decodeCells(l['cells'], size, `The ${name} layer`) };
  });
  const collision =
    raw['collision'] === undefined
      ? Array<number>(size).fill(0)
      : decodeCells(raw['collision'], size, 'The collision layer');
  const markers: Marker[] = [];
  if (Array.isArray(raw['markers'])) {
    for (const m of raw['markers']) {
      if (!isObject(m) || !MARKER_KINDS.includes(m['kind'] as MarkerKind)) continue;
      const column = m['column'];
      const row = m['row'];
      if (!Number.isInteger(column) || !Number.isInteger(row)) continue;
      if ((column as number) < 0 || (column as number) >= columns || (row as number) < 0 || (row as number) >= rows)
        continue;
      markers.push({
        kind: m['kind'] as MarkerKind,
        column: column as number,
        row: row as number,
        name: typeof m['name'] === 'string' ? m['name'] : '',
      });
    }
  }
  return { tileset: raw['tileset'], columns, rows, layers, collision, markers };
}

// One line per layer, so a change to one layer is a change to one line.
export function formatTilemap(map: Tilemap): string {
  const line = (value: unknown) => JSON.stringify(value);
  const layers = map.layers.map((l) => `    { "name": ${line(l.name)}, "cells": ${line(encodeCells(l.cells))} }`);
  const markers = map.markers.map((m) => `    ${line(m)}`);
  return [
    '{',
    `  "format": ${TILEMAP_FORMAT},`,
    `  "tileset": ${line(map.tileset)},`,
    `  "columns": ${map.columns},`,
    `  "rows": ${map.rows},`,
    `  "layers": [\n${layers.join(',\n')}\n  ],`,
    `  "collision": ${line(encodeCells(map.collision))},`,
    markers.length ? `  "markers": [\n${markers.join(',\n')}\n  ]` : '  "markers": []',
    '}',
    '',
  ].join('\n');
}

// The map with a new size, keeping what was drawn at the top left.
export function resizeTilemap(map: Tilemap, columns: number, rows: number): Tilemap {
  const move = (cells: number[]) => {
    const out = Array<number>(columns * rows).fill(0);
    for (let r = 0; r < Math.min(rows, map.rows); r++) {
      for (let c = 0; c < Math.min(columns, map.columns); c++)
        out[r * columns + c] = cells[r * map.columns + c] as number;
    }
    return out;
  };
  return {
    ...map,
    columns,
    rows,
    layers: map.layers.map((l) => ({ ...l, cells: move(l.cells) })),
    collision: move(map.collision),
    markers: map.markers.filter((m) => m.column < columns && m.row < rows),
  };
}
