import { groupTiles, placeTile } from './autotile';
import type { Marker, Tilemap, Tileset } from './format';

// Changes to a tilemap, made by the editor. Each returns a new map and leaves the old one as it
// was, so it can be an undo step.

export interface Cell {
  column: number;
  row: number;
}

// What a stroke puts down: a tile, a whole autotile group, or a tag on the collision layer.
export type Brush =
  { kind: 'tile'; tile: number } | { kind: 'group'; group: number } | { kind: 'tag'; tag: number } | { kind: 'erase' };

// The layer being edited: a tile layer by index, or the collision layer.
export type Target = number | 'collision';

export const isOnMap = (map: Tilemap, c: Cell): boolean =>
  c.column >= 0 && c.row >= 0 && c.column < map.columns && c.row < map.rows;

export function cellsBetween(from: Cell, to: Cell): Cell[] {
  const cells: Cell[] = [];
  const steps = Math.max(Math.abs(to.column - from.column), Math.abs(to.row - from.row));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    cells.push({
      column: Math.round(from.column + (to.column - from.column) * t),
      row: Math.round(from.row + (to.row - from.row) * t),
    });
  }
  return cells;
}

export function cellsInside(from: Cell, to: Cell): Cell[] {
  const cells: Cell[] = [];
  for (let row = Math.min(from.row, to.row); row <= Math.max(from.row, to.row); row++) {
    for (let column = Math.min(from.column, to.column); column <= Math.max(from.column, to.column); column++) {
      cells.push({ column, row });
    }
  }
  return cells;
}

function copy(map: Tilemap, target: Target): { next: Tilemap; cells: number[] } {
  if (target === 'collision') {
    const cells = [...map.collision];
    return { next: { ...map, collision: cells }, cells };
  }
  const cells = [...(map.layers[target]?.cells ?? [])];
  const layers = map.layers.map((l, i) => (i === target ? { ...l, cells } : l));
  return { next: { ...map, layers }, cells };
}

// What a brush puts in a cell before autotiling: a tile number plus one, a tag number, or 0.
function valueOf(brush: Brush, set: Tileset, columns: number): number {
  if (brush.kind === 'tile') return brush.tile + 1;
  if (brush.kind === 'tag') return brush.tag;
  if (brush.kind === 'group') {
    const group = set.autotiles[brush.group];
    return group ? (groupTiles(group, columns)[0] as number) + 1 : 0;
  }
  return 0;
}

export function paintCells(
  map: Tilemap,
  target: Target,
  cells: Cell[],
  brush: Brush,
  set: Tileset,
  setColumns: number,
): Tilemap {
  const { next, cells: grid } = copy(map, target);
  const value = valueOf(brush, set, setColumns);
  const area = { columns: map.columns, rows: map.rows, cells: grid };
  for (const c of cells) {
    if (!isOnMap(map, c)) continue;
    if (target === 'collision') grid[c.row * map.columns + c.column] = value;
    else placeTile(area, set, setColumns, c.column, c.row, value);
  }
  return next;
}

// Every cell joined to this one by sides that holds the same thing.
export function connectedCells(map: Tilemap, target: Target, start: Cell): Cell[] {
  const grid = target === 'collision' ? map.collision : (map.layers[target]?.cells ?? []);
  const at = (c: Cell) => grid[c.row * map.columns + c.column];
  const want = at(start);
  const seen = new Set<number>();
  const found: Cell[] = [];
  const queue = [start];
  for (let c = queue.pop(); c; c = queue.pop()) {
    const key = c.row * map.columns + c.column;
    if (!isOnMap(map, c) || seen.has(key) || at(c) !== want) continue;
    seen.add(key);
    found.push(c);
    queue.push(
      { column: c.column + 1, row: c.row },
      { column: c.column - 1, row: c.row },
      { column: c.column, row: c.row + 1 },
      { column: c.column, row: c.row - 1 },
    );
  }
  return found;
}

export const markerAt = (map: Tilemap, c: Cell): number =>
  map.markers.findIndex((m) => m.column === c.column && m.row === c.row);

// Puts a marker in a cell, replacing one that was there. There is only one player start.
export function placeMarker(map: Tilemap, marker: Marker): Tilemap {
  const markers = map.markers.filter(
    (m) => !(m.column === marker.column && m.row === marker.row) && !(marker.kind === 'player' && m.kind === 'player'),
  );
  return { ...map, markers: [...markers, marker] };
}

export function moveMarker(map: Tilemap, index: number, to: Cell): Tilemap {
  const marker = map.markers[index];
  if (!marker || !isOnMap(map, to)) return map;
  const others = map.markers.filter((m, i) => i !== index && !(m.column === to.column && m.row === to.row));
  return { ...map, markers: [...others, { ...marker, ...to }] };
}

export const removeMarker = (map: Tilemap, index: number): Tilemap => ({
  ...map,
  markers: map.markers.filter((_m, i) => i !== index),
});
