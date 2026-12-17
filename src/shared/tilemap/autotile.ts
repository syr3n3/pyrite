import type { AutotileGroup, AutotileLayout, Tileset } from './format';

// Autotiling: painting with a group of tiles picks the piece for each cell from which of its
// eight neighbours are in the same group. Off the map counts as the same, so ground carries on
// past the edge.
//
// A group is a block of tiles in the tileset picture, starting at its top left tile:
// - 9 tiles, 3 by 3: the corners, edges and middle of a box.
// - 16 tiles, 4 by 4: one for each mix of the four sides. The piece is number
//   up + 2 × right + 4 × down + 8 × left, counting a side when the same group is there.
// - 47 tiles, 8 by 6 with the last left empty: one for each mix of sides and corners. A corner
//   only counts when both sides next to it do, which leaves 47. They go in order of their number,
//   counting up = 1, up right = 2, right = 4, down right = 8, down = 16, down left = 32, left = 64
//   and up left = 128.

export const N = 1;
export const NE = 2;
export const E = 4;
export const SE = 8;
export const S = 16;
export const SW = 32;
export const W = 64;
export const NW = 128;

// Steps to each neighbour, matching the bits above.
const AROUND: [number, number, number][] = [
  [0, -1, N],
  [1, -1, NE],
  [1, 0, E],
  [1, 1, SE],
  [0, 1, S],
  [-1, 1, SW],
  [-1, 0, W],
  [-1, -1, NW],
];

export const BLOCK_WIDTH: Record<AutotileLayout, number> = { 9: 3, 16: 4, 47: 8 };
export const BLOCK_HEIGHT: Record<AutotileLayout, number> = { 9: 3, 16: 4, 47: 6 };

// Leaves out the corners whose two sides aren't both there.
export function reduceMask(mask: number): number {
  let out = mask & (N | E | S | W);
  if (mask & NE && mask & N && mask & E) out |= NE;
  if (mask & SE && mask & S && mask & E) out |= SE;
  if (mask & SW && mask & S && mask & W) out |= SW;
  if (mask & NW && mask & N && mask & W) out |= NW;
  return out;
}

export const BLOB_MASKS: number[] = [...new Set(Array.from({ length: 256 }, (_v, m) => reduceMask(m)))].sort(
  (a, b) => a - b,
);

export function slotFor(layout: AutotileLayout, mask: number): number {
  if (layout === 47) return BLOB_MASKS.indexOf(reduceMask(mask));
  const up = (mask & N) !== 0;
  const right = (mask & E) !== 0;
  const down = (mask & S) !== 0;
  const left = (mask & W) !== 0;
  if (layout === 16) return (up ? 1 : 0) + (right ? 2 : 0) + (down ? 4 : 0) + (left ? 8 : 0);
  // A box has no piece for a cell open on both sides, so those take the middle.
  const column = left === right ? 1 : left ? 2 : 0;
  const row = up === down ? 1 : up ? 2 : 0;
  return row * 3 + column;
}

// The tile numbers of a group, by slot.
export function groupTiles(group: AutotileGroup, tilesetColumns: number): number[] {
  const width = BLOCK_WIDTH[group.layout];
  return Array.from(
    { length: group.layout },
    (_v, slot) => group.first + Math.floor(slot / width) * tilesetColumns + (slot % width),
  );
}

export const pieceFor = (group: AutotileGroup, tilesetColumns: number, mask: number): number =>
  groupTiles(group, tilesetColumns)[slotFor(group.layout, mask)] as number;

// The group a tile belongs to, if any, as an index into the tileset's groups.
export function groupOfTile(set: Tileset, tilesetColumns: number, tile: number): number {
  return set.autotiles.findIndex((g) => groupTiles(g, tilesetColumns).includes(tile));
}

// For the game: the tile, plus one, for each of the 256 ways the neighbours can be.
export const autotileTable = (group: AutotileGroup, tilesetColumns: number): number[] =>
  Array.from({ length: 256 }, (_v, mask) => pieceFor(group, tilesetColumns, mask) + 1);

interface Grid {
  columns: number;
  rows: number;
  // Tile numbers plus one, 0 for empty.
  cells: number[];
}

function maskAt(grid: Grid, column: number, row: number, inGroup: (cell: number) => boolean): number {
  let mask = 0;
  for (const [dx, dy, bit] of AROUND) {
    const c = column + dx;
    const r = row + dy;
    const off = c < 0 || r < 0 || c >= grid.columns || r >= grid.rows;
    if (off || inGroup(grid.cells[r * grid.columns + c] as number)) mask |= bit;
  }
  return mask;
}

// Puts a cell's tile, then picks the right piece again for it and the autotiled cells around it.
// The tile is a tile number plus one, or 0 to empty the cell; a group's tile picks its piece.
export function placeTile(grid: Grid, set: Tileset, tilesetColumns: number, column: number, row: number, cell: number) {
  grid.cells[row * grid.columns + column] = cell;
  const groups = set.autotiles.map((g) => new Set(groupTiles(g, tilesetColumns).map((t) => t + 1)));
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const c = column + dx;
      const r = row + dy;
      if (c < 0 || r < 0 || c >= grid.columns || r >= grid.rows) continue;
      const here = grid.cells[r * grid.columns + c] as number;
      const g = groups.findIndex((members) => members.has(here));
      if (g < 0) continue;
      const members = groups[g] as Set<number>;
      const mask = maskAt(grid, c, r, (n) => members.has(n));
      grid.cells[r * grid.columns + c] = pieceFor(set.autotiles[g] as AutotileGroup, tilesetColumns, mask) + 1;
    }
  }
}
