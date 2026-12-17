// Finds a way through a level of the platformer template by trying key presses, using the same
// movement rules as the template's hero.py. The tests then play the real game with the keys it
// found and check that the hero is where these rules say, frame by frame, all the way to the flag.

export interface Physics {
  RUN_SPEED: number;
  ACCELERATION: number;
  AIR_ACCELERATION: number;
  FRICTION: number;
  GRAVITY: number;
  JUMP_STRENGTH: number;
  JUMP_CUT: number;
  MAX_FALL: number;
  COYOTE_FRAMES: number;
  JUMP_BUFFER_FRAMES: number;
  WIDTH: number;
  HEIGHT: number;
}

export interface Hero {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  onGround: boolean;
  rising: boolean;
  coyote: number;
  buffer: number;
  jumpWasDown: boolean;
}

export interface Keys {
  direction: -1 | 0 | 1;
  jump: boolean;
}

export const TILE = 32;
const SOLID = 'gdb';

// The numbers at the top of hero.py, such as "GRAVITY = 0.75".
export function readPhysics(heroSource: string): Physics {
  const value = (name: string): number => {
    const match = new RegExp(`^${name} = (-?[\\d.]+)`, 'm').exec(heroSource);
    if (!match) throw new Error(`hero.py has no ${name}`);
    return Number(match[1]);
  };
  const names = [
    'RUN_SPEED',
    'ACCELERATION',
    'AIR_ACCELERATION',
    'FRICTION',
    'GRAVITY',
    'JUMP_STRENGTH',
    'JUMP_CUT',
    'MAX_FALL',
    'COYOTE_FRAMES',
    'JUMP_BUFFER_FRAMES',
    'WIDTH',
    'HEIGHT',
  ] as const;
  return Object.fromEntries(names.map((n) => [n, value(n)])) as unknown as Physics;
}

// The levels in levels.py, each a list of rows as tilemap.add_row pads them.
export function readLevels(levelsSource: string, rowsPerLevel: number): string[][] {
  const rows = [...levelsSource.matchAll(/^\s+"([^"]*)",?$/gm)].map((m) => m[1] as string);
  const levels: string[][] = [];
  for (let i = 0; i < rows.length; i += rowsPerLevel) {
    const level = rows.slice(i, i + rowsPerLevel);
    const width = level[0]?.length ?? 0;
    levels.push(level.map((r) => r.padEnd(width).slice(0, width)));
  }
  return levels;
}

export class Level {
  readonly map: string[];
  readonly columns: number;
  readonly rows: number;
  constructor(map: string[]) {
    this.map = map;
    this.rows = map.length;
    this.columns = map[0]?.length ?? 0;
  }

  tileAt(x: number, y: number): string {
    const column = Math.floor(x / TILE);
    const row = this.rows - 1 - Math.floor(y / TILE);
    if (column < 0 || column >= this.columns || row < 0 || row >= this.rows) return '';
    return this.map[row]?.[column] ?? ' ';
  }

  isSolid(x: number, y: number): boolean {
    const tile = this.tileAt(x, y);
    return tile === '' || SOLID.includes(tile);
  }

  // tilemap.is_blocked
  isBlocked(x: number, y: number, w: number, h: number): boolean {
    const left = x - w / 2;
    const bottom = y - h / 2;
    const across = Math.ceil(w / TILE);
    const up = Math.ceil(h / TILE);
    for (let i = 0; i <= across; i++) {
      for (let j = 0; j <= up; j++) {
        if (this.isSolid(left + ((w - 0.01) * i) / across, bottom + ((h - 0.01) * j) / up)) return true;
      }
    }
    return false;
  }

  // Where the map's letter is, in steps, as world.py works it out.
  find(letter: string): { x: number; y: number } {
    for (let row = 0; row < this.rows; row++) {
      const column = this.map[row]?.indexOf(letter) ?? -1;
      if (column >= 0) return { x: (column + 0.5) * TILE, y: (this.rows - row - 0.5) * TILE };
    }
    throw new Error(`no ${letter} on the map`);
  }
}

export const startHero = (at: { x: number; y: number }): Hero => ({
  x: at.x,
  y: at.y,
  speedX: 0,
  speedY: 0,
  onGround: false,
  rising: false,
  coyote: 0,
  buffer: 0,
  jumpWasDown: false,
});

// One frame of hero.py's loop.
export function step(level: Level, p: Physics, before: Hero, keys: Keys): Hero {
  const h = { ...before };
  const fits = (x: number, y: number) => !level.isBlocked(x, y, p.WIDTH, p.HEIGHT);

  if (keys.direction !== 0) {
    h.speedX += keys.direction * (h.onGround ? p.ACCELERATION : p.AIR_ACCELERATION);
    h.speedX = Math.max(-p.RUN_SPEED, Math.min(p.RUN_SPEED, h.speedX));
  } else if (h.onGround) {
    if (Math.abs(h.speedX) <= p.FRICTION) h.speedX = 0;
    else if (h.speedX > 0) h.speedX -= p.FRICTION;
    else h.speedX += p.FRICTION;
  }

  if (h.onGround) h.coyote = p.COYOTE_FRAMES;
  else h.coyote -= 1;
  if (keys.jump && !h.jumpWasDown) h.buffer = p.JUMP_BUFFER_FRAMES;
  else h.buffer -= 1;
  h.jumpWasDown = keys.jump;
  if (h.buffer > 0 && h.coyote > 0) {
    h.speedY = p.JUMP_STRENGTH;
    h.rising = true;
    h.buffer = 0;
    h.coyote = 0;
  }
  if (h.rising && (!keys.jump || h.speedY <= 0)) {
    if (h.speedY > 0) h.speedY *= p.JUMP_CUT;
    h.rising = false;
  }
  h.speedY = Math.max(h.speedY - p.GRAVITY, -p.MAX_FALL);

  const stepX = h.speedX > 0 ? 1 : -1;
  for (let i = 0; i < Math.round(Math.abs(h.speedX)); i++) {
    if (fits(h.x + stepX, h.y)) h.x += stepX;
    else {
      h.speedX = 0;
      break;
    }
  }
  h.onGround = false;
  const stepY = h.speedY > 0 ? 1 : -1;
  for (let i = 0; i < Math.round(Math.abs(h.speedY)); i++) {
    if (fits(h.x, h.y + stepY)) h.y += stepY;
    else {
      if (stepY < 0) h.onGround = true;
      h.speedY = 0;
      break;
    }
  }
  return h;
}

// Where the hero comes to rest after appearing at the start, a little above the ground.
export function settle(level: Level, p: Physics): Hero {
  let hero = startHero(level.find('h'));
  const idle: Keys = { direction: 0, jump: false };
  for (let i = 0; i < 60 && !(hero.onGround && hero.speedY === 0); i++) hero = step(level, p, hero, idle);
  return hero;
}

// hero.py's touch_tiles: spikes under the feet or a fall to the bottom of the map.
export const hurts = (level: Level, p: Physics, h: Hero): boolean =>
  h.y < 24 || level.tileAt(h.x, h.y) === '^' || level.tileAt(h.x, h.y - p.HEIGHT / 2 + 2) === '^';

const CHOICES: Keys[] = [];
for (const direction of [1, 0, -1] as const) for (const jump of [false, true]) CHOICES.push({ direction, jump });

interface Node {
  hero: Hero;
  parent: Node | null;
  keys: Keys;
  frames: number;
  cost: number;
}

// The cheapest node comes out first.
class Queue {
  private readonly items: Node[] = [];
  get size(): number {
    return this.items.length;
  }
  push(node: Node): void {
    const a = this.items;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if ((a[up] as Node).cost <= node.cost) break;
      a[i] = a[up] as Node;
      i = up;
    }
    a[i] = node;
  }
  pop(): Node {
    const a = this.items;
    const top = a[0] as Node;
    const last = a.pop() as Node;
    if (a.length > 0) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= a.length) break;
        const r = l + 1;
        const c = r < a.length && (a[r] as Node).cost < (a[l] as Node).cost ? r : l;
        if ((a[c] as Node).cost >= last.cost) break;
        a[i] = a[c] as Node;
        i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

function keysTo(node: Node): Keys[] {
  const keys: Keys[] = [];
  for (let n: Node | null = node; n?.parent; n = n.parent) keys.push(n.keys);
  return keys.reverse();
}

// The keys for each frame, from the start to touching the flag. With no way through, keys is
// null and furthest is the tile the hero got closest to the flag from, to fix the level there.
// Each choice of keys is held for a few frames, which is how people play too.
export function solve(
  level: Level,
  p: Physics,
  start: Hero,
  hold = 3,
  limit = 300_000,
): { keys: Keys[] | null; furthest: { column: number; row: number } } {
  const flag = level.find('f');
  const guess = (h: Hero) => Math.abs(flag.x - h.x) / p.RUN_SPEED + Math.abs(flag.y - h.y) / p.RUN_SPEED;
  const open = new Queue();
  open.push({ hero: start, parent: null, keys: { direction: 0, jump: false }, frames: 0, cost: guess(start) });
  const seen = new Set<string>();
  let closest = start;
  const tile = (h: Hero) => ({ column: Math.floor(h.x / TILE), row: level.rows - 1 - Math.floor(h.y / TILE) });
  for (let tried = 0; open.size > 0 && tried < limit; tried++) {
    const node = open.pop();
    for (const keys of CHOICES) {
      let current = node;
      let dead = false;
      for (let f = 0; f < hold; f++) {
        const hero = step(level, p, current.hero, keys);
        current = { hero, parent: current, keys, frames: current.frames + 1, cost: 0 };
        if (hurts(level, p, hero)) {
          dead = true;
          break;
        }
        if (level.tileAt(hero.x, hero.y) === 'f') return { keys: keysTo(current), furthest: tile(hero) };
      }
      if (dead) continue;
      const h = current.hero;
      // States this close play out almost the same, so only the first is kept.
      const key = [
        h.x >> 1,
        h.y >> 1,
        Math.round(h.speedX * 2),
        Math.round(h.speedY),
        h.coyote > 0,
        h.rising,
        h.jumpWasDown,
      ].join();
      if (seen.has(key)) continue;
      seen.add(key);
      if (guess(h) < guess(closest)) closest = h;
      current.cost = current.frames + 3 * guess(h);
      open.push(current);
    }
  }
  return { keys: null, furthest: tile(closest) };
}
