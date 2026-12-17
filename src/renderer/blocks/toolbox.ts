import {
  API,
  HATS,
  toBlocks,
  type ApiEntry,
  type ApiParam,
  type BlockInput,
  type BlockJson,
  type Category,
} from '@pyrite/compiler';
import type { ExtensionBlock } from '@shared/extensions';
import { BLOCK_STYLES } from './palette';

// The toolbox is written as Python and converted like any other code, so dragging a block
// out always gives exactly what typing its example would.

// A condition left as False shows as an empty slot, the way Scratch presents it.
function withEmptyConditions(block: BlockJson): BlockJson {
  for (const [name, input] of Object.entries(block.inputs ?? {})) {
    if (input.block?.type === 'bool') (block.inputs as Record<string, BlockInput>)[name] = {};
    else if (input.block) withEmptyConditions(input.block);
  }
  return block;
}

function firstBlock(code: string): BlockJson {
  const body = code
    .split('\n')
    .map((l) => `    ${l}`)
    .join('\n');
  const block = toBlocks(`def _():\n${body}\n`)?.stacks[0]?.next?.block;
  if (!block) throw new Error(`the toolbox has invalid code: ${code}`);
  delete block.data;
  return block;
}

// The block for a statement, or for an expression written with a leading "=".
export function snippet(code: string): BlockJson {
  if (!code.startsWith('=')) return withEmptyConditions(firstBlock(code));
  const value = firstBlock(`_ = ${code.slice(1)}`).inputs?.['VALUE'];
  return withEmptyConditions((value?.block ?? value?.shadow) as BlockJson);
}

const friendly = (s: string) => s.replace(/^_(.*)_$/, '$1');

function defaultArg(p: ApiParam): string {
  if (p.type.kind === 'boolean') return 'False';
  const numeric = p.type.kind === 'value' && p.type.slot !== 'text' && p.type.slot !== 'color';
  return numeric ? p.default || '0' : JSON.stringify(friendly(p.default));
}

function apiSnippet(e: ApiEntry): BlockJson {
  const call = `${e.name}(${e.params.map(defaultArg).join(', ')})`;
  return snippet(e.shape === 'reporter' || e.shape === 'boolean' ? `=${call}` : call);
}

const HAT_NAMES: Record<string, string> = {
  when_flag_clicked: 'start',
  when_key_pressed: 'key_pressed_event',
  when_this_sprite_clicked: 'clicked',
  when_stage_clicked: 'clicked',
  when_i_receive: 'received',
  when_i_start_as_clone: 'clone_started',
  when_backdrop_switches_to: 'backdrop_changed',
  when_greater_than: 'above_limit',
  when_animation_finished: 'finished',
};

const HAT_ARGS = {
  key: '"space"',
  backdrop: '"backdrop1"',
  message: '"message1"',
  greaterThan: '"timer"',
  value: '10',
  animation: '"jump"',
};

function hats(category?: Category): BlockJson[] {
  return HATS.filter((h) => h.category === category).map((h) => {
    const args = h.params.map((p) => HAT_ARGS[p.kind]);
    const call = args.length ? `(${args.join(', ')})` : '';
    const block = toBlocks(`@${h.name}${call}\ndef ${HAT_NAMES[h.name] ?? 'event'}():\n    pass\n`)
      ?.stacks[0] as BlockJson;
    delete block.next;
    return block;
  });
}

const CONTROL = [
  'for i in range(10):\n    pass',
  'while True:\n    pass',
  'if False:\n    pass',
  'if False:\n    pass\nelse:\n    pass',
  'if False:\n    pass\nelif False:\n    pass\nelse:\n    pass',
  'while False:\n    pass',
  'for i in range(1, 10):\n    pass',
  'for i in range(0, 100, 10):\n    pass',
  'break',
  'continue',
  '=1 if False else 0',
];

const OPERATORS = [
  '=0 + 0',
  '=0 - 0',
  '=0 * 0',
  '=0 / 0',
  '=0 // 10',
  '=0 % 10',
  '=0 > 50',
  '=0 < 50',
  '=0 == 50',
  '=0 < 5 < 10',
  '=False and False',
  '=False or False',
  '=not False',
  '=f"Score: {score}"',
  '=random.randint(1, 10)',
  '=round(0)',
  '=int(0)',
  '=abs(0)',
  '=min(0, 100)',
  '=max(0, 100)',
  '=math.sqrt(9)',
  '=math.sin(90)',
  '=math.cos(90)',
  '=math.atan2(0, 0)',
  '=math.floor(0)',
  '=math.ceil(0)',
];

const ANIMATION = [
  'play_animation("run")',
  'restart_animation()',
  'stop_animation()',
  'set_animation_frame(0)',
  '=animation_finished()',
  '=current_animation()',
  '=animation_frame()',
];

const PYTHON = ['print("hello")', '=input("What is your name?")', '=len("hello")', '=str(0)', '=True', '=None'];

// "do nothing" only fills the gap Python needs; an empty slot is clearer in the toolbox.
function withoutPass(block: BlockJson): BlockJson {
  for (const [name, input] of Object.entries(block.inputs ?? {})) {
    if (input.block?.type === 'pass') (block.inputs as Record<string, BlockInput>)[name] = {};
  }
  return block;
}

const items = (blocks: BlockJson[]) => blocks.map((b) => ({ kind: 'block', ...b }));
const snippets = (codes: string[]) => codes.map((c) => withoutPass(snippet(c)));
const byCategory = (c: Category) => API.filter((e) => e.category === c && e.shape !== 'hat').map(apiSnippet);

const category = (name: string, style: Category, blocks: BlockJson[]) => ({
  kind: 'category',
  name,
  colour: BLOCK_STYLES[style].colourPrimary,
  contents: items(blocks),
});

// Categories whose blocks depend on the script, filled in when they're opened.
export const VARIABLES = 'PYRITE_VARIABLES';
export const MY_BLOCKS = 'PYRITE_MY_BLOCKS';
export const EXTENSION_BLOCKS = 'PYRITE_EXTENSION_BLOCKS';

export interface ExtensionGroup {
  extension: string;
  library: string[];
  blocks: ExtensionBlock[];
}

// Each extension's blocks under its name, after the import they need.
export function extensionsFlyout(groups: ExtensionGroup[]): object[] {
  if (!groups.length) return [{ kind: 'label', text: 'Blocks from extensions show here.' }];
  return groups.flatMap((g) => [
    { kind: 'label', text: g.extension },
    ...(g.library.length ? items([{ type: 'import', fields: { NAMES: g.library.join(', ') } }]) : []),
    ...items(
      g.blocks.map((b) => {
        const call = `${b.function}(${b.inputs.map(() => '0').join(', ')})`;
        return snippet(b.reporter ? `=${call}` : call);
      }),
    ),
  ]);
}

export function toolbox(): object {
  return {
    kind: 'categoryToolbox',
    contents: [
      category('Motion', 'motion', byCategory('motion')),
      category('Looks', 'looks', byCategory('looks')),
      category('Sound', 'sound', byCategory('sound')),
      category('Events', 'events', [...hats(), ...byCategory('events')]),
      category('Control', 'control', [
        ...byCategory('control').slice(0, 1),
        ...snippets(CONTROL),
        ...byCategory('control').slice(1),
      ]),
      category('Sensing', 'sensing', byCategory('sensing')),
      category('Operators', 'operators', [
        { type: 'text', fields: { VALUE: 'hello' } },
        ...snippets(OPERATORS),
        ...byCategory('operators'),
      ]),
      { kind: 'category', name: 'Variables', colour: BLOCK_STYLES.variables.colourPrimary, custom: VARIABLES },
      { kind: 'category', name: 'My Blocks', colour: BLOCK_STYLES.python.colourPrimary, custom: MY_BLOCKS },
      { kind: 'category', name: 'Extensions', colour: BLOCK_STYLES.extension.colourPrimary, custom: EXTENSION_BLOCKS },
      category('Animation', 'animation', [...hats('animation'), ...snippets(ANIMATION)]),
      category('Pen', 'pen', byCategory('pen')),
      {
        kind: 'category',
        name: 'Python',
        colour: BLOCK_STYLES.code.colourTertiary,
        contents: items([
          { type: 'python', fields: { CODE: 'pass' } },
          { type: 'python_value', fields: { CODE: 'x + 1' } },
          { type: 'comment', fields: { TEXT: 'A note' } },
          ...snippets(PYTHON),
          { type: 'import', fields: { NAMES: 'math' } },
        ]),
      },
    ],
  };
}

const button = (text: string, callbackkey: string) => ({ kind: 'button', text, callbackkey });

export interface ScriptNames {
  variables: string[];
  lists: string[];
}

export function variablesFlyout({ variables, lists }: ScriptNames): object[] {
  const name = variables[0];
  const list = lists[0];
  return [
    button('Make a variable', 'makeVariable'),
    button('Make one for this sprite', 'makeLocal'),
    ...items(variables.map((v) => snippet(`=${v}`))),
    ...(name
      ? items(snippets([`${name} = 0`, `${name} += 1`, `show_variable("${name}")`, `hide_variable("${name}")`]))
      : []),
    button('Make a list', 'makeList'),
    ...items(lists.map((v) => snippet(`=${v}`))),
    ...(list
      ? items(
          snippets([
            `${list}.append(0)`,
            `del ${list}[0]`,
            `${list}.clear()`,
            `${list}.insert(0, 0)`,
            `${list}[0] = 0`,
            `=${list}[0]`,
            `=${list}.index(0)`,
            `=len(${list})`,
            `=0 in ${list}`,
            `for item in ${list}:\n    pass`,
            `show_list("${list}")`,
            `hide_list("${list}")`,
          ]),
        )
      : []),
  ];
}

export interface FunctionShape {
  name: string;
  params: string[];
  returnsValue: boolean;
}

export function myBlocksFlyout(functions: FunctionShape[]): object[] {
  const calls = functions.map((f) => {
    const call = `${f.name}(${f.params.map(() => '0').join(', ')})`;
    return snippet(f.returnsValue ? `=${call}` : call);
  });
  const params = [...new Set(functions.flatMap((f) => f.params))];
  return [
    button('Make a block', 'makeBlock'),
    ...items(calls),
    ...items(params.map((p) => ({ type: 'param', fields: { NAME: p } }))),
    ...items(snippets(['return', 'return 0'])),
  ];
}
