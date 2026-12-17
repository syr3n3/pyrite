import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnimationInput } from '@pyrite/compiler';
import { LanguageService } from '@pyrite/compiler';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

// Animations run on the clock, so these tests move a fake clock on by a 30th of a second
// each frame, as a game running at full speed would.
const FRAME = 1000 / 30;
const START = new Date(2026, 0, 1).getTime();
let frame = 0;

beforeEach(() => {
  frame = 0;
  vi.useFakeTimers({ now: START, toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

function run(game: Game, frames: number): Game {
  for (let i = 0; i < frames; i++) {
    // The clock counts whole milliseconds, so keep the count of frames rather than adding.
    vi.setSystemTime(START + Math.round(++frame * FRAME));
    game.frames(1);
  }
  return game;
}

const COSTUMES = ['idle', 'run1', 'run2', 'run3', 'jump1', 'jump2', 'jump3'];
const ANIMATIONS: AnimationInput[] = [
  { name: 'idle', frames: ['idle'], fps: 10, mode: 'loop' },
  // 10 frames a second: a new frame every 3 game frames.
  { name: 'run', frames: ['run1', 'run2', 'run3'], fps: 10, mode: 'loop' },
  { name: 'jump', frames: ['jump1', 'jump2', 'jump3'], fps: 10, mode: 'once' },
  { name: 'wave', frames: ['run1', 'run2', 'run3'], fps: 10, mode: 'ping-pong' },
  { name: 'dial', frames: ['run1', 'run2', 'run3'], fps: 10, mode: 'manual' },
];

async function game(source: string, sprites: Record<string, string> = {}, checks = false): Promise<Game> {
  const result = build({
    sprites: { Hero: source, ...sprites },
    costumes: COSTUMES,
    animations: { Hero: ANIMATIONS },
  });
  expect(errors(result)).toEqual([]);
  // Scripts start on the second frame, once the game has set itself up.
  return run((await Game.load(result.project, { checks })).steady().start(), 1);
}

// Scratch works out both sides of "and" and "or", so a check that guards a list read has to
// come before it, not beside it.
it('reads no list past its end while nothing plays, or after stopping', async () => {
  const g = await game(`@when_flag_clicked\ndef go():\n    wait_until(timer() > 1000)\n`, {}, true);
  run(g, 10);
  const played = await game(
    `@when_flag_clicked\ndef go():\n    play_animation("run")\n    stop_animation()\n    play_animation("run")\n`,
    {},
    true,
  );
  run(played, 10);
  expect([...g.listProblems, ...played.listProblems]).toEqual([]);
});

// The costume each frame for a number of frames.
function film(g: Game, frames: number, sprite = 'Hero'): string[] {
  const seen: string[] = [];
  for (let i = 0; i < frames; i++) seen.push(run(g, 1).costume(sprite));
  return seen;
}

describe('animations', () => {
  it('loops through the frames on the clock', async () => {
    const g = await game('@when_flag_clicked\ndef go():\n    play_animation("run")\n');
    const seen = film(g, 18);
    // Each costume shows for three frames, in order, around and around.
    expect(seen.join(' ')).toBe(
      'run1 run1 run1 run2 run2 run2 run3 run3 run3 run1 run1 run1 run2 run2 run2 run3 run3 run3',
    );
  });

  it('plays once and stays on the last frame', async () => {
    const g = await game(
      'done = 0\n\n@when_flag_clicked\ndef go():\n    global done\n    play_animation("jump")\n    wait_until(animation_finished())\n    done = 1\n',
    );
    const seen = film(g, 20);
    expect(seen[0]).toBe('jump1');
    expect(seen).toContain('jump2');
    expect(seen.at(-1)).toBe('jump3');
    expect(g.get('done')).toBe(1);
  });

  it('runs @when_animation_finished once per finish', async () => {
    const g = await game(
      'landings = 0\n\n@when_flag_clicked\ndef go():\n    play_animation("jump")\n\n@when_animation_finished("jump")\ndef landed():\n    global landings\n    landings += 1\n    play_animation("idle")\n',
    );
    run(g, 30);
    expect(g.get('landings')).toBe(1);
    expect(g.costume('Hero')).toBe('idle');
  });

  it('goes back and forth in ping-pong mode', async () => {
    const g = await game('@when_flag_clicked\ndef go():\n    play_animation("wave")\n');
    const seen = film(g, 24);
    const changes = seen.filter((c, i) => c !== seen[i - 1]);
    expect(changes.slice(0, 5)).toEqual(['run1', 'run2', 'run3', 'run2', 'run1']);
  });

  it('only changes manual animations when told to', async () => {
    const g = await game(
      'frame = 0\n\n@when_flag_clicked\ndef go():\n    global frame\n    play_animation("dial")\n    wait(0.5)\n    set_animation_frame(2)\n    frame = animation_frame()\n',
    );
    expect(film(g, 10).every((c) => c === 'run1')).toBe(true);
    run(g, 10);
    expect(g.costume('Hero')).toBe('run3');
    expect(g.get('frame')).toBe(2);
  });

  it('keeps playing when the same animation is asked for every frame', async () => {
    const g = await game(
      'name = ""\n\n@when_flag_clicked\ndef go():\n    global name\n    while True:\n        play_animation("run")\n        name = current_animation()\n',
    );
    const seen = film(g, 12);
    expect(new Set(seen)).toEqual(new Set(['run1', 'run2', 'run3']));
    expect(g.get('name')).toBe('run');
  });

  it('stops on the frame it was showing', async () => {
    const g = await game(
      '@when_flag_clicked\ndef go():\n    play_animation("run")\n    wait(0.15)\n    stop_animation()\n',
    );
    run(g, 10);
    const stopped = g.costume('Hero');
    expect(film(g, 10).every((c) => c === stopped)).toBe(true);
  });

  it('animates every clone on its own, and tells only the clone that finished', async () => {
    const g = await game(
      [
        'landed: Local[int] = 0',
        'n: Local[int] = 0',
        '',
        '@when_flag_clicked',
        'def go():',
        '    global n',
        '    hide()',
        '    n = 1',
        '    create_clone_of("_myself_")',
        '    wait(1)',
        '    n = 2',
        '    create_clone_of("_myself_")',
        '',
        '@when_i_start_as_clone',
        'def clone():',
        '    play_animation("jump")',
        '',
        '@when_animation_finished("jump")',
        'def done():',
        '    global landed',
        '    landed += 1',
        '',
      ].join('\n'),
    );
    run(g, 20);
    const [first] = g.clones('Hero');
    expect(first && g.costume(first)).toBe('jump3');
    expect(g.clones('Hero')).toHaveLength(1);
    run(g, 12);
    const [a, b] = g.clones('Hero');
    expect(a && g.costume(a)).toBe('jump3');
    expect(b && g.costume(b)).not.toBe('jump3');
    run(g, 20);
    const landed = g.clones('Hero').map((c) => Object.values(c.variables).find((v) => v.name === 'landed')?.value);
    expect(landed).toEqual([1, 1]);
  });
});

describe('animation errors', () => {
  const check = (source: string, animations = true) =>
    errors(
      build({ sprites: { Hero: source }, costumes: COSTUMES, animations: animations ? { Hero: ANIMATIONS } : {} }),
    );

  it('names an animation that does not exist', () => {
    expect(check('@when_flag_clicked\ndef go():\n    play_animation("runn")\n')).toEqual([
      'unknown-animation: Hero has no animation called "runn".',
    ]);
    expect(check('@when_animation_finished("jumpp")\ndef go():\n    pass\n')).toEqual([
      'unknown-animation: Hero has no animation called "jumpp".',
    ]);
  });

  it('says when a sprite has no animations', () => {
    expect(check('@when_flag_clicked\ndef go():\n    play_animation("run")\n', false)).toEqual([
      'no-animations: Hero has no animations yet.',
    ]);
  });

  it('leaves sprites without animations alone', () => {
    const result = build({ sprites: { Hero: '@when_flag_clicked\ndef go():\n    show()\n' }, costumes: COSTUMES });
    expect(errors(result)).toEqual([]);
    expect(Object.values(result.project.targets[1]?.variables ?? {})).toEqual([]);
  });
});

describe('animations in the editor', () => {
  const service = (source: string) => {
    const s = new LanguageService();
    s.update({
      stage: { name: 'Stage', costumes: [], sounds: [] },
      sprites: [{ name: 'Hero', costumes: [], sounds: [], animations: ANIMATIONS }],
      scripts: [{ path: 'scripts/hero.py', source: `# pyrite: sprite=Hero\n${source}` }],
    });
    return s;
  };

  it("suggests the animation functions but not Pyrite's own workings", () => {
    const labels = service('@when_flag_clicked\ndef go():\n    pla\n')
      .completions('scripts/hero.py', 4, 8)
      .items.map((i) => i.label);
    expect(labels).toContain('play_animation');
    expect(labels.filter((l) => l.startsWith('_'))).toEqual([]);
  });

  it('suggests animation names in play_animation and the event', () => {
    const names = ['idle', 'run', 'jump', 'wave', 'dial'];
    const call = service('@when_flag_clicked\ndef go():\n    play_animation("\n');
    expect(call.completions('scripts/hero.py', 4, 21).items.map((i) => i.label)).toEqual(names);
    const hat = service('@when_animation_finished("\n');
    expect(hat.completions('scripts/hero.py', 2, 27).items.map((i) => i.label)).toEqual(names);
  });
});
