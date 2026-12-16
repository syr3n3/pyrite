import { resolveChoice, resolveKey } from '../api/menus';
import { BUILTIN_NAMES } from '../api/builtins';
import { API, API_BY_NAME } from '../api/table';
import { SLOT_CODES, type ApiEntry, type ApiParam, type MenuSpec } from '../api/types';
import { SPRITE_PROPERTIES, STAGE_PROPERTIES } from '../compile/lower/expr';
import { isKnownOpcode, RAW_BLOCK } from '../compile/lower/raw';
import type { SbInput } from '../emit';
import type * as A from '../syntax/ast';
import type { Declared, SbSourceBlock } from './project';
import * as t from './tree';

// Turns the blocks inside other blocks into Python expressions.

// What the expressions of one sprite need to know about the rest of the project.
export interface Scope {
  block(id: string): SbSourceBlock | null;
  // A variable or list by id, or by name when the id is gone.
  find(id: string | null | undefined, name: string, kind: Declared['kind']): Declared;
  // Another sprite's variable, as the "of" block names it.
  findIn(sprite: string | null, name: string): Declared | null;
  // The Python name of a sprite, or null if there is none with this name.
  sprite(name: string): string | null;
  // The Python name of an input of the function being written, or null outside one.
  param(name: string): string | null;
  custom(proccode: string): { name: string; argumentIds: string[]; booleans: boolean[] } | null;
  has(what: 'costume' | 'backdrop' | 'sound', name: string): boolean;
  // Variables that hold text somewhere in the project, by Python name.
  isText(variable: string): boolean;
  // Called for every block visited, so its comment can be kept.
  visit(id: string): void;
  unsupported(opcode: string): void;
}

const VARIABLE = 12;
const LIST = 13;
const BROADCAST = 11;
const COLOR = SLOT_CODES.color;
const TEXT = SLOT_CODES.text;
const SLOT_NAMES = new Map(Object.entries(SLOT_CODES).map(([name, code]) => [code, name]));

const MATH: Record<string, string> = {
  floor: 'floor',
  ceiling: 'ceil',
  sqrt: 'sqrt',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  asin: 'asin',
  acos: 'acos',
  atan: 'atan',
  ln: 'log',
  log: 'log10',
  'e ^': 'exp',
};

const TARGET_NAMES: Record<string, string> = {
  _random_: 'random position',
  _mouse_: 'mouse-pointer',
  _edge_: 'edge',
  _myself_: 'myself',
  _stage_: 'stage',
};

// Calls the compiler knows give text, so "+" next to them would join instead of adding.
const TEXT_CALLS = new Set(['join', 'letter_of', 'answer', 'username', 'costume_name', 'backdrop_name']);

const BOOLEAN_OPCODES = new Set(['operator_gt', 'operator_lt', 'operator_equals', 'operator_contains']);

const reversed = (names: Record<string, string>) => new Map(Object.entries(names).map(([k, v]) => [v, k]));
const SPRITE_PROPERTY_NAMES = reversed(SPRITE_PROPERTIES);
const STAGE_PROPERTY_NAMES = reversed(STAGE_PROPERTIES);

const ENTRIES = new Map<string, ApiEntry[]>();
for (const e of API) ENTRIES.set(e.opcode, [...(ENTRIES.get(e.opcode) ?? []), e]);

function entryFor(b: SbSourceBlock): ApiEntry | undefined {
  return ENTRIES.get(b.opcode)?.find((e) =>
    Object.entries(e.fixedFields ?? {}).every(([field, value]) => b.fields[field]?.[0] === value),
  );
}

const DATA_REPORTERS = /^data_(variable|listcontents|itemoflist|itemnumoflist|lengthoflist|listcontainsitem)$/;

export function isReporter(b: SbSourceBlock): boolean {
  const shape = entryFor(b)?.shape;
  if (shape) return shape === 'reporter' || shape === 'boolean';
  return /^(operator|argument)_/.test(b.opcode) || DATA_REPORTERS.test(b.opcode);
}

type Filled =
  { literal: string; code: number } | { block: SbSourceBlock; id: string } | { primitive: unknown[] } | null;

export class Expressions {
  constructor(private readonly scope: Scope) {}

  // ---- Reading inputs ----

  // What is in an input: a typed value, a block, or a variable. Null when it's empty.
  private filled(input: SbInput | undefined): Filled {
    for (const x of [input?.[1], input?.[2]]) {
      if (typeof x === 'string') {
        const block = this.scope.block(x);
        if (block) return { block, id: x };
      } else if (Array.isArray(x)) {
        const [code, value] = x as [number, unknown];
        if (code === VARIABLE || code === LIST) return { primitive: x };
        return { literal: String(value ?? ''), code };
      }
    }
    return null;
  }

  // The option chosen in a dropdown, or null when a block is dropped over it.
  private option(input: SbInput | undefined): { value: string; opcode: string; field: string } | null {
    const f = this.filled(input);
    if (!f || !('block' in f) || !f.block.shadow) return null;
    const [field] = Object.entries(f.block.fields);
    return field ? { value: field[1][0], opcode: f.block.opcode, field: field[0] } : null;
  }

  // ---- Values ----

  value(input: SbInput | undefined): A.Expr {
    const f = this.filled(input);
    if (!f) return t.str('');
    if ('literal' in f) return f.literal === '' && f.code < COLOR ? t.num(0) : t.literal(f.literal);
    if ('primitive' in f) {
      const [code, name, id] = f.primitive as [number, string, string];
      return t.name(this.scope.find(id, name, code === LIST ? 'list' : 'variable').name);
    }
    return this.reporter(f.block, f.id);
  }

  // A value about to be added. The compiler joins text with "+", as Python does, so anything
  // that might be text is marked as a number.
  private addend(input: SbInput | undefined): A.Expr {
    const e = this.value(input);
    if (e.kind === 'Str' && e.value.trim() === '') return t.num(0);
    return this.mayBeText(e) ? t.call('float', e) : e;
  }

  mayBeText(e: A.Expr): boolean {
    if (e.kind === 'Str') return true;
    if (e.kind === 'Name') return this.scope.isText(e.id);
    if (e.kind !== 'Call' || e.func.kind !== 'Name') return false;
    // A custom block's value could be anything.
    return TEXT_CALLS.has(e.func.id) || !(API_BY_NAME.has(e.func.id) || BUILTIN_NAMES.has(e.func.id));
  }

  // Text made from a list would otherwise mean the list itself in len() and "in".
  private textOf(input: SbInput | undefined): A.Expr {
    const f = this.filled(input);
    const e = this.value(input);
    return f && 'primitive' in f && f.primitive[0] === LIST ? t.call('join', t.str(''), e) : e;
  }

  // ---- Conditions ----

  condition(input: SbInput | undefined): A.Expr {
    const f = this.filled(input);
    if (!f) return t.bool(false);
    if (!('block' in f)) return t.compare('==', this.value(input), t.bool(true));
    const b = f.block;
    const e = this.reporter(b, f.id, true);
    const boolean =
      BOOLEAN_OPCODES.has(b.opcode) ||
      ['operator_and', 'operator_or', 'operator_not', 'data_listcontainsitem'].includes(b.opcode) ||
      entryFor(b)?.shape === 'boolean' ||
      (e.kind === 'Call' && e.func.kind === 'Name' && e.func.id === RAW_BLOCK);
    // Inputs and custom blocks hold the text "true" or "false", and Python calls both true.
    return boolean || e.kind === 'Bool' ? e : t.compare('==', e, t.bool(true));
  }

  private reporter(b: SbSourceBlock, id: string, boolean = false): A.Expr {
    this.scope.visit(id);
    const v = (name: string) => this.value(b.inputs[name]);
    const plus = (name: string) => this.addend(b.inputs[name]);
    const c = (name: string) => this.condition(b.inputs[name]);
    switch (b.opcode) {
      case 'operator_add':
        return t.binary('+', plus('NUM1'), plus('NUM2'));
      case 'operator_subtract':
        return t.binary('-', v('NUM1'), v('NUM2'));
      case 'operator_multiply':
        return t.binary('*', plus('NUM1'), plus('NUM2'));
      case 'operator_divide':
        return t.binary('/', v('NUM1'), v('NUM2'));
      case 'operator_mod':
        return t.binary('%', v('NUM1'), v('NUM2'));
      case 'operator_lt':
        return t.compare('<', v('OPERAND1'), v('OPERAND2'));
      case 'operator_gt':
        return t.compare('>', v('OPERAND1'), v('OPERAND2'));
      case 'operator_equals':
        return t.compare('==', v('OPERAND1'), v('OPERAND2'));
      case 'operator_and':
        return t.logic('and', c('OPERAND1'), c('OPERAND2'));
      case 'operator_or':
        return t.logic('or', c('OPERAND1'), c('OPERAND2'));
      case 'operator_not': {
        const inner = c('OPERAND');
        if (inner.kind === 'Compare' && inner.ops[0] === '==') return { ...inner, ops: ['!='] };
        return t.not(inner);
      }
      case 'operator_round':
        return t.call('round', v('NUM'));
      case 'operator_length':
        return t.call('len', this.textOf(b.inputs['STRING']));
      case 'operator_contains':
        return t.compare('in', v('STRING2'), this.textOf(b.inputs['STRING1']));
      case 'operator_mathop':
        return this.mathop(b);
      case 'data_variable':
        return t.name(this.field(b, 'VARIABLE', 'variable').name);
      case 'data_listcontents':
        return t.name(this.field(b, 'LIST', 'list').name);
      case 'data_itemoflist': {
        const list = t.name(this.field(b, 'LIST', 'list').name);
        const index = b.inputs['INDEX'];
        if (this.isRandom(index)) return t.call(t.attribute(t.name('random'), 'choice'), list);
        return t.subscript(list, this.position(index));
      }
      case 'data_itemnumoflist': {
        const list = t.name(this.field(b, 'LIST', 'list').name);
        return t.binary('+', t.call(t.attribute(list, 'index'), v('ITEM')), t.num(1));
      }
      case 'data_lengthoflist':
        return t.call('len', t.name(this.field(b, 'LIST', 'list').name));
      case 'data_listcontainsitem':
        return t.compare('in', v('ITEM'), t.name(this.field(b, 'LIST', 'list').name));
      case 'argument_reporter_string_number':
      case 'argument_reporter_boolean': {
        const param = this.scope.param(b.fields['VALUE']?.[0] ?? '');
        // Outside its own custom block an input reads as 0.
        return param === null ? t.num(0) : t.name(param);
      }
      case 'sensing_of':
        return this.propertyOf(b);
      case 'procedures_call':
        return this.customCall(b) ?? t.str('');
    }
    return this.api(b) ?? this.raw(b, boolean);
  }

  private mathop(b: SbSourceBlock): A.Expr {
    const x = this.value(b.inputs['NUM']);
    const operator = b.fields['OPERATOR']?.[0] ?? 'abs';
    if (operator === 'abs') return t.call('abs', x);
    if (operator === '10 ^') return t.binary('**', t.num(10), x);
    const fn = MATH[operator];
    return fn ? t.call(t.attribute(t.name('math'), fn), x) : this.raw(b, false);
  }

  private propertyOf(b: SbSourceBlock): A.Expr {
    const property = b.fields['PROPERTY']?.[0] ?? '';
    const target = this.option(b.inputs['OBJECT']);
    if (!target) return t.call('attribute_of', t.str(property), this.value(b.inputs['OBJECT']));
    if (target.value === '_stage_') {
      const known = STAGE_PROPERTY_NAMES.get(property);
      if (known) return t.attribute(t.name('Stage'), known);
      const variable = this.scope.findIn(null, property);
      return variable ? t.name(variable.name) : this.raw(b, false);
    }
    const sprite = this.scope.sprite(target.value);
    if (!sprite) return this.raw(b, false);
    const known = SPRITE_PROPERTY_NAMES.get(property);
    if (known) return t.attribute(t.name(sprite), known);
    const variable = this.scope.findIn(target.value, property);
    return variable ? t.call(t.attribute(t.name(sprite), 'var'), t.str(variable.name)) : this.raw(b, false);
  }

  field(b: SbSourceBlock, key: string, kind: Declared['kind']): Declared {
    const [name, id] = b.fields[key] ?? [''];
    return this.scope.find(id, name, kind);
  }

  // ---- List positions: Scratch counts from 1 and Python from 0 ----

  private word(input: SbInput | undefined): string | null {
    const f = this.filled(input);
    return f && 'literal' in f ? f.literal : null;
  }

  isRandom = (input: SbInput | undefined): boolean => ['random', 'any'].includes(this.word(input) ?? '');
  isLast = (input: SbInput | undefined): boolean => this.word(input) === 'last';
  isAll = (input: SbInput | undefined): boolean => this.word(input) === 'all';

  position(input: SbInput | undefined): A.Expr {
    if (this.isLast(input)) return t.num(-1);
    const e = this.value(input);
    if (e.kind === 'Num' && Number.isInteger(e.value) && e.value >= 1) return t.num(e.value - 1);
    if (e.kind === 'BinOp' && e.op === '+' && e.right.kind === 'Num') {
      const k = e.right.value;
      if (Number.isInteger(k) && k >= 1) return k === 1 ? e.left : t.binary('+', e.left, t.num(k - 1));
    }
    return t.binary('-', e, t.num(1));
  }

  // ---- Calls ----

  customCall(b: SbSourceBlock): A.Call | null {
    const custom = this.scope.custom(String(b.mutation?.['proccode'] ?? ''));
    if (!custom) return null;
    const args = custom.argumentIds.map((id, i) =>
      custom.booleans[i] ? this.condition(b.inputs[id]) : this.value(b.inputs[id]),
    );
    return t.call(custom.name, ...args);
  }

  // A block the API has a function for, or null when this one uses something Python can't.
  api(b: SbSourceBlock): A.Call | null {
    const entry = entryFor(b);
    if (!entry) return null;
    const args: A.Expr[] = [];
    for (const param of entry.params) {
      const arg = this.argument(b, param);
      if (!arg) return null;
      args.push(arg);
    }
    return t.call(entry.name, ...args);
  }

  private argument(b: SbSourceBlock, param: ApiParam): A.Expr | null {
    const input = b.inputs[param.input];
    const { type } = param;
    switch (type.kind) {
      case 'value': {
        const word = this.word(input);
        if (type.slot === 'color' && word !== null) return /^#[0-9a-f]{6}$/i.test(word) ? t.str(word) : null;
        return this.value(input);
      }
      case 'boolean':
        return this.condition(input);
      case 'field': {
        const chosen = b.fields[param.input]?.[0] ?? '';
        return resolveChoice(type.choice, chosen) ? t.str(chosen.toLowerCase()) : null;
      }
      case 'property':
        return null;
      case 'broadcast': {
        const f = this.filled(input);
        return f && 'literal' in f && f.code === BROADCAST ? t.str(f.literal) : this.value(input);
      }
      case 'menu': {
        const option = this.option(input);
        if (!option) return input ? this.value(input) : null;
        return this.menuOption(type.menu, option.value);
      }
    }
  }

  private menuOption(menu: MenuSpec, value: string): A.Expr | null {
    switch (menu.values) {
      case 'target':
      case 'sprite': {
        const special = TARGET_NAMES[value];
        if (special) return menu.specials?.includes(value) ? t.str(special) : null;
        const sprite = this.scope.sprite(value);
        return sprite ? t.str(sprite) : null;
      }
      case 'key':
        return resolveKey(value) === value ? t.str(value) : null;
      case 'costume':
      case 'sound':
        return this.scope.has(menu.values, value) ? t.str(value) : null;
      case 'backdrop':
        return this.scope.has('backdrop', value) || /^(next|previous|random) backdrop$/.test(value)
          ? t.str(value)
          : null;
      case 'penParam':
        return resolveChoice('penParam', value) ? t.str(value) : null;
    }
  }

  // Writes the block out as it is, for scratch_block().
  raw(b: SbSourceBlock, boolean: boolean, as = RAW_BLOCK): A.Expr {
    if (!isKnownOpcode(b.opcode)) {
      this.scope.unsupported(b.opcode);
      return boolean ? t.bool(false) : t.str('');
    }
    const words = [boolean ? `${b.opcode}?` : b.opcode];
    const args: A.Expr[] = [];
    for (const [name, field] of Object.entries(b.fields)) {
      words.push(`${name}=field`);
      args.push(t.str(field[0]));
    }
    for (const [name, input] of Object.entries(b.inputs)) {
      const option = this.option(input) ?? this.option([1, input[2]]);
      const shadow = Array.isArray(input[2]) ? input[2] : input[1];
      if (option) {
        words.push(`${name}=${option.opcode}:${option.field}`);
        args.push(this.option(input) ? t.str(this.renamed(option.value)) : this.value(input));
      } else if (Array.isArray(shadow)) {
        words.push(`${name}=${SLOT_NAMES.get(shadow[0] as number) ?? SLOT_NAMES.get(TEXT)}`);
        args.push(this.value(input));
      } else {
        words.push(`${name}=boolean`);
        args.push(this.condition(input));
      }
    }
    return t.call(as, t.str(words.join(' ')), ...args);
  }

  private renamed(option: string): string {
    return this.scope.sprite(option) ?? option;
  }
}
