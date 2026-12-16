import {
  cellOf,
  doorHeight,
  isExit,
  sectorsOf,
  thingPosition,
  wallsOf,
  type Point,
  type Sector,
  type Wall,
} from './build';
import { BOSS, EXIT, KEY, PLAYER, ROCK, materialAt, type Level, type Material } from './format';

// Finds what would make a level unplayable before anyone has to play it.

export type Cell = readonly [column: number, row: number];

export interface LevelProblem {
  severity: 'error' | 'warning';
  message: string;
  cells: Cell[];
}

// What a body needs to pass, as in libraries/sector3d.py.
const MAX_STEP = 24;
const MIN_HEADROOM = 56;

const isDoor = (m: Material) => m.door !== 'none';
const keyOf = (c: number, r: number) => `${c},${r}`;
const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const cellsOf = (s: Sector): Cell[] =>
  Array.from({ length: s.width * s.height }, (_, i) => [s.column + (i % s.width), s.row + Math.floor(i / s.width)]);

// The renderer only works if every sector is convex, goes counter-clockwise, and meets its
// neighbours along whole edges. The level builder always does this; a mistake there would
// otherwise only show as walls missing from the game.
export function checkGeometry(sectors: Sector[], walls: Wall[][]): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const report = (message: string, s: Sector) => problems.push({ severity: 'error', message, cells: cellsOf(s) });
  for (const s of sectors) {
    const at = (i: number) => s.points[i % s.points.length] as Point;
    const area = s.points.reduce((sum, p, i) => sum + p[0] * at(i + 1)[1] - at(i + 1)[0] * p[1], 0);
    if (area <= 0) report('This room is drawn the wrong way round.', s);
    if (s.points.some((p, i) => cross(p, at(i + 1), at(i + 2)) < 0))
      report('This room has a corner that points inwards.', s);
  }
  const solid = walls.flatMap((list, sector) => list.filter((w) => w.neighbour < 0).map((w) => ({ ...w, sector })));
  for (const a of solid) {
    const length = Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1]);
    const along = (p: Point) =>
      ((p[0] - a.from[0]) * (a.to[0] - a.from[0]) + (p[1] - a.from[1]) * (a.to[1] - a.from[1])) / length;
    const overlaps = solid.some((b) => {
      if (b.sector <= a.sector || cross(a.from, a.to, b.from) !== 0 || cross(a.from, a.to, b.to) !== 0) return false;
      const [p, q] = [along(b.from), along(b.to)];
      return Math.min(length, Math.max(p, q)) > Math.max(0, Math.min(p, q));
    });
    if (overlaps) report("This room's edge doesn't line up with the room beside it.", sectors[a.sector] as Sector);
  }
  return problems;
}

// Every cell the player can get to. Doors that need the key or a beaten boss count as open
// once those can be reached, so the search repeats until it finds nothing new.
function reachable(level: Level, start: Cell, ceilingOf: (c: number, r: number) => number): Set<string> {
  let seen = new Set<string>();
  const reached = (kind: string) => level.things.some((t) => t.kind === kind && seen.has(keyOf(t.column, t.row)));
  for (;;) {
    const opens = { none: true, normal: true, secret: true, key: reached(KEY), boss: reached(BOSS) };
    const next = new Set([keyOf(...start)]);
    const queue: Cell[] = [start];
    for (let cell = queue.pop(); cell; cell = queue.pop()) {
      const [c, r] = cell;
      const here = materialAt(level, c, r) as Material;
      const beside: Cell[] = [
        [c + 1, r],
        [c - 1, r],
        [c, r + 1],
        [c, r - 1],
      ];
      for (const [nc, nr] of beside) {
        const there = materialAt(level, nc, nr);
        if (!there || next.has(keyOf(nc, nr)) || !opens[there.door]) continue;
        const gap = Math.min(ceilingOf(nc, nr), ceilingOf(c, r)) - Math.max(there.floor, here.floor);
        if (there.floor - here.floor > MAX_STEP || gap < MIN_HEADROOM) continue;
        next.add(keyOf(nc, nr));
        queue.push([nc, nr]);
      }
    }
    if (next.size === seen.size) return next;
    seen = next;
  }
}

// `textures` is left out when the caller doesn't know which ones the project has.
export function validateLevel(level: Level, textures?: string[]): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const report = (severity: LevelProblem['severity'], message: string, cells: Cell[] = []) =>
    problems.push({ severity, message, cells });

  const cellsBySymbol = new Map<string, Cell[]>();
  level.rows.forEach((line, r) =>
    [...line].forEach((symbol, c) => cellsBySymbol.set(symbol, [...(cellsBySymbol.get(symbol) ?? []), [c, r]])),
  );
  for (const [symbol, cells] of cellsBySymbol) {
    if (symbol === ROCK) continue;
    const m = level.materials.find((x) => x.symbol === symbol);
    if (!m) {
      report('error', `There is no material called "${symbol}".`, cells);
      continue;
    }
    for (const name of new Set([m.wall, m.step])) {
      if (textures && name && !textures.includes(name))
        report('error', `Material "${symbol}" uses the texture "${name}", which isn't in assets/textures.`, cells);
    }
  }

  const sectors = sectorsOf(level);
  const walls = wallsOf(sectors);
  problems.push(...checkGeometry(sectors, walls));

  const ceilings = new Map<string, number>();
  sectors.forEach((s, i) => {
    const ceiling = isDoor(s.material) ? doorHeight(sectors, walls, i) : s.material.ceiling;
    for (const cell of cellsOf(s)) ceilings.set(keyOf(...cell), ceiling);
    if (isDoor(s.material) && ceiling - s.material.floor < MIN_HEADROOM)
      report(
        'error',
        "This door can't open high enough to walk through. It needs a taller room beside it.",
        cellsOf(s),
      );
  });

  for (const t of level.things) {
    const m = materialAt(level, ...cellOf(level, thingPosition(level, t)));
    const name = t.kind === PLAYER ? 'The player start' : `"${t.kind}"`;
    const cells: Cell[] = [[t.column, t.row]];
    if (!m) report('error', `${name} is inside solid rock.`, cells);
    else if (isDoor(m)) report('error', `${name} is inside a door.`, cells);
    else if (m.ceiling - m.floor < MIN_HEADROOM && t.kind !== EXIT)
      report('error', `${name} doesn't fit: the ceiling is less than ${MIN_HEADROOM} above the floor.`, cells);
  }

  const players = level.things.filter((t) => t.kind === PLAYER);
  const exits = level.rows.flatMap((line, r) =>
    [...line].flatMap((_, c): Cell[] => (isExit(level, materialAt(level, c, r), c, r) ? [[c, r]] : [])),
  );
  if (!players.length) report('error', 'Place a player start, so the game knows where to begin.');
  if (players.length > 1)
    report(
      'error',
      'There is more than one player start.',
      players.map((t) => [t.column, t.row]),
    );
  if (!exits.length)
    report('warning', 'There is no exit. Place an exit marker, or paint a material whose kind is exit.');

  const start = players[0];
  if (!start || !materialAt(level, start.column, start.row)) return problems;
  const found = reachable(level, [start.column, start.row], (c, r) => ceilings.get(keyOf(c, r)) ?? 0);
  const missed = (cells: Cell[]) => cells.filter((cell) => !found.has(keyOf(...cell)));
  if (exits.length && missed(exits).length === exits.length)
    report('error', "The player can't get from the start to the exit.", exits);
  for (const t of level.things) {
    const cell: Cell = [t.column, t.row];
    if (t.kind !== EXIT && materialAt(level, ...cell) && missed([cell]).length)
      report('warning', `The player can't reach "${t.kind}".`, [cell]);
  }
  for (const m of level.materials) {
    const cells = m.kind === 'secret' ? missed(cellsBySymbol.get(m.symbol) ?? []) : [];
    if (cells.length) report('warning', "The player can't reach this secret.", cells);
  }
  return problems;
}
