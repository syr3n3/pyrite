import type { Game } from './vm';

// Plays Dreadmoor Crypt with nothing but key presses. It sees the level through the game's
// own lists: it walks from room to room, shoots what it can see and opens every door.

const PICKUPS = [3, 4, 8, 9, 10, 11, 16];
const GUARDS = [7, 15];
const MONSTERS = [1, 2, 6, 7, 14, 15];
const GIVE_UP = 30 * 40;

interface Point {
  x: number;
  y: number;
}

export class CryptBot {
  frames = 0;
  private held = new Set<string>();
  private way: Point[] = [];
  private goal = 0;
  private goalSince = 0;
  private last: Point = { x: 0, y: 0 };
  private sidestep = 0;

  constructor(private readonly game: Game) {}

  // Plays until the level ends or `most` frames have passed.
  playLevel(most: number): void {
    const goals = this.goals();
    this.goal = 0;
    this.goalSince = this.frames;
    this.way = [];
    const end = this.frames + most;
    while (this.frames < end && this.num('playing') === 1) this.step(goals);
    this.press(new Set());
  }

  tap(key: string): void {
    this.game.key(key, true).frames(3).key(key, false).frames(3);
  }

  num(name: string): number {
    return Number(this.game.get(name));
  }

  private list(name: string): number[] {
    return this.game.get(name) as number[];
  }

  private press(keys: Set<string>): void {
    for (const key of this.held) if (!keys.has(key)) this.game.key(key, false);
    for (const key of keys) if (!this.held.has(key)) this.game.key(key, true);
    this.held = keys;
  }

  private goals(): { kind: 'item' | 'kill' | 'exit'; index: number }[] {
    const types = this.list('e_type').map(Number);
    const things = (wanted: number[]) => types.flatMap((t, i) => (wanted.includes(t) ? [i] : []));
    const level = this.num('lv');
    const exit = this.list('sec_exit').findIndex((e, s) => Number(e) === 1 && Number(this.list('sec_lv')[s]) === level);
    return [
      ...things(PICKUPS).map((index) => ({ kind: 'item' as const, index })),
      ...things(GUARDS).map((index) => ({ kind: 'kill' as const, index })),
      { kind: 'exit', index: exit },
    ];
  }

  private step(goals: ReturnType<CryptBot['goals']>): void {
    this.frames++;
    const me = { x: this.num('ppx'), y: this.num('ppy') };
    const goal = goals[this.goal] as (typeof goals)[number];
    // A pickup that's been taken has less than no health. A monster is dead at none.
    const health = goal.kind === 'exit' ? 1 : this.at('e_hp', goal.index);
    const dead = goal.kind === 'kill' ? health <= 0 : health < 0;
    const late = goal.kind === 'item' && this.frames > this.goalSince + GIVE_UP;
    if (dead || late || (goal.kind === 'item' && this.isFull(this.at('e_type', goal.index)))) {
      this.goal++;
      this.goalSince = this.frames;
      this.way = [];
      return;
    }
    if (!this.way.length || this.frames % 60 === 0) this.way = this.route(goal);

    const keys = new Set<string>();
    const enemy = this.nearestEnemy(me);
    const weapon = this.num('weapon');
    if (weapon !== 3 && this.num('has_sg') && this.num('shells') + this.num('smag') > 0 && !this.num('wrel'))
      keys.add('3');
    while (this.way.length > 1 && distance(this.way[0] as Point, me) < 18) this.way.shift();
    const target = enemy ?? (this.way[0] as Point);
    const want = (Math.atan2(target.y - me.y, target.x - me.x) * 180) / Math.PI;
    const turn = ((((want - this.num('pang') + 540) % 360) + 360) % 360) - 180;
    if (turn > 3) keys.add('a');
    else if (turn < -3) keys.add('d');
    if (enemy) {
      const far = distance(enemy, me);
      if (Math.abs(turn) < 8) keys.add(' ');
      if (far > 160 && Math.abs(turn) < 30) keys.add('w');
      if (weapon === 2 && far > 50 && Math.abs(turn) < 25) keys.add('w');
      if (far < 60) keys.add('s');
    } else if (Math.abs(turn) < 40) keys.add('w');
    if (this.frames % 10 === 0) keys.add('f');
    if (this.sidestep > 0) {
      this.sidestep--;
      keys.add(Math.floor(this.frames / 40) % 2 ? 'q' : 'e').add('w');
    }
    if (this.frames % 45 === 0) {
      if (!enemy && distance(me, this.last) < 6) {
        this.sidestep = 20;
        this.way = [];
      }
      this.last = me;
    }
    this.press(keys);
    this.game.frames(1);
  }

  private at(list: string, index: number): number {
    return Number(this.list(list)[index]);
  }

  // Things that would stay on the floor because the player can't carry more.
  private isFull(type: number): boolean {
    const limits: Record<number, [string, number]> = {
      3: ['hp', 100],
      9: ['armor', 100],
      4: ['ammo', 99],
      8: ['shells', 50],
      16: ['oil', 100],
    };
    const limit = limits[type];
    return !!limit && this.num(limit[0]) >= limit[1];
  }

  private nearestEnemy(me: Point): Point | null {
    let best: Point | null = null;
    let nearest = 700;
    this.list('e_type').forEach((type, i) => {
      if (!MONSTERS.includes(Number(type)) || this.at('e_hp', i) <= 0) return;
      const enemy = { x: this.at('e_x', i), y: this.at('e_y', i) };
      const far = distance(enemy, me);
      if (far < nearest && this.canSee(me, enemy)) {
        nearest = far;
        best = enemy;
      }
    });
    return best;
  }

  // Walks along the line from one point to the other, through rooms that are open enough.
  private canSee(from: Point, to: Point): boolean {
    let room = this.num('psec');
    const eye = this.num('eye');
    const steps = Math.ceil(distance(from, to) / 8);
    for (let i = 1; i <= steps; i++) {
      const p = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
      if (this.contains(room, p)) continue;
      const next = this.neighbours(room).find((n) => this.contains(n.room, p));
      if (!next || this.at('sec_c', next.room) <= eye || this.at('sec_f', next.room) >= eye) return false;
      room = next.room;
    }
    return true;
  }

  // Rooms are convex with their walls in one direction round, so a point is inside when it's
  // on the same side of all of them.
  private contains(room: number, p: Point): boolean {
    let side = 0;
    for (const wall of this.walls(room)) {
      const [a, b] = this.ends(wall);
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      if (Math.abs(cross) < 0.001) continue;
      if (side !== 0 && Math.sign(cross) !== side) return false;
      side = Math.sign(cross);
    }
    return true;
  }

  private walls(room: number): number[] {
    return Array.from({ length: this.at('sec_wn', room) }, (_, i) => this.at('sec_wf', room) + i);
  }

  private ends(wall: number): [Point, Point] {
    const corner = (list: string): Point => {
      const i = this.at(list, wall);
      return { x: this.at('vx', i), y: this.at('vy', i) };
    };
    return [corner('wall_a'), corner('wall_b')];
  }

  private neighbours(room: number): { room: number; middle: Point }[] {
    return this.walls(room).flatMap((wall) => {
      const next = this.at('wall_n', wall);
      if (next < 0) return [];
      const [a, b] = this.ends(wall);
      return [{ room: next, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }];
    });
  }

  // The shortest way to a goal through doorways that aren't too high or too low.
  private route(goal: { kind: string; index: number }): Point[] {
    const isExit = goal.kind === 'exit';
    const target = isExit ? goal.index : this.at('e_s', goal.index);
    const corners = this.walls(target).map((w) => this.ends(w)[0]);
    const mean = (f: (p: Point) => number) => corners.reduce((sum, p) => sum + f(p), 0) / corners.length;
    const last = isExit
      ? { x: mean((p) => p.x), y: mean((p) => p.y) }
      : { x: this.at('e_x', goal.index), y: this.at('e_y', goal.index) };

    const start = this.num('psec');
    const from = new Map<number, { room: number; middle: Point } | null>([[start, null]]);
    const queue = [start];
    for (const room of queue) {
      if (room === target) break;
      for (const next of this.neighbours(room)) {
        if (from.has(next.room)) continue;
        const isDoor = this.at('sec_door', next.room) > 0;
        const ceiling = this.at(isDoor ? 'sec_doorh' : 'sec_c0', next.room);
        const floor = this.at('sec_f', next.room);
        if (floor - this.at('sec_f', room) > 24 || ceiling - floor < 56) continue;
        from.set(next.room, { room, middle: next.middle });
        queue.push(next.room);
      }
    }
    const way = [last];
    for (let step = from.get(target); step; step = from.get(step.room)) way.unshift(step.middle);
    return way;
  }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
