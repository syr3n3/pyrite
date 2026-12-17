import * as Blockly from 'blockly/core';
import * as En from 'blockly/msg/en';
import { registerFieldMultilineInput } from '@blockly/field-multilineinput';
import {
  API,
  API_BY_NAME,
  BUILTINS,
  HATS,
  menuType,
  MENU_SPECS,
  type ApiEntry,
  type ApiParam,
  type CallState,
  type Category,
  type HatEntry,
  type IfState,
} from '@pyrite/compiler';
import { extensionLabel } from './extension-labels';
import { registerFields } from './fields';

// Every block the converter in packages/compiler/src/blocks can produce. Scratch's own
// blocks come from the API table; the rest are Python's statements and operators.

interface BlockDef {
  type: string;
  message0: string;
  args0?: object[];
  message1?: string;
  args1?: object[];
  style: string;
  tooltip: string;
  output?: string | null;
  previousStatement?: null;
  nextStatement?: null;
  inputsInline?: boolean;
}

const value = (name: string, check?: string) => ({ type: 'input_value', name, ...(check ? { check } : {}) });
const condition = (name: string) => value(name, 'Boolean');
const body = (name = 'DO') => ({ type: 'input_statement', name });
const text = (name: string, initial: string) => ({ type: 'field_input', name, text: initial, spellcheck: false });
const choice = (name: string, kind: string, initial: string, specials: readonly string[] = []) => ({
  type: 'field_choice',
  name,
  kind,
  value: initial,
  specials,
});
const pick = (name: string, options: readonly string[]) => ({
  type: 'field_dropdown',
  name,
  options: options.map((o) => [o, o]),
});

const stack = { previousStatement: null, nextStatement: null, inputsInline: true } as const;
const reporter = { output: null, inputsInline: true } as const;
const boolean = { output: 'Boolean', inputsInline: true } as const;

const ARITHMETIC = ['+', '-', '*', '/', '//', '%', '**'];
const COMPARE = ['==', '!=', '<', '>', '<=', '>=', 'in', 'not in', 'is', 'is not'];

const PYTHON_BLOCKS: BlockDef[] = [
  // Values.
  {
    type: 'number',
    message0: '%1',
    args0: [{ type: 'field_number_text', name: 'VALUE', text: '0' }],
    ...reporter,
    style: 'typed',
    tooltip: 'A number.',
  },
  {
    type: 'value',
    message0: '%1',
    args0: [text('VALUE', '')],
    ...reporter,
    style: 'typed',
    tooltip: 'A number or some text.',
  },
  {
    type: 'text',
    message0: '" %1 "',
    args0: [text('VALUE', '')],
    ...reporter,
    style: 'operators',
    tooltip: 'Text, even when it looks like a number: "5"',
  },
  {
    type: 'fstring',
    message0: 'text %1',
    args0: [text('TEXT', 'Score: {score}')],
    ...reporter,
    style: 'operators',
    tooltip: 'Text with values in {curly brackets}: f"Score: {score}"',
  },
  {
    type: 'bool',
    message0: '%1',
    args0: [pick('VALUE', ['True', 'False'])],
    ...boolean,
    style: 'operators',
    tooltip: 'True or False.',
  },
  { type: 'none', message0: 'None', ...reporter, style: 'operators', tooltip: 'No value: None' },
  {
    type: 'variable',
    message0: '%1',
    args0: [text('NAME', 'score')],
    ...reporter,
    style: 'variables',
    tooltip: 'The value of a variable.',
  },
  {
    type: 'param',
    message0: '%1',
    args0: [text('NAME', 'x')],
    ...reporter,
    style: 'python',
    tooltip: 'An input of this custom block.',
  },
  {
    type: 'python_value',
    message0: '%1',
    args0: [text('CODE', 'x')],
    ...reporter,
    style: 'code',
    tooltip: 'A Python expression with no block of its own.',
  },
  {
    type: 'item',
    message0: 'item %1 of %2',
    args0: [value('INDEX'), value('LIST')],
    ...reporter,
    style: 'variables',
    tooltip: 'An item of a list, counting from 0: items[0]',
  },

  // Operators.
  {
    type: 'arithmetic',
    message0: '%1 %2 %3',
    args0: [value('A'), pick('OP', ARITHMETIC), value('B')],
    ...reporter,
    style: 'operators',
    tooltip: 'Arithmetic. // divides and rounds down, % is the remainder, ** is a power.',
  },
  {
    type: 'negate',
    message0: '- %1',
    args0: [value('A')],
    ...reporter,
    style: 'operators',
    tooltip: 'The number with its sign flipped: -x',
  },
  {
    type: 'compare',
    message0: '%1 %2 %3',
    args0: [value('A'), pick('OP', COMPARE), value('B')],
    ...boolean,
    style: 'operators',
    tooltip: 'Compares two values: x < 10',
  },
  {
    type: 'between',
    message0: '%1 %2 %3 %4 %5',
    args0: [value('A'), pick('OP', COMPARE), value('B'), pick('OP2', COMPARE), value('C')],
    ...boolean,
    style: 'operators',
    tooltip: 'Compares three values: 0 < x < 10',
  },
  {
    type: 'logic',
    message0: '%1 %2 %3',
    args0: [condition('A'), pick('OP', ['and', 'or']), condition('B')],
    ...boolean,
    style: 'operators',
    tooltip: 'True when both are true (and), or at least one is (or).',
  },
  {
    type: 'not',
    message0: 'not %1',
    args0: [condition('A')],
    ...boolean,
    style: 'operators',
    tooltip: 'True when the condition is false.',
  },
  {
    type: 'choose',
    message0: '%1 if %2 else %3',
    args0: [value('A'), condition('TEST'), value('B')],
    ...reporter,
    style: 'control',
    tooltip: 'One value or the other: a if x > 0 else b',
  },

  // Control.
  {
    type: 'forever',
    message0: 'forever',
    message1: '%1',
    args1: [body()],
    previousStatement: null,
    nextStatement: null,
    style: 'control',
    tooltip: 'Repeats until the script stops: while True:',
  },
  {
    type: 'while',
    message0: 'repeat while %1',
    args0: [condition('TEST')],
    message1: '%1',
    args1: [body()],
    ...stack,
    style: 'control',
    tooltip: 'Repeats as long as the condition is true: while x < 10:',
  },
  {
    type: 'for_count',
    message0: 'repeat %1 counting with %2',
    args0: [value('TO'), text('NAME', 'i')],
    message1: '%1',
    args1: [body()],
    ...stack,
    style: 'control',
    tooltip: 'Repeats, counting from 0: for i in range(10):',
  },
  {
    type: 'for_range',
    message0: 'count with %1 from %2 up to %3',
    args0: [text('NAME', 'i'), value('FROM'), value('TO')],
    message1: '%1',
    args1: [body()],
    ...stack,
    style: 'control',
    tooltip: 'Counts up to, but not including, the last number: for i in range(1, 10):',
  },
  {
    type: 'for_step',
    message0: 'count with %1 from %2 to %3 by %4',
    args0: [text('NAME', 'i'), value('FROM'), value('TO'), value('STEP')],
    message1: '%1',
    args1: [body()],
    ...stack,
    style: 'control',
    tooltip: 'Counts in steps: for i in range(0, 10, 2):',
  },
  {
    type: 'for_each',
    message0: 'for each %1 in %2',
    args0: [text('NAME', 'item'), value('LIST')],
    message1: '%1',
    args1: [body()],
    ...stack,
    style: 'control',
    tooltip: 'Goes through a list: for item in items:',
  },
  { type: 'break', message0: 'leave the loop', ...stack, style: 'control', tooltip: 'Stops the loop early: break' },
  {
    type: 'continue',
    message0: 'skip to the next round',
    ...stack,
    style: 'control',
    tooltip: 'Goes back to the top of the loop: continue',
  },
  { type: 'pass', message0: 'do nothing', ...stack, style: 'control', tooltip: 'A placeholder: pass' },

  // Variables and lists.
  {
    type: 'set',
    message0: 'set %1 to %2',
    args0: [choice('NAME', 'variable', 'score'), value('VALUE')],
    ...stack,
    style: 'variables',
    tooltip: 'Sets a variable: score = 0',
  },
  {
    type: 'change',
    message0: 'set %1 %2 = %3',
    args0: [choice('NAME', 'variable', 'score'), pick('OP', ARITHMETIC), value('VALUE')],
    ...stack,
    style: 'variables',
    tooltip: 'Changes a variable by an amount: score += 1',
  },
  {
    type: 'declare',
    message0: 'make %1 as %2 = %3',
    args0: [text('NAME', 'hp'), text('KIND', 'Local[int]'), value('VALUE')],
    ...stack,
    style: 'variables',
    tooltip: 'Makes a variable with a type: hp: Local[int] = 100. Local means each sprite or clone has its own.',
  },
  {
    type: 'set_item',
    message0: 'set item %1 of %2 to %3',
    args0: [value('INDEX'), value('LIST'), value('VALUE')],
    ...stack,
    style: 'variables',
    tooltip: 'Replaces an item of a list, counting from 0: items[0] = 5',
  },
  {
    type: 'change_item',
    message0: 'set item %1 of %2 %3 = %4',
    args0: [value('INDEX'), value('LIST'), pick('OP', ARITHMETIC), value('VALUE')],
    ...stack,
    style: 'variables',
    tooltip: 'Changes an item of a list: items[0] += 1',
  },
  {
    type: 'delete_item',
    message0: 'delete item %1 of %2',
    args0: [value('INDEX'), value('LIST')],
    ...stack,
    style: 'variables',
    tooltip: 'Removes an item of a list, counting from 0: del items[0]',
  },
  {
    type: 'global',
    message0: 'use global %1',
    args0: [text('NAMES', 'score')],
    ...stack,
    style: 'variables',
    tooltip: 'Lets this script change variables made outside it: global score',
  },

  // Functions and everything else.
  { type: 'return', message0: 'return', ...stack, style: 'python', tooltip: 'Leaves this custom block.' },
  {
    type: 'return_value',
    message0: 'return %1',
    args0: [value('VALUE')],
    ...stack,
    style: 'python',
    tooltip: 'Leaves this custom block and gives back a value: return x',
  },
  {
    type: 'import',
    message0: 'import %1',
    args0: [text('NAMES', 'math')],
    ...stack,
    style: 'python',
    tooltip: 'Makes a module available: import math',
  },
  {
    type: 'from_import',
    message0: 'from %1 import %2',
    args0: [text('MODULE', 'helpers'), text('NAMES', 'name')],
    ...stack,
    style: 'python',
    tooltip: 'Takes names from another script: from helpers import name',
  },
  {
    type: 'python',
    message0: '%1',
    args0: [{ type: 'field_multilinetext', name: 'CODE', text: '', spellcheck: false }],
    ...stack,
    style: 'code',
    tooltip: 'Python code with no block of its own. Click to edit it.',
  },
  {
    type: 'comment',
    message0: '# %1',
    args0: [{ type: 'field_multilinetext', name: 'TEXT', text: '' }],
    ...stack,
    style: 'note',
    tooltip: 'A note. It has no effect on the game.',
  },
];

// Turns "go to x: [0] y: [0]" into Blockly's "go to x: %1 y: %2". Brackets past the inputs
// show a choice the block has already made, like "costume [number]".
function message(label: string, inputs: number): string {
  let n = 0;
  return label
    .replace(/%/g, '%%')
    .replace(/\[([^\]]*)\]|<[^>]*>/g, (_, text: string | undefined) => (n < inputs ? `%${++n}` : (text ?? '')));
}

function apiArg(p: ApiParam, i: number): object {
  const name = `ARG${i}`;
  switch (p.type.kind) {
    case 'boolean':
      return condition(name);
    case 'field':
      return choice(name, p.type.choice, p.default);
    case 'property':
      return choice(name, 'property', p.default);
    default:
      return value(name);
  }
}

function apiBlock(e: ApiEntry): BlockDef {
  const shape = {
    stack,
    cap: { previousStatement: null, inputsInline: true } as const,
    hat: stack,
    reporter,
    boolean,
  }[e.shape];
  return {
    type: `api_${e.name}`,
    message0: message(e.label, e.params.length),
    args0: e.params.map(apiArg),
    ...shape,
    style: e.category,
    tooltip: `${e.doc}\n${e.example}`,
  };
}

const HAT_FIELDS: Record<HatEntry['params'][number]['kind'], (name: string) => object> = {
  key: (name) => choice(name, 'key', 'space'),
  backdrop: (name) => choice(name, 'backdrop', 'backdrop1'),
  message: (name) => choice(name, 'message', 'message1'),
  greaterThan: (name) => choice(name, 'greaterThan', 'timer'),
  value: (name) => ({ type: 'field_number_text', name, text: '10' }),
  animation: (name) => choice(name, 'animation', 'jump'),
};

function hatBlock(h: HatEntry): BlockDef & { hat: string } {
  return {
    type: `hat_${h.name}`,
    message0: `${message(h.label, h.params.length)}  %${h.params.length + 1}`,
    args0: [...h.params.map((p, i) => HAT_FIELDS[p.kind](`ARG${i}`)), text('NAME', 'start')],
    nextStatement: null,
    style: h.category ?? 'events',
    tooltip: `${h.doc}\n${h.example}`,
    hat: 'cap',
  };
}

const dropdown = (
  type: string,
  kind: string,
  initial: string,
  specials: readonly string[],
  style: string,
): BlockDef => ({
  type,
  message0: '%1',
  args0: [choice('VALUE', kind, initial, specials)],
  output: null,
  style,
  tooltip: '',
});

// "_mouse_" reads as "mouse" in Python.
const friendly = (s: string) => s.replace(/^_(.*)_$/, '$1');

function menuBlocks(): BlockDef[] {
  const styles = new Map<string, Category>();
  for (const e of API) for (const p of e.params) if (p.type.kind === 'menu') styles.set(p.type.menu.opcode, e.category);
  const menus = Object.values(MENU_SPECS).map((m) =>
    dropdown(
      menuType(m.opcode),
      m.values,
      friendly(m.default),
      'specials' in m ? m.specials.map(friendly) : [],
      styles.get(m.opcode) ?? 'sensing',
    ),
  );
  return [...menus, dropdown(menuType('broadcast'), 'message', 'message1', [], 'events')];
}

type Dynamic<State> = Blockly.Block & { state_: State; build_: () => void };

// The colour of a call: built-ins keep their category, the user's own functions are pink.
function callStyle(name: string): Category {
  const method = `list.${name.slice(name.lastIndexOf('.') + 1)}`;
  const doc = BUILTINS.find((d) => d.name === name || (name.includes('.') && d.name === method));
  return API_BY_NAME.get(name)?.category ?? doc?.category ?? 'python';
}

const callBlock = (statement: boolean) => ({
  init(this: Dynamic<CallState>) {
    this.state_ = { name: 'my_block', args: [] };
    if (statement) {
      this.setPreviousStatement(true);
      this.setNextStatement(true);
    } else this.setOutput(true);
    this.setInputsInline(true);
    this.build_();
  },
  build_(this: Dynamic<CallState>) {
    const { name, args } = this.state_;
    // Extension blocks say what their extension says they do, with a name for each input.
    const labelled = extensionLabel(name);
    this.setStyle(labelled ? 'extension' : callStyle(name));
    this.setTooltip(() => `${name}(${args.map((a, i) => (a ? `${a}=...` : `value ${i + 1}`)).join(', ')})`);
    const head = labelled?.label ?? name;
    if (this.getInput('HEAD')) this.setFieldValue(head, 'NAME');
    else this.appendDummyInput('HEAD').appendField(new Blockly.FieldLabel(head), 'NAME');
    args.forEach((keyword, i) => {
      const input = this.getInput(`ARG${i}`) ?? this.appendValueInput(`ARG${i}`);
      const tag = keyword ?? labelled?.inputs[i];
      if (tag && !input.fieldRow.length) input.appendField(tag);
    });
    for (let i = args.length; this.getInput(`ARG${i}`); i++) this.removeInput(`ARG${i}`);
  },
  saveExtraState(this: Dynamic<CallState>) {
    return this.state_;
  },
  loadExtraState(this: Dynamic<CallState>, state: CallState) {
    this.state_ = { name: state.name, args: [...state.args] };
    this.build_();
  },
});

// Changes a block's shape from its menu, as one event the editor can react to.
function reshape<S>(block: Dynamic<S>, change: (state: S) => S): void {
  const before = JSON.stringify(block.state_);
  block.state_ = change(block.state_);
  block.build_();
  const after = JSON.stringify(block.state_);
  Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(block, 'mutation', null, before, after));
}

type MenuItems = Blockly.ContextMenuRegistry.LegacyContextMenuOption[];

const menuItem = (label: string, enabled: boolean, callback: () => void): MenuItems[number] => ({
  text: label,
  enabled,
  callback,
});

const ifBlock = {
  init(this: Dynamic<IfState>) {
    this.state_ = { elifs: 0, hasElse: false };
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setInputsInline(true);
    this.setStyle('control');
    this.setTooltip('Runs blocks only when the condition is true. Right-click to add "else if" and "else".');
    this.build_();
  },
  build_(this: Dynamic<IfState>) {
    const { elifs, hasElse } = this.state_;
    const before = this.getInput('ELSE_LABEL') ? 'ELSE_LABEL' : null;
    for (let i = 0; i <= elifs; i++) {
      if (this.getInput(`IF${i}`)) continue;
      this.appendValueInput(`IF${i}`)
        .setCheck('Boolean')
        .appendField(i ? 'else if' : 'if');
      this.appendStatementInput(`DO${i}`);
      if (before) {
        this.moveInputBefore(`IF${i}`, before);
        this.moveInputBefore(`DO${i}`, before);
      }
    }
    for (let i = elifs + 1; this.getInput(`IF${i}`); i++) {
      this.removeInput(`IF${i}`);
      this.removeInput(`DO${i}`);
    }
    if (hasElse && !this.getInput('ELSE')) {
      this.appendDummyInput('ELSE_LABEL').appendField('else');
      this.appendStatementInput('ELSE');
    } else if (!hasElse && this.getInput('ELSE')) {
      this.removeInput('ELSE_LABEL');
      this.removeInput('ELSE');
    }
  },
  saveExtraState(this: Dynamic<IfState>) {
    return this.state_.elifs || this.state_.hasElse ? this.state_ : null;
  },
  loadExtraState(this: Dynamic<IfState>, state: IfState) {
    this.state_ = { ...state };
    this.build_();
  },
  customContextMenu(this: Dynamic<IfState>, items: MenuItems) {
    const { elifs, hasElse } = this.state_;
    items.unshift(
      menuItem('Add "else if"', true, () => reshape(this, (s) => ({ ...s, elifs: s.elifs + 1 }))),
      menuItem(hasElse ? 'Remove "else"' : 'Add "else"', true, () =>
        reshape(this, (s) => ({ ...s, hasElse: !s.hasElse })),
      ),
      menuItem('Remove the last "else if"', elifs > 0, () => reshape(this, (s) => ({ ...s, elifs: s.elifs - 1 }))),
    );
  },
};

interface ListState {
  items: number;
}

const listBlock = {
  init(this: Dynamic<ListState>) {
    this.state_ = { items: 0 };
    this.appendDummyInput('HEAD').appendField('list');
    this.setOutput(true);
    this.setInputsInline(true);
    this.setStyle('variables');
    this.setTooltip('A list of values: [1, 2, 3]. Right-click to add or remove items.');
  },
  build_(this: Dynamic<ListState>) {
    const { items } = this.state_;
    for (let i = 0; i < items; i++) if (!this.getInput(`ITEM${i}`)) this.appendValueInput(`ITEM${i}`);
    for (let i = items; this.getInput(`ITEM${i}`); i++) this.removeInput(`ITEM${i}`);
  },
  saveExtraState(this: Dynamic<ListState>) {
    return this.state_;
  },
  loadExtraState(this: Dynamic<ListState>, state: ListState) {
    this.state_ = { ...state };
    this.build_();
  },
  customContextMenu(this: Dynamic<ListState>, items: MenuItems) {
    items.unshift(
      menuItem('Add an item', true, () => {
        reshape(this, (s) => ({ items: s.items + 1 }));
        const shadow = { type: 'value', fields: { VALUE: '0' } };
        this.getInput(`ITEM${this.state_.items - 1}`)?.connection?.setShadowState(shadow);
      }),
      menuItem('Remove the last item', this.state_.items > 0, () => reshape(this, (s) => ({ items: s.items - 1 }))),
    );
  },
};

const defineBlock: BlockDef & { hat: string } = {
  type: 'define',
  message0: 'define %1 ( %2 )  run at once %3',
  args0: [text('NAME', 'my_block'), text('PARAMS', ''), { type: 'field_checkbox', name: 'WARP', checked: false }],
  nextStatement: null,
  style: 'python',
  tooltip:
    'Makes a block of your own: def my_block(x, y):\nInputs go in the brackets, separated by commas. "Run at once" skips redrawing the screen until it is done, like @no_refresh.',
  hat: 'cap',
};

let registered = false;

export function registerBlocks(): void {
  if (registered) return;
  registered = true;
  Blockly.setLocale(En as unknown as Record<string, string>);
  registerFields();
  registerFieldMultilineInput();
  Blockly.defineBlocksWithJsonArray([
    ...PYTHON_BLOCKS,
    ...API.map(apiBlock),
    ...menuBlocks(),
    ...[...HATS.map(hatBlock), defineBlock].map(({ hat: _hat, ...def }) => def),
  ]);
  for (const type of [...HATS.map((h) => `hat_${h.name}`), 'define']) {
    const def = Blockly.Blocks[type] as { init: (this: Blockly.Block) => void };
    const init = def.init;
    def.init = function (this: Blockly.Block) {
      init.call(this);
      this.hat = 'cap';
    };
  }
  Blockly.Blocks['if'] = ifBlock;
  Blockly.Blocks['list'] = listBlock;
  Blockly.Blocks['call'] = callBlock(true);
  Blockly.Blocks['call_value'] = callBlock(false);
}
