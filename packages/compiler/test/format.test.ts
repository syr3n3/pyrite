import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatSource } from '../src/syntax/format';
import { parse } from '../src/syntax/parser';

// The AST without positions, for checking that formatting never changes meaning.
function shape(source: string): unknown {
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v)
          .filter(([k]) => !['span', 'nameSpan', 'comments', 'elif'].includes(k))
          .map(([k, x]) => [k, strip(x)]),
      );
    }
    return v;
  };
  return strip(parse(source).module);
}

const fmt = (source: string): string => {
  const out = formatSource(source);
  if (out === null) throw new Error('did not format');
  return out;
};

const rocket = join(__dirname, 'fixtures/rocket');

describe('formatSource', () => {
  for (const file of readdirSync(rocket).filter((f) => f.endsWith('.py'))) {
    it(`keeps the meaning of ${file} and is stable`, () => {
      const source = readFileSync(join(rocket, file), 'utf8');
      const once = fmt(source);
      expect(shape(once)).toEqual(shape(source));
      expect(fmt(once)).toBe(once);
      expect((once.match(/#/g) ?? []).length).toBe((source.match(/#/g) ?? []).length);
    });
  }

  it('normalises indentation, spacing and quotes', () => {
    expect(fmt('def f(a,b):\n  x=a+b*2\n  return x\n')).toBe('def f(a, b):\n    x = a + b * 2\n    return x\n');
    expect(fmt("say('hi')\nsay('it\\'s')\nsay(\"a \\\"b\\\"\")\n")).toBe('say("hi")\nsay("it\'s")\nsay(\'a "b"\')\n');
  });

  it('keeps only the parentheses that matter', () => {
    expect(fmt('x = ((a + b)) * c\n')).toBe('x = (a + b) * c\n');
    expect(fmt('x = a + (b * c)\n')).toBe('x = a + b * c\n');
    expect(fmt('x = a - (b - c)\n')).toBe('x = a - (b - c)\n');
    expect(fmt('x = (-a) ** 2\n')).toBe('x = (-a) ** 2\n');
    expect(fmt('x = -(a ** 2)\n')).toBe('x = -a ** 2\n');
    expect(fmt('x = 2 ** -1\n')).toBe('x = 2 ** -1\n');
    expect(fmt('x = not (a and b)\n')).toBe('x = not (a and b)\n');
    expect(fmt('x = (a or b) and c\n')).toBe('x = (a or b) and c\n');
    expect(fmt('x = (a if b else c) + 1\n')).toBe('x = (a if b else c) + 1\n');
    expect(fmt('x = (a < b) == c\n')).toBe('x = (a < b) == c\n');
    expect(fmt('x = (a.b)(c)[0]\n')).toBe('x = a.b(c)[0]\n');
  });

  it('puts one blank line around top-level functions and keeps single blank lines inside', () => {
    const source = 'x = 1\ndef a():\n\n    y = 1\n\n\n    z = 2\n\n\n\n@when_flag_clicked\ndef b():\n    pass\nw = 3\n';
    expect(fmt(source)).toBe(
      'x = 1\n\ndef a():\n    y = 1\n\n    z = 2\n\n@when_flag_clicked\ndef b():\n    pass\n\nw = 3\n',
    );
  });

  it('keeps comments where they were', () => {
    const source = [
      '# pyrite: sprite=Player',
      '',
      'speed = 4  # pixels per frame',
      '',
      '# moves the player',
      'def move_on():',
      '    # inside',
      '    if speed > 0:  # going right',
      '        move(speed)',
      '        # end of if',
      '    else:  # standing still',
      '        pass',
      '    # end of function',
      '',
      '# the end',
      '',
    ].join('\n');
    expect(fmt(source)).toBe(source);
  });

  it('writes elif chains, docstrings and f-strings back the same way', () => {
    const source = [
      '"""A module."""',
      '',
      'def grade(n):',
      '    """Turns a score into a letter."""',
      '    if n > 90:',
      '        return "A"',
      '    elif n > 50:',
      '        return "B"',
      '    else:',
      '        return f"score {n}, {{not}} \\"great\\""',
      '',
    ].join('\n');
    const out = fmt(source);
    expect(out).toContain('    elif n > 50:\n');
    expect(out).toContain('"""Turns a score into a letter."""');
    expect(shape(out)).toEqual(shape(source));
  });

  it('refuses to format code with syntax errors, so nothing is lost', () => {
    expect(formatSource('def f(:\n    pass\nx = 1\n')).toBeNull();
  });
});
