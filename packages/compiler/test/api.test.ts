import { describe, expect, it } from 'vitest';
import { BUILTIN_NAMES } from '../src/api/builtins';
import { API_BY_NAME, HAT_BY_NAME } from '../src/api/table';
import { LIST_METHODS, MATH_CONSTANTS, MATH_FUNCTIONS, RANDOM_FUNCTIONS } from '../src/compile/lower/calls';
import { build, errors } from './helpers';

// The API table and the builtin docs feed completions, hover and the docs pages, so
// anything the compiler accepts must be documented there.
describe('API documentation coverage', () => {
  it('documents every math and random function the compiler lowers', () => {
    const missing = [
      ...[...MATH_FUNCTIONS, ...MATH_CONSTANTS].map((f) => `math.${f}`),
      ...RANDOM_FUNCTIONS.map((f) => `random.${f}`),
      ...LIST_METHODS.map((f) => `list.${f}`),
    ].filter((name) => !BUILTIN_NAMES.has(name));
    expect(missing).toEqual([]);
  });

  it('has a doc and an example for every block', () => {
    for (const entry of [...API_BY_NAME.values(), ...HAT_BY_NAME.values()]) {
      expect(entry.doc, entry.name).not.toBe('');
      expect(entry.example, entry.name).not.toBe('');
    }
  });

  it('compiles every block example', () => {
    const failures: string[] = [];
    for (const entry of API_BY_NAME.values()) {
      if (entry.only === 'stage') continue;
      const line = entry.example.split('\n')[0] as string;
      let body = line;
      if (line.endsWith(':')) body = `${line}\n        pass`;
      else if ((entry.shape === 'reporter' || entry.shape === 'boolean') && line.startsWith(`${entry.name}(`))
        body = `x = ${line}`;
      const r = build({
        sprites: { Sprite1: `@when_flag_clicked\ndef go():\n    ${body}\n`, Player: '', Enemy: '' },
        costumes: ['costume1', 'walk1', 'walk2'],
        backdrops: ['backdrop1', 'night'],
      });
      // Examples may use variables (score, hp) and sounds the fixture doesn't define.
      const problems = errors(r).filter((e) => !e.startsWith('undefined-name') && !e.startsWith('unknown-sound'));
      if (problems.length) failures.push(`${entry.name}: ${entry.example} -> ${problems.join('; ')}`);
    }
    expect(failures).toEqual([]);
  });
});
