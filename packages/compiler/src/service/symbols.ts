import { BUILTIN_NAMES } from '../api/builtins';
import { animationScripts } from '../compile/animation';
import { API_BY_NAME, HAT_BY_NAME } from '../api/table';
import type { ProjectInput } from '../compile/input';
import { readOwner, type Owner } from '../compile/owner';
import { STDLIB } from '../compile/program';
import { LIST_METHODS } from '../compile/lower/calls';
import { SPRITE_COMMANDS } from '../compile/lower/sprites';
import type { Span } from '../diagnostics';
import type * as A from '../syntax/ast';
import { parse } from '../syntax/parser';

// A project-wide index of who defines and uses each name, built from the syntax tree alone
// so it still works while the file being edited has errors elsewhere.

export type SymbolKind = 'function' | 'global' | 'local' | 'param' | 'module' | 'sprite' | 'api' | 'hat';

export interface SymbolDef {
  key: string;
  name: string;
  kind: SymbolKind;
  file?: string;
  span?: Span;
  // For functions: the definition. For globals and locals: the first assignment's value.
  fn?: A.FunctionDef;
  value?: A.Expr;
  // Who the symbol belongs to, for display: "sprite Pyro", "module text", "fly()".
  where?: string;
}

export interface Occurrence {
  key: string;
  file: string;
  span: Span;
}

interface Scope {
  fn: A.FunctionDef;
  params: Set<string>;
  locals: Set<string>;
  globals: Set<string>;
}

export interface FileIndex {
  path: string;
  source: string;
  lines: string[];
  module: A.Module;
  owner: Owner;
  // "stage", "sprite:Name" or "module:name": the namespace functions live in.
  ownerKey: string;
  // "game" for scripts, "module:name" for modules: the namespace globals live in.
  globalNs: string;
  moduleName: string | null;
  // Names bound by import statements, to symbol keys.
  imports: Map<string, string>;
  hasErrors: boolean;
  // Top-level functions with the lines they cover, in order.
  functions: { def: A.FunctionDef; start: number; end: number }[];
}

export const STDLIB_MODULES: readonly string[] = [...STDLIB];

export function ownerLabel(ownerKey: string): string {
  if (ownerKey === 'stage') return 'the stage';
  if (ownerKey.startsWith('sprite:')) return `sprite ${ownerKey.slice(7)}`;
  return `module ${ownerKey.slice(7)}`;
}

export class ProjectIndex {
  readonly files = new Map<string, FileIndex>();
  readonly symbols = new Map<string, SymbolDef>();
  readonly occurrences = new Map<string, Occurrence[]>();
  readonly messages = new Set<string>();
  readonly spriteNames: Set<string>;
  readonly moduleNames: Set<string>;

  constructor(readonly input: ProjectInput) {
    this.spriteNames = new Set(input.sprites.map((s) => s.name));
    const modules = input.modules ?? {};
    this.moduleNames = new Set(Object.keys(modules));
    for (const file of [...input.scripts, ...animationScripts(input.sprites)])
      this.addFile(file.path, file.source, null);
    for (const [name, file] of Object.entries(modules)) this.addFile(file.path, file.source, name);
    for (const f of this.files.values()) this.declare(f);
    for (const f of this.files.values()) this.bindImports(f);
    for (const f of this.files.values()) new Walker(this, f).run();
  }

  private addFile(path: string, source: string, moduleName: string | null): void {
    const { module, diagnostics } = parse(source, path);
    let owner: Owner = moduleName ? { kind: 'module' } : (readOwner(source) ?? { kind: 'module' });
    if (owner.kind === 'sprite' && !this.spriteNames.has(owner.name)) owner = { kind: 'module' };
    const ownerKey =
      owner.kind === 'stage'
        ? 'stage'
        : owner.kind === 'sprite'
          ? `sprite:${owner.name}`
          : `module:${moduleName ?? ''}`;
    const body = module.body;
    const functions = body.flatMap((s, i) =>
      s.kind === 'FunctionDef' ? [{ def: s, start: s.span.line, end: (body[i + 1]?.span.line ?? Infinity) - 1 }] : [],
    );
    this.files.set(path, {
      path,
      source,
      lines: source.replace(/\r\n?/g, '\n').split('\n'),
      module,
      owner,
      ownerKey,
      globalNs: moduleName ? `module:${moduleName}` : 'game',
      moduleName,
      imports: new Map(),
      hasErrors: diagnostics.some((d) => d.severity === 'error'),
      functions,
    });
  }

  private define(def: SymbolDef): void {
    if (!this.symbols.has(def.key)) this.symbols.set(def.key, def);
  }

  // Top-level functions and globals, so uses in any file can find them.
  private declare(f: FileIndex): void {
    if (f.moduleName) {
      this.define({ key: `module:${f.moduleName}`, name: f.moduleName, kind: 'module', file: f.path });
    }
    for (const s of f.module.body) {
      if (s.kind === 'FunctionDef') {
        this.define({
          key: `fn:${f.ownerKey}:${s.name}`,
          name: s.name,
          kind: 'function',
          file: f.path,
          span: s.nameSpan,
          fn: s,
          where: ownerLabel(f.ownerKey),
        });
        for (const g of globalStatements(s.body)) {
          for (const name of g.names) {
            this.define({
              key: `global:${f.globalNs}:${name}`,
              name,
              kind: 'global',
              file: f.path,
              span: nameIn(f, g.span, name) ?? g.span,
            });
          }
        }
      } else if ((s.kind === 'Assign' || s.kind === 'AugAssign') && s.target.kind === 'Name') {
        const def: SymbolDef = {
          key: `global:${f.globalNs}:${s.target.id}`,
          name: s.target.id,
          kind: 'global',
          file: f.path,
          span: s.target.span,
        };
        if (s.value) def.value = s.value;
        this.define(def);
      }
    }
  }

  private bindImports(f: FileIndex): void {
    for (const s of f.module.body) {
      if (s.kind === 'Import') {
        for (const n of s.names) {
          if (this.moduleNames.has(n.name)) f.imports.set(n.alias ?? n.name, `module:${n.name}`);
        }
      } else if (s.kind === 'ImportFrom' && this.moduleNames.has(s.module)) {
        for (const n of s.names) {
          const key = this.memberKey(s.module, n.name);
          if (key) f.imports.set(n.alias ?? n.name, key);
        }
      }
    }
  }

  memberKey(module: string, name: string): string | null {
    for (const key of [`fn:module:${module}:${name}`, `global:module:${module}:${name}`]) {
      if (this.symbols.has(key)) return key;
    }
    return null;
  }

  // A function or block called on a sprite, like Player.take_damage().
  spriteMemberKey(sprite: string, name: string): string | null {
    const own = `fn:sprite:${sprite}:${name}`;
    if (this.symbols.has(own)) return own;
    return SPRITE_COMMANDS.includes(name) ? `api:${name}` : null;
  }

  record(file: string, key: string, span: Span): void {
    const list = this.occurrences.get(key) ?? [];
    list.push({ key, file, span });
    this.occurrences.set(key, list);
  }

  // The symbol a bare name refers to from a place in a file.
  resolve(f: FileIndex, name: string, scope: Scope | null): string | null {
    if (scope) {
      if (scope.params.has(name)) return `param:${f.path}:${scope.fn.name}:${name}`;
      if (!scope.globals.has(name) && scope.locals.has(name)) return `local:${f.path}:${scope.fn.name}:${name}`;
    }
    const imported = f.imports.get(name);
    if (imported) return imported;
    const fn = `fn:${f.ownerKey}:${name}`;
    if (this.symbols.has(fn)) return fn;
    const global = `global:${f.globalNs}:${name}`;
    if (this.symbols.has(global)) return global;
    if (this.spriteNames.has(name)) return `sprite:${name}`;
    if (API_BY_NAME.has(name) || BUILTIN_NAMES.has(name)) return `api:${name}`;
    if (STDLIB.has(name)) return `api:${name}`;
    return null;
  }

  scopeAt(f: FileIndex, line: number): Scope | null {
    const hit = f.functions.find((x) => line >= x.start && line <= x.end);
    return hit ? scopeOf(hit.def) : null;
  }

  at(file: string, line: number, col: number): Occurrence | null {
    let best: Occurrence | null = null;
    for (const list of this.occurrences.values()) {
      for (const o of list) {
        if (o.file !== file || o.span.line !== line || col < o.span.col || col > o.span.endCol) continue;
        // Prefer the occurrence the cursor is inside over one it merely touches the end of.
        if (!best || col < o.span.endCol) best = o;
      }
    }
    return best;
  }
}

export function scopeOf(fn: A.FunctionDef): Scope {
  const scope: Scope = { fn, params: new Set(fn.params.map((p) => p.name)), locals: new Set(), globals: new Set() };
  const visit = (body: A.Stmt[]) => {
    for (const s of body) {
      if ((s.kind === 'Assign' || s.kind === 'AugAssign') && s.target.kind === 'Name') scope.locals.add(s.target.id);
      else if (s.kind === 'For') scope.locals.add(s.target.id);
      else if (s.kind === 'Global') s.names.forEach((n) => scope.globals.add(n));
      if (s.kind === 'If') {
        visit(s.body);
        visit(s.orelse);
      } else if (s.kind === 'While' || s.kind === 'For') visit(s.body);
    }
  };
  visit(fn.body);
  for (const p of scope.params) scope.locals.delete(p);
  return scope;
}

function globalStatements(body: A.Stmt[]): A.Global[] {
  return body.flatMap((s): A.Global[] => {
    if (s.kind === 'Global') return [s];
    if (s.kind === 'If') return [...globalStatements(s.body), ...globalStatements(s.orelse)];
    if (s.kind === 'While' || s.kind === 'For') return globalStatements(s.body);
    return [];
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Finds where `name` is written inside a one-line span, for nodes that don't record
// a position per name (global statements, f-string fields).
function nameIn(f: FileIndex, span: Span, name: string, from = 0): Span | null {
  if (span.line !== span.endLine) return null;
  const text = f.lines[span.line - 1] ?? '';
  const re = new RegExp(`(?<![\\w.])${escapeRe(name)}(?!\\w)`, 'g');
  re.lastIndex = Math.max(span.col - 1, from);
  const m = re.exec(text);
  if (!m || m.index + name.length > span.endCol - 1) return null;
  return { line: span.line, col: m.index + 1, endLine: span.line, endCol: m.index + 1 + name.length };
}

class Walker {
  private scope: Scope | null = null;

  constructor(
    private readonly index: ProjectIndex,
    private readonly f: FileIndex,
  ) {}

  run(): void {
    for (const s of this.f.module.body) this.stmt(s);
  }

  private use(key: string | null, span: Span): void {
    if (key) this.index.record(this.f.path, key, span);
  }

  private name(id: string, span: Span, assigned = false): void {
    const key = this.index.resolve(this.f, id, this.scope);
    if (key && assigned && this.scope && (key.startsWith('local:') || key.startsWith('param:'))) {
      const def: SymbolDef = {
        key,
        name: id,
        kind: key.startsWith('local:') ? 'local' : 'param',
        file: this.f.path,
        span,
      };
      def.where = `${this.scope.fn.name}()`;
      if (!this.index.symbols.has(key)) this.index.symbols.set(key, def);
    }
    this.use(key, span);
  }

  private stmt(s: A.Stmt): void {
    switch (s.kind) {
      case 'FunctionDef': {
        for (const d of s.decorators) this.decorator(d);
        this.use(`fn:${this.f.ownerKey}:${s.name}`, s.nameSpan);
        this.scope = scopeOf(s);
        for (const p of s.params) {
          const key = `param:${this.f.path}:${s.name}:${p.name}`;
          this.index.symbols.set(key, {
            key,
            name: p.name,
            kind: 'param',
            file: this.f.path,
            span: p.span,
            where: `${s.name}()`,
          });
          this.use(key, p.span);
          if (p.annotation) this.expr(p.annotation);
        }
        if (s.returns) this.expr(s.returns);
        s.body.forEach((b) => this.stmt(b));
        this.scope = null;
        return;
      }
      case 'Assign':
      case 'AugAssign':
        if (s.target.kind === 'Name') {
          if (this.scope && s.value) this.localValue(s.target.id, s.value);
          this.name(s.target.id, s.target.span, true);
        } else this.expr(s.target);
        if (s.kind === 'Assign' && s.annotation) this.expr(s.annotation);
        if (s.value) this.expr(s.value);
        return;
      case 'For':
        this.name(s.target.id, s.target.span, true);
        this.expr(s.iter);
        s.body.forEach((b) => this.stmt(b));
        return;
      case 'If':
        this.expr(s.test);
        s.body.forEach((b) => this.stmt(b));
        s.orelse.forEach((b) => this.stmt(b));
        return;
      case 'While':
        this.expr(s.test);
        s.body.forEach((b) => this.stmt(b));
        return;
      case 'ExprStmt':
        this.expr(s.value);
        return;
      case 'Return':
        if (s.value) this.expr(s.value);
        return;
      case 'Del':
        this.expr(s.target);
        return;
      case 'Global': {
        let from = 0;
        for (const n of s.names) {
          const span = nameIn(this.f, s.span, n, from);
          if (!span) continue;
          from = span.endCol - 1;
          this.use(`global:${this.f.globalNs}:${n}`, span);
        }
        return;
      }
      case 'Import':
        for (const n of s.names) if (this.index.moduleNames.has(n.name)) this.use(`module:${n.name}`, n.span);
        return;
      case 'ImportFrom':
        for (const n of s.names) {
          const key = this.index.memberKey(s.module, n.name);
          const span = nameIn(this.f, n.span, n.name);
          if (key && span) this.use(key, span);
        }
        return;
      default:
        return;
    }
  }

  private localValue(id: string, value: A.Expr): void {
    if (!this.scope) return;
    const key = `local:${this.f.path}:${this.scope.fn.name}:${id}`;
    const def = this.index.symbols.get(key);
    if (def && !def.value) def.value = value;
  }

  private decorator(d: A.Expr): void {
    const target = d.kind === 'Call' ? d.func : d;
    if (target.kind === 'Name' && HAT_BY_NAME.has(target.id)) this.use(`hat:${target.id}`, target.span);
    if (d.kind === 'Call') {
      if (target.kind === 'Name' && target.id === 'when_i_receive' && d.args[0]?.kind === 'Str') {
        this.index.messages.add(d.args[0].value);
      }
      d.args.forEach((a) => this.expr(a));
    }
  }

  private expr(e: A.Expr): void {
    switch (e.kind) {
      case 'Name':
        this.name(e.id, e.span);
        return;
      case 'Attribute': {
        const span: Span = {
          line: e.span.endLine,
          col: e.span.endCol - e.attr.length,
          endLine: e.span.endLine,
          endCol: e.span.endCol,
        };
        if (e.object.kind === 'Name') {
          const key = this.index.resolve(this.f, e.object.id, this.scope);
          if (key?.startsWith('module:')) this.use(this.index.memberKey(key.slice(7), e.attr), span);
          else if (key?.startsWith('sprite:')) this.use(this.index.spriteMemberKey(key.slice(7), e.attr), span);
          else if (key && STDLIB.has(e.object.id)) this.use(`api:${e.object.id}.${e.attr}`, span);
          else if (key && LIST_METHODS.includes(e.attr)) this.use(`api:list.${e.attr}`, span);
        }
        this.expr(e.object);
        return;
      }
      case 'Call':
        if (e.func.kind === 'Name' && API_BY_NAME.get(e.func.id)?.params.some((p) => p.type.kind === 'broadcast')) {
          const arg = e.args[0];
          if (arg?.kind === 'Str') this.index.messages.add(arg.value);
        }
        this.expr(e.func);
        e.args.forEach((a) => this.expr(a));
        e.keywords.forEach((k) => this.expr(k.value));
        return;
      case 'Subscript':
        this.expr(e.object);
        this.expr(e.index);
        return;
      case 'BinOp':
      case 'BoolOp':
        this.expr(e.left);
        this.expr(e.right);
        return;
      case 'UnaryOp':
        this.expr(e.operand);
        return;
      case 'Compare':
        this.expr(e.left);
        e.comparators.forEach((c) => this.expr(c));
        return;
      case 'IfExp':
        this.expr(e.test);
        this.expr(e.body);
        this.expr(e.orelse);
        return;
      case 'List':
        e.elts.forEach((x) => this.expr(x));
        return;
      case 'FStr':
        this.fstring(e);
        return;
      default:
        return;
    }
  }

  // f-string fields carry the whole string's position, so find each name in the source text.
  private fstring(e: A.FStr): void {
    const text = e.span.line === e.span.endLine ? (this.f.lines[e.span.line - 1] ?? '') : '';
    let cursor = e.span.col - 1;
    for (const part of e.parts) {
      if ('kind' in part) continue;
      const at = text.indexOf(`{${part.source}`, cursor);
      if (at < 0) continue;
      const region: Span = {
        line: e.span.line,
        col: at + 2,
        endLine: e.span.line,
        endCol: at + 2 + part.source.length,
      };
      cursor = at + part.source.length;
      for (const id of names(part.expr)) {
        const key = this.index.resolve(this.f, id, this.scope);
        let from = region.col - 1;
        for (;;) {
          const span = nameIn(this.f, region, id, from);
          if (!span) break;
          this.use(key, span);
          from = span.endCol - 1;
        }
      }
    }
  }
}

function names(e: A.Expr): Set<string> {
  const out = new Set<string>();
  const visit = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      const node = v as { kind?: string; id?: string };
      if (node.kind === 'Name' && node.id) out.add(node.id);
      for (const [k, x] of Object.entries(v)) if (k !== 'span') visit(x);
    }
  };
  visit(e);
  return out;
}
