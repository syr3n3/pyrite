import { CELL, EXIT, LIGHT_BANDS, ROCK, type Level, type Material } from './format';

// Turns levels into what the sector3d library draws: convex sectors, each with one floor and
// ceiling height, whose shared edges are portals to each other. Cells of the same material are
// merged into rectangles, so a big room costs no more to draw than a small one.

export type Point = readonly [x: number, y: number];

export interface Sector {
  material: Material;
  // Counter-clockwise, with y growing north.
  points: Point[];
  // Which cells it covers.
  column: number;
  row: number;
  width: number;
  height: number;
}

// Cells of one material, as few rectangles as a left to right, top to bottom sweep finds.
function rectangles(level: Level): Omit<Sector, 'points'>[] {
  const { rows } = level;
  const columns = rows[0]?.length ?? 0;
  const materials = new Map(level.materials.map((m) => [m.symbol, m]));
  const used = rows.map(() => new Array<boolean>(columns).fill(false));
  const free = (c: number, r: number, symbol: string) => rows[r]?.[c] === symbol && !used[r]?.[c];
  const found: Omit<Sector, 'points'>[] = [];
  for (let row = 0; row < rows.length; row++) {
    for (let column = 0; column < columns; column++) {
      const symbol = (rows[row] as string)[column] as string;
      const material = materials.get(symbol);
      if (symbol === ROCK || !material || !free(column, row, symbol)) continue;
      let width = 1;
      while (free(column + width, row, symbol)) width++;
      const rowFree = (r: number) =>
        Array.from({ length: width }, (_, k) => k).every((k) => free(column + k, r, symbol));
      let height = 1;
      while (rowFree(row + height)) height++;
      for (let r = row; r < row + height; r++) used[r]?.fill(true, column, column + width);
      found.push({ material, column, row, width, height });
    }
  }
  return found;
}

export function sectorsOf(level: Level): Sector[] {
  const rects = rectangles(level);
  const bounds = rects.map((r) => ({
    x0: r.column * CELL,
    x1: (r.column + r.width) * CELL,
    y0: (level.rows.length - r.row - r.height) * CELL,
    y1: (level.rows.length - r.row) * CELL,
  }));
  // A corner that lands part-way along a neighbour's edge splits that edge, so two sectors
  // that touch always share whole edges.
  const onColumn = new Map<number, Set<number>>();
  const onRow = new Map<number, Set<number>>();
  const add = (map: Map<number, Set<number>>, key: number, value: number) =>
    map.set(key, (map.get(key) ?? new Set()).add(value));
  for (const { x0, x1, y0, y1 } of bounds) {
    for (const x of [x0, x1]) {
      for (const y of [y0, y1]) {
        add(onColumn, x, y);
        add(onRow, y, x);
      }
    }
  }
  const stops = (values: Set<number> | undefined, from: number, to: number) => [
    from,
    ...[...(values ?? [])]
      .filter((v) => v > Math.min(from, to) && v < Math.max(from, to))
      .sort((a, b) => (a - b) * (to - from)),
  ];
  return rects.map((rect, i) => {
    const { x0, x1, y0, y1 } = bounds[i] as (typeof bounds)[number];
    const across = (y: number, from: number, to: number) => stops(onRow.get(y), from, to).map((x): Point => [x, y]);
    const along = (x: number, from: number, to: number) => stops(onColumn.get(x), from, to).map((y): Point => [x, y]);
    return {
      ...rect,
      points: [...across(y0, x0, x1), ...along(x1, y0, y1), ...across(y1, x1, x0), ...along(x0, y1, y0)],
    };
  });
}

export interface Wall {
  from: Point;
  to: Point;
  // The sector on the other side, or -1 for solid rock.
  neighbour: number;
}

export function wallsOf(sectors: Sector[]): Wall[][] {
  const key = (a: Point, b: Point) => `${a.join()},${b.join()}`;
  const edges = new Map<string, number>();
  const sides = sectors.map((s, sector) =>
    s.points.map((from, i) => {
      const to = s.points[(i + 1) % s.points.length] as Point;
      edges.set(key(from, to), sector);
      return { from, to };
    }),
  );
  return sides.map((list) => list.map((w) => ({ ...w, neighbour: edges.get(key(w.to, w.from)) ?? -1 })));
}

// How high a door opens: up to the lowest ceiling beside it.
export function doorHeight(sectors: Sector[], walls: Wall[][], index: number): number {
  const beside = (walls[index] ?? [])
    .flatMap((w) => sectors[w.neighbour]?.material ?? [])
    .filter((m) => m.door === 'none')
    .map((m) => m.ceiling);
  return beside.length ? Math.min(...beside) : (sectors[index] as Sector).material.floor;
}

// What each light band adds to a colour. Scratch's brightness effect adds in the same way, so
// walls that are stamped and walls drawn with the pen come out the same.
const BAND_SHADES = [0, -22, -44, -66, -92, -118];

const channel = (v: number) => Math.min(255, Math.max(0, Math.round(v)));

export const shaded = (r: number, g: number, b: number, band: number): number => {
  const add = BAND_SHADES[band] as number;
  return channel(r + add) * 65536 + channel(g + add) * 256 + channel(b + add);
};

function shadesOf(color: string): number[] {
  const n = parseInt(color.slice(1), 16);
  return Array.from({ length: LIGHT_BANDS }, (_, band) => shaded(n >> 16, (n >> 8) & 255, n & 255, band));
}

// The numbers libraries/sector3d.py compares with.
const DOOR_CODES = { none: 0, normal: 1, key: 2, secret: 3, boss: 4 };
const KIND_CODES = { none: 0, spikes: 1, crusher: 2, secret: 3, exit: 4 };

// The lists sector3d loads, one value per level, vertex, sector, wall or placed thing.
export const LEVEL_LISTS = [
  'level_names',
  'level_first_sector',
  'level_sector_count',
  'vertex_x',
  'vertex_y',
  'sector_first_wall',
  'sector_wall_count',
  'sector_floor',
  'sector_built_ceiling',
  'sector_light',
  'sector_door',
  'sector_door_height',
  'sector_kind',
  'sector_floor_colors',
  'sector_ceiling_colors',
  'wall_from',
  'wall_to',
  'wall_next',
  'wall_texture',
  'wall_step_texture',
  'wall_length',
  'placed_level',
  'placed_kind',
  'placed_x',
  'placed_y',
  'placed_sector',
  'placed_angle',
] as const;

export type LevelData = Record<(typeof LEVEL_LISTS)[number], (number | string)[]>;

export const sectorAt = (sectors: Sector[], column: number, row: number): number =>
  sectors.findIndex((s) => column >= s.column && column < s.column + s.width && row >= s.row && row < s.row + s.height);

// Where a thing stands in the world.
export const thingPosition = (
  level: Level,
  t: { column: number; row: number; offsetX: number; offsetY: number },
): Point => [(t.column + 0.5) * CELL + t.offsetX, (level.rows.length - t.row - 0.5) * CELL + t.offsetY];

// The cell a place in the world is in.
export const cellOf = (level: Level, [x, y]: Point): [column: number, row: number] => [
  Math.floor(x / CELL),
  level.rows.length - 1 - Math.floor(y / CELL),
];

export function buildLevels(levels: Level[], textures: string[]): LevelData {
  const data = Object.fromEntries(LEVEL_LISTS.map((name) => [name, []])) as unknown as LevelData;
  const texture = (name: string) => Math.max(0, textures.indexOf(name));
  const vertices = new Map<string, number>();
  const vertex = (p: Point): number => {
    const known = vertices.get(p.join());
    if (known !== undefined) return known;
    data.vertex_x.push(p[0]);
    data.vertex_y.push(p[1]);
    vertices.set(p.join(), vertices.size);
    return vertices.size - 1;
  };

  levels.forEach((level, levelIndex) => {
    const sectors = sectorsOf(level);
    const walls = wallsOf(sectors);
    const first = data.sector_floor.length;
    data.level_names.push(level.name);
    data.level_first_sector.push(first);
    data.level_sector_count.push(sectors.length);
    sectors.forEach((s, i) => {
      const m = s.material;
      const isDoor = m.door !== 'none';
      const around = walls[i] as Wall[];
      data.sector_first_wall.push(data.wall_from.length);
      data.sector_wall_count.push(around.length);
      data.sector_floor.push(m.floor);
      data.sector_built_ceiling.push(isDoor ? m.floor : m.ceiling);
      data.sector_light.push(m.light);
      data.sector_door.push(DOOR_CODES[m.door]);
      data.sector_door_height.push(isDoor ? doorHeight(sectors, walls, i) : m.ceiling);
      data.sector_kind.push(KIND_CODES[m.kind]);
      data.sector_floor_colors.push(...shadesOf(m.floorColor));
      data.sector_ceiling_colors.push(...shadesOf(m.ceilingColor));
      for (const w of around) {
        const next = sectors[w.neighbour]?.material;
        data.wall_from.push(vertex(w.from));
        data.wall_to.push(vertex(w.to));
        data.wall_next.push(next ? first + w.neighbour : -1);
        // A closed door is seen from the rooms beside it, so it shows its own texture there.
        data.wall_texture.push(texture(next && next.door !== 'none' ? next.wall : m.wall));
        data.wall_step_texture.push(texture(next?.step || m.step || m.wall));
        data.wall_length.push(Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]));
      }
    });
    for (const t of level.things) {
      const at = thingPosition(level, t);
      const sector = sectorAt(sectors, ...cellOf(level, at));
      if (sector < 0) continue;
      data.placed_level.push(levelIndex);
      data.placed_kind.push(t.kind);
      data.placed_x.push(at[0]);
      data.placed_y.push(at[1]);
      data.placed_sector.push(first + sector);
      data.placed_angle.push(t.angle);
    }
  });
  return data;
}

export const isExit = (level: Level, material: Material | null, column: number, row: number): boolean =>
  material?.kind === EXIT || level.things.some((t) => t.kind === EXIT && t.column === column && t.row === row);
