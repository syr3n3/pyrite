import { cond, lit, num, reporter, slot, stack, text, type Block, type Value, type VariableSym } from '../../ir';
import type * as A from '../../syntax/ast';
import { expr } from '../../syntax/format';
import { lowerCallStmt } from './calls';
import type { FnContext, LoopFrame } from './context';
import {
  binary,
  changeVar,
  compare,
  fmtNum,
  join,
  logical,
  lowerCondition,
  lowerExpr,
  lowerOperands,
  not,
  op,
  scratchIndex,
  setVar,
  spill,
  varValue,
} from './expr';
import { assignToSprite, changeSprite } from './sprites';

// Module-level lists bigger than this keep their contents in project.json instead of
// being rebuilt block by block every time the game starts.
const MAX_INLINE_LIST = 64;

export function lowerBody(ctx: FnContext, stmts: A.Stmt[]): Block[] {
  const out: Block[] = [];
  const frame = ctx.loops[ctx.loops.length - 1];
  for (let i = 0; i < stmts.length; i++) {
    const s = stmts[i] as A.Stmt;
    out.push(...lowerStmt(ctx, s));
    if (s.kind === 'Break' || s.kind === 'Continue' || s.kind === 'Return') break;
    if (frame && jumps(s)) {
      // Statements after a possible break/continue only run if neither happened.
      const rest = stmts.slice(i + 1);
      const guard = notJumped(ctx, s.span, frame);
      if (rest.length && guard)
        out.push(op(ctx, s.span, 'control_if', { CONDITION: cond(guard), SUBSTACK: stack(lowerBody(ctx, rest)) }));
      break;
    }
  }
  return out;
}

// Does this statement contain a break or continue for the innermost loop?
function jumps(s: A.Stmt): boolean {
  if (s.kind === 'Break' || s.kind === 'Continue') return true;
  if (s.kind === 'If') return s.body.some(jumps) || s.orelse.some(jumps);
  return false;
}

function containsJump(stmts: A.Stmt[], kind: 'Break' | 'Continue'): boolean {
  return stmts.some(
    (s) => s.kind === kind || (s.kind === 'If' && (containsJump(s.body, kind) || containsJump(s.orelse, kind))),
  );
}

function notJumped(ctx: FnContext, span: A.Stmt['span'], frame: LoopFrame): Value | null {
  const flags = [frame.breakFlag, frame.continueFlag].filter((f): f is VariableSym => f !== null);
  const checks = flags.map((f) => compare(ctx, span, 'operator_equals', varValue(f), lit('0')));
  if (!checks.length) return null;
  return checks.reduce((a, b) => logical(ctx, span, 'operator_and', a, b));
}

function lowerStmt(ctx: FnContext, s: A.Stmt): Block[] {
  const pre: Block[] = [];
  const out = lowerStmtInto(ctx, s, pre);
  return [...pre, ...out];
}

function lowerStmtInto(ctx: FnContext, s: A.Stmt, pre: Block[]): Block[] {
  switch (s.kind) {
    case 'Pass':
    case 'Global':
    case 'Import':
    case 'ImportFrom':
      return [];
    case 'ExprStmt':
      return lowerExprStmt(ctx, s, pre);
    case 'Assign':
      return lowerAssign(ctx, s, pre);
    case 'AugAssign':
      return lowerAugAssign(ctx, s, pre);
    case 'Del':
      return lowerDel(ctx, s, pre);
    case 'If':
      return lowerIf(ctx, s, pre);
    case 'While':
      return lowerWhile(ctx, s, pre);
    case 'For':
      return lowerFor(ctx, s, pre);
    case 'Break':
    case 'Continue': {
      const frame = ctx.loops[ctx.loops.length - 1];
      if (!frame) {
        ctx.error(s.span, 'jump-outside-loop', `'${s.kind.toLowerCase()}' only works inside a loop.`);
        return [];
      }
      const flag = s.kind === 'Break' ? frame.breakFlag : frame.continueFlag;
      return flag ? [setVar(ctx, s.span, flag, lit('1'))] : [];
    }
    case 'Return':
      return lowerReturn(ctx, s, pre);
    case 'FunctionDef':
      ctx.error(
        s.span,
        'nested-function',
        'Functions inside other code have no Scratch equivalent.',
        'Move this def to the top level of the file.',
      );
      return [];
  }
}

function lowerExprStmt(ctx: FnContext, s: A.ExprStmt, pre: Block[]): Block[] {
  const v = s.value;
  if (v.kind === 'Str' || v.kind === 'FStr') return [];
  if (v.kind === 'Call') return lowerCallStmt(ctx, v, pre);
  ctx.error(
    s.span,
    'useless-expression',
    "This line doesn't do anything in Scratch.",
    'A line should call a block or function, or assign a variable.',
  );
  return [];
}

function stopThisScript(ctx: FnContext, span: A.Stmt['span']): Block {
  return op(ctx, span, 'control_stop', {}, { STOP_OPTION: ['this script', null] });
}

function lowerReturn(ctx: FnContext, s: A.Return, pre: Block[]): Block[] {
  const fn = ctx.fn;
  if (!fn) {
    ctx.error(s.span, 'return-outside-function', "'return' only works inside a function.");
    return [];
  }
  // Inside a custom block, "stop this script" returns from the block, not the caller.
  const stop = stopThisScript(ctx, s.span);
  stop.mutation = { hasnext: 'false' };
  if (!s.value) return [stop];
  const value = lowerExpr(ctx, s.value, pre);
  return [setVar(ctx, s.span, ctx.returnVar(fn), value), stop];
}

function lowerAssign(ctx: FnContext, s: A.Assign, pre: Block[]): Block[] {
  const target = s.target;
  const value = s.value;
  if (!value) return [];
  const r = ctx.resolveExpr(target);
  if (target.kind === 'Name' || r.kind !== 'unknown') {
    const name = expr(target);
    if (r.kind === 'list') {
      const L = r.sym;
      const F = { LIST: [L.name, L.id] as [string, string] };
      if (value.kind === 'List') {
        if (!ctx.fn && value.elts.length > MAX_INLINE_LIST) return [];
        const items = lowerOperands(ctx, value.elts, pre);
        return [
          op(ctx, s.span, 'data_deletealloflist', {}, F),
          ...items.map((v) => op(ctx, s.span, 'data_addtolist', { ITEM: text(v) }, F)),
        ];
      }
      if (
        value.kind === 'Call' &&
        value.func.kind === 'Name' &&
        (value.func.id === 'list' || value.func.id === 'load_list')
      ) {
        if (value.func.id === 'list' && value.args.length === 0)
          return [op(ctx, s.span, 'data_deletealloflist', {}, F)];
        if (value.func.id === 'load_list' && !ctx.fn) return [];
      }
      ctx.error(
        s.span,
        'list-assign',
        `"${name}" is a list. Change it with ${name}.append(...), ${name}[i] = ..., or ${name} = [...].`,
      );
      return [];
    }
    if (r.kind === 'var') {
      if (value.kind === 'List') {
        ctx.error(
          value.span,
          'list-to-variable',
          `"${name}" is used as a plain variable elsewhere, so it can't hold a list.`,
        );
        return [];
      }
      if (r.sym.cloud) checkCloudValue(ctx, value);
      const lowered = lowerExpr(ctx, value, pre);
      if (lowered.k === 'list') {
        ctx.warning(
          value.span,
          'list-as-text',
          `A variable can't hold a list. "${name}" gets the items of "${lowered.sym.name}" as one text.`,
          `To copy a list, make another one and append each item to it.`,
        );
      }
      return [setVar(ctx, s.span, r.sym, lowered)];
    }
    ctx.error(target.span, 'bad-assign-target', `"${name}" can't be assigned here.`);
    return [];
  }
  if (target.kind === 'Subscript') {
    const container = ctx.resolveExpr(target.object);
    if (container.kind !== 'list') {
      ctx.error(
        target.span,
        'subscript-assign',
        'Only list items can be changed with [ ] = ... in Scratch.',
        "Text can't be changed letter by letter; build new text with join() instead.",
      );
      return [];
    }
    const L = container.sym;
    const index = scratchIndex(ctx, target.index, pre, L);
    const item = lowerExpr(ctx, value, pre);
    return [
      op(
        ctx,
        s.span,
        'data_replaceitemoflist',
        { INDEX: slot('integer', index), ITEM: text(item) },
        { LIST: [L.name, L.id] },
      ),
    ];
  }
  if (target.kind === 'Attribute' && target.object.kind === 'Name') {
    const r = ctx.resolve(target.object.id);
    if (r.kind === 'sprite') return assignToSprite(ctx, r.name, target.attr, value, s.span, pre);
    if (r.kind === 'stage' && target.attr === 'volume')
      return assignToSprite(ctx, 'Stage', target.attr, value, s.span, pre);
  }
  ctx.error(
    target.span,
    'bad-assign-target',
    'You can only assign to a variable (x = ...) or a list item (items[i] = ...).',
  );
  return [];
}

const MAX_CLOUD_DIGITS = 256;

// Scratch silently ignores a cloud value it can't store, so say so for the ones written out.
function checkCloudValue(ctx: FnContext, value: A.Expr): void {
  const number = value.kind === 'Str' && /^-?\d+(\.\d+)?$/.test(value.value);
  if (value.kind === 'FStr' || value.kind === 'Bool' || value.kind === 'None' || (value.kind === 'Str' && !number)) {
    ctx.error(
      value.span,
      'cloud-number',
      'Scratch cloud variables can only hold numbers.',
      'To store text, turn each letter into digits first.',
    );
  } else if (value.kind === 'Str' && value.value.length > MAX_CLOUD_DIGITS) {
    ctx.error(value.span, 'cloud-digits', `Scratch cloud variables hold at most ${MAX_CLOUD_DIGITS} digits.`);
  }
}

const AUG_OPCODES: Record<string, string> = { '*': 'operator_multiply', '/': 'operator_divide', '%': 'operator_mod' };

function lowerAugAssign(ctx: FnContext, s: A.AugAssign, pre: Block[]): Block[] {
  const t = s.target;
  const r = ctx.resolveExpr(t);
  if (t.kind === 'Name' || r.kind !== 'unknown') {
    if (r.kind === 'list') {
      if (s.op === '+' && s.value.kind === 'List') {
        const F = { LIST: [r.sym.name, r.sym.id] as [string, string] };
        return lowerOperands(ctx, s.value.elts, pre).map((v) =>
          op(ctx, s.span, 'data_addtolist', { ITEM: text(v) }, F),
        );
      }
      ctx.error(s.span, 'list-aug', `Use ${expr(t)}.append(...) to add to a list.`);
      return [];
    }
    if (r.kind !== 'var') {
      ctx.error(t.span, 'bad-assign-target', `"${expr(t)}" can't be changed here.`);
      return [];
    }
    const current = varValue(r.sym);
    const stringy = s.op === '+' && (ctx.typeOf(s.value) === 'string' || ctx.typeOf(t) === 'string');
    if (s.op === '+' && !stringy) return [changeVar(ctx, s.span, r.sym, lowerExpr(ctx, s.value, pre))];
    if (s.op === '-' && s.value.kind === 'Num') return [changeVar(ctx, s.span, r.sym, lit(fmtNum(-s.value.value)))];
    if (s.op === '-')
      return [
        changeVar(ctx, s.span, r.sym, binary(ctx, s.span, 'operator_subtract', lit('0'), lowerExpr(ctx, s.value, pre))),
      ];
    const rhs = combine(ctx, s, current, lowerExpr(ctx, s.value, pre), stringy, pre);
    return [setVar(ctx, s.span, r.sym, rhs)];
  }
  if (t.kind === 'Subscript') {
    const r = ctx.resolveExpr(t.object);
    if (r.kind === 'list') {
      const L = r.sym;
      const F = { LIST: [L.name, L.id] as [string, string] };
      let index = scratchIndex(ctx, t.index, pre, L);
      if (index.k !== 'lit') index = spill(ctx, s.span, index, pre);
      const item = reporter(op(ctx, s.span, 'data_itemoflist', { INDEX: slot('integer', index) }, F));
      const rhs = combine(ctx, s, item, lowerExpr(ctx, s.value, pre), ctx.typeOf(s.value) === 'string', pre);
      return [op(ctx, s.span, 'data_replaceitemoflist', { INDEX: slot('integer', index), ITEM: text(rhs) }, F)];
    }
  }
  if (t.kind === 'Attribute' && t.object.kind === 'Name') {
    const r = ctx.resolve(t.object.id);
    if (r.kind === 'sprite') return changeSprite(ctx, r.name, t.attr, s, pre);
    if (r.kind === 'stage' && t.attr === 'volume') return changeSprite(ctx, 'Stage', t.attr, s, pre);
  }
  ctx.error(t.span, 'bad-assign-target', 'You can only change a variable or a list item this way.');
  return [];
}

function combine(ctx: FnContext, s: A.AugAssign, current: Value, rhs: Value, stringy: boolean, pre: Block[]): Value {
  const span = s.span;
  switch (s.op) {
    case '+':
      return stringy ? join(ctx, span, current, rhs) : binary(ctx, span, 'operator_add', current, rhs);
    case '-':
      return binary(ctx, span, 'operator_subtract', current, rhs);
    case '//':
      return reporter(
        op(
          ctx,
          span,
          'operator_mathop',
          { NUM: num(binary(ctx, span, 'operator_divide', current, rhs)) },
          { OPERATOR: ['floor', null] },
        ),
      );
    case '**': {
      const power: A.BinOp = { kind: 'BinOp', op: '**', left: s.target, right: s.value, span };
      return lowerExpr(ctx, power, pre);
    }
    default:
      return binary(ctx, span, AUG_OPCODES[s.op] as string, current, rhs);
  }
}

function lowerDel(ctx: FnContext, s: A.Del, pre: Block[]): Block[] {
  const t = s.target;
  if (t.kind === 'Subscript') {
    const r = ctx.resolveExpr(t.object);
    if (r.kind === 'list') {
      const index = scratchIndex(ctx, t.index, pre, r.sym);
      return [
        op(ctx, s.span, 'data_deleteoflist', { INDEX: slot('integer', index) }, { LIST: [r.sym.name, r.sym.id] }),
      ];
    }
  }
  ctx.error(s.span, 'bad-del', 'del only works on list items, like: del items[0]');
  return [];
}

function isMainGuard(test: A.Expr): boolean {
  return test.kind === 'Compare' && test.left.kind === 'Name' && test.left.id === '__name__';
}

function lowerIf(ctx: FnContext, s: A.If, pre: Block[]): Block[] {
  if (isMainGuard(s.test)) return lowerBody(ctx, s.body);
  const test = lowerCondition(ctx, s.test, pre);
  const body = lowerBody(ctx, s.body);
  if (!s.orelse.length) return [op(ctx, s.span, 'control_if', { CONDITION: cond(test), SUBSTACK: stack(body) })];
  return [
    op(ctx, s.span, 'control_if_else', {
      CONDITION: cond(test),
      SUBSTACK: stack(body),
      SUBSTACK2: stack(lowerBody(ctx, s.orelse)),
    }),
  ];
}

function withLoop<T>(ctx: FnContext, body: A.Stmt[], run: (frame: LoopFrame) => T): T {
  const frame: LoopFrame = {
    breakFlag: containsJump(body, 'Break') ? ctx.flag('break') : null,
    continueFlag: containsJump(body, 'Continue') ? ctx.flag('continue') : null,
  };
  ctx.loops.push(frame);
  try {
    return run(frame);
  } finally {
    ctx.loops.pop();
  }
}

function resetFlags(
  ctx: FnContext,
  span: A.Stmt['span'],
  frame: LoopFrame,
): { before: Block[]; eachIteration: Block[] } {
  const before = frame.breakFlag ? [setVar(ctx, span, frame.breakFlag, lit('0'))] : [];
  const eachIteration = frame.continueFlag ? [setVar(ctx, span, frame.continueFlag, lit('0'))] : [];
  return { before, eachIteration };
}

function untilBroken(ctx: FnContext, span: A.Stmt['span'], frame: LoopFrame, until: Value | null): Value | null {
  if (!frame.breakFlag) return until;
  const broken = compare(ctx, span, 'operator_equals', varValue(frame.breakFlag), lit('1'));
  return until ? logical(ctx, span, 'operator_or', until, broken) : broken;
}

function lowerWhile(ctx: FnContext, s: A.While, outerPre: Block[]): Block[] {
  return withLoop(ctx, s.body, (frame) => {
    const { before, eachIteration } = resetFlags(ctx, s.span, frame);
    const forever = (s.test.kind === 'Bool' && s.test.value) || (s.test.kind === 'Num' && s.test.value !== 0);
    // Scratch's loops yield to the next frame after each pass unless the script runs
    // without screen refresh (@no_refresh), which is what makes `while True` safe here.
    if (forever && !frame.breakFlag) {
      return [op(ctx, s.span, 'control_forever', { SUBSTACK: stack([...eachIteration, ...lowerBody(ctx, s.body)]) })];
    }
    const condPre: Block[] = [];
    const until = forever
      ? null
      : lowerCondition(ctx, { kind: 'UnaryOp', op: 'not', operand: s.test, span: s.test.span }, condPre);
    // Statements hoisted out of the condition run before the first check and again at the
    // end of every pass, so a call in the condition is re-evaluated each time round.
    const body = [...eachIteration, ...lowerBody(ctx, s.body), ...condPre];
    outerPre.push(...before, ...condPre);
    return [
      op(ctx, s.span, 'control_repeat_until', {
        CONDITION: cond(untilBroken(ctx, s.span, frame, until)),
        SUBSTACK: stack(body),
      }),
    ];
  });
}

function assigns(stmts: A.Stmt[], name: string): boolean {
  return stmts.some((s) => {
    if ((s.kind === 'Assign' || s.kind === 'AugAssign') && s.target.kind === 'Name' && s.target.id === name)
      return true;
    if (s.kind === 'For' && s.target.id === name) return true;
    if (s.kind === 'If') return assigns(s.body, name) || assigns(s.orelse, name);
    if (s.kind === 'While' || s.kind === 'For') return assigns(s.body, name);
    return false;
  });
}

function loopVariable(ctx: FnContext, name: string): VariableSym | null {
  if (name === '_') return null;
  const r = ctx.resolve(name);
  return r.kind === 'var' ? r.sym : null;
}

function lowerFor(ctx: FnContext, s: A.For, pre: Block[]): Block[] {
  const it = s.iter;
  if (it.kind === 'Call' && it.func.kind === 'Name' && it.func.id === 'range') return lowerForRange(ctx, s, it, pre);
  if (
    it.kind === 'Call' &&
    it.func.kind === 'Name' &&
    ['enumerate', 'zip', 'reversed', 'sorted'].includes(it.func.id)
  ) {
    ctx.error(
      it.span,
      'unsupported-iterator',
      `${it.func.id}() has no Scratch equivalent.`,
      'Loop over range(len(items)) and read items[i] inside the loop.',
    );
    return [];
  }
  if (it.kind === 'List') {
    ctx.error(
      it.span,
      'loop-over-literal',
      'Store the list in a variable first, then loop over it.',
      'For example: names = ["a", "b"] then for name in names:',
    );
    return [];
  }
  return lowerForEach(ctx, s, pre);
}

function lowerForRange(ctx: FnContext, s: A.For, range: A.Call, pre: Block[]): Block[] {
  const args = range.args;
  if (args.length < 1 || args.length > 3) {
    ctx.error(
      range.span,
      'range-args',
      'range() takes 1 to 3 values: range(stop), range(start, stop) or range(start, stop, step).',
    );
    return [];
  }
  const [startExpr, stopExpr, stepExpr] =
    args.length === 1 ? [null, args[0] as A.Expr, null] : [args[0] as A.Expr, args[1] as A.Expr, args[2] ?? null];
  const loopVar = loopVariable(ctx, s.target.id);
  const stepValue = stepExpr?.kind === 'Num' ? stepExpr.value : stepExpr ? null : 1;
  const stepSpan = stepExpr?.span ?? range.span;
  if (stepValue === 0) {
    ctx.error(stepSpan, 'range-zero-step', "range() can't count in steps of 0.");
    return [];
  }

  return withLoop(ctx, s.body, (frame) => {
    const { before, eachIteration } = resetFlags(ctx, s.span, frame);
    // A loop variable the body changes gets a hidden counter, so the next pass
    // still takes the next number from the range, as in Python.
    const counter = loopVar && assigns(s.body, s.target.id) ? ctx.temp() : loopVar;
    let start = startExpr ? lowerExpr(ctx, startExpr, pre) : lit('0');
    // start is used twice (initial value and count), so evaluate it only once.
    if (startExpr && start.k === 'block') start = spill(ctx, s.span, start, pre);

    if (stepValue === 1 && !frame.breakFlag) {
      let count: Value;
      if (!startExpr) count = lowerExpr(ctx, stopExpr, pre);
      else if (startExpr.kind === 'Num' && stopExpr.kind === 'Num')
        count = lit(fmtNum(Math.max(0, stopExpr.value - startExpr.value)));
      else if (startExpr.kind === 'Num' && startExpr.value === 0) count = lowerExpr(ctx, stopExpr, pre);
      else count = binary(ctx, s.span, 'operator_subtract', lowerExpr(ctx, stopExpr, pre), start);
      if (!counter) {
        return [
          ...before,
          op(ctx, s.span, 'control_repeat', {
            TIMES: slot('whole', count),
            SUBSTACK: stack([...eachIteration, ...lowerBody(ctx, s.body)]),
          }),
        ];
      }
      const sync = counter !== loopVar && loopVar ? [setVar(ctx, s.span, loopVar, varValue(counter))] : [];
      const body = [...eachIteration, ...sync, ...lowerBody(ctx, s.body), changeVar(ctx, s.span, counter, lit('1'))];
      return [
        setVar(ctx, s.span, counter, start),
        op(ctx, s.span, 'control_repeat', { TIMES: slot('whole', count), SUBSTACK: stack(body) }),
      ];
    }

    if (stepValue === null)
      ctx.warning(
        stepSpan,
        'range-step-sign',
        'Pyrite assumes this range() step is above zero. Write a negative step as a number, like -1, to count down.',
      );
    const index = counter ?? ctx.temp();
    let stop = lowerExpr(ctx, stopExpr, pre);
    if (stop.k !== 'lit') stop = spill(ctx, s.span, stop, pre);
    const step = stepExpr ? lowerExpr(ctx, stepExpr, pre) : lit('1');
    // Counting up stops once the index reaches stop; counting down once it falls to stop.
    const done =
      (stepValue ?? 1) > 0
        ? not(ctx, s.span, compare(ctx, s.span, 'operator_lt', varValue(index), stop))
        : not(ctx, s.span, compare(ctx, s.span, 'operator_gt', varValue(index), stop));
    const sync = loopVar && index !== loopVar ? [setVar(ctx, s.span, loopVar, varValue(index))] : [];
    const body = [...eachIteration, ...sync, ...lowerBody(ctx, s.body), changeVar(ctx, s.span, index, step)];
    return [
      ...before,
      setVar(ctx, s.span, index, start),
      op(ctx, s.span, 'control_repeat_until', {
        CONDITION: cond(untilBroken(ctx, s.span, frame, done)),
        SUBSTACK: stack(body),
      }),
    ];
  });
}

function lowerForEach(ctx: FnContext, s: A.For, pre: Block[]): Block[] {
  const source = lowerExpr(ctx, s.iter, pre);
  const loopVar = loopVariable(ctx, s.target.id);
  return withLoop(ctx, s.body, (frame) => {
    const { before, eachIteration } = resetFlags(ctx, s.span, frame);
    const index = ctx.temp();
    let length: Value;
    let item: Value;
    if (source.k === 'list') {
      const F = { LIST: [source.sym.name, source.sym.id] as [string, string] };
      length = reporter(op(ctx, s.span, 'data_lengthoflist', {}, F));
      item = reporter(op(ctx, s.span, 'data_itemoflist', { INDEX: slot('integer', varValue(index)) }, F));
    } else {
      const str = source.k === 'lit' ? source : spill(ctx, s.span, source, pre);
      length = reporter(op(ctx, s.span, 'operator_length', { STRING: text(str) }));
      item = reporter(
        op(ctx, s.span, 'operator_letter_of', { LETTER: slot('whole', varValue(index)), STRING: text(str) }),
      );
    }
    const body = [
      ...eachIteration,
      changeVar(ctx, s.span, index, lit('1')),
      ...(loopVar ? [setVar(ctx, s.span, loopVar, item)] : []),
      ...lowerBody(ctx, s.body),
    ];
    const start = [...before, setVar(ctx, s.span, index, lit('0'))];
    if (!frame.breakFlag)
      return [...start, op(ctx, s.span, 'control_repeat', { TIMES: slot('whole', length), SUBSTACK: stack(body) })];
    const done = not(ctx, s.span, compare(ctx, s.span, 'operator_lt', varValue(index), length));
    return [
      ...start,
      op(ctx, s.span, 'control_repeat_until', {
        CONDITION: cond(untilBroken(ctx, s.span, frame, done)),
        SUBSTACK: stack(body),
      }),
    ];
  });
}
