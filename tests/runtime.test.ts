import { describe, expect, it } from 'vitest';
import { build } from '../packages/compiler/test/helpers';
import { Game } from './vm';

describe('running compiled games', () => {
  it('runs scripts frame by frame', async () => {
    const result = build(
      'n = 0\nitems = []\n\n@when_flag_clicked\ndef start():\n    global n\n    while True:\n        n += 1\n        items.append(n * 2)\n',
    );
    const game = (await Game.load(result.project)).start().frames(5);
    const n = Number(game.get('n'));
    expect(n).toBeGreaterThan(1);
    expect((game.get('items') as number[])[n - 1]).toBe(n * 2);
  });

  it('records stamps and reads keys', async () => {
    const result = build(
      '@when_flag_clicked\ndef start():\n    while True:\n        erase_all()\n        go_to_xy(20, 30)\n        if key_pressed("space"):\n            stamp()\n',
    );
    const game = (await Game.load(result.project)).start().frames(3);
    expect(game.stamps).toEqual([]);
    game.key(' ', true).frames(2);
    expect(game.stamps[0]).toEqual({ costume: 'costume1', x: 20, y: 30, size: 100 });
  });
});
