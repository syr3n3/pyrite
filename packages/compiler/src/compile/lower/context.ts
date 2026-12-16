import type { DiagnosticBag, Span } from '../../diagnostics';
import type { ListSym, VariableSym } from '../../ir';
import type * as A from '../../syntax/ast';
import type { FunctionInfo, GlobalDecl, Unit } from '../program';
import { STAGE } from '../storage';
import type { TargetCompiler } from '../target';

export type Resolved =
  | { kind: 'arg'; name: string }
  | { kind: 'var'; sym: VariableSym }
  | { kind: 'list'; sym: ListSym }
  | { kind: 'function'; info: FunctionInfo }
  | { kind: 'module'; module: string }
  | { kind: 'sprite'; name: string }
  | { kind: 'stage' }
  | { kind: 'unknown' };

export interface LoopFrame {
  breakFlag: VariableSym | null;
  continueFlag: VariableSym | null;
}

export type ValueType = 'number' | 'string' | 'bool' | 'unknown';

// A script made by the compiler: the name its temporaries use, and values handed to it.
export interface Generated {
  name: string;
  vars: ReadonlyMap<string, VariableSym>;
}

// Everything the lowering of one function body needs: where names resolve,
// which loop a break belongs to, and fresh temporaries.
export class FnContext {
  readonly loops: LoopFrame[] = [];
  private temps = 0;
  private readonly typeCache = new Map<string, ValueType>();

  constructor(
    readonly target: TargetCompiler,
    readonly unit: Unit,
    readonly fn: FunctionInfo | null,
    readonly bag: DiagnosticBag,
    private readonly generated: Generated | null = null,
  ) {}

  get program() {
    return this.target.project.program;
  }

  get storage() {
    return this.target.project.storage;
  }

  // Locals and temporaries are "for this sprite only" in sprites, so clones each get their own.
  get localOwner(): string {
    return this.target.isStage ? STAGE : this.target.name;
  }

  private localName(name: string): string {
    const base = this.generated?.name ?? this.fn?.qualified ?? 'init';
    return `${base}.${name}`;
  }

  temp(): VariableSym {
    this.temps++;
    return this.storage.variable(this.localOwner, this.localName(`tmp#${this.temps}`), '');
  }

  flag(kind: 'break' | 'continue'): VariableSym {
    this.temps++;
    return this.storage.variable(this.localOwner, this.localName(`${kind}#${this.temps}`), 0);
  }

  returnVar(info: FunctionInfo): VariableSym {
    return this.storage.variable(this.localOwner, `${info.qualified}.return`, '');
  }

  resolve(name: string): Resolved {
    const passed = this.generated?.vars.get(name);
    if (passed) return { kind: 'var', sym: passed };
    const fn = this.fn;
    if (fn) {
      if (fn.params.includes(name) && !fn.assignedParams.has(name)) return { kind: 'arg', name };
      if (fn.locals.has(name) || fn.assignedParams.has(name)) {
        if (fn.localLists.has(name))
          return { kind: 'list', sym: this.storage.list(this.localOwner, this.localName(name)) };
        return { kind: 'var', sym: this.storage.variable(this.localOwner, this.localName(name)) };
      }
    }
    const global = this.lookupGlobal(name);
    if (global) return global;
    if (fn?.globals.has(name) || this.declaredGlobalElsewhere(name))
      return { kind: 'var', sym: this.globalVariable(name) };

    const imported = this.unit.imports.get(name);
    if (imported?.kind === 'module') return { kind: 'module', module: imported.module };
    if (imported?.kind === 'member') return this.resolveMember(imported.module, imported.member);

    const own = this.target.findFunction(this.unit, name);
    if (own) return { kind: 'function', info: own };
    if (this.program.spriteNames.has(name)) return { kind: 'sprite', name };
    if (name === 'Stage') return { kind: 'stage' };
    return { kind: 'unknown' };
  }

  // What `x` or `module.x` refers to. Anything else is unknown.
  resolveExpr(e: A.Expr): Resolved {
    if (e.kind === 'Name') return this.resolve(e.id);
    if (e.kind === 'Attribute' && e.object.kind === 'Name') {
      const object = this.resolve(e.object.id);
      if (object.kind === 'module') return this.resolveMember(object.module, e.attr);
    }
    return { kind: 'unknown' };
  }

  resolveMember(module: string, member: string): Resolved {
    const fn = this.program.functions.get(`module:${module}`)?.get(member);
    if (fn) return { kind: 'function', info: fn };
    const decl = this.program.moduleGlobals.get(module)?.get(member);
    if (decl) return this.declSymbol(decl);
    return { kind: 'unknown' };
  }

  private lookupGlobal(name: string): Resolved | null {
    const unit = this.unit;
    if (unit.moduleName) {
      const decl = this.program.moduleGlobals.get(unit.moduleName)?.get(name);
      return decl ? this.declSymbol(decl) : null;
    }
    if (unit.owner.kind === 'sprite') {
      const decl = this.program.spriteLocals.get(unit.owner.name)?.get(name);
      if (decl) return this.declSymbol(decl);
    }
    const decl = this.program.gameGlobals.get(name);
    return decl ? this.declSymbol(decl) : null;
  }

  declSymbol(decl: GlobalDecl): Resolved {
    const sym = this.storage.declare(decl);
    return sym.kind === 'list' ? { kind: 'list', sym } : { kind: 'var', sym };
  }

  private declaredGlobalElsewhere(name: string): boolean {
    for (const fns of this.program.functions.values()) {
      for (const info of fns.values()) {
        if (info.unit.moduleName === this.unit.moduleName && info.globals.has(name)) return true;
      }
    }
    return false;
  }

  // A `global x` for a name never set at the top of a file still creates a global, as in Python,
  // and every file sharing that namespace can then read it.
  private globalVariable(name: string): VariableSym {
    const prefixed = this.unit.moduleName ? `${this.unit.moduleName}.${name}` : name;
    return this.storage.variable(STAGE, prefixed);
  }

  error(span: Span, code: string, message: string, hint?: string): void {
    this.bag.error(span, code, message, hint);
  }

  warning(span: Span, code: string, message: string, hint?: string): void {
    this.bag.warning(span, code, message, hint);
  }

  // A small, conservative type inference: enough to tell `a + b` on text (join) from
  // numbers (add), and to know when a variable only ever holds True or False.
  typeOf(e: A.Expr, seen: Set<string> = new Set()): ValueType {
    switch (e.kind) {
      case 'Num':
        return 'number';
      case 'Str':
      case 'FStr':
        return 'string';
      case 'Bool':
      case 'Compare':
      case 'BoolOp':
        return 'bool';
      case 'UnaryOp':
        return e.op === 'not' ? 'bool' : 'number';
      case 'BinOp':
        if (e.op === '+') {
          const l = this.typeOf(e.left, seen);
          const r = this.typeOf(e.right, seen);
          if (l === 'string' || r === 'string') return 'string';
          if (l === 'unknown' && r === 'unknown') return 'unknown';
        }
        return 'number';
      case 'IfExp': {
        const a = this.typeOf(e.body, seen);
        return a === this.typeOf(e.orelse, seen) ? a : 'unknown';
      }
      case 'Name':
        return this.typeOfName(e.id, seen);
      case 'Attribute': {
        const object = e.object.kind === 'Name' ? this.resolve(e.object.id) : null;
        const unit = object?.kind === 'module' ? this.program.modules.get(object.module) : undefined;
        return unit ? this.target.context(unit, null).typeOfName(e.attr, seen) : 'unknown';
      }
      case 'Subscript':
        return this.typeOf(e.object, seen) === 'string' ? 'string' : 'unknown';
      case 'Call': {
        const builtin = callType(e);
        if (builtin !== 'unknown') return builtin;
        const callee = this.calleeOf(e);
        return callee ? this.returnType(callee, seen) : 'unknown';
      }
      default:
        return 'unknown';
    }
  }

  private calleeOf(call: A.Call): FunctionInfo | null {
    const r = this.resolveExpr(call.func);
    return r.kind === 'function' ? r.info : null;
  }

  // The type every `return` in a function agrees on, judged in the function's own scope.
  private returnType(info: FunctionInfo, seen: Set<string>): ValueType {
    const key = `return:${info.qualified}`;
    const cached = this.typeCache.get(key);
    if (cached) return cached;
    if (seen.has(key)) return 'unknown';
    seen.add(key);
    const scope = this.target.context(info.unit, info);
    let result: ValueType | null = null;
    for (const value of returnValues(info.def.body)) {
      const t = scope.typeOf(value, seen);
      result = result === null || result === t ? t : 'unknown';
    }
    const final = result ?? 'unknown';
    this.typeCache.set(key, final);
    return final;
  }

  private typeOfName(name: string, seen: Set<string>): ValueType {
    const resolved = this.resolve(name);
    if (resolved.kind !== 'var') return 'unknown';
    const key = resolved.sym.id;
    const cached = this.typeCache.get(key);
    if (cached) return cached;
    if (seen.has(key)) return 'unknown';
    seen.add(key);
    let result: ValueType | null = null;
    for (const v of this.assignmentsTo(name)) {
      const t = typeof v === 'string' ? v : this.typeOf(v, seen);
      if (result === null) result = t;
      else if (result !== t) result = result === 'string' || t === 'string' ? 'string' : 'unknown';
    }
    const final = result ?? 'unknown';
    this.typeCache.set(key, final);
    return final;
  }

  // Every value assigned to `name` in the scope it resolves to here.
  private assignmentsTo(name: string): (A.Expr | ValueType)[] {
    const fn = this.fn;
    if (fn && (fn.locals.has(name) || fn.assignedParams.has(name))) {
      const out = collectAssignments(fn.def.body, name);
      if (fn.assignedParams.has(name)) out.push('unknown');
      return out;
    }
    const out: (A.Expr | ValueType)[] = [];
    for (const unit of this.program.units) {
      if (unit.moduleName !== this.unit.moduleName) continue;
      out.push(...collectAssignments(unit.ast.body, name));
    }
    for (const fns of this.program.functions.values()) {
      for (const info of fns.values()) {
        if (info.unit.moduleName === this.unit.moduleName && info.globals.has(name)) {
          out.push(...collectAssignments(info.def.body, name));
        }
      }
    }
    return out;
  }
}

function returnValues(body: A.Stmt[]): A.Expr[] {
  const out: A.Expr[] = [];
  for (const s of body) {
    if (s.kind === 'Return' && s.value) out.push(s.value);
    else if (s.kind === 'If') out.push(...returnValues(s.body), ...returnValues(s.orelse));
    else if (s.kind === 'While' || s.kind === 'For') out.push(...returnValues(s.body));
  }
  return out;
}

function collectAssignments(body: A.Stmt[], name: string): (A.Expr | ValueType)[] {
  const out: (A.Expr | ValueType)[] = [];
  const visit = (stmts: A.Stmt[]) => {
    for (const s of stmts) {
      if (s.kind === 'Assign' && s.target.kind === 'Name' && s.target.id === name && s.value) out.push(s.value);
      else if (s.kind === 'AugAssign' && s.target.kind === 'Name' && s.target.id === name) {
        out.push(s.op === '+' ? { kind: 'BinOp', op: '+', left: s.target, right: s.value, span: s.span } : 'number');
      } else if (s.kind === 'For' && s.target.id === name) {
        const isRange = s.iter.kind === 'Call' && s.iter.func.kind === 'Name' && s.iter.func.id === 'range';
        out.push(isRange ? 'number' : 'unknown');
      }
      if (s.kind === 'If') {
        visit(s.body);
        visit(s.orelse);
      } else if (s.kind === 'While' || s.kind === 'For') visit(s.body);
    }
  };
  visit(body);
  return out;
}

const STRING_CALLS = new Set([
  'str',
  'join',
  'input',
  'answer',
  'username',
  'letter_of',
  'costume_name',
  'backdrop_name',
]);
const NUMBER_CALLS = new Set([
  'len',
  'abs',
  'round',
  'int',
  'float',
  'min',
  'max',
  'x_position',
  'y_position',
  'direction',
  'size',
  'volume',
  'mouse_x',
  'mouse_y',
  'timer',
  'loudness',
  'pick_random',
  'costume_number',
  'backdrop_number',
  'costume',
  'days_since_2000',
  'distance_to',
  'current',
]);
const BOOL_CALLS = new Set(['touching', 'touching_color', 'color_is_touching_color', 'key_pressed', 'mouse_down']);

function callType(e: A.Call): ValueType {
  const f = e.func;
  if (f.kind === 'Name') {
    if (STRING_CALLS.has(f.id)) return 'string';
    if (NUMBER_CALLS.has(f.id)) return 'number';
    if (BOOL_CALLS.has(f.id)) return 'bool';
  }
  if (f.kind === 'Attribute' && f.object.kind === 'Name' && (f.object.id === 'math' || f.object.id === 'random')) {
    return f.attr === 'choice' ? 'unknown' : 'number';
  }
  return 'unknown';
}
