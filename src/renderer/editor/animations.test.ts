import { describe, expect, it } from 'vitest';
import { parseSprite, toJsonText, defaultSprite } from '@shared/project';
import { withCostumes } from '../state/model-actions';
import { checkAnimationName, frameAt } from './Animations';

describe('animation preview', () => {
  const run = (mode: Parameters<typeof frameAt>[0], length: number, ticks: number) =>
    Array.from({ length: ticks }, (_v, t) => frameAt(mode, length, t));

  it('counts frames the way the game does', () => {
    expect(run('loop', 3, 7)).toEqual([0, 1, 2, 0, 1, 2, 0]);
    expect(run('once', 3, 5)).toEqual([0, 1, 2, 2, 2]);
    expect(run('ping-pong', 3, 7)).toEqual([0, 1, 2, 1, 0, 1, 2]);
    expect(run('manual', 3, 3)).toEqual([0, 0, 0]);
    expect(run('ping-pong', 1, 3)).toEqual([0, 0, 0]);
  });

  it('checks names', () => {
    expect(checkAnimationName('run', ['idle'])).toBeNull();
    expect(checkAnimationName('', [])).toMatch(/name/);
    expect(checkAnimationName('Idle', ['idle'])).toMatch(/already/);
    expect(checkAnimationName('say "hi"', [])).toMatch(/"/);
  });
});

describe('animations in sprite files', () => {
  const costume = (name: string) => ({ name, file: `${name}.png`, rotationCenterX: 0, rotationCenterY: 0 });

  it('reads and writes them, and leaves them out when there are none', () => {
    const sprite = defaultSprite([costume('a')]);
    expect(toJsonText(sprite)).not.toContain('animations');
    const withRun = {
      ...sprite,
      animations: [{ name: 'run', frames: ['a', 'a'], fps: 12, mode: 'ping-pong' as const }],
    };
    expect(parseSprite(JSON.parse(toJsonText(withRun)), 'sprite.json')).toEqual(withRun);
  });

  it('fixes speeds and modes it does not understand', () => {
    const raw = { animations: [{ name: 'x', frames: ['a'], fps: 900, mode: 'loop' }] };
    expect(parseSprite(raw, 'sprite.json').animations?.[0]?.fps).toBe(60);
    expect(() => parseSprite({ animations: [{ name: 'x', frames: [], mode: 'sideways' }] }, 'sprite.json')).toThrow(
      /mode/,
    );
  });

  it('follows renamed costumes and drops removed ones', () => {
    const run = [{ name: 'run', frames: ['a', 'b', 'a'], fps: 8, mode: 'loop' as const }];
    expect(withCostumes(run, [costume('z'), costume('b')], { from: 'a', to: 'z' })[0]?.frames).toEqual(['z', 'b', 'z']);
    expect(withCostumes(run, [costume('a')])[0]?.frames).toEqual(['a', 'a']);
  });
});
