// Finds a way through a room of the top-down template: every coin, the keys the doors need, and
// then the exit. The hero walks from tile to tile, so the way is a list of tiles.

export const TILE = 32;
const SOLID = '#T~';

export interface Cell {
  column: number;
  row: number;
}

// The rooms in rooms.py, each a list of rows as tilemap.add_row pads them.
export function readRooms(source: string, rowsPerRoom: number): string[][] {
  const rows = [...source.matchAll(/^\s+"([^"]*)",?$/gm)].map((m) => m[1] as string);
  const rooms: string[][] = [];
  for (let i = 0; i < rows.length; i += rowsPerRoom) {
    const room = rows.slice(i, i + rowsPerRoom);
    const width = room[0]?.length ?? 0;
    rooms.push(room.map((r) => r.padEnd(width, '.').slice(0, width)));
  }
  return rooms;
}

const find = (map: string[], letter: string): Cell[] => {
  const found: Cell[] = [];
  map.forEach((line, row) => [...line].forEach((t, column) => t === letter && found.push({ column, row })));
  return found;
};

// Where a tile's middle is, in steps, with the map's bottom row at y = 0.
export const middle = (map: string[], c: Cell) => ({
  x: (c.column + 0.5) * TILE,
  y: (map.length - c.row - 0.5) * TILE,
});

// The tiles to walk through, from the start to the exit, picking up every coin on the way.
// Walking into a locked door with a key opens it. Null when the room can't be finished.
export function solveRoom(map: string[], needCoins: boolean): Cell[] | null {
  const coins = needCoins ? find(map, 'o') : [];
  const keys = find(map, 'k');
  const doors = find(map, 'D');
  const indexOf = (list: Cell[], c: Cell) => list.findIndex((x) => x.column === c.column && x.row === c.row);
  const start = find(map, 'h')[0] as Cell;
  interface State {
    cell: Cell;
    coins: number;
    keys: number;
    doors: number;
    from: State | null;
  }
  const count = (bits: number) => bits.toString(2).replace(/0/g, '').length;
  const keyOf = (s: State) => [s.cell.column, s.cell.row, s.coins, s.keys, s.doors].join();
  const all = (1 << coins.length) - 1;
  const first: State = { cell: start, coins: 0, keys: 0, doors: 0, from: null };
  const queue = [first];
  const seen = new Set([keyOf(first)]);
  for (let i = 0; i < queue.length; i++) {
    const state = queue[i] as State;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const cell = { column: state.cell.column + dc, row: state.cell.row + dr };
      const tile = map[cell.row]?.[cell.column] ?? '#';
      if (SOLID.includes(tile)) continue;
      const next: State = { ...state, cell, from: state };
      if (tile === 'D') {
        const door = 1 << indexOf(doors, cell);
        if (!(state.doors & door)) {
          if (count(state.keys) - count(state.doors) < 1) continue;
          next.doors |= door;
        }
      }
      if (tile === 'k') next.keys |= 1 << indexOf(keys, cell);
      if (tile === 'o' && needCoins) next.coins |= 1 << indexOf(coins, cell);
      if (tile === '>' && next.coins === all) {
        const path: Cell[] = [];
        for (let s: State | null = next; s; s = s.from) path.push(s.cell);
        return path.reverse();
      }
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return null;
}
