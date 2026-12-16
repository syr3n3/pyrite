import type { Span } from '../../diagnostics';
import {
  block,
  cond,
  lit,
  num,
  reporter,
  stack,
  text,
  type Block,
  type ListSym,
  type Value,
  type VariableSym,
} from '../../ir';
import type * as A from '../../syntax/ast';
import { didYouMean } from '../suggest';
import { lowerCallExpr } from './calls';
import type { FnContext } from './context';

export function fmtNum(v: number): string {
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toPrecision(12)));
}

export function origin(ctx: FnContext, span: Span) {
  return { origin: { file: ctx.unit.path, span } };
}

export function op(
  ctx: FnContext,
  span: Span,
  opcode: string,
  inputs: Block['inputs'] = {},
  fields: Block['fields'] = {},
): Block {
  return block(opcode, inputs, fields, origin(ctx, span));
}

export const varValue = (sym: VariableSym): Value => ({ k: 'var', sym });
export const listValue = (sym: ListSym): Value => ({ k: 'list', sym });

export function setVar(ctx: FnContext, span: Span, sym: VariableSym, value: Value): Block {
  return op(ctx, span, 'data_setvariableto', { VALUE: text(value) }, { VARIABLE: [sym.name, sym.id] });
}

export function changeVar(ctx: FnContext, span: Span, sym: VariableSym, value: Value): Block {
  return op(ctx, span, 'data_changevariableby', { VALUE: num(value) }, { VARIABLE: [sym.name, sym.id] });
}

export function binary(ctx: FnContext, span: Span, opcode: string, a: Value, b: Value): Value {
  return reporter(op(ctx, span, opcode, { NUM1: num(a), NUM2: num(b) }));
}

export function mathop(ctx: FnContext, span: Span, name: string, x: Value): Value {
  return reporter(op(ctx, span, 'operator_mathop', { NUM: num(x) }, { OPERATOR: [name, null] }));
}

export function join(ctx: FnContext, span: Span, a: Value, b: Value): Value {
  return reporter(op(ctx, span, 'operator_join', { STRING1: text(a), STRING2: text(b) }));
}

export function compare(ctx: FnContext, span: Span, opcode: string, a: Value, b: Value): Value {
  return reporter(op(ctx, span, opcode, { OPERAND1: text(a), OPERAND2: text(b) }), true);
}

export function not(ctx: FnContext, span: Span, x: Value | null): Value {
  // Two nots in a row cancel out, as in "repeat until" made from "while a != b".
  if (x?.k === 'block' && x.block.opcode === 'operator_not') {
    const inner = x.block.inputs['OPERAND'];
    if (inner?.k === 'bool' && inner.value) return inner.value;
  }
  return reporter(op(ctx, span, 'operator_not', { OPERAND: cond(x) }), true);
}

export function logical(
  ctx: FnContext,
  span: Span,
  opcode: 'operator_and' | 'operator_or',
  a: Value | null,
  b: Value | null,
): Value {
  return reporter(op(ctx, span, opcode, { OPERAND1: cond(a), OPERAND2: cond(b) }), true);
}

export function isLiteral(e: A.Expr): boolean {
  return e.kind === 'Num' || e.kind === 'Str' || e.kind === 'Bool' || e.kind === 'None';
}

// True if lowering `e` emits statements before the expression: calls to your own
// functions, conditional expressions and list pops all do.
export function hoists(ctx: FnContext, e: A.Expr): boolean {
  switch (e.kind) {
    case 'Call': {
      if (e.func.kind === 'Name') {
        const r = ctx.resolve(e.func.id);
        if (r.kind === 'function' || e.func.id === 'input') return true;
      }
      if (e.func.kind === 'Attribute') {
        if (e.func.attr === 'pop') return true;
        if (e.func.object.kind === 'Name') {
          const r = ctx.resolve(e.func.object.id);
          if (r.kind === 'module' && ctx.resolveMember(r.module, e.func.attr).kind === 'function') return true;
        }
      }
      return [...e.args, ...e.keywords.map((k) => k.value)].some((a) => hoists(ctx, a)) || hoists(ctx, e.func);
    }
    case 'IfExp':
      return true;
    case 'BinOp':
    case 'BoolOp':
      return hoists(ctx, e.left) || hoists(ctx, e.right);
    case 'UnaryOp':
      return hoists(ctx, e.operand);
    case 'Compare':
      return hoists(ctx, e.left) || e.comparators.some((c) => hoists(ctx, c));
    case 'Subscript':
      return hoists(ctx, e.object) || hoists(ctx, e.index);
    case 'Attribute':
      return hoists(ctx, e.object);
    case 'FStr':
      return e.parts.some((p) => !('kind' in p) && hoists(ctx, p.expr));
    case 'List':
      return e.elts.some((x) => hoists(ctx, x));
    default:
      return false;
  }
}

// Store a value in a fresh temporary so it is read now, not after later statements run.
export function spill(ctx: FnContext, span: Span, value: Value, pre: Block[]): Value {
  if (value.k === 'lit') return value;
  const t = ctx.temp();
  pre.push(setVar(ctx, span, t, value));
  return varValue(t);
}

// Lower expressions left to right. When a later one hoists statements (like a call to
// your own function), earlier results are spilled first so evaluation order matches Python.
export function lowerOperands(ctx: FnContext, exprs: A.Expr[], pre: Block[]): Value[] {
  const values: Value[] = [];
  for (let i = 0; i < exprs.length; i++) {
    const e = exprs[i] as A.Expr;
    let v = lowerExpr(ctx, e, pre);
    if (!isLiteral(e) && exprs.slice(i + 1).some((later) => hoists(ctx, later))) v = spill(ctx, e.span, v, pre);
    values.push(v);
  }
  return values;
}

export function lowerExpr(ctx: FnContext, e: A.Expr, pre: Block[]): Value {
  switch (e.kind) {
    case 'Num':
      return lit(fmtNum(e.value));
    case 'Str':
      return lit(e.value);
    case 'Bool':
      return lit(e.value ? 'true' : 'false');
    case 'None':
      return lit('');
    case 'FStr':
      return lowerFString(ctx, e, pre);
    case 'Name':
      return lowerName(ctx, e);
    case 'Attribute':
      return lowerAttribute(ctx, e);
    case 'Subscript':
      return lowerSubscript(ctx, e, pre);
    case 'BinOp':
      return lowerBinOp(ctx, e, pre);
    case 'UnaryOp':
      if (e.op === 'not') return lowerCondition(ctx, e, pre) ?? not(ctx, e.span, null);
      if (e.op === '+') return lowerExpr(ctx, e.operand, pre);
      return binary(ctx, e.span, 'operator_subtract', lit('0'), lowerExpr(ctx, e.operand, pre));
    case 'BoolOp':
    case 'Compare':
      return lowerCondition(ctx, e, pre) ?? not(ctx, e.span, null);
    case 'IfExp':
      return lowerIfExp(ctx, e, pre);
    case 'Call':
      return lowerCallExpr(ctx, e, pre);
    case 'List':
      ctx.error(
        e.span,
        'list-literal-value',
        'A list can only be created by assigning it to a name.',
        'For example: enemies = [1, 2, 3]',
      );
      return lit('');
  }
}

function lowerName(ctx: FnContext, e: A.Name): Value {
  const r = ctx.resolve(e.id);
  switch (r.kind) {
    case 'arg':
      return reporter(op(ctx, e.span, 'argument_reporter_string_number', {}, { VALUE: [r.name, null] }));
    case 'var':
      return varValue(r.sym);
    case 'list':
      return listValue(r.sym);
    case 'function':
      ctx.error(e.span, 'function-as-value', `${e.id} is a function. Add parentheses to call it: ${e.id}()`);
      return lit('');
    case 'sprite':
      ctx.error(
        e.span,
        'sprite-as-value',
        `${e.id} is a sprite, not a value.`,
        `Read one of its properties, like ${e.id}.x, or use the text "${e.id}".`,
      );
      return lit('');
    case 'module':
    case 'stage':
      ctx.error(e.span, 'module-as-value', `${e.id} can't be used as a value on its own.`);
      return lit('');
    case 'unknown': {
      if (['math', 'random'].includes(e.id)) {
        ctx.error(
          e.span,
          'module-as-value',
          `${e.id} is a module. Use one of its functions, like ${e.id === 'math' ? 'math.sqrt(x)' : 'random.randint(1, 6)'}.`,
        );
        return lit('');
      }
      const hint = didYouMean(e.id, ctx.target.visibleNames(ctx));
      ctx.error(
        e.span,
        'undefined-name',
        `"${e.id}" hasn't been given a value anywhere.`,
        hint ?? `Set it first, for example: ${e.id} = 0`,
      );
      return lit('');
    }
  }
}

export const SPRITE_PROPERTIES: Record<string, string> = {
  x: 'x position',
  y: 'y position',
  direction: 'direction',
  costume_number: 'costume #',
  costume_name: 'costume name',
  size: 'size',
  volume: 'volume',
};

export const STAGE_PROPERTIES: Record<string, string> = {
  backdrop_number: 'backdrop #',
  backdrop_name: 'backdrop name',
  volume: 'volume',
};

export function sensingOf(ctx: FnContext, span: Span, property: string, object: string): Value {
  const menu = { k: 'menu' as const, opcode: 'sensing_of_object_menu', field: 'OBJECT', value: object };
  return reporter(op(ctx, span, 'sensing_of', { OBJECT: menu }, { PROPERTY: [property, null] }));
}

function lowerAttribute(ctx: FnContext, e: A.Attribute): Value {
  const obj = e.object;
  if (obj.kind === 'Name') {
    if (obj.id === 'math' && ctx.resolve('math').kind === 'unknown') {
      if (e.attr === 'pi') return lit(String(Math.PI));
      if (e.attr === 'e') return lit(String(Math.E));
      if (e.attr === 'inf') return lit('Infinity');
    }
    const r = ctx.resolve(obj.id);
    if (r.kind === 'sprite') {
      const property = SPRITE_PROPERTIES[e.attr];
      if (property) return sensingOf(ctx, e.span, property, r.name);
      ctx.error(
        e.span,
        'unknown-sprite-property',
        `Sprites don't have a property called ${e.attr}.`,
        didYouMean(e.attr, [...Object.keys(SPRITE_PROPERTIES), 'var']) ??
          `Read a sprite variable with ${obj.id}.var("${e.attr}").`,
      );
      return lit('');
    }
    if (r.kind === 'stage') {
      const property = STAGE_PROPERTIES[e.attr];
      if (property) return sensingOf(ctx, e.span, property, '_stage_');
      ctx.error(e.span, 'unknown-stage-property', `The stage doesn't have a property called ${e.attr}.`);
      return lit('');
    }
    if (r.kind === 'module') {
      const member = ctx.resolveMember(r.module, e.attr);
      if (member.kind === 'var') return varValue(member.sym);
      if (member.kind === 'list') return listValue(member.sym);
      if (member.kind === 'function') {
        ctx.error(e.span, 'function-as-value', `${obj.id}.${e.attr} is a function. Add parentheses to call it.`);
        return lit('');
      }
      ctx.error(e.span, 'unknown-member', `The module ${r.module} has nothing called ${e.attr}.`);
      return lit('');
    }
  }
  if (obj.kind === 'Attribute' && obj.attr === 'costumes' && obj.object.kind === 'Name') {
    const r = ctx.resolve(obj.object.id);
    if (r.kind === 'sprite') return lit(ctx.target.project.costumeIndex(ctx, e.span, r.name, e.attr));
  }
  ctx.error(e.span, 'unsupported-attribute', `".${e.attr}" has no Scratch equivalent here.`);
  return lit('');
}

// Python counts list positions from 0; Scratch counts from 1. Every index passes through here.
export function scratchIndex(ctx: FnContext, idx: A.Expr, pre: Block[], list: ListSym | null): Value {
  if (idx.kind === 'Num') {
    if (idx.value === -1 && list) return lit('last');
    if (idx.value < 0) {
      if (!list) {
        ctx.error(
          idx.span,
          'negative-index',
          'Negative positions in text have no Scratch block.',
          'Use len(text) - 1 for the last letter.',
        );
        return lit('1');
      }
      const length = reporter(op(ctx, idx.span, 'data_lengthoflist', {}, { LIST: [list.name, list.id] }));
      return binary(ctx, idx.span, 'operator_add', length, lit(fmtNum(idx.value + 1)));
    }
    return lit(fmtNum(idx.value + 1));
  }
  // x[i - 1] is common when porting Scratch code; it becomes item (i) directly.
  if (idx.kind === 'BinOp' && idx.op === '-' && idx.right.kind === 'Num' && idx.right.value === 1) {
    return lowerExpr(ctx, idx.left, pre);
  }
  if (idx.kind === 'BinOp' && idx.op === '+' && idx.right.kind === 'Num') {
    return binary(ctx, idx.span, 'operator_add', lowerExpr(ctx, idx.left, pre), lit(fmtNum(idx.right.value + 1)));
  }
  return plusOne(ctx, idx.span, lowerExpr(ctx, idx, pre));
}

// Python's positions are one less than Scratch's, so code that looks something up and then
// uses it (items[items.index(x)]) would subtract one and add it straight back.
const isIndexCall = (e: A.Expr): boolean => e.kind === 'Call' && e.func.kind === 'Attribute' && e.func.attr === 'index';

function plusOne(ctx: FnContext, span: Span, value: Value): Value {
  if (value.k === 'block' && value.block.opcode === 'operator_subtract') {
    const { NUM1, NUM2 } = value.block.inputs;
    if (NUM1?.k === 'slot' && NUM2?.k === 'slot' && NUM2.value.k === 'lit' && NUM2.value.v === '1') return NUM1.value;
  }
  return binary(ctx, span, 'operator_add', value, lit('1'));
}

function lowerSubscript(ctx: FnContext, e: A.Subscript, pre: Block[]): Value {
  const container = ctx.resolveExpr(e.object);
  if (container.kind === 'list') {
    const sym = container.sym;
    const index = scratchIndex(ctx, e.index, pre, sym);
    return reporter(
      op(
        ctx,
        e.span,
        'data_itemoflist',
        { INDEX: { k: 'slot', slot: 'integer', value: index } },
        { LIST: [sym.name, sym.id] },
      ),
    );
  }
  const [str] = lowerOperands(ctx, [e.object], pre);
  const index = scratchIndex(ctx, e.index, pre, null);
  return reporter(
    op(ctx, e.span, 'operator_letter_of', {
      LETTER: { k: 'slot', slot: 'whole', value: index },
      STRING: text(str as Value),
    }),
  );
}

const ARITHMETIC: Record<string, string> = {
  '-': 'operator_subtract',
  '*': 'operator_multiply',
  '/': 'operator_divide',
  '%': 'operator_mod',
};

function lowerBinOp(ctx: FnContext, e: A.BinOp, pre: Block[]): Value {
  if (e.op === '**') return lowerPower(ctx, e, pre);
  const [l, r] = lowerOperands(ctx, [e.left, e.right], pre) as [Value, Value];
  if (e.op === '+' && isIndexCall(e.left) && e.right.kind === 'Num' && e.right.value === 1)
    return plusOne(ctx, e.span, l);
  if (e.op === '+') {
    const stringy = ctx.typeOf(e.left) === 'string' || ctx.typeOf(e.right) === 'string';
    return stringy ? join(ctx, e.span, l, r) : binary(ctx, e.span, 'operator_add', l, r);
  }
  if (e.op === '*' && (ctx.typeOf(e.left) === 'string' || ctx.typeOf(e.right) === 'string')) {
    ctx.error(
      e.span,
      'string-repeat',
      'Repeating text with * has no Scratch block.',
      'Build the text in a loop with join, or write it out.',
    );
    return lit('');
  }
  // Scratch's mod already floors like Python's %, so -7 % 3 is 2 in both.
  if (e.op === '//') return mathop(ctx, e.span, 'floor', binary(ctx, e.span, 'operator_divide', l, r));
  return binary(ctx, e.span, ARITHMETIC[e.op] as string, l, r);
}

const SIMPLE = new Set(['Num', 'Name']);

function lowerPower(ctx: FnContext, e: A.BinOp, pre: Block[]): Value {
  const { left, right } = e;
  if (left.kind === 'Num' && left.value === 10) return mathop(ctx, e.span, '10 ^', lowerExpr(ctx, right, pre));
  if (right.kind === 'Num') {
    if (right.value === 0.5) return mathop(ctx, e.span, 'sqrt', lowerExpr(ctx, left, pre));
    if (right.value === 0) return lit('1');
    const n = Math.abs(right.value);
    // Small whole powers multiply directly, which is exact and works for negative bases.
    if (Number.isInteger(n) && n <= 8) {
      let base = lowerExpr(ctx, left, pre);
      if (!SIMPLE.has(left.kind) && n > 1) base = spill(ctx, e.span, base, pre);
      let acc = base;
      for (let i = 1; i < n; i++) acc = binary(ctx, e.span, 'operator_multiply', acc, base);
      return right.value < 0 ? binary(ctx, e.span, 'operator_divide', lit('1'), acc) : acc;
    }
  }
  ctx.warning(
    e.span,
    'power-negative-base',
    'This power is worked out as e^(exponent × ln(base)), which only works when the base is above zero.',
    'Whole-number powers up to 8, like x ** 3, have no such limit.',
  );
  const [base, exponent] = lowerOperands(ctx, [left, right], pre) as [Value, Value];
  return mathop(
    ctx,
    e.span,
    'e ^',
    binary(ctx, e.span, 'operator_multiply', exponent, mathop(ctx, e.span, 'ln', base)),
  );
}

function lowerFString(ctx: FnContext, e: A.FStr, pre: Block[]): Value {
  const exprs = e.parts.map((p) => ('kind' in p ? p : p.expr));
  const values = lowerOperands(ctx, exprs, pre);
  let acc: Value | null = null;
  e.parts.forEach((part, i) => {
    let v = values[i] as Value;
    if (!('kind' in part) && part.format) v = applyFormat(ctx, e.span, v, part.format);
    acc = acc ? join(ctx, e.span, acc, v) : v;
  });
  return acc ?? lit('');
}

// Scratch can't pad or format numbers; fixed decimals is the one spec worth supporting.
function applyFormat(ctx: FnContext, span: Span, v: Value, format: string): Value {
  const fixed = /^\.(\d+)f$/.exec(format);
  if (fixed) {
    const scale = lit(String(10 ** Number(fixed[1])));
    const rounded = reporter(
      op(ctx, span, 'operator_round', { NUM: num(binary(ctx, span, 'operator_multiply', v, scale)) }),
    );
    return binary(ctx, span, 'operator_divide', rounded, scale);
  }
  if (format === 'd' || format === '.0f') return reporter(op(ctx, span, 'operator_round', { NUM: num(v) }));
  ctx.warning(
    span,
    'fstring-format',
    `The format ":${format}" can't be done in Scratch, so the value is shown as it is.`,
    'Formats like :.2f (two decimal places) are supported.',
  );
  return v;
}

function lowerIfExp(ctx: FnContext, e: A.IfExp, pre: Block[]): Value {
  const t = ctx.temp();
  const test = lowerCondition(ctx, e.test, pre);
  const thenPre: Block[] = [];
  const thenValue = lowerExpr(ctx, e.body, thenPre);
  const elsePre: Block[] = [];
  const elseValue = lowerExpr(ctx, e.orelse, elsePre);
  pre.push(
    op(ctx, e.span, 'control_if_else', {
      CONDITION: cond(test),
      SUBSTACK: stack([...thenPre, setVar(ctx, e.body.span, t, thenValue)]),
      SUBSTACK2: stack([...elsePre, setVar(ctx, e.orelse.span, t, elseValue)]),
    }),
  );
  return varValue(t);
}

const COMPARE_OPCODES: Record<string, [string, boolean]> = {
  '==': ['operator_equals', false],
  '!=': ['operator_equals', true],
  is: ['operator_equals', false],
  'is not': ['operator_equals', true],
  '<': ['operator_lt', false],
  '>': ['operator_gt', false],
  '<=': ['operator_gt', true],
  '>=': ['operator_lt', true],
};

// Lowers an expression used as a yes/no condition. Returns null for "always false",
// which Scratch represents as an empty boolean input.
export function lowerCondition(ctx: FnContext, e: A.Expr, pre: Block[]): Value | null {
  switch (e.kind) {
    case 'Bool':
      return e.value ? not(ctx, e.span, null) : null;
    case 'UnaryOp':
      if (e.op === 'not') {
        if (e.operand.kind === 'UnaryOp' && e.operand.op === 'not') return lowerCondition(ctx, e.operand.operand, pre);
        if (e.operand.kind === 'Compare' && e.operand.ops.length === 1) {
          return lowerCompare(ctx, { ...e.operand, ops: [negate(e.operand.ops[0] as A.CompareOperator)] }, pre);
        }
        return not(ctx, e.span, lowerCondition(ctx, e.operand, pre));
      }
      break;
    case 'BoolOp':
      return lowerBoolOp(ctx, e, pre);
    case 'Compare':
      return lowerCompare(ctx, e, pre);
  }
  const value = lowerExpr(ctx, e, pre);
  if (value.k === 'block' && value.bool) return value;
  return truthy(ctx, e, value);
}

// Python truthiness for a value that isn't already a boolean block.
function truthy(ctx: FnContext, e: A.Expr, value: Value): Value | null {
  if (value.k === 'lit') {
    const v = value.v.toLowerCase();
    return v === '' || v === '0' || v === 'false' ? null : not(ctx, e.span, null);
  }
  const type = ctx.typeOf(e);
  if (type === 'bool') return compare(ctx, e.span, 'operator_equals', value, lit('true'));
  if (type === 'number') return not(ctx, e.span, compare(ctx, e.span, 'operator_equals', value, lit('0')));
  if (type === 'string') return not(ctx, e.span, compare(ctx, e.span, 'operator_equals', value, lit('')));
  // Unknown: false for 0, empty text and "false", like Scratch's own boolean cast.
  const isZero = compare(ctx, e.span, 'operator_equals', value, lit('0'));
  const isEmpty = compare(ctx, e.span, 'operator_equals', value, lit(''));
  const isFalse = compare(ctx, e.span, 'operator_equals', value, lit('false'));
  return not(
    ctx,
    e.span,
    logical(ctx, e.span, 'operator_or', isZero, logical(ctx, e.span, 'operator_or', isEmpty, isFalse)),
  );
}

function negate(o: A.CompareOperator): A.CompareOperator {
  const flipped: Record<A.CompareOperator, A.CompareOperator> = {
    '==': '!=',
    '!=': '==',
    '<': '>=',
    '>': '<=',
    '<=': '>',
    '>=': '<',
    in: 'not in',
    'not in': 'in',
    is: 'is not',
    'is not': 'is',
  };
  return flipped[o];
}

function lowerBoolOp(ctx: FnContext, e: A.BoolOp, pre: Block[]): Value | null {
  const opcode = e.op === 'and' ? 'operator_and' : 'operator_or';
  if (!hoists(ctx, e.right)) {
    return logical(ctx, e.span, opcode, lowerCondition(ctx, e.left, pre), lowerCondition(ctx, e.right, pre));
  }
  // The right side runs statements of its own, so keep Python's short-circuit:
  // only evaluate it when the left side doesn't already decide the answer.
  const t = ctx.temp();
  const left = lowerCondition(ctx, e.left, pre);
  pre.push(setVar(ctx, e.span, t, left ?? lit('false')));
  const rightPre: Block[] = [];
  const right = lowerCondition(ctx, e.right, rightPre);
  const leftHolds = compare(ctx, e.span, 'operator_equals', varValue(t), lit('true'));
  pre.push(
    op(ctx, e.span, 'control_if', {
      CONDITION: cond(e.op === 'and' ? leftHolds : not(ctx, e.span, leftHolds)),
      SUBSTACK: stack([...rightPre, setVar(ctx, e.span, t, right ?? lit('false'))]),
    }),
  );
  return compare(ctx, e.span, 'operator_equals', varValue(t), lit('true'));
}

function lowerCompare(ctx: FnContext, e: A.Compare, pre: Block[]): Value | null {
  // a < b < c means a < b and b < c, with b worked out only once.
  const operands = lowerOperands(ctx, [e.left, ...e.comparators], pre);
  const exprs = [e.left, ...e.comparators];
  if (e.ops.length > 1) {
    for (let i = 1; i < operands.length - 1; i++) {
      if (!SIMPLE.has((exprs[i] as A.Expr).kind)) operands[i] = spill(ctx, e.span, operands[i] as Value, pre);
    }
  }
  let result: Value | null = null;
  e.ops.forEach((o, i) => {
    const part = comparePair(ctx, e.span, o, operands[i] as Value, operands[i + 1] as Value);
    result = result ? logical(ctx, e.span, 'operator_and', result, part) : part;
  });
  return result;
}

function comparePair(ctx: FnContext, span: Span, o: A.CompareOperator, a: Value, b: Value): Value {
  if (o === 'in' || o === 'not in') {
    const result =
      b.k === 'list'
        ? reporter(op(ctx, span, 'data_listcontainsitem', { ITEM: text(a) }, { LIST: [b.sym.name, b.sym.id] }), true)
        : reporter(op(ctx, span, 'operator_contains', { STRING1: text(b), STRING2: text(a) }), true);
    return o === 'in' ? result : not(ctx, span, result);
  }
  const [opcode, negated] = COMPARE_OPCODES[o] as [string, boolean];
  const result = compare(ctx, span, opcode, a, b);
  return negated ? not(ctx, span, result) : result;
}
