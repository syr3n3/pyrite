import { describe, expect, it } from 'vitest';
import { LIBRARIES } from '@shared/libraries';
import { FONT_LETTERS } from '@shared/libraries/font';
import { tilemapLists } from '@shared/libraries/tilemap';
import type { ProjectSnapshot } from '@shared/project';
import { READY_MADE } from '@shared/ready-made';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

// Every ready-made script, compiled into a small game and played.

const source = (id: string) => READY_MADE.find((r) => r.id === id)?.source ?? '';
const libraries = Object.fromEntries(Object.entries(LIBRARIES).map(([name, l]) => [name, l.source]));
const modules = {
  ...libraries,
  ...Object.fromEntries(READY_MADE.filter((r) => r.kind === 'module').map((r) => [r.id, r.source])),
};
const COSTUMES = ['costume1', 'pyrite:big', ...FONT_LETTERS.map((l) => `font:${l}`)];
const NO_TILEMAPS = tilemapLists(
  { files: [], manifest: { settings: { pixelScale: 2 } } } as unknown as ProjectSnapshot,
  {},
);

async function play(sprites: Record<string, string>): Promise<Game> {
  const result = build({ sprites, modules, costumes: COSTUMES, data: NO_TILEMAPS });
  expect(errors(result)).toEqual([]);
  // The mouse waits in a corner, away from menus.
  return (await Game.load(result.project)).steady().mouse(-235, -175, false).start().frames(3);
}

// A sprite whose green-flag script runs the given lines and puts results in out. Loops take a
// frame for each time round, as in Scratch, so tests that loop run plenty of frames.
const tester = (imports: string, lines: string[]) =>
  `import ${imports}\n\nout = []\n\n@when_flag_clicked\ndef check():\n${lines.map((l) => `    ${l}`).join('\n')}\n`;

const settle = (game: Game) => game.frames(400);

describe('ready-made scripts', () => {
  it('all compile on their own, with no warnings about each other', () => {
    for (const r of READY_MADE) {
      const result =
        r.kind === 'sprite'
          ? build({ sprites: { Player: source(r.id) }, modules, costumes: COSTUMES, data: NO_TILEMAPS })
          : build({ sprites: { Player: tester(r.id, ['pass']) }, modules, costumes: COSTUMES, data: NO_TILEMAPS });
      expect(errors(result), r.id).toEqual([]);
    }
    // Both kinds of movement and the patrol in one game: their numbers belong to each sprite.
    const together = build({
      sprites: { Player: source('platformer'), Walker: source('top_down'), Slime: source('patrol') },
      modules,
      costumes: COSTUMES,
      data: NO_TILEMAPS,
    });
    expect(errors(together)).toEqual([]);
  });

  it('walks top-down and stays on the stage', async () => {
    const game = await play({ Player: source('top_down') });
    game.key('ArrowRight', true).key('ArrowUp', true).frames(10);
    const moved = game.sprite('Player');
    expect(moved.x).toBeGreaterThan(10);
    expect(moved.y).toBeGreaterThan(10);
    // Diagonal speed is the same as straight speed.
    expect(moved.x).toBeCloseTo(moved.y, 5);
    game.frames(200);
    expect(game.sprite('Player')).toMatchObject({ x: 224, y: 164 });
  });

  it('runs and jumps higher the longer jump is held', async () => {
    const jump = async (frames: number) => {
      const game = await play({ Player: source('platformer') });
      game.frames(2).key(' ', true).frames(frames).key(' ', false);
      let top = -Infinity;
      for (let i = 0; i < 40; i++) top = Math.max(top, game.frames(1).sprite('Player').y);
      return { game, top };
    };
    const short = await jump(2);
    const long = await jump(14);
    expect(short.top).toBeGreaterThan(-140);
    expect(long.top).toBeGreaterThan(short.top + 30);
    // Back on the ground afterwards.
    expect(long.game.frames(30).sprite('Player').y).toBe(-140);
    long.game.key('ArrowRight', true).frames(20);
    expect(long.game.sprite('Player').x).toBeGreaterThan(50);
  });

  it('jumps on landing when jump is pressed just before', async () => {
    const game = await play({ Player: source('platformer') });
    game.frames(2).key(' ', true).frames(14).key(' ', false);
    let frames = 0;
    while (game.sprite('Player').y > -120 && frames < 60) {
      game.frames(1);
      frames++;
    }
    game.key(' ', true).frames(12);
    expect(game.sprite('Player').y).toBeGreaterThan(-100);
  });

  it('keeps health and lives', async () => {
    const game = await play({
      Player: tester('health', [
        'out.append(health.hurt(1))',
        'out.append(health.hurt(1))',
        'out.append(health.health)',
        'for i in range(60):',
        '    health.tick()',
        'health.hurt(5)',
        'out.append(health.lives)',
        'out.append(health.health)',
        'health.heal(10)',
        'out.append(health.health)',
        'health.lives = 1',
        'for i in range(60):',
        '    health.tick()',
        'health.hurt(5)',
        'out.append(health.game_over())',
      ]),
    });
    expect(settle(game).get('out')).toEqual(['true', 'false', 2, 2, 3, 3, true]);
  });

  it('counts coins and score', async () => {
    const game = await play({
      Player: tester('score', [
        'for i in range(100):',
        '    score.collect_coin()',
        'out.append(score.points)',
        'out.append(score.earned_life())',
        'out.append(score.earned_life())',
        'out.append(score.padded(6))',
        'score.reset()',
        'out.append(score.best)',
      ]),
    });
    expect(settle(game).get('out')).toEqual([1000, 'true', 'false', '001000', 1000]);
  });

  it('patrols between its ends and tells the game about the player', async () => {
    const game = await play({
      Slime: source('patrol'),
      Player: `hits: Local[int] = 0\n\n@when_i_receive("player hit")\ndef hit():\n    global hits\n    hits += 1\n`,
    });
    game.touchDistance = 0;
    game.frames(160);
    const x = game.sprite('Slime').x;
    expect(x).toBeGreaterThanOrEqual(-150);
    expect(x).toBeLessThanOrEqual(150);
    game.touchDistance = 1000;
    game.frames(3);
    expect(game.get('hits', 'Player')).toBeGreaterThan(0);
  });

  it('talks line by line, waiting for the player', async () => {
    const game = await play({
      Player: tester('dialogue', [
        'dialogue.add("Hello")',
        'dialogue.add("Bye")',
        'dialogue.talk()',
        'out.append("done")',
      ]),
    });
    game.frames(5);
    expect(game.get('out')).toEqual([]);
    game.key(' ', true).frames(3).key(' ', false).frames(3);
    expect(game.get('out')).toEqual([]);
    game.key(' ', true).frames(3).key(' ', false).frames(3);
    expect(game.get('out')).toEqual(['done']);
  });

  it('follows with the camera and stops at the edge of the world', async () => {
    const game = await play({
      Player: tester('camera', [
        'camera.jump_to(0, 0)',
        'out.append(camera.x)',
        'for i in range(100):',
        '    camera.follow(5000, 0)',
        'out.append(camera.x)',
        'out.append(camera.screen_x(700))',
        'camera.place(700, 180)',
        'out.append(x_position())',
        'camera.place(2000, 180)',
      ]),
    });
    expect(settle(game).get('out')).toEqual([0, 760, -60, -60]);
    expect(game.sprite('Player').visible).toBe(false);
  });

  it('makes save codes and reads them back', async () => {
    const game = await play({
      Player: tester('save_codes, save', [
        'save_codes.level = 4',
        'save_codes.coins = 37',
        'code = save_codes.code()',
        'out.append(save.load(code))',
        'out.append(save.take())',
        'out.append(save.take())',
        'out.append(save.take())',
      ]),
    });
    expect(settle(game).get('out')).toEqual(['true', 4, 37, 3]);
  });

  it('shows the title menu and starts the game', async () => {
    const game = await play({
      Player: source('menu'),
      Hero: `started: Local[int] = 0\n\n@when_i_receive("start")\ndef go():\n    global started\n    started = 1\n`,
    });
    game.frames(5);
    expect(game.stamps.length).toBeGreaterThan(5);
    game.key(' ', true).frames(3).key(' ', false).frames(5);
    expect(game.get('started', 'Hero')).toBe(1);
  });
});
