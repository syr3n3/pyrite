// Reads and writes levels/*.map. A map is text with three parts: the materials its cells are
// made of, the cells themselves, and the things standing on them.
//
//     name: The Gate
//
//     materials:
//     . floor=0 ceiling=128 wall=stone floor-color=#54525a ceiling-color=#343038 light=1
//     D door=normal floor=0 wall=door
//
//     map:
//     #####
//     #..D.
//     #####
//
//     things:
//     player 1 1 angle=90
//     ghoul 4 1 offset=10,-12
//
// Columns and rows count from 0 at the top left. "#" is always solid rock.

export const ROCK = '#';
export const PLAYER = 'player';
export const KEY = 'key';
export const BOSS = 'boss';
export const EXIT = 'exit';

// World units across a cell. A wall texture covers two cells.
export const CELL = 64;
export const LIGHT_BANDS = 6;

export const DOOR_KINDS = ['none', 'normal', 'key', 'boss', 'secret'] as const;
export const FLOOR_KINDS = ['none', 'spikes', 'crusher', 'secret', 'exit'] as const;
export type DoorKind = (typeof DOOR_KINDS)[number];
export type FloorKind = (typeof FLOOR_KINDS)[number];

export interface Material {
  symbol: string;
  floor: number;
  ceiling: number;
  // Texture names: image files in assets/textures/ without their extension.
  wall: string;
  // For the front of a step up. The wall texture is used without it.
  step: string;
  floorColor: string;
  ceilingColor: string;
  // 0 is brightest, 5 darkest.
  light: number;
  door: DoorKind;
  kind: FloorKind;
}

export interface Thing {
  kind: string;
  column: number;
  row: number;
  // World units from the middle of the cell. Positive y is north, up the map.
  offsetX: number;
  offsetY: number;
  // Which way it faces: 0 is east and 90 is north.
  angle: number;
}

export interface Level {
  name: string;
  materials: Material[];
  // All the same length.
  rows: string[];
  things: Thing[];
}

export interface FormatProblem {
  line: number;
  message: string;
}

export const DEFAULT_MATERIAL: Omit<Material, 'symbol'> = {
  floor: 0,
  ceiling: 128,
  wall: '',
  step: '',
  floorColor: '#54525a',
  ceilingColor: '#343038',
  light: 1,
  door: 'none',
  kind: 'none',
};

const NUMBERS = { floor: 'floor', ceiling: 'ceiling', light: 'light' } as const;
const NAMES = { wall: 'wall', step: 'step' } as const;
const COLORS = { 'floor-color': 'floorColor', 'ceiling-color': 'ceilingColor' } as const;

const within = <T extends string>(options: readonly T[], value: string): value is T =>
  (options as readonly string[]).includes(value);

function parseMaterial(line: string, problem: (message: string) => void): Material | null {
  const symbol = line[0] as string;
  if (symbol === ROCK) {
    problem(`"${ROCK}" is always solid rock, so it can't be a material.`);
    return null;
  }
  const m: Material = { symbol, ...DEFAULT_MATERIAL };
  for (const part of line.slice(1).trim().split(/\s+/).filter(Boolean)) {
    const at = part.indexOf('=');
    const key = part.slice(0, Math.max(at, 0));
    const value = part.slice(at + 1);
    if (key in NUMBERS && value !== '' && Number.isFinite(Number(value)))
      m[NUMBERS[key as keyof typeof NUMBERS]] = Number(value);
    else if (key in NAMES) m[NAMES[key as keyof typeof NAMES]] = value;
    else if (key in COLORS && /^#[0-9a-f]{6}$/i.test(value)) m[COLORS[key as keyof typeof COLORS]] = value;
    else if (key === 'door' && within(DOOR_KINDS, value)) m.door = value;
    else if (key === 'kind' && within(FLOOR_KINDS, value)) m.kind = value;
    else problem(`"${part}" isn't something a material can have.`);
  }
  m.light = Math.min(LIGHT_BANDS - 1, Math.max(0, Math.round(m.light)));
  return m;
}

function parseThing(line: string, problem: (message: string) => void): Thing | null {
  const [kind = '', column, row, ...rest] = line.split(/\s+/);
  const thing: Thing = { kind, column: Number(column), row: Number(row), offsetX: 0, offsetY: 0, angle: 0 };
  if (!Number.isInteger(thing.column) || !Number.isInteger(thing.row)) {
    problem(`"${line}" should be a name, a column and a row, like: ghoul 4 1`);
    return null;
  }
  for (const part of rest) {
    const offset = /^offset=(-?[\d.]+),(-?[\d.]+)$/.exec(part);
    const angle = /^angle=(-?[\d.]+)$/.exec(part);
    if (offset) [thing.offsetX, thing.offsetY] = [Number(offset[1]), Number(offset[2])];
    else if (angle) thing.angle = Number(angle[1]);
    else problem(`"${part}" isn't something a thing can have.`);
  }
  return thing;
}

export function parseLevel(text: string): { level: Level; problems: FormatProblem[] } {
  const level: Level = { name: '', materials: [], rows: [], things: [] };
  const problems: FormatProblem[] = [];
  let part = 'top';
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const problem = (message: string) => problems.push({ line: i + 1, message });
    const heading = /^(materials|map|things):$/.exec(line);
    if (heading) {
      part = heading[1] as string;
      return;
    }
    if (line === '') return;
    if (part === 'map') {
      level.rows.push(line);
      return;
    }
    if (line.startsWith('//')) return;
    if (part === 'top') {
      const name = /^name:\s*(.*)$/.exec(line);
      if (name) level.name = name[1] as string;
      else problem(`"${line}" should come after materials:, map: or things:`);
    } else if (part === 'materials') {
      const m = parseMaterial(line, problem);
      if (m && level.materials.some((other) => other.symbol === m.symbol))
        problem(`There are two materials called "${m.symbol}".`);
      else if (m) level.materials.push(m);
    } else {
      const thing = parseThing(line, problem);
      if (thing) level.things.push(thing);
    }
  });
  const width = Math.max(0, ...level.rows.map((r) => r.length));
  level.rows = level.rows.map((r) => r.padEnd(width, ROCK));
  return { level, problems };
}

const materialLine = (m: Material): string => {
  const parts = [m.symbol];
  if (m.door !== 'none') parts.push(`door=${m.door}`);
  if (m.kind !== 'none') parts.push(`kind=${m.kind}`);
  parts.push(`floor=${m.floor}`);
  // How high a door opens comes from the rooms beside it.
  if (m.door === 'none') parts.push(`ceiling=${m.ceiling}`);
  if (m.wall) parts.push(`wall=${m.wall}`);
  if (m.step) parts.push(`step=${m.step}`);
  parts.push(`floor-color=${m.floorColor}`, `ceiling-color=${m.ceilingColor}`, `light=${m.light}`);
  return parts.join(' ');
};

const thingLine = (t: Thing): string =>
  `${t.kind} ${t.column} ${t.row}` +
  (t.offsetX || t.offsetY ? ` offset=${t.offsetX},${t.offsetY}` : '') +
  (t.angle ? ` angle=${t.angle}` : '');

export function formatLevel(level: Level): string {
  return [
    `name: ${level.name}`,
    '',
    'materials:',
    ...level.materials.map(materialLine),
    '',
    'map:',
    ...level.rows,
    '',
    'things:',
    ...level.things.map(thingLine),
    '',
  ].join('\n');
}

// Levels are numbered by file name, so 2-hall.map comes before 10-tomb.map.
export const byLevelOrder = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });

// The material at a cell, or null for rock, cells off the map and symbols with no material.
export function materialAt(level: Level, column: number, row: number): Material | null {
  const symbol = level.rows[row]?.[column];
  return level.materials.find((m) => m.symbol === symbol) ?? null;
}
