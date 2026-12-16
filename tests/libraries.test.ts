import { describe, expect, it } from 'vitest';
import { LIBRARIES } from '@shared/libraries';
import { FONT_LETTERS } from '@shared/libraries/font';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

const modules = Object.fromEntries(Object.entries(LIBRARIES).map(([name, l]) => [name, l.source]));
const FONT = ['costume1', ...FONT_LETTERS.map((l) => `font:${l}`)];

// Compiles a sprite's script with the libraries and runs it until it has had time to finish.
async function run(source: string, frames = 5): Promise<Game> {
  const result = build({ sprites: { Sprite1: source }, modules, costumes: FONT });
  expect(errors(result)).toEqual([]);
  return (await Game.load(result.project)).start().frames(frames);
}

const script = (imports: string, body: string[]) =>
  `import ${imports}\n\nout = []\n\n@when_flag_clicked\ndef start():\n${body.map((l) => `    ${l}`).join('\n')}\n`;

describe('text', () => {
  it('stamps one costume per letter and leaves the sprite as it was', async () => {
    const game = await run(
      script('text', [
        'set_size_to(50)',
        'text.draw("Hi a", 0, 20)',
        'out.append(size())',
        'out.append(costume_number())',
      ]),
    );
    expect(game.stamps).toEqual([
      { costume: 'font:H', x: 5, y: 20, size: 100 },
      { costume: 'font:i', x: 17, y: 20, size: 100 },
      { costume: 'font:a', x: 41, y: 20, size: 100 },
    ]);
    expect(game.get('out')).toEqual([50, 1]);
  });

  it('centres, aligns right and scales', async () => {
    const centred = await run(script('text', ['text.draw_centered("ABC", 0, 0)']));
    expect(centred.stamps.map((s) => s.x)).toEqual([-12, 0, 12]);
    const right = await run(script('text', ['text.set_scale(2)', 'text.draw_right("AB", 100, 0)']));
    expect(right.stamps).toEqual([
      { costume: 'font:A', x: 66, y: 0, size: 200 },
      { costume: 'font:B', x: 90, y: 0, size: 200 },
    ]);
  });

  it('wraps between words', async () => {
    const game = await run(script('text', ['out.append(text.draw_wrapped("one two three", 0, 0, 84))']));
    expect(game.get('out')).toEqual([2]);
    expect(
      game.stamps
        .filter((s) => s.y === -20)
        .map((s) => s.costume.slice(5))
        .join(''),
    ).toBe('three');
  });
});

describe('save', () => {
  it('gives back the numbers that went in', async () => {
    const numbers = [0, 7, 8, -1, 255, -4096, 2147483646, 15];
    const game = await run(
      script('save', [
        'save.begin()',
        ...numbers.map((n) => `save.add(${n})`),
        'code = save.finish()',
        'out.append(code)',
        'out.append(save.load(code))',
        `for i in range(${numbers.length + 1}):`,
        '    out.append(save.take())',
      ]),
    );
    const [code, ok, ...back] = game.get('out') as unknown[];
    expect(code).toMatch(/^([A-HJ-NP-Z2-9]{4}-)*[A-HJ-NP-Z2-9]{1,4}$/);
    expect([String(ok), ...back.map(Number)]).toEqual(['true', ...numbers, 0]);
  });

  it('accepts small letters and refuses mistakes', async () => {
    const make = ['save.begin()', 'save.add(1234)', 'save.add(5)', 'code = save.finish()', 'out.append(code)'];
    const code = String(((await run(script('save', make))).get('out') as string[])[0]);
    const swapped = (code[0] === 'A' ? 'B' : 'A') + code.slice(1);
    const tries = [code.toLowerCase(), swapped, '', '0000', code.slice(0, -1)];
    const game = await run(
      script(
        'save',
        tries.map((t) => `out.append(save.load("${t}"))`),
      ),
    );
    expect((game.get('out') as unknown[]).map(String)).toEqual(['true', 'false', 'false', 'false', 'false']);
  });
});
