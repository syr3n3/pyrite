import { exampleFolder } from './example';
import { mapText } from './tilemap-text';
import type { Game } from './vm';

// Plays Creaky Manor the way a careful player would: along the shortest way to the key, then
// to the way out. The tests keep the butler away, to show every floor can be finished.

const LETTERS = {
  tags: { solid: '#', wardrobe: '#', exit: 'E', creaky: '.' },
  empty: '.',
  markers: { key: '*', '': '@' },
};
const TILE = 32;

type Cell = [row: number, column: number];

export function floorText(floor: number): string[] {
  return mapText(exampleFolder('creaky-manor'), `levels/floor-${floor}.tilemap.json`, LETTERS);
}

function find(rows: string[], letter: string): Cell {
  const row = rows.findIndex((r) => r.includes(letter));
  return [row, (rows[row] as string).indexOf(letter)];
}

// The shortest way between two cells, through cells that aren't walls.
export function shortestWay(rows: string[], from: Cell, to: Cell): Cell[] {
  const key = ([r, c]: Cell) => `${r},${c}`;
  const came = new Map<string, Cell | null>([[key(from), null]]);
  const queue: Cell[] = [from];
  while (queue.length) {
    const here = queue.shift() as Cell;
    if (key(here) === key(to)) break;
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next: Cell = [here[0] + dr, here[1] + dc];
      const letter = rows[next[0]]?.[next[1]];
      if (letter && letter !== '#' && letter !== 'E' && !came.has(key(next))) {
        came.set(key(next), here);
        queue.push(next);
      }
    }
  }
  const way: Cell[] = [];
  for (let at: Cell | null | undefined = to; at; at = came.get(key(at))) way.unshift(at);
  if (key(way[0] as Cell) !== key(from)) throw new Error('No way there');
  return way;
}

export class ManorBot {
  constructor(private game: Game) {}

  private where(): [number, number] {
    return [Number(this.game.get('game.hero_x')), Number(this.game.get('game.hero_y'))];
  }

  private hold(key: string, down: boolean): void {
    this.game.key(key, down);
  }

  // One frame, with the butler kept in the map's bottom left corner.
  private frame(): void {
    this.game.set('game.butler_x', 0).set('game.butler_y', 0).frames(1);
  }

  private goTo(rows: string[], [row, column]: Cell): void {
    const x = (column + 0.5) * TILE;
    const y = (rows.length - row - 0.5) * TILE;
    for (let i = 0; i < 200; i++) {
      const [hx, hy] = this.where();
      if (Math.abs(x - hx) <= 3.5 && Math.abs(y - hy) <= 3.5) break;
      this.hold('ArrowRight', x - hx > 3.5);
      this.hold('ArrowLeft', hx - x > 3.5);
      this.hold('ArrowUp', y - hy > 3.5);
      this.hold('ArrowDown', hy - y > 3.5);
      this.frame();
    }
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) this.hold(k, false);
  }

  // Walks to the key and out of the way out. Returns whether the floor was left.
  playFloor(floor: number): boolean {
    const rows = floorText(floor);
    const start = find(rows, '@');
    const key = find(rows, '*');
    const out = find(rows, 'E');
    const below: Cell = [out[0] + 1, out[1]];
    for (const cell of shortestWay(rows, start, key)) this.goTo(rows, cell);
    for (const cell of shortestWay(rows, key, below)) this.goTo(rows, cell);
    this.hold('ArrowUp', true);
    for (let i = 0; i < 30 && String(this.game.get('game.escaped')) !== 'true'; i++) this.frame();
    this.hold('ArrowUp', false);
    return String(this.game.get('game.escaped')) === 'true';
  }
}
