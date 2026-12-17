import { NAMED_COLORS, resolveChoice, resolveKey, resolveTarget, CHOICES } from '../../api/menus';
import { API_BY_NAME, HAT_BY_NAME } from '../../api/table';
import type { ApiEntry, ApiParam, MenuSpec } from '../../api/types';
import type { Span } from '../../diagnostics';
import {
  cond,
  lit,
  num,
  reporter,
  slot,
  stack,
  text,
  type Block,
  type Input,
  type ListSym,
  type Value,
  type VariableSym,
} from '../../ir';
import type * as A from '../../syntax/ast';
import type { FunctionInfo } from '../program';
import { closest, didYouMean } from '../suggest';
import { ANIMATION_FUNCTIONS } from '../animation';
import type { FnContext } from './context';
import {
  binary,
  compare,
  fmtNum,
  isLiteral,
  join,
  lowerCondition,
  lowerExpr,
  lowerOperands,
  mathop,
  op,
  scratchIndex,
  sensingOf,
  setVar,
  spill,
  varValue,
} from './expr';
import { lowerRaw, RAW_BLOCK } from './raw';
import { commandSprite, setSpriteVariable } from './sprites';

const MATH_OPS: Record<string, string> = {
  floor: 'floor',
  ceil: 'ceiling',
  sqrt: 'sqrt',
  fabs: 'abs',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  asin: 'asin',
  acos: 'acos',
  atan: 'atan',
  log: 'ln',
  log10: 'log',
  exp: 'e ^',
};
const TRIG = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2']);

// Everything callMath and callRandom accept, for suggestions and for the docs coverage test.
export const MATH_FUNCTIONS: readonly string[] = [
  ...Object.keys(MATH_OPS),
  'atan2',
  'pow',
  'hypot',
  'radians',
  'degrees',
];
export const MATH_CONSTANTS: readonly string[] = ['pi', 'e', 'inf'];
export const RANDOM_FUNCTIONS: readonly string[] = ['randint', 'randrange', 'random', 'uniform', 'choice'];
export const LIST_METHODS: readonly string[] = ['append', 'extend', 'insert', 'pop', 'remove', 'clear', 'index'];

function argCount(ctx: FnContext, call: A.Call, min: number, max: number, signature: string): boolean {
  const keyword = call.keywords[0];
  if (keyword) {
    ctx.error(keyword.span, 'unexpected-keyword', `${signature} doesn't take name=value arguments.`);
    return false;
  }
  const n = call.args.length;
  if (n < min || n > max) {
    const wanted = min === max ? `${min}` : `${min} to ${max}`;
    ctx.error(
      call.span,
      'wrong-arg-count',
      `${signature} takes ${wanted} value${max === 1 ? '' : 's'}, but ${n} ${n === 1 ? 'was' : 'were'} given.`,
    );
    return false;
  }
  return true;
}

function calleeName(call: A.Call): string {
  const f = call.func;
  if (f.kind === 'Name') return f.id;
  if (f.kind === 'Attribute' && f.object.kind === 'Name') return `${f.object.id}.${f.attr}`;
  return 'this';
}

// Lowers a call used as a value.
export function lowerCallExpr(ctx: FnContext, call: A.Call, pre: Block[]): Value {
  const result = lowerCall(ctx, call, pre, 'value');
  if (result.kind === 'value') return result.value;
  if (result.kind === 'stack') {
    ctx.error(
      call.span,
      'stack-as-value',
      `${calleeName(call)}() does something but doesn't give back a value, so it can't be used inside an expression.`,
      'Put it on a line of its own.',
    );
  }
  return lit('');
}

// Lowers a call written as a statement on its own line.
export function lowerCallStmt(ctx: FnContext, call: A.Call, pre: Block[]): Block[] {
  const result = lowerCall(ctx, call, pre, 'statement');
  if (result.kind === 'stack') return result.blocks;
  if (result.kind === 'value') {
    if (result.discardable) return [];
    ctx.error(
      call.span,
      'value-as-statement',
      `${calleeName(call)}() gives back a value but doesn't do anything with it.`,
      `Use it in something, like say(${calleeName(call)}()) or x = ${calleeName(call)}().`,
    );
  }
  return [];
}

export type CallResult =
  { kind: 'value'; value: Value; discardable?: boolean } | { kind: 'stack'; blocks: Block[] } | { kind: 'error' };

const ERROR: CallResult = { kind: 'error' };
const value = (v: Value, discardable = false): CallResult => ({ kind: 'value', value: v, discardable });
const blocks = (...b: Block[]): CallResult => ({ kind: 'stack', blocks: b });

function lowerCall(ctx: FnContext, call: A.Call, pre: Block[], mode: 'value' | 'statement'): CallResult {
  const f = call.func;
  if (f.kind === 'Name') {
    const r = ctx.resolve(f.id);
    if (r.kind === 'function') return callFunction(ctx, r.info, call, pre, mode);
    if (r.kind === 'var' || r.kind === 'list' || r.kind === 'arg') {
      ctx.error(
        f.span,
        'not-callable',
        `${f.id} is a ${r.kind === 'list' ? 'list' : 'variable'}, so it can't be called with ().`,
      );
      return ERROR;
    }
    return callBuiltin(ctx, f.id, call, pre, mode);
  }
  if (f.kind === 'Attribute' && f.object.kind === 'Attribute') {
    const r = ctx.resolveExpr(f.object);
    if (r.kind === 'list') return callListMethod(ctx, r.sym, f.attr, call, pre, mode);
  }
  if (f.kind === 'Attribute' && f.object.kind === 'Name') {
    const objName = f.object.id;
    const r = ctx.resolve(objName);
    if (r.kind === 'list') return callListMethod(ctx, r.sym, f.attr, call, pre, mode);
    if (r.kind === 'module') {
      const member = ctx.resolveMember(r.module, f.attr);
      if (member.kind === 'function') return callFunction(ctx, member.info, call, pre, mode);
      ctx.error(
        f.span,
        'unknown-member',
        `The module ${r.module} has no function called ${f.attr}.`,
        didYouMean(f.attr, ctx.target.project.moduleMembers(r.module)),
      );
      return ERROR;
    }
    if (r.kind === 'sprite') return callSpriteMethod(ctx, r.name, f.attr, call, pre);
    if (r.kind === 'stage') {
      const sent = commandSprite(ctx, 'Stage', f.attr, call, pre);
      return sent ? blocks(...sent) : ERROR;
    }
    if (r.kind === 'unknown') {
      if (objName === 'math') return callMath(ctx, f.attr, call, pre);
      if (objName === 'random') return callRandom(ctx, f.attr, call, pre);
      if (objName === 'time' && f.attr === 'sleep') {
        if (!argCount(ctx, call, 1, 1, 'time.sleep(seconds)')) return ERROR;
        return blocks(
          op(ctx, call.span, 'control_wait', {
            DURATION: slot('positive', lowerExpr(ctx, call.args[0] as A.Expr, pre)),
          }),
        );
      }
    }
    if (r.kind === 'var' || r.kind === 'arg') {
      ctx.error(
        f.span,
        'unsupported-method',
        `.${f.attr}() has no Scratch equivalent.`,
        ctx.typeOf(f.object) === 'string'
          ? 'Text in Scratch has no methods; use join(), letter_of() or len() instead.'
          : undefined,
      );
      return ERROR;
    }
  }
  ctx.error(call.span, 'unsupported-call', 'This kind of call has no Scratch equivalent.');
  return ERROR;
}

export function callFunction(
  ctx: FnContext,
  info: FunctionInfo,
  call: A.Call,
  pre: Block[],
  mode: 'value' | 'statement',
): CallResult {
  if (info.isEvent) {
    ctx.error(
      call.span,
      'call-event',
      `${info.def.name}() is an event script, which runs by itself when its event happens.`,
      'Move the shared code into a function without a @when_... line and call that.',
    );
    return ERROR;
  }
  const signature = `${info.def.name}(${info.params.join(', ')})`;
  if (!argCount(ctx, call, info.params.length, info.params.length, signature)) return ERROR;
  if (mode === 'value' && !info.returnsValue) {
    ctx.error(
      call.span,
      'no-return-value',
      `${info.def.name}() doesn't return a value, so it can't be used inside an expression.`,
      `Add "return something" to ${info.def.name}(), or call it on its own line.`,
    );
    return ERROR;
  }
  const proc = ctx.target.proc(info);
  const args = lowerOperands(ctx, call.args, pre);
  const inputs: Record<string, Input> = {};
  proc.argIds.forEach((id, i) => {
    const arg = args[i] as Value;
    if (arg.k === 'list') {
      ctx.warning(
        (call.args[i] as A.Expr).span,
        'list-as-text',
        `Scratch can't hand a list to a function. ${info.def.name}() gets the items of "${arg.sym.name}" as one text.`,
        `Use ${arg.sym.name} itself inside ${info.def.name}(). Every function can read it.`,
      );
    }
    inputs[id] = text(arg);
  });
  const callBlock = op(ctx, call.span, 'procedures_call', inputs, {});
  callBlock.mutation = { proccode: proc.proccode, argumentids: JSON.stringify(proc.argIds), warp: String(proc.warp) };
  if (mode === 'statement') return blocks(callBlock);
  pre.push(callBlock);
  return value(varValue(ctx.returnVar(info)));
}

// wait_until() checks its condition every frame, but a custom block called in the
// condition has to run first, as a block of its own. So that wait becomes a loop which
// runs it again each time round. Returns null when the condition needs no such blocks.
function waitUntilCall(ctx: FnContext, call: A.Call, pre: Block[]): CallResult | null {
  const condPre: Block[] = [];
  const condition = lowerCondition(ctx, call.args[0] as A.Expr, condPre);
  if (!condPre.length) return null;
  pre.push(...condPre);
  return blocks(op(ctx, call.span, 'control_repeat_until', { CONDITION: cond(condition), SUBSTACK: stack(condPre) }));
}

// The animation functions call into the script Pyrite makes from the sprite's animations.
function callAnimation(
  ctx: FnContext,
  name: string,
  call: A.Call,
  pre: Block[],
  mode: 'value' | 'statement',
): CallResult {
  const project = ctx.target.project;
  const own = project.program.functions.get(`sprite:${ctx.target.name}`)?.get(`_${name}`);
  if (ctx.target.isStage || !own) {
    ctx.error(
      call.span,
      'no-animations',
      ctx.target.isStage
        ? `${name}() only works in sprites, and the stage has no animations.`
        : `${ctx.target.name} has no animations yet.`,
      ctx.target.isStage ? undefined : 'Add one in the Animations panel of the sprite.',
    );
    return ERROR;
  }
  const first = call.args[0];
  if (name === 'play_animation' && first?.kind === 'Str')
    project.checkAnimation(ctx, first.span, ctx.target.name, first.value);
  return callFunction(ctx, own, call, pre, mode);
}

function callBuiltin(
  ctx: FnContext,
  name: string,
  call: A.Call,
  pre: Block[],
  mode: 'value' | 'statement',
): CallResult {
  const a0 = call.args[0];
  switch (name) {
    case 'print':
      return callPrint(ctx, call, pre);
    case 'len': {
      if (!argCount(ctx, call, 1, 1, 'len(value)')) return ERROR;
      const target = lowerExpr(ctx, a0 as A.Expr, pre);
      if (target.k === 'list')
        return value(reporter(op(ctx, call.span, 'data_lengthoflist', {}, { LIST: [target.sym.name, target.sym.id] })));
      return value(reporter(op(ctx, call.span, 'operator_length', { STRING: text(target) })));
    }
    case 'abs':
      if (!argCount(ctx, call, 1, 1, 'abs(x)')) return ERROR;
      return value(mathop(ctx, call.span, 'abs', lowerExpr(ctx, a0 as A.Expr, pre)));
    case 'round': {
      if (!argCount(ctx, call, 1, 2, 'round(x) or round(x, digits)')) return ERROR;
      const [x, digits] = lowerOperands(ctx, call.args, pre);
      const roundOf = (v: Value) => reporter(op(ctx, call.span, 'operator_round', { NUM: num(v) }));
      if (!digits) return value(roundOf(x as Value));
      const d = call.args[1] as A.Expr;
      const scale = d.kind === 'Num' ? lit(String(10 ** d.value)) : mathop(ctx, call.span, '10 ^', digits);
      return value(
        binary(
          ctx,
          call.span,
          'operator_divide',
          roundOf(binary(ctx, call.span, 'operator_multiply', x as Value, scale)),
          scale,
        ),
      );
    }
    case 'int': {
      if (!argCount(ctx, call, 1, 1, 'int(x)')) return ERROR;
      const arg = a0 as A.Expr;
      let x = lowerExpr(ctx, arg, pre);
      if (arg.kind === 'Num') return value(lit(String(Math.trunc(arg.value))));
      // Python's int() rounds towards zero; Scratch's floor rounds down. They differ below zero.
      if (arg.kind !== 'Name') x = spill(ctx, call.span, x, pre);
      const floorAbs = mathop(ctx, call.span, 'floor', mathop(ctx, call.span, 'abs', x));
      const negative = compare(ctx, call.span, 'operator_lt', x, lit('0'));
      const sign = binary(
        ctx,
        call.span,
        'operator_subtract',
        lit('1'),
        binary(ctx, call.span, 'operator_multiply', lit('2'), negative),
      );
      return value(binary(ctx, call.span, 'operator_multiply', floorAbs, sign));
    }
    case 'float':
    case 'str':
      if (!argCount(ctx, call, 1, 1, `${name}(x)`)) return ERROR;
      return value(lowerExpr(ctx, a0 as A.Expr, pre));
    case 'bool':
      if (!argCount(ctx, call, 1, 1, 'bool(x)')) return ERROR;
      return value(lowerCondition(ctx, a0 as A.Expr, pre) ?? lit('false'));
    case 'min':
    case 'max':
      return callMinMax(ctx, name, call, pre);
    case 'input': {
      if (!argCount(ctx, call, 0, 1, 'input(prompt)')) return ERROR;
      const question = a0 ? lowerExpr(ctx, a0, pre) : lit('');
      pre.push(op(ctx, call.span, 'sensing_askandwait', { QUESTION: text(question) }));
      return value(reporter(op(ctx, call.span, 'sensing_answer')));
    }
    case 'range':
      ctx.error(call.span, 'range-outside-for', 'range() only works in a for loop, like: for i in range(10):');
      return ERROR;
    case 'costume': {
      if (!argCount(ctx, call, 1, 1, 'costume("name")')) return ERROR;
      if (a0?.kind !== 'Str') {
        ctx.error(call.span, 'costume-literal', 'costume() needs the costume name written in quotes.');
        return ERROR;
      }
      return value(lit(ctx.target.project.costumeIndex(ctx, a0.span, ctx.target.name, a0.value)));
    }
    case RAW_BLOCK: {
      const raw = lowerRaw(ctx, call, pre);
      if (!raw) return ERROR;
      return mode === 'value' ? value(reporter(raw.block, raw.boolean)) : blocks(raw.block);
    }
    case 'load_list':
      ctx.error(
        call.span,
        'load-list-placement',
        'load_list() only works at the top of a file, like: LEVEL = load_list("assets/level.json")',
      );
      return ERROR;
    case 'list':
      ctx.error(call.span, 'list-call', 'list() only works when creating a list, like: items = list()');
      return ERROR;
    case 'show_variable':
    case 'hide_variable':
    case 'show_list':
    case 'hide_list':
      return callMonitor(ctx, name, call);
  }
  if ((ANIMATION_FUNCTIONS as readonly string[]).includes(name)) return callAnimation(ctx, name, call, pre, mode);
  if (name === 'wait_until' && call.args.length === 1 && !call.keywords.length) {
    const waited = waitUntilCall(ctx, call, pre);
    if (waited) return waited;
  }

  const entry = API_BY_NAME.get(name);
  if (entry) return callApi(ctx, entry, call, pre);
  if (HAT_BY_NAME.has(name)) {
    ctx.error(call.span, 'hat-as-call', `${name} is an event. Put it above a def with @, like @${name}.`);
    return ERROR;
  }
  const hint = didYouMean(name, [...API_BY_NAME.keys(), ...ctx.target.callableNames(ctx)]);
  ctx.error(
    call.func.span,
    'unknown-function',
    `There is no function or block called ${name}().`,
    hint ?? 'Define it with def, or check the API reference for the block you want.',
  );
  return ERROR;
}

function callPrint(ctx: FnContext, call: A.Call, pre: Block[]): CallResult {
  const mode = ctx.target.project.options.print;
  if (mode === 'none') return blocks();
  const values = lowerOperands(ctx, call.args, pre);
  let message: Value = lit('');
  values.forEach((v, i) => {
    message = i === 0 ? v : join(ctx, call.span, join(ctx, call.span, message, lit(' ')), v);
  });
  if (mode === 'say') {
    if (ctx.target.isStage) return blocks();
    return blocks(op(ctx, call.span, 'looks_say', { MESSAGE: text(message) }));
  }
  const log = ctx.target.project.logList();
  return blocks(op(ctx, call.span, 'data_addtolist', { ITEM: text(message) }, { LIST: [log.name, log.id] }));
}

function callMinMax(ctx: FnContext, name: 'min' | 'max', call: A.Call, pre: Block[]): CallResult {
  if (call.args.length === 1) {
    ctx.error(
      call.span,
      'min-max-list',
      `${name}() of a list has no single Scratch block.`,
      `Loop over the list and keep the ${name === 'min' ? 'smallest' : 'largest'} value in a variable.`,
    );
    return ERROR;
  }
  if (!argCount(ctx, call, 2, 16, `${name}(a, b, ...)`)) return ERROR;
  const values = lowerOperands(ctx, call.args, pre);
  const best = ctx.temp();
  pre.push(setVar(ctx, call.span, best, values[0] as Value));
  for (const v of values.slice(1)) {
    const better = compare(ctx, call.span, name === 'min' ? 'operator_lt' : 'operator_gt', v, varValue(best));
    pre.push(
      op(ctx, call.span, 'control_if', {
        CONDITION: cond(better),
        SUBSTACK: { k: 'stack', body: [setVar(ctx, call.span, best, v)] },
      }),
    );
  }
  return value(varValue(best));
}

function callMonitor(ctx: FnContext, name: string, call: A.Call): CallResult {
  if (!argCount(ctx, call, 1, 1, `${name}("name")`)) return ERROR;
  const a0 = call.args[0] as A.Expr;
  const varName = a0.kind === 'Str' ? a0.value : a0.kind === 'Name' ? a0.id : null;
  if (!varName) {
    ctx.error(a0.span, 'monitor-name', `${name}() needs a variable name.`);
    return ERROR;
  }
  const r = ctx.resolve(varName);
  const isList = name.endsWith('list');
  if (isList ? r.kind !== 'list' : r.kind !== 'var') {
    ctx.error(a0.span, 'monitor-unknown', `There is no ${isList ? 'list' : 'variable'} called "${varName}".`);
    return ERROR;
  }
  const { sym } = r as { sym: VariableSym | ListSym };
  ctx.target.project.storage.displayed.add(sym);
  const opcode = {
    show_variable: 'data_showvariable',
    hide_variable: 'data_hidevariable',
    show_list: 'data_showlist',
    hide_list: 'data_hidelist',
  }[name] as string;
  return blocks(op(ctx, call.span, opcode, {}, { [isList ? 'LIST' : 'VARIABLE']: [sym.name, sym.id] }));
}

function trigNote(ctx: FnContext, span: Span, fn: string): void {
  if (!ctx.target.project.noteTrigOnce(ctx.unit.path)) return;
  ctx.bag.info(
    span,
    'trig-degrees',
    `math.${fn} uses degrees in Pyrite, the same as Scratch, not radians.`,
    'If you are porting code that uses radians, convert with math.degrees() and math.radians().',
  );
}

function callMath(ctx: FnContext, fn: string, call: A.Call, pre: Block[]): CallResult {
  const mathOp = MATH_OPS[fn];
  if (TRIG.has(fn)) trigNote(ctx, call.span, fn);
  if (mathOp) {
    if (!argCount(ctx, call, 1, 1, `math.${fn}(x)`)) return ERROR;
    return value(mathop(ctx, call.span, mathOp, lowerExpr(ctx, call.args[0] as A.Expr, pre)));
  }
  switch (fn) {
    case 'atan2':
      return callAtan2(ctx, call, pre);
    case 'pow': {
      if (!argCount(ctx, call, 2, 2, 'math.pow(x, y)')) return ERROR;
      const powExpr: A.BinOp = {
        kind: 'BinOp',
        op: '**',
        left: call.args[0] as A.Expr,
        right: call.args[1] as A.Expr,
        span: call.span,
      };
      return value(lowerExpr(ctx, powExpr, pre));
    }
    case 'hypot': {
      if (!argCount(ctx, call, 2, 2, 'math.hypot(x, y)')) return ERROR;
      const [x, y] = squaredOperands(ctx, call, pre);
      return value(mathop(ctx, call.span, 'sqrt', binary(ctx, call.span, 'operator_add', x, y)));
    }
    case 'radians':
    case 'degrees': {
      if (!argCount(ctx, call, 1, 1, `math.${fn}(x)`)) return ERROR;
      const factor = fn === 'radians' ? Math.PI / 180 : 180 / Math.PI;
      return value(
        binary(ctx, call.span, 'operator_multiply', lowerExpr(ctx, call.args[0] as A.Expr, pre), lit(String(factor))),
      );
    }
  }
  ctx.error(call.func.span, 'unknown-math', `math.${fn}() isn't available in Pyrite.`, didYouMean(fn, MATH_FUNCTIONS));
  return ERROR;
}

function squaredOperands(ctx: FnContext, call: A.Call, pre: Block[]): [Value, Value] {
  return call.args.map((arg) => {
    let v = lowerExpr(ctx, arg, pre);
    if (!isLiteral(arg) && arg.kind !== 'Name') v = spill(ctx, call.span, v, pre);
    return binary(ctx, call.span, 'operator_multiply', v, v);
  }) as [Value, Value];
}

// Scratch has atan but no atan2. In degrees:
//   atan2(y, x) = atan(y / x) + 180 * (x < 0) * (1 - 2 * (y < 0))
// x = 0 still works: y / 0 is ±Infinity in Scratch and atan(±Infinity) is ±90.
// For y = 0 and x < 0 the correction term gives 180, matching Python.
function callAtan2(ctx: FnContext, call: A.Call, pre: Block[]): CallResult {
  if (!argCount(ctx, call, 2, 2, 'math.atan2(y, x)')) return ERROR;
  const s = call.span;
  const [y, x] = lowerOperands(ctx, call.args, pre).map((v, i) => {
    const arg = call.args[i] as A.Expr;
    return isLiteral(arg) || arg.kind === 'Name' ? v : spill(ctx, s, v, pre);
  }) as [Value, Value];
  const base = mathop(ctx, s, 'atan', binary(ctx, s, 'operator_divide', y, x));
  const xNegative = compare(ctx, s, 'operator_lt', x, lit('0'));
  const yNegative = compare(ctx, s, 'operator_lt', y, lit('0'));
  const sign = binary(ctx, s, 'operator_subtract', lit('1'), binary(ctx, s, 'operator_multiply', lit('2'), yNegative));
  const correction = binary(
    ctx,
    s,
    'operator_multiply',
    binary(ctx, s, 'operator_multiply', lit('180'), xNegative),
    sign,
  );
  return value(binary(ctx, s, 'operator_add', base, correction));
}

function randomBlock(ctx: FnContext, span: Span, from: Value, to: Value): Value {
  return reporter(op(ctx, span, 'operator_random', { FROM: num(from), TO: num(to) }));
}

function callRandom(ctx: FnContext, fn: string, call: A.Call, pre: Block[]): CallResult {
  const s = call.span;
  switch (fn) {
    case 'randint': {
      if (!argCount(ctx, call, 2, 2, 'random.randint(a, b)')) return ERROR;
      const [a, b] = lowerOperands(ctx, call.args, pre) as [Value, Value];
      return value(randomBlock(ctx, s, a, b));
    }
    case 'randrange': {
      if (!argCount(ctx, call, 1, 2, 'random.randrange(stop) or random.randrange(start, stop)')) return ERROR;
      const vals = lowerOperands(ctx, call.args, pre);
      const [start, stop] = vals.length === 1 ? [lit('0'), vals[0] as Value] : (vals as [Value, Value]);
      return value(randomBlock(ctx, s, start, binary(ctx, s, 'operator_subtract', stop, lit('1'))));
    }
    // "1.0" rather than "1" makes Scratch pick a fraction instead of a whole number.
    case 'random':
      if (!argCount(ctx, call, 0, 0, 'random.random()')) return ERROR;
      return value(randomBlock(ctx, s, lit('0'), lit('1.0')));
    case 'uniform': {
      if (!argCount(ctx, call, 2, 2, 'random.uniform(a, b)')) return ERROR;
      const [low, b] = lowerOperands(ctx, call.args, pre) as [Value, Value];
      const a = isLiteral(call.args[0] as A.Expr) ? low : spill(ctx, s, low, pre);
      const span = binary(ctx, s, 'operator_subtract', b, a);
      return value(
        binary(
          ctx,
          s,
          'operator_add',
          a,
          binary(ctx, s, 'operator_multiply', span, randomBlock(ctx, s, lit('0'), lit('1.0'))),
        ),
      );
    }
    case 'choice': {
      if (!argCount(ctx, call, 1, 1, 'random.choice(list)')) return ERROR;
      const arg = call.args[0] as A.Expr;
      const target = lowerExpr(ctx, arg, pre);
      if (target.k !== 'list') {
        ctx.error(arg.span, 'choice-needs-list', 'random.choice() needs the name of a list.');
        return ERROR;
      }
      const L = target.sym;
      const length = reporter(op(ctx, s, 'data_lengthoflist', {}, { LIST: [L.name, L.id] }));
      const index = randomBlock(ctx, s, lit('1'), length);
      return value(
        reporter(op(ctx, s, 'data_itemoflist', { INDEX: slot('integer', index) }, { LIST: [L.name, L.id] })),
      );
    }
  }
  ctx.error(
    call.func.span,
    'unknown-random',
    `random.${fn}() isn't available in Pyrite.`,
    didYouMean(fn, RANDOM_FUNCTIONS),
  );
  return ERROR;
}

function callListMethod(
  ctx: FnContext,
  L: ListSym,
  method: string,
  call: A.Call,
  pre: Block[],
  mode: 'value' | 'statement',
): CallResult {
  const F = { LIST: [L.name, L.id] as [string, string] };
  const name = L.name;
  switch (method) {
    case 'append': {
      if (!argCount(ctx, call, 1, 1, `${name}.append(value)`)) return ERROR;
      return blocks(
        op(ctx, call.span, 'data_addtolist', { ITEM: text(lowerExpr(ctx, call.args[0] as A.Expr, pre)) }, F),
      );
    }
    case 'extend': {
      if (!argCount(ctx, call, 1, 1, `${name}.extend([...])`)) return ERROR;
      const items = call.args[0] as A.Expr;
      if (items.kind !== 'List') {
        ctx.error(
          items.span,
          'extend-literal',
          'extend() needs a list written out, like items.extend([1, 2]).',
          'To copy another list, loop over it and append each item.',
        );
        return ERROR;
      }
      return blocks(
        ...lowerOperands(ctx, items.elts, pre).map((v) => op(ctx, call.span, 'data_addtolist', { ITEM: text(v) }, F)),
      );
    }
    case 'insert': {
      if (!argCount(ctx, call, 2, 2, `${name}.insert(position, value)`)) return ERROR;
      const index = scratchIndex(ctx, call.args[0] as A.Expr, pre, null);
      const item = lowerExpr(ctx, call.args[1] as A.Expr, pre);
      return blocks(op(ctx, call.span, 'data_insertatlist', { INDEX: slot('integer', index), ITEM: text(item) }, F));
    }
    case 'pop': {
      if (!argCount(ctx, call, 0, 1, `${name}.pop() or ${name}.pop(position)`)) return ERROR;
      const index = call.args[0] ? scratchIndex(ctx, call.args[0], pre, L) : lit('last');
      const remove = op(ctx, call.span, 'data_deleteoflist', { INDEX: slot('integer', index) }, F);
      if (mode === 'statement') return blocks(remove);
      // Read the item into a temporary first, then delete it, so pop() can be used as a value.
      const t = ctx.temp();
      const item = reporter(op(ctx, call.span, 'data_itemoflist', { INDEX: slot('integer', index) }, F));
      pre.push(setVar(ctx, call.span, t, item), remove);
      return value(varValue(t));
    }
    case 'remove': {
      if (!argCount(ctx, call, 1, 1, `${name}.remove(value)`)) return ERROR;
      const position = reporter(
        op(ctx, call.span, 'data_itemnumoflist', { ITEM: text(lowerExpr(ctx, call.args[0] as A.Expr, pre)) }, F),
      );
      return blocks(op(ctx, call.span, 'data_deleteoflist', { INDEX: slot('integer', position) }, F));
    }
    case 'clear':
      if (!argCount(ctx, call, 0, 0, `${name}.clear()`)) return ERROR;
      return blocks(op(ctx, call.span, 'data_deletealloflist', {}, F));
    case 'index': {
      if (!argCount(ctx, call, 1, 1, `${name}.index(value)`)) return ERROR;
      const position = reporter(
        op(ctx, call.span, 'data_itemnumoflist', { ITEM: text(lowerExpr(ctx, call.args[0] as A.Expr, pre)) }, F),
      );
      return value(binary(ctx, call.span, 'operator_subtract', position, lit('1')));
    }
  }
  ctx.error(
    call.func.span,
    'unknown-list-method',
    `Lists in Scratch don't have .${method}().`,
    didYouMean(method, LIST_METHODS) ?? 'Lists support append, extend, insert, pop, remove, clear and index.',
  );
  return ERROR;
}

function callSpriteMethod(ctx: FnContext, sprite: string, method: string, call: A.Call, pre: Block[]): CallResult {
  if (method === 'var' && !ctx.target.project.target(sprite).customBlock('var')) {
    if (!argCount(ctx, call, 1, 2, `${sprite}.var("name") or ${sprite}.var("name", value)`)) return ERROR;
    const [a0, a1] = call.args as [A.Expr, A.Expr | undefined];
    if (a0.kind !== 'Str') {
      ctx.error(a0.span, 'sprite-var-literal', `${sprite}.var() needs the variable name written in quotes.`);
      return ERROR;
    }
    if (a1) return blocks(...setSpriteVariable(ctx, sprite, a0.value, a1, call.span, pre));
    const sym = ctx.target.project.spriteVariable(ctx, a0.span, sprite, a0.value);
    return sym ? value(sensingOf(ctx, call.span, sym.name, sprite)) : ERROR;
  }
  const sent = commandSprite(ctx, sprite, method, call, pre);
  return sent ? blocks(...sent) : ERROR;
}

function colorLiteral(ctx: FnContext, e: A.Expr): string | null {
  if (e.kind === 'Num') {
    if (!Number.isInteger(e.value) || e.value < 0 || e.value > 0xffffff) {
      ctx.error(e.span, 'bad-color', 'A colour number must be a whole number from 0x000000 to 0xffffff.');
      return '#000000';
    }
    return `#${e.value.toString(16).padStart(6, '0')}`;
  }
  if (e.kind !== 'Str') return null;
  const named = NAMED_COLORS[e.value.toLowerCase()];
  if (named) return named;
  if (/^#[0-9a-f]{6}$/i.test(e.value)) return e.value.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(e.value)) return `#${[...e.value.slice(1)].map((c) => c + c).join('')}`.toLowerCase();
  ctx.error(
    e.span,
    'bad-color',
    `"${e.value}" isn't a colour.`,
    'Use "#rrggbb" like "#ff8800", a number like 0xff8800, or a name like "red".',
  );
  return '#000000';
}

export function callApi(ctx: FnContext, entry: ApiEntry, call: A.Call, pre: Block[]): CallResult {
  const t = ctx.target;
  if (entry.only === 'sprite' && t.isStage) {
    ctx.error(
      call.span,
      'sprite-only',
      `The stage can't use ${entry.name}().`,
      'Move this code into a script that belongs to a sprite.',
    );
    return ERROR;
  }
  if (entry.only === 'stage' && !t.isStage) {
    ctx.error(
      call.span,
      'stage-only',
      `Only the stage can use ${entry.name}().`,
      entry.name === 'switch_backdrop_to_and_wait' ? 'Sprites can use switch_backdrop_to() instead.' : undefined,
    );
    return ERROR;
  }

  const args = bindArgs(ctx, entry, call);
  if (!args) return ERROR;
  const b = op(ctx, call.span, entry.opcode, {}, {});
  for (const [key, val] of Object.entries(entry.fixedFields ?? {})) b.fields[key] = [val, null];

  const exprs = entry.params.map((_, i) => args[i] as A.Expr);
  const valueIndexes = entry.params.flatMap((p, i) => (p.type.kind === 'value' ? [i] : []));
  const values = lowerOperands(
    ctx,
    valueIndexes.map((i) => exprs[i] as A.Expr),
    pre,
  );

  entry.params.forEach((param, i) => {
    const arg = exprs[i] as A.Expr;
    const type = param.type;
    switch (type.kind) {
      case 'value': {
        const color = type.slot === 'color' ? colorLiteral(ctx, arg) : null;
        const v = color ? lit(color) : (values[valueIndexes.indexOf(i)] as Value);
        b.inputs[param.input] = slot(type.slot, v);
        break;
      }
      case 'boolean':
        b.inputs[param.input] = cond(lowerCondition(ctx, arg, pre));
        break;
      case 'field': {
        const chosen = fieldValue(ctx, entry, param, arg);
        if (chosen === null) return;
        b.fields[param.input] = [chosen, null];
        break;
      }
      case 'property':
        if (arg.kind !== 'Str')
          ctx.error(arg.span, 'property-literal', 'The property name must be written in quotes, like "x position".');
        else b.fields[param.input] = [arg.value, null];
        break;
      case 'menu':
        b.inputs[param.input] = menuInput(ctx, type.menu, arg, pre);
        break;
      case 'broadcast':
        b.inputs[param.input] = broadcastInput(ctx, arg, pre);
        break;
    }
  });

  if (entry.opcode === 'control_stop') {
    const option = b.fields['STOP_OPTION']?.[0] ?? 'all';
    if (t.isStage && option === 'other scripts in sprite') b.fields['STOP_OPTION'] = ['other scripts in stage', null];
    b.mutation = { hasnext: String(option.startsWith('other')) };
  }
  if (entry.extension) t.project.extensions.add(entry.extension);

  if (entry.shape === 'reporter' || entry.shape === 'boolean') return value(reporter(b, entry.shape === 'boolean'));
  return blocks(b);
}

// Matches positional and name=value arguments to the entry's parameters.
function bindArgs(ctx: FnContext, entry: ApiEntry, call: A.Call): (A.Expr | undefined)[] | null {
  const signature = `${entry.name}(${entry.params.map((p) => p.name).join(', ')})`;
  const bound: (A.Expr | undefined)[] = [...call.args];
  if (call.args.length > entry.params.length) {
    ctx.error(
      call.span,
      'wrong-arg-count',
      `${signature} takes ${entry.params.length} value${entry.params.length === 1 ? '' : 's'}, but ${call.args.length} were given.`,
    );
    return null;
  }
  for (const kw of call.keywords) {
    const index = entry.params.findIndex((p) => p.name === kw.name);
    if (index < 0) {
      ctx.error(kw.span, 'unexpected-keyword', `${entry.name}() has no input called ${kw.name}.`, `Use ${signature}`);
      return null;
    }
    bound[index] = kw.value;
  }
  const missing = entry.params.find((_, i) => bound[i] === undefined);
  if (missing) {
    ctx.error(call.span, 'wrong-arg-count', `${entry.name}() needs a value for ${missing.name}.`, `Use ${signature}`);
    return null;
  }
  return bound;
}

function fieldValue(ctx: FnContext, entry: ApiEntry, param: ApiParam, arg: A.Expr): string | null {
  if (param.type.kind !== 'field') return null;
  const choice = param.type.choice;
  if (arg.kind !== 'Str') {
    ctx.error(
      arg.span,
      'field-literal',
      `The ${param.name} for ${entry.name}() must be written in quotes, like "${param.default.toLowerCase()}".`,
    );
    return null;
  }
  const resolved = resolveChoice(choice, arg.value);
  if (resolved === null) {
    const options = CHOICES[choice].options.map((o) => `"${o.toLowerCase()}"`).join(', ');
    ctx.error(
      arg.span,
      'bad-option',
      `"${arg.value}" isn't one of the choices for ${entry.name}().`,
      `Use one of: ${options}`,
    );
    return null;
  }
  return resolved;
}

const SPECIAL_LABELS: Record<string, string> = {
  _random_: 'random position',
  _mouse_: 'mouse-pointer',
  _edge_: 'edge',
  _myself_: 'myself',
  _stage_: 'Stage',
};

function menuInput(ctx: FnContext, spec: MenuSpec, arg: A.Expr, pre: Block[]): Input {
  const project = ctx.target.project;
  const literal = arg.kind === 'Str' ? arg.value : arg.kind === 'Num' ? fmtNum(arg.value) : null;
  const shadow = (v: string): Input => ({ k: 'menu', opcode: spec.opcode, field: spec.field, value: v });

  if (arg.kind === 'Name') {
    const r = ctx.resolve(arg.id);
    if (r.kind === 'sprite' && (spec.values === 'target' || spec.values === 'sprite')) return shadow(r.name);
    if (r.kind === 'stage' && spec.values === 'sprite') return shadow('_stage_');
  }
  if (literal === null) {
    const computed = lowerExpr(ctx, arg, pre);
    // costume("walk") and similar fold to a constant, which belongs in the dropdown itself.
    if (computed.k === 'lit') return shadow(computed.v);
    return { k: 'menu', opcode: spec.opcode, field: spec.field, value: spec.default, reporter: computed };
  }

  switch (spec.values) {
    case 'target':
    case 'sprite': {
      const resolved =
        spec.values === 'sprite' && literal.toLowerCase() === 'stage' ? '_stage_' : resolveTarget(literal);
      if (resolved.startsWith('_')) {
        if (spec.specials?.includes(resolved)) return shadow(resolved);
        const allowed = (spec.specials ?? []).map((s) => `"${SPECIAL_LABELS[s]}"`).join(' or ');
        ctx.error(
          arg.span,
          'bad-target',
          `"${literal}" can't be used here.`,
          allowed ? `Use a sprite name or ${allowed}.` : 'Use a sprite name.',
        );
        return shadow(spec.default);
      }
      if (!project.program.spriteNames.has(resolved)) {
        const hint = didYouMean(resolved, project.program.spriteNames);
        ctx.error(arg.span, 'unknown-sprite', `There is no sprite called "${literal}".`, hint);
      }
      return shadow(resolved);
    }
    case 'key': {
      const key = resolveKey(literal);
      if (key === null) {
        ctx.error(
          arg.span,
          'bad-key',
          `"${literal}" isn't a key Scratch knows.`,
          'Use a letter, a digit, "space", "enter", "any", or an arrow like "left arrow".',
        );
        return shadow(spec.default);
      }
      return shadow(key);
    }
    case 'costume':
      if (arg.kind === 'Str') project.checkCostumeName(ctx, arg.span, ctx.target.name, literal);
      return shadow(literal);
    case 'backdrop':
      if (arg.kind === 'Str') project.checkBackdropName(ctx, arg.span, literal);
      return shadow(literal);
    case 'sound':
      if (arg.kind === 'Str') project.checkSoundName(ctx, arg.span, ctx.target.name, literal);
      return shadow(literal);
    case 'penParam': {
      const param = resolveChoice('penParam', literal);
      if (param === null) {
        const near = closest(literal, CHOICES.penParam.options);
        ctx.error(
          arg.span,
          'bad-option',
          `"${literal}" isn't a pen setting.`,
          near ? `Did you mean "${near}"?` : 'Use "color", "saturation", "brightness" or "transparency".',
        );
        return shadow(spec.default);
      }
      return shadow(param);
    }
  }
}

function broadcastInput(ctx: FnContext, arg: A.Expr, pre: Block[]): Input {
  const storage = ctx.storage;
  if (arg.kind === 'Str') return { k: 'broadcast', sym: storage.broadcast(arg.value) };
  const message = lowerExpr(ctx, arg, pre);
  if (message.k === 'lit') return { k: 'broadcast', sym: storage.broadcast(message.v) };
  const fallback = storage.broadcast(ctx.target.project.firstMessage());
  return { k: 'broadcast', sym: fallback, reporter: message };
}
