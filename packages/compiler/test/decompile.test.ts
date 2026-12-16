import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileProject, decompile, type Decompiled, type SbProject, type SbSourceTarget } from '../src';
import type { SbInput } from '../src/emit';
import { errors, validate } from './helpers';
import { goldenGames, goldenProject } from './golden';

interface AnyBlock {
  opcode: string;
  next: string | null;
  inputs: Record<string, SbInput>;
  fields: Record<string, unknown[]>;
  topLevel?: boolean;
  shadow?: boolean;
  mutation?: Record<string, unknown>;
}

function recompile(source: SbSourceTarget[], code: Decompiled) {
  const of = (t: SbSourceTarget, name: string) => ({
    name,
    costumes: t.costumes as never[],
    sounds: t.sounds as never[],
  });
  const stage = source.find((t) => t.isStage) as SbSourceTarget;
  return compileProject({
    stage: of(stage, 'Stage'),
    sprites: code.sprites.map((s) => of(source.find((t) => t.name === s.scratchName) as SbSourceTarget, s.name)),
    scripts: [
      { path: 'scripts/stage.py', source: code.stageScript },
      ...code.sprites.map((s) => ({ path: `scripts/${s.name}.py`, source: s.script })),
    ],
    data: code.data,
  });
}

// Every script as one line per block, without ids. Variables, functions and their inputs are
// numbered as they appear in it, so scripts that do the same thing read the same whatever
// their names are. Sorted, because where a function sits makes no difference.
function outline(targets: { name: string; blocks: object }[]): string[] {
  let numbers = new Map<string, number>();
  const number = (kind: string, name: string) => {
    const key = `${kind}:${name}`;
    if (!numbers.has(key)) numbers.set(key, numbers.size);
    return `${kind}${numbers.get(key)}`;
  };
  const scripts: string[] = [];
  let out: string[] = [];
  targets.forEach((t, index) => {
    const blocks = t.blocks as Record<string, AnyBlock>;
    const input = (i: SbInput | undefined): string => {
      const x = i?.[1];
      if (Array.isArray(x)) {
        if (x[0] === 12 || x[0] === 13) return number('v', String(x[1]));
        const n = Number(x[1]);
        return String(x[1]).trim() !== '' && Number.isFinite(n)
          ? String(Number(n.toPrecision(12)))
          : JSON.stringify(x[1]);
      }
      return typeof x === 'string' && blocks[x] ? block(blocks[x] as AnyBlock) : '_';
    };
    // x + 1 + 1 comes back as x + 2.
    const sum = (b: AnyBlock): string | null => {
      let total = 0;
      let at: AnyBlock | undefined = b;
      let rest = '';
      while (at?.opcode === 'operator_add' && /^-?[\d.]+$/.test(input(at.inputs['NUM2']))) {
        total += Number(input(at.inputs['NUM2']));
        rest = input(at.inputs['NUM1']);
        const inner: unknown = at.inputs['NUM1']?.[1];
        at = typeof inner === 'string' ? blocks[inner] : undefined;
      }
      return rest ? `(${rest} + ${total})` : null;
    };
    const block = (b: AnyBlock): string => {
      const added = sum(b);
      if (added) return added;
      const parts = [b.opcode];
      for (const [k, f] of Object.entries(b.fields).sort()) {
        if (k === 'VARIABLE' || k === 'LIST') parts.push(number('v', String(f[0])));
        else if (k === 'VALUE') parts.push(number(`p${index}.`, String(f[0])));
        else parts.push(`${k}=${String(f[0])}`);
      }
      if (b.mutation?.['proccode']) {
        parts.push(number(`f${index}.`, String(b.mutation['proccode']).split(' %')[0] as string));
        for (const id of JSON.parse(String(b.mutation['argumentids']))) parts.push(input(b.inputs[id]));
      } else {
        for (const [k, i] of Object.entries(b.inputs).sort())
          if (!k.startsWith('SUBSTACK')) parts.push(`${k}:${input(i)}`);
      }
      return `(${parts.join(' ')})`;
    };
    const stack = (id: unknown, depth: number) => {
      for (let at = typeof id === 'string' ? id : null; at; at = (blocks[at] as AnyBlock).next) {
        const b = blocks[at] as AnyBlock;
        // A variable that can hold text is added to with "=", since "+=" would join.
        const line = block(b).replace(
          /^\(data_setvariableto (\w+) VALUE:\(\1 \+ (.+)\)\)$/,
          '(data_changevariableby $1 VALUE:$2)',
        );
        out.push('  '.repeat(depth) + line);
        for (const k of ['SUBSTACK', 'SUBSTACK2']) if (b.inputs[k]) stack(b.inputs[k][1], depth + 1);
      }
    };
    for (const [id, b] of Object.entries(blocks)) {
      if (!b.topLevel) continue;
      numbers = new Map();
      out = [`target ${index}`];
      stack(id, 0);
      scripts.push(out.join('\n'));
    }
  });
  return scripts.sort();
}

describe.skipIf(!goldenGames.length)('the reference games', () => {
  it.each(goldenGames)('%s comes back block for block', async (game) => {
    const { targets } = await goldenProject(game);
    const code = decompile(targets);
    const result = recompile(targets, code);
    if (process.env['PYRITE_DUMP']) writeFileSync(`zz-${game}.py`, code.sprites.map((s) => s.script).join('\n'));
    expect(errors(result).slice(0, 10)).toEqual([]);
    expect(validate(result.project)).toEqual([]);
    const before = outline(targets);
    const after = outline((result.project as SbProject).targets);
    // Only the first few, since one cause can change hundreds.
    const known = new Set(after);
    expect(before.filter((s) => !known.has(s)).slice(0, 2)).toEqual([]);
    expect(after.length).toBe(before.length);
  });
});

// Builds a project.json from blocks written by hand, with ids made up as it goes.
type In = string | number | Spec | Spec[] | { menu: string; field: string; value: string } | null;
interface Spec {
  op: string;
  in?: Record<string, In>;
  fields?: Record<string, [string, string?]>;
  mutation?: Record<string, string>;
}

function project(scripts: Spec[][], more: Partial<SbSourceTarget> = {}, stage: Partial<SbSourceTarget> = {}) {
  const blocks: SbSourceTarget['blocks'] = {};
  let n = 0;
  const stack = (list: Spec[], top: boolean): string => {
    const ids = list.map(() => `b${n++}`);
    list.forEach((s, i) => {
      const inputs: Record<string, SbInput> = {};
      for (const [name, v] of Object.entries(s.in ?? {})) {
        if (v === null) continue;
        if (Array.isArray(v)) inputs[name] = [2, stack(v, false)];
        else if (typeof v !== 'object') inputs[name] = [1, [typeof v === 'number' ? 4 : 10, String(v)]];
        else if ('op' in v)
          inputs[name] = /CONDITION|OPERAND$/.test(name) ? [2, stack([v], false)] : [3, stack([v], false), [10, '']];
        else {
          const id = `b${n++}`;
          blocks[id] = { opcode: v.menu, next: null, inputs: {}, fields: { [v.field]: [v.value, null] }, shadow: true };
          inputs[name] = [1, id];
        }
      }
      blocks[ids[i] as string] = {
        opcode: s.op,
        next: ids[i + 1] ?? null,
        inputs,
        fields: s.fields ?? {},
        topLevel: top && i === 0,
        ...(s.mutation ? { mutation: s.mutation } : {}),
      };
    });
    return ids[0] as string;
  };
  scripts.forEach((s) => stack(s, true));
  const base = { variables: {}, lists: {}, blocks: {}, costumes: [{ name: 'c' }], sounds: [] };
  return [
    { ...base, isStage: true, name: 'Stage', ...stage },
    { ...base, isStage: false, name: 'Cat 1', blocks, ...more },
  ] satisfies SbSourceTarget[];
}

const FLAG: Spec = { op: 'event_whenflagclicked' };
const say = (MESSAGE: In): Spec => ({ op: 'looks_say', in: { MESSAGE } });
const variable = (id: string, name: string): Spec => ({ op: 'data_variable', fields: { VARIABLE: [name, id] } });

function python(targets: SbSourceTarget[]) {
  const code = decompile(targets);
  const result = recompile(targets, code);
  expect(errors(result)).toEqual([]);
  expect(validate(result.project)).toEqual([]);
  return { code, script: code.sprites[0]?.script ?? '', result };
}

describe('decompile', () => {
  it('turns names into ones Python accepts, without clashes', () => {
    const { code, script } = python(
      project(
        [[FLAG, say(variable('g', 'my score!')), say(variable('l', 'size'))]],
        {
          variables: { l: ['size', 3] },
        },
        { variables: { g: ['my score!', 7], h: ['my score?', 0] } },
      ),
    );
    expect(code.sprites[0]).toMatchObject({ scratchName: 'Cat 1', name: 'Cat_1' });
    expect(code.stageScript).toContain('my_score: Saved[int] = 7\nmy_score_2: Saved[int] = 0');
    expect(script).toContain('size_2: Local[Saved[int]] = 3');
    expect(script).toContain('say(my_score)');
    expect(code.notes).toEqual([{ where: 'Cat 1', message: 'The sprite is called Cat_1 in Python.' }]);
  });

  it('keeps adding apart from joining', () => {
    const add: Spec = { op: 'operator_add', in: { NUM1: { op: 'sensing_answer' }, NUM2: 1 } };
    const change: Spec = { op: 'data_changevariableby', in: { VALUE: 2 }, fields: { VARIABLE: ['t', 't'] } };
    const { script, result } = python(project([[FLAG, say(add), change]], { variables: { t: ['t', 'hi'] } }));
    expect(script).toContain('say(float(answer()) + 1)');
    expect(script).toContain('t = float(t) + 2');
    expect(outline(result.project.targets).join('\n')).not.toContain('operator_join');
  });

  it('writes custom blocks as functions, with true or false inputs', () => {
    const mutation = {
      proccode: 'draw %s if %b',
      argumentids: '["a","b"]',
      argumentnames: '["how many","really?"]',
      warp: 'true',
    };
    const really: Spec = { op: 'argument_reporter_boolean', fields: { VALUE: ['really?'] } };
    const { script } = python(
      project([
        [
          { op: 'procedures_definition', in: { custom_block: { op: 'procedures_prototype', mutation } } },
          { op: 'control_if', in: { CONDITION: really, SUBSTACK: [say('yes')] } },
        ],
        [FLAG, { op: 'procedures_call', mutation, in: { a: 3 } }],
      ]),
    );
    expect(script).toContain('@no_refresh\ndef draw_if(how_many, really):\n    if really == True:\n        say("yes")');
    expect(script).toContain('draw_if(3, False)');
  });

  it('keeps blocks Python has no word for', () => {
    const drum: Spec = {
      op: 'music_playDrumForBeats',
      in: { DRUM: { menu: 'music_menu_DRUM', field: 'DRUM', value: '2' }, BEATS: 0.25 },
    };
    const { script, result } = python(project([[FLAG, drum, { op: 'lazyextension_jump' }]]));
    expect(script).toContain(
      'scratch_block("music_playDrumForBeats DRUM=music_menu_DRUM:DRUM BEATS=number", "2", 0.25)',
    );
    expect(script).toContain('# Not imported: lazyextension_jump');
    expect(result.project.extensions).toEqual(['music']);
  });

  it('survives names of things that were deleted', () => {
    const costume = { menu: 'looks_costume', field: 'COSTUME', value: 'gone' };
    const { script } = python(
      project([
        [
          FLAG,
          { op: 'looks_switchcostumeto', in: { COSTUME: costume } },
          { op: 'procedures_call', mutation: { proccode: 'gone', argumentids: '[]' } },
        ],
      ]),
    );
    expect(script).toContain('scratch_block("looks_switchcostumeto COSTUME=looks_costume:COSTUME", "gone")');
  });

  it('keeps scripts with no event, comments, and long lists', () => {
    const targets = project([[say('hello')]], {
      lists: { big: ['big list', Array.from({ length: 100 }, (_, i) => i)] },
      comments: {
        c: { blockId: 'b0', x: 0, y: 0, width: 1, height: 1, minimized: false, text: 'greets\npeople' },
        d: { blockId: null, x: 0, y: 0, width: 1, height: 1, minimized: false, text: 'by me' },
      },
    });
    const { code, script } = python(targets);
    expect(script).toContain('# by me');
    expect(script).toContain('# greets\n# people\ndef unused_script():');
    expect(script).toContain('big_list: Local[Saved[list]] = load_list("assets/data/big_list.json")');
    expect(code.data['assets/data/big_list.json']).toHaveLength(100);
  });

  it('reads positions in lists from 1, and the special ones by name', () => {
    const at = (INDEX: In): Spec => ({ op: 'data_itemoflist', in: { INDEX }, fields: { LIST: ['L', 'L'] } });
    const { script } = python(
      project([[FLAG, say(at(3)), say(at('last')), say(at('random')), say(at(0)), say(at(variable('v', 'v')))]], {
        lists: { L: ['L', [1, 2]] },
        variables: { v: ['v', 1] },
      }),
    );
    for (const line of ['say(L[2])', 'say(L[-1])', 'say(random.choice(L))', 'say(L[0 - 1])', 'say(L[v - 1])'])
      expect(script).toContain(line);
  });
});
