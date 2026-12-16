import { describe, expect, it } from 'vitest';
import { parse } from '../src/syntax/parser';
import { tokenize } from '../src/syntax/tokenizer';

function ok(src: string) {
  const r = parse(src);
  expect(r.diagnostics).toEqual([]);
  return r.module;
}

function firstError(src: string) {
  const d = parse(src).diagnostics[0];
  expect(d, 'expected a diagnostic').toBeDefined();
  return d!;
}

describe('tokenizer', () => {
  it('tracks indentation, comments and positions', () => {
    const { tokens, comments } = tokenize('if x:\n    y = 1  # set y\n# own line\nz = 2\n');
    expect(tokens.map((t) => t.kind)).toEqual([
      'keyword',
      'name',
      'op',
      'newline',
      'indent',
      'name',
      'op',
      'number',
      'newline',
      'dedent',
      'name',
      'op',
      'number',
      'newline',
      'eof',
    ]);
    expect(tokens[5]).toMatchObject({ value: 'y', line: 2, col: 5, endCol: 6 });
    expect(comments).toEqual([
      expect.objectContaining({ text: ' set y', ownLine: false, line: 2 }),
      expect.objectContaining({ text: ' own line', ownLine: true, line: 3 }),
    ]);
  });

  it('reads hex, binary and underscored numbers', () => {
    const nums = tokenize('0xff0000 0b101 1_000 .5 2e3').tokens.filter((t) => t.kind === 'number');
    expect(nums.map((t) => Number(t.value))).toEqual([0xff0000, 5, 1000, 0.5, 2000]);
    expect(nums[0]?.text).toBe('0xff0000');
  });

  it('joins lines inside brackets', () => {
    const kinds = tokenize('f(1,\n  2)\n').tokens.map((t) => t.kind);
    expect(kinds.filter((k) => k === 'newline')).toHaveLength(1);
  });

  it('reports an unclosed string at its start', () => {
    const d = firstError('x = 1\ny = "oops\n');
    expect(d).toMatchObject({ code: 'unclosed-string', line: 2, col: 5 });
  });
});

describe('parser', () => {
  it('parses an event script with a decorator', () => {
    const m = ok('@when_key_pressed("space")\ndef jump():\n    """Hop."""\n    change_y_by(10)\n');
    const def = m.body[0];
    expect(def).toMatchObject({ kind: 'FunctionDef', name: 'jump', docstring: 'Hop.' });
    if (def?.kind !== 'FunctionDef') throw new Error('expected def');
    expect(def.decorators[0]).toMatchObject({ kind: 'Call', func: { id: 'when_key_pressed' } });
    expect(def.body).toHaveLength(1);
  });

  it('respects operator precedence', () => {
    const m = ok('x = 1 + 2 * 3 ** 2\n');
    expect(m.body[0]).toMatchObject({
      value: { kind: 'BinOp', op: '+', right: { op: '*', right: { op: '**' } } },
    });
  });

  it('keeps chained comparisons as one node', () => {
    expect(ok('ok = 0 < x <= 10\n').body[0]).toMatchObject({
      value: { kind: 'Compare', left: { value: 0 }, ops: ['<', '<='], comparators: [{ id: 'x' }, { value: 10 }] },
    });
  });

  it('parses conditional expressions, elif and annotations', () => {
    const m = ok('hp: Local[int] = 100\nif a:\n    pass\nelif b:\n    pass\nelse:\n    y = 1 if a else 2\n');
    expect(m.body[0]).toMatchObject({ kind: 'Assign', annotation: { kind: 'Subscript' } });
    expect(m.body[1]).toMatchObject({
      kind: 'If',
      elif: true,
      orelse: [{ kind: 'If', orelse: [{ value: { kind: 'IfExp' } }] }],
    });
  });

  it('parses f-strings with format specs', () => {
    const m = ok('say(f"Score: {score} ({ratio:.1f}%)")\n');
    const call = m.body[0];
    if (call?.kind !== 'ExprStmt' || call.value.kind !== 'Call') throw new Error('expected call');
    const fstr = call.value.args[0];
    expect(fstr).toMatchObject({ kind: 'FStr' });
    if (fstr?.kind !== 'FStr') throw new Error('expected f-string');
    expect(fstr.parts.map((p) => ('kind' in p ? p.value : p.source))).toEqual([
      'Score: ',
      'score',
      ' (',
      'ratio:.1f',
      '%)',
    ]);
    expect(fstr.parts[3]).toMatchObject({ format: '.1f', expr: { kind: 'Name', id: 'ratio' } });
  });

  it('folds negative number literals', () => {
    expect(ok('x = -5\n').body[0]).toMatchObject({ value: { kind: 'Num', value: -5, text: '-5' } });
  });

  it('parses imports', () => {
    const m = ok('import text\nfrom tilemap import draw, solid as blocked\n');
    expect(m.body[1]).toMatchObject({
      kind: 'ImportFrom',
      module: 'tilemap',
      names: [{ name: 'draw' }, { name: 'solid', alias: 'blocked' }],
    });
  });

  it.each([
    ['class Foo:\n    pass\n', 'unsupported-class'],
    ['try:\n    x = 1\nexcept:\n    pass\n', 'unsupported-try'],
    ['x = [i for i in y]\n', 'unsupported-comprehension'],
    ['f = lambda x: x\n', 'unsupported-lambda'],
    ['d = {}\n', 'unsupported-dict'],
    ['a, b = 1, 2\n', 'unsupported-tuple'],
    ['x = y[1:2]\n', 'unsupported-slice'],
    ['def f(a=1):\n    pass\n', 'unsupported-default'],
    ['def f():\n    def g():\n        pass\n', 'nested-function'],
    ['x = 1; y = 2\n', 'semicolon'],
    ['    x = 1\n', 'unexpected-indent'],
    ['if x:\n        a = 1\n    b = 2\n', 'indent-mismatch'],
  ])('rejects %j with %s', (src, code) => {
    expect(firstError(src).code).toBe(code);
  });

  it('recovers after an error and keeps parsing', () => {
    const r = parse('x = )\ny = 2\nclass A:\n    pass\nz = 3\n');
    expect(r.diagnostics.map((d) => d.code)).toEqual(['unexpected-token', 'unsupported-class']);
    expect(r.module.body.some((s) => s.kind === 'Assign' && s.target.kind === 'Name' && s.target.id === 'z')).toBe(
      true,
    );
  });
});
