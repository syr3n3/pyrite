import { CELL, DEFAULT_MATERIAL, EXIT, PLAYER, ROCK, type Level, type Material, type Thing } from './format';
import type { Cell } from './validate';

// Changes to a level, each returning a new one. The map editor is built from these.

export const MIN_SIZE = 3;
export const MAX_SIZE = 64;

export const columnsOf = (level: Level): number => level.rows[0]?.length ?? 0;

export const isOnMap = (level: Level, [column, row]: Cell): boolean =>
  column >= 0 && row >= 0 && column < columnsOf(level) && row < level.rows.length;

export function paint(level: Level, cells: readonly Cell[], symbol: string): Level {
  const rows = level.rows.map((r) => [...r]);
  let changed = false;
  for (const [c, r] of cells) {
    const row = rows[r];
    if (!row || row[c] === undefined || row[c] === symbol) continue;
    row[c] = symbol;
    changed = true;
  }
  return changed ? { ...level, rows: rows.map((r) => r.join('')) } : level;
}

// Every cell on the straight line between two, so a fast stroke leaves no gaps.
export function cellsBetween([c0, r0]: Cell, [c1, r1]: Cell): Cell[] {
  const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
  return Array.from({ length: steps + 1 }, (_, i): Cell => {
    const t = steps ? i / steps : 0;
    return [Math.round(c0 + (c1 - c0) * t), Math.round(r0 + (r1 - r0) * t)];
  });
}

export function cellsInside([c0, r0]: Cell, [c1, r1]: Cell): Cell[] {
  const [left, top] = [Math.min(c0, c1), Math.min(r0, r1)];
  const width = Math.abs(c1 - c0) + 1;
  return Array.from({ length: width * (Math.abs(r1 - r0) + 1) }, (_, i) => [
    left + (i % width),
    top + Math.floor(i / width),
  ]);
}

// The cells joined to this one that have the same symbol.
export function connected(level: Level, start: Cell): Cell[] {
  const symbol = level.rows[start[1]]?.[start[0]];
  if (symbol === undefined) return [];
  const seen = new Set([start.join()]);
  const found: Cell[] = [start];
  for (const [c, r] of found) {
    const beside: Cell[] = [
      [c + 1, r],
      [c - 1, r],
      [c, r + 1],
      [c, r - 1],
    ];
    for (const next of beside) {
      if (seen.has(next.join()) || level.rows[next[1]]?.[next[0]] !== symbol) continue;
      seen.add(next.join());
      found.push(next);
    }
  }
  return found;
}

// New cells are rock. Things on cells that go are removed with them.
export function resize(level: Level, columns: number, rows: number): Level {
  const clamp = (n: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(n)));
  const [width, height] = [clamp(columns), clamp(rows)];
  const resized = Array.from({ length: height }, (_, r) => (level.rows[r] ?? '').slice(0, width).padEnd(width, ROCK));
  return { ...level, rows: resized, things: level.things.filter((t) => t.column < width && t.row < height) };
}

export function addThing(level: Level, thing: Thing): Level {
  // There is only ever one start and one exit, so placing it again moves it.
  const single = thing.kind === PLAYER || thing.kind === EXIT;
  const kept = single ? level.things.filter((t) => t.kind !== thing.kind) : level.things;
  return { ...level, things: [...kept, thing] };
}

export const patchThing = (level: Level, index: number, patch: Partial<Thing>): Level => ({
  ...level,
  things: level.things.map((t, i) => (i === index ? { ...t, ...patch } : t)),
});

export const removeThing = (level: Level, index: number): Level => ({
  ...level,
  things: level.things.filter((_, i) => i !== index),
});

// The cell and offset for a place given in cells from the top left, such as 2.5 and 1.25.
// Offsets snap to eighths of a cell, which keeps the file tidy.
export function placeAt(x: number, y: number): Pick<Thing, 'column' | 'row' | 'offsetX' | 'offsetY'> {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const step = CELL / 8;
  const snap = (v: number) => Math.round((v * CELL) / step) * step;
  // Adding 0 turns -0 into 0.
  return { column, row, offsetX: snap(x - column - 0.5) + 0, offsetY: snap(row + 0.5 - y) + 0 };
}

// Where a thing is, in cells from the top left.
export const thingCenter = (t: Thing): [x: number, y: number] => [
  t.column + 0.5 + t.offsetX / CELL,
  t.row + 0.5 - t.offsetY / CELL,
];

const SYMBOLS = '.,:;-=+*abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// A symbol no material uses, or null when they have all gone.
export const freeSymbol = (level: Level): string | null =>
  [...SYMBOLS].find((s) => !level.materials.some((m) => m.symbol === s)) ?? null;

export function addMaterial(level: Level, from?: Material): Level {
  const symbol = freeSymbol(level);
  return symbol ? { ...level, materials: [...level.materials, { ...DEFAULT_MATERIAL, ...from, symbol }] } : level;
}

// A new symbol is changed on the map too.
export function patchMaterial(level: Level, symbol: string, patch: Partial<Material>): Level {
  const next = patch.symbol ?? symbol;
  const taken = next !== symbol && (next === ROCK || level.materials.some((m) => m.symbol === next));
  if ([...next].length !== 1 || /\s/.test(next) || taken) return level;
  return {
    ...level,
    materials: level.materials.map((m) => (m.symbol === symbol ? { ...m, ...patch } : m)),
    rows: next === symbol ? level.rows : level.rows.map((r) => r.replaceAll(symbol, next)),
  };
}

// Cells made of it become rock.
export const removeMaterial = (level: Level, symbol: string): Level => ({
  ...level,
  materials: level.materials.filter((m) => m.symbol !== symbol),
  rows: level.rows.map((r) => r.replaceAll(symbol, ROCK)),
});

// What a new level starts as: one room with a start and an exit.
export function newLevel(name: string, texture: string): Level {
  const room: Material = { symbol: '.', ...DEFAULT_MATERIAL, wall: texture };
  const door: Material = { ...room, symbol: 'D', door: 'normal' };
  const thing = (kind: string, column: number, row: number): Thing => ({
    kind,
    column,
    row,
    offsetX: 0,
    offsetY: 0,
    angle: 90,
  });
  const solid = ROCK.repeat(12);
  const open = `${ROCK}${'.'.repeat(10)}${ROCK}`;
  return {
    name,
    materials: [room, door],
    rows: [solid, ...Array.from({ length: 8 }, () => open), solid],
    things: [thing(PLAYER, 2, 7), { ...thing(EXIT, 9, 1), angle: 0 }],
  };
}
