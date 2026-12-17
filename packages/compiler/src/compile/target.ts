import { resolveChoice, resolveKey } from '../api/menus';
import { HAT_BY_NAME } from '../api/table';
import { block, cond, lit, num, stack, type Block, type Script, type VariableSym } from '../ir';
import type * as A from '../syntax/ast';
import type { TargetInput } from './input';
import { FnContext } from './lower/context';
import { compare, lowerExpr, not, op, setVar, varValue } from './lower/expr';
import { lowerRaw, RAW_HAT } from './lower/raw';
import { lowerBody } from './lower/stmt';
import { decoratorName, type FunctionInfo, type Unit } from './program';
import type { ProjectCompiler } from './project';

export interface Proc {
  info: FunctionInfo;
  proccode: string;
  argIds: string[];
  warp: boolean;
}

export class TargetCompiler {
  readonly scripts: Script[] = [];
  // Scripts that carry out commands from other sprites, added after the user's own.
  readonly receivers: Block[][] = [];
  private readonly procs = new Map<FunctionInfo, Proc>();
  private readonly queue: FunctionInfo[] = [];
  private nextY = 0;
  private animationEvents = 0;

  constructor(
    readonly project: ProjectCompiler,
    readonly name: string,
    readonly isStage: boolean,
    readonly input: TargetInput,
    readonly ownerKey: string,
  ) {}

  private get ownFunctions(): Map<string, FunctionInfo> {
    return this.project.program.functions.get(this.ownerKey) ?? new Map();
  }

  customBlock(name: string): FunctionInfo | undefined {
    const info = this.ownFunctions.get(name);
    return info && !info.isEvent ? info : undefined;
  }

  customBlocks(): string[] {
    return [...this.ownFunctions.values()].filter((f) => !f.isEvent).map((f) => f.def.name);
  }

  // Custom blocks a file can call by plain name: its own module's, or its owner's.
  findFunction(unit: Unit, name: string): FunctionInfo | undefined {
    const pool = unit.moduleName ? this.project.program.functions.get(`module:${unit.moduleName}`) : this.ownFunctions;
    const info = pool?.get(name);
    return info && !info.isEvent ? info : undefined;
  }

  callableNames(ctx: FnContext): string[] {
    const pool = ctx.unit.moduleName
      ? this.project.program.functions.get(`module:${ctx.unit.moduleName}`)
      : this.ownFunctions;
    return [...(pool?.values() ?? [])].filter((f) => !f.isEvent).map((f) => f.def.name);
  }

  visibleNames(ctx: FnContext): string[] {
    const names = new Set<string>(this.callableNames(ctx));
    if (ctx.fn) {
      ctx.fn.params.forEach((p) => names.add(p));
      ctx.fn.locals.forEach((l) => names.add(l));
    }
    const program = this.project.program;
    const globals = ctx.unit.moduleName ? program.moduleGlobals.get(ctx.unit.moduleName) : program.gameGlobals;
    globals?.forEach((_, n) => names.add(n));
    if (!this.isStage) program.spriteLocals.get(this.name)?.forEach((_, n) => names.add(n));
    return [...names];
  }

  // Registers a custom block in this target, queueing its definition the first time.
  proc(info: FunctionInfo, label = info.qualified): Proc {
    let proc = this.procs.get(info);
    if (!proc) {
      const argIds = info.params.map((_, i) => `${this.project.procId(info, this.name)}-${i}`);
      proc = {
        info,
        proccode: [label, ...info.params.map(() => '%s')].join(' '),
        argIds,
        warp: info.warp,
      };
      this.procs.set(info, proc);
      this.queue.push(info);
    }
    return proc;
  }

  compile(): void {
    for (const info of this.ownFunctions.values()) {
      if (info.isEvent) this.compileEvent(info);
      else this.proc(info);
    }
    this.defineCalled();
  }

  // Defines the custom blocks called so far, and any they call in turn.
  defineCalled(): void {
    while (this.queue.length) this.compileDefinition(this.queue.shift() as FunctionInfo);
  }

  addScript(blocks: Block[], comment?: string): void {
    if (!blocks.length) return;
    const script: Script = { blocks, x: 0, y: this.nextY };
    if (comment) script.comment = comment;
    this.scripts.push(script);
    this.nextY += 64 + 28 * countBlocks(blocks);
  }

  context(unit: Unit, fn: FunctionInfo | null): FnContext {
    return new FnContext(this, unit, fn, this.project.bag(unit.path));
  }

  private compileEvent(info: FunctionInfo): void {
    const ctx = this.context(info.unit, info);
    for (const deco of info.def.decorators) {
      if (decoratorName(deco) === 'when_animation_finished') {
        this.compileAnimationEvent(ctx, info, deco);
        continue;
      }
      const hat = this.hat(ctx, deco);
      if (!hat) continue;
      this.addScript([hat, ...lowerBody(ctx, info.def.body)], info.def.docstring);
    }
  }

  // Each sprite and clone watches its own animations: a loop waits for the count of
  // finished animations to go up, then runs the script, kept as a custom block so that
  // a return in it only ends this run.
  private compileAnimationEvent(ctx: FnContext, info: FunctionInfo, deco: A.Expr): void {
    const args = deco.kind === 'Call' ? deco.args : [];
    const arg = args[0];
    if (args.length !== 1 || arg?.kind !== 'Str') {
      ctx.error(deco.span, 'hat-args', 'Use @when_animation_finished("name"), with the name in quotes.');
      return;
    }
    if (this.isStage) {
      ctx.error(deco.span, 'sprite-only-event', '@when_animation_finished only works in sprites.');
      return;
    }
    const locals = this.project.program.spriteLocals.get(this.name);
    const finishes = locals?.get('_animation_finishes');
    const last = locals?.get('_animation_event');
    if (!finishes || !last) {
      ctx.error(
        deco.span,
        'no-animations',
        `${this.name} has no animations yet.`,
        'Add one in the Animations panel of the sprite.',
      );
      return;
    }
    this.project.checkAnimation(ctx, arg.span, this.name, arg.value);
    const count = varValue(this.project.storage.declare(finishes) as VariableSym);
    const event = varValue(this.project.storage.declare(last) as VariableSym);
    const seen = this.project.storage.variable(this.name, `_animation_seen_${++this.animationEvents}`);
    const proc = this.proc(info, `when animation ${arg.value} finished: ${info.def.name}`);
    const span = deco.span;
    const at = { origin: { file: ctx.unit.path, span } };
    const call = block('procedures_call', {}, {}, at);
    call.mutation = { proccode: proc.proccode, argumentids: '[]', warp: 'false' };
    const watch = (): Block[] => [
      setVar(ctx, span, seen, count),
      block(
        'control_forever',
        {
          SUBSTACK: stack([
            block(
              'control_wait_until',
              { CONDITION: cond(not(ctx, span, compare(ctx, span, 'operator_equals', count, varValue(seen)))) },
              {},
              at,
            ),
            setVar(ctx, span, seen, count),
            block(
              'control_if',
              {
                CONDITION: cond(compare(ctx, span, 'operator_equals', event, lit(arg.value))),
                SUBSTACK: stack([call]),
              },
              {},
              at,
            ),
          ]),
        },
        {},
        at,
      ),
    ];
    this.addScript([this.startHat(at), ...watch()], info.def.docstring);
    this.addScript([block('control_start_as_clone', {}, {}, at), ...watch()]);
  }

  private startHat(at: { origin: { file: string; span: A.Expr['span'] } }): Block {
    if (!this.project.usesBoot) return block('event_whenflagclicked', {}, {}, at);
    const start = this.project.storage.broadcast(this.project.startMessage);
    return block('event_whenbroadcastreceived', {}, { BROADCAST_OPTION: [start.name, start.id] }, at);
  }

  private compileDefinition(info: FunctionInfo): void {
    const proc = this.procs.get(info) as Proc;
    const ctx = this.context(info.unit, info);
    const span = info.def.nameSpan;
    const prototype = block('procedures_prototype', {}, {}, { shadow: true });
    prototype.mutation = {
      proccode: proc.proccode,
      argumentids: JSON.stringify(proc.argIds),
      argumentnames: JSON.stringify(info.params),
      argumentdefaults: JSON.stringify(info.params.map(() => '')),
      warp: String(proc.warp),
    };
    proc.argIds.forEach((id, i) => {
      const arg = block(
        'argument_reporter_string_number',
        {},
        { VALUE: [info.params[i] as string, null] },
        { shadow: true },
      );
      prototype.inputs[id] = { k: 'shadow', block: arg };
    });
    const define = op(ctx, span, 'procedures_definition', { custom_block: { k: 'shadow', block: prototype } });

    // Scratch inputs can't be assigned, so parameters the body changes start as copies.
    const copies: Block[] = [];
    for (const p of info.assignedParams) {
      const local = ctx.resolve(p);
      if (local.kind !== 'var') continue;
      const arg = op(ctx, span, 'argument_reporter_string_number', {}, { VALUE: [p, null] });
      copies.push(setVar(ctx, span, local.sym, { k: 'block', block: arg, bool: false }));
    }
    this.warnRecursion(ctx, info);
    const body = lowerBody(ctx, info.def.body);
    // A return on the last line has nothing left to skip.
    const last = body[body.length - 1];
    if (last?.opcode === 'control_stop' && last.fields['STOP_OPTION']?.[0] === 'this script') body.pop();
    this.addScript([define, ...copies, ...body], info.def.docstring);
  }

  // Scratch has no call stack: every call of a custom block shares the same variables.
  // Inputs are safe (each call gets its own), but locals are not.
  private warnRecursion(ctx: FnContext, info: FunctionInfo): void {
    if (!info.locals.size || !callsItself(info.def.body, info.def.name)) return;
    ctx.warning(
      info.def.nameSpan,
      'recursion-locals',
      `${info.def.name}() calls itself, but Scratch has no call stack: its variables (${[...info.locals].join(', ')}) are shared by every call, so an inner call overwrites the outer one's values.`,
      'Pass values as inputs instead, since each call gets its own inputs, or rewrite the recursion as a loop.',
    );
  }

  private hat(ctx: FnContext, deco: A.Expr): Block | null {
    const name = decoratorName(deco);
    if (!name || name === 'no_refresh') return null;
    if (name === RAW_HAT && deco.kind === 'Call') {
      const before: Block[] = [];
      const raw = lowerRaw(ctx, deco, before);
      if (before.length) ctx.error(deco.span, 'hat-value', 'The values of an event must be simple.');
      return raw?.block ?? null;
    }
    const entry = HAT_BY_NAME.get(name);
    if (!entry) return null;
    const args = deco.kind === 'Call' ? deco.args : [];
    if (args.length !== entry.params.length) {
      const signature = `@${name}(${entry.params.map((p) => p.name).join(', ')})`;
      ctx.error(
        deco.span,
        'hat-args',
        `${entry.params.length ? `Use ${signature}` : `@${name} doesn't take any values`}.`,
      );
      return null;
    }
    if (entry.only === 'sprite' && this.isStage && name !== 'when_this_sprite_clicked') {
      ctx.error(
        deco.span,
        'sprite-only-event',
        `@${name} only works in sprites, and this script belongs to the stage.`,
      );
      return null;
    }
    const literal = (i: number): string | null => {
      const a = args[i] as A.Expr;
      if (a.kind === 'Str') return a.value;
      ctx.error(a.span, 'hat-literal', `@${name} needs its ${entry.params[i]?.name ?? 'value'} written in quotes.`);
      return null;
    };
    const at = { origin: { file: ctx.unit.path, span: deco.span } };
    switch (name) {
      case 'when_flag_clicked':
        return this.startHat(at);
      case 'when_key_pressed': {
        const raw = literal(0);
        if (raw === null) return null;
        const key = resolveKey(raw);
        if (key === null) {
          ctx.error(
            deco.span,
            'bad-key',
            `"${raw}" isn't a key Scratch knows.`,
            'Use a letter, a digit, "space", "enter", "any", or an arrow like "left arrow".',
          );
          return null;
        }
        return block('event_whenkeypressed', {}, { KEY_OPTION: [key, null] }, at);
      }
      case 'when_this_sprite_clicked':
      case 'when_stage_clicked':
        return block(this.isStage ? 'event_whenstageclicked' : 'event_whenthisspriteclicked', {}, {}, at);
      case 'when_backdrop_switches_to': {
        const backdrop = literal(0);
        if (backdrop === null) return null;
        this.project.checkBackdropName(ctx, (args[0] as A.Expr).span, backdrop);
        return block('event_whenbackdropswitchesto', {}, { BACKDROP: [backdrop, null] }, at);
      }
      case 'when_greater_than': {
        const raw = literal(0);
        if (raw === null) return null;
        const what = resolveChoice('greaterThan', raw);
        if (what === null) {
          ctx.error(
            (args[0] as A.Expr).span,
            'bad-option',
            `@when_greater_than watches "timer" or "loudness", not "${raw}".`,
          );
          return null;
        }
        const pre: Block[] = [];
        const value = lowerExpr(ctx, args[1] as A.Expr, pre);
        if (pre.length)
          ctx.error(
            (args[1] as A.Expr).span,
            'hat-value',
            'The value in @when_greater_than must be simple, like a number or a variable.',
          );
        return block('event_whengreaterthan', { VALUE: num(value) }, { WHENGREATERTHANMENU: [what, null] }, at);
      }
      case 'when_i_receive': {
        const message = literal(0);
        if (message === null) return null;
        const sym = this.project.storage.broadcast(message);
        return block('event_whenbroadcastreceived', {}, { BROADCAST_OPTION: [sym.name, sym.id] }, at);
      }
      case 'when_i_start_as_clone':
        return block('control_start_as_clone', {}, {}, at);
    }
    return null;
  }
}

function callsItself(body: A.Stmt[], name: string): boolean {
  let found = false;
  const visit = (node: unknown): void => {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const n = node as { kind?: string; func?: { kind: string; id?: string } };
    if (n.kind === 'Call' && n.func?.kind === 'Name' && n.func.id === name) {
      found = true;
      return;
    }
    for (const value of Object.values(node)) if (value && typeof value === 'object') visit(value);
  };
  visit(body);
  return found;
}

function countBlocks(blocks: Block[]): number {
  let n = 0;
  const visit = (b: Block) => {
    n++;
    for (const input of Object.values(b.inputs)) if (input.k === 'stack') input.body.forEach(visit);
  };
  blocks.forEach(visit);
  return n;
}
