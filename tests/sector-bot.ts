import type { Game } from './vm';

// Finds a way through a level of the 3D template, from the player's start to the exit, and
// walks it in the real game with the keys a player would use.

const CELL = 64;

export interface SectorMap {
  rows: string[];
  doors: Record<string, string>;
  kinds: Record<string, string>;
  player: Cell;
  key: Cell | null;
}

interface Cell {
  column: number;
  row: number;
}

export function readMap(text: string): SectorMap {
  const lines = text.split(/\r?\n/);
  const section = (name: string) => {
    const start = lines.indexOf(`${name}:`) + 1;
    const end = lines.findIndex((l, i) => i >= start && l.trim() === '');
    return lines.slice(start, end < 0 ? undefined : end);
  };
  const doors: Record<string, string> = {};
  const kinds: Record<string, string> = {};
  for (const line of section('materials')) {
    const [symbol, ...fields] = line.split(/\s+/);
    for (const field of fields) {
      const [name, value] = field.split('=');
      if (name === 'door') doors[symbol as string] = value as string;
      if (name === 'kind') kinds[symbol as string] = value as string;
    }
  }
  const rows = section('map');
  const width = Math.max(...rows.map((r) => r.length));
  const things = section('things').map((l) => l.split(/\s+/));
  const at = (kind: string): Cell | null => {
    const t = things.find((x) => x[0] === kind);
    return t ? { column: Number(t[1]), row: Number(t[2]) } : null;
  };
  return { rows: rows.map((r) => r.padEnd(width, '#')), doors, kinds, player: at('player') as Cell, key: at('key') };
}

// The cells from the start to the exit, picking up the key first when a key door is in the way.
export function solveLevel(map: SectorMap): Cell[] | null {
  const tile = (c: Cell) => map.rows[c.row]?.[c.column] ?? '#';
  interface State {
    cell: Cell;
    key: boolean;
    from: State | null;
  }
  const first: State = { cell: map.player, key: false, from: null };
  const queue = [first];
  const seen = new Set([`${first.cell.column},${first.cell.row},false`]);
  for (let i = 0; i < queue.length; i++) {
    const state = queue[i] as State;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const cell = { column: state.cell.column + dc, row: state.cell.row + dr };
      const t = tile(cell);
      if (t === '#' || map.kinds[t] === 'spikes') continue;
      if (map.doors[t] === 'key' && !state.key) continue;
      const key = state.key || (map.key?.column === cell.column && map.key.row === cell.row);
      const next: State = { cell, key, from: state };
      if (map.kinds[t] === 'exit') {
        const path: Cell[] = [];
        for (let s: State | null = next; s; s = s.from) path.push(s.cell);
        return path.reverse();
      }
      const id = `${cell.column},${cell.row},${key}`;
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(next);
    }
  }
  return null;
}

// Turns towards the middle of the next cell and walks there, holding F next to doors, until the
// player is on the exit. Gives the number of frames it took, or throws if the player gets stuck.
// everyFrame runs before each frame, such as to keep the player alive.
export function walkLevel(game: Game, map: SectorMap, path: Cell[], everyFrame = () => {}): number {
  const middle = (c: Cell) => ({ x: (c.column + 0.5) * CELL, y: (map.rows.length - c.row - 0.5) * CELL });
  const isDoor = (c: Cell | undefined) => !!c && !!map.doors[map.rows[c.row]?.[c.column] ?? '#'];
  const held = new Set<string>();
  const hold = (keys: string[]) => {
    for (const k of held) if (!keys.includes(k)) game.key(k, false);
    for (const k of keys) if (!held.has(k)) game.key(k, true);
    held.clear();
    keys.forEach((k) => held.add(k));
  };
  let next = 1;
  let frames = 0;
  let since = 0;
  while (next < path.length) {
    const x = Number(game.get('sector3d.player_x'));
    const y = Number(game.get('sector3d.player_y'));
    const angle = Number(game.get('sector3d.player_angle'));
    const here = map.rows[map.rows.length - 1 - Math.floor(y / CELL)]?.[Math.floor(x / CELL)] ?? '#';
    if (map.kinds[here] === 'exit') break;
    const target = middle(path[next] as Cell);
    if (Math.hypot(target.x - x, target.y - y) < 20) {
      next++;
      since = 0;
      continue;
    }
    if (++since > 300) {
      hold([]);
      throw new Error(`stuck near cell ${JSON.stringify(path[next - 1])} on the way to ${JSON.stringify(path[next])}`);
    }
    const want = (Math.atan2(target.y - y, target.x - x) * 180) / Math.PI;
    const turn = ((want - angle + 540) % 360) - 180;
    const keys = Math.abs(turn) > 8 ? [turn > 0 ? 'a' : 'd'] : ['w'];
    if (isDoor(path[next]) || isDoor(path[next + 1])) keys.push('f');
    hold(keys);
    everyFrame();
    game.frames(1);
    frames++;
  }
  hold([]);
  return frames;
}
