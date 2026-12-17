import { API_BY_NAME, HAT_BY_NAME } from '../api/table';
import { ANIMATION_FOLDER, animationScripts } from './animation';
import { BUILTIN_NAMES } from '../api/builtins';
import { DiagnosticBag, type Diagnostic, type Span } from '../diagnostics';
import type { ScalarValue } from '../ir';
import type * as A from '../syntax/ast';
import { parse } from '../syntax/parser';
import type { ProjectInput, SourceFile } from './input';
import { RAW_BLOCK, RAW_HAT } from './lower/raw';
import { readOwner, type Owner } from './owner';
import { didYouMean } from './suggest';

export type ImportTarget = { kind: 'module'; module: string } | { kind: 'member'; module: string; member: string };

export interface Unit {
  path: string;
  owner: Owner;
  // Set for importable modules: the name used in `import name`.
  moduleName: string | null;
  ast: A.Module;
  imports: Map<string, ImportTarget>;
  // Top-level statements that aren't declarations: they run once when the game starts.
  initCode: A.Stmt[];
}

export type StorageKind = 'variable' | 'list';

export interface GlobalDecl {
  name: string;
  kind: StorageKind;
  cloud: boolean;
  spriteLocal: boolean;
  initial: ScalarValue | ScalarValue[];
  unit: Unit;
  span: Span;
  // Set when the initial value came from load_list(path).
  dataPath?: string;
}

// A top-level variable or list as the Inspector shows it.
export interface Declaration {
  name: string;
  kind: StorageKind;
  // The sprite a Local[...] belongs to, or null for a global.
  sprite: string | null;
  cloud: boolean;
  // Lists carry only their first few items; `length` is the full count.
  initial: ScalarValue | ScalarValue[];
  length?: number;
  dataPath?: string;
  file: string;
  line: number;
  col: number;
}

const PREVIEW_ITEMS = 20;

export interface FunctionInfo {
  def: A.FunctionDef;
  unit: Unit;
  // Name used in proccodes and mangled locals: `draw` or `text.draw`.
  qualified: string;
  isEvent: boolean;
  warp: boolean;
  params: string[];
  // Parameters the body assigns to. Scratch inputs are read-only, so these get copied into locals.
  assignedParams: Set<string>;
  locals: Set<string>;
  localLists: Set<string>;
  globals: Set<string>;
  returnsValue: boolean;
}

export const SPECIAL_DECORATORS = new Set(['no_refresh']);
const MAX_CLOUD_VARIABLES = 10;
const LIST_FACTORIES = new Set(['load_list', 'list']);

export class Program {
  readonly units: Unit[] = [];
  readonly modules = new Map<string, Unit>();
  readonly gameGlobals = new Map<string, GlobalDecl>();
  readonly spriteLocals = new Map<string, Map<string, GlobalDecl>>();
  readonly moduleGlobals = new Map<string, Map<string, GlobalDecl>>();
  // Functions keyed by owner: "stage", "sprite:Name" or "module:name".
  readonly functions = new Map<string, Map<string, FunctionInfo>>();
  readonly diagnostics: Diagnostic[] = [];
  readonly spriteNames: Set<string>;

  constructor(readonly input: ProjectInput) {
    this.spriteNames = new Set(input.sprites.map((s) => s.name));
    for (const file of [...input.scripts, ...animationScripts(input.sprites)]) this.addUnit(file, null);
    this.loadImports();
    for (const unit of this.units) this.collect(unit);
    this.warnShadowedGlobals();
    this.limitCloudVariables();
  }

  private limitCloudVariables(): void {
    const cloud = [this.gameGlobals, ...this.moduleGlobals.values()]
      .flatMap((m) => [...m.values()])
      .filter((d) => d.cloud);
    for (const extra of cloud.slice(MAX_CLOUD_VARIABLES)) {
      const bag = new DiagnosticBag(extra.unit.path);
      bag.error(
        extra.span,
        'cloud-count',
        `A Scratch project can have ${MAX_CLOUD_VARIABLES} cloud variables, and this is number ${cloud.indexOf(extra) + 1}.`,
        'Pack several values into the digits of one variable, or make this an ordinary global.',
      );
      this.diagnostics.push(...bag.items);
    }
  }

  private addUnit(file: SourceFile, moduleName: string | null): Unit {
    const bag = new DiagnosticBag(file.path);
    const { module, diagnostics } = parse(file.source, file.path);
    this.diagnostics.push(...diagnostics);
    let owner: Owner = readOwner(file.source) ?? { kind: 'module' };
    if (moduleName) owner = { kind: 'module' };
    else if (owner.kind === 'sprite' && !this.spriteNames.has(owner.name)) {
      const hint = didYouMean(owner.name, [...this.spriteNames]);
      bag.error(
        { line: 1, col: 1, endLine: 1, endCol: 2 },
        'unknown-owner',
        `There is no sprite called "${owner.name}".`,
        hint,
      );
      owner = { kind: 'module' };
    }
    const unit: Unit = { path: file.path, owner, moduleName, ast: module, imports: new Map(), initCode: [] };
    this.diagnostics.push(...bag.items);
    this.units.push(unit);
    if (moduleName) this.modules.set(moduleName, unit);
    return unit;
  }

  // Follows import statements to pull in project modules and libraries on demand.
  private loadImports(): void {
    const available = this.input.modules ?? {};
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i] as Unit;
      const bag = new DiagnosticBag(unit.path);
      for (const stmt of unit.ast.body) {
        if (stmt.kind !== 'Import' && stmt.kind !== 'ImportFrom') continue;
        const requested =
          stmt.kind === 'Import'
            ? stmt.names.map((n) => ({ module: n.name, span: n.span }))
            : [{ module: stmt.module, span: stmt.span }];
        for (const { module, span } of requested) {
          if (STDLIB.has(module) || this.modules.has(module)) continue;
          const file = available[module];
          if (!file) {
            const hint = didYouMean(module, Object.keys(available));
            bag.error(
              span,
              'unknown-module',
              `There is no module called "${module}" in this project or its libraries.`,
              hint,
            );
            continue;
          }
          this.addUnit(file, module);
        }
        // math, random and time are built in under their own names, so importing them binds nothing.
        if (stmt.kind === 'Import') {
          for (const n of stmt.names) {
            if (!STDLIB.has(n.name)) unit.imports.set(n.alias ?? n.name, { kind: 'module', module: n.name });
            else if (n.alias && n.alias !== n.name)
              bag.error(
                n.span,
                'stdlib-alias',
                `"import ${n.name} as ${n.alias}" isn't supported.`,
                `Write "import ${n.name}" and use ${n.name}.something.`,
              );
          }
        } else if (STDLIB.has(stmt.module)) {
          const first = stmt.names[0]?.name ?? 'name';
          bag.error(
            stmt.span,
            'stdlib-from-import',
            `"from ${stmt.module} import ..." isn't supported.`,
            `Write "import ${stmt.module}" and call ${stmt.module}.${first}(...).`,
          );
        } else {
          for (const n of stmt.names) {
            unit.imports.set(n.alias ?? n.name, { kind: 'member', module: stmt.module, member: n.name });
          }
        }
      }
      this.diagnostics.push(...bag.items);
    }
  }

  // Every global, list and sprite-local declared in the project, for the Inspector.
  declarations(): Declaration[] {
    const maps = [this.gameGlobals, ...this.spriteLocals.values(), ...this.moduleGlobals.values()];
    return maps
      .flatMap((m) => [...m.values()])
      .filter((d) => !d.unit.path.startsWith(ANIMATION_FOLDER))
      .map((d) => {
        const { owner, moduleName, path } = d.unit;
        const initial = Array.isArray(d.initial) ? d.initial.slice(0, PREVIEW_ITEMS) : d.initial;
        const out: Declaration = {
          name: moduleName ? `${moduleName}.${d.name}` : d.name,
          kind: d.kind,
          sprite: d.spriteLocal && owner.kind === 'sprite' ? owner.name : null,
          cloud: d.cloud,
          initial,
          file: path,
          line: d.span.line,
          col: d.span.col,
        };
        if (Array.isArray(d.initial)) out.length = d.initial.length;
        if (d.dataPath) out.dataPath = d.dataPath;
        return out;
      });
  }

  ownerKey(unit: Unit): string {
    if (unit.moduleName) return `module:${unit.moduleName}`;
    if (unit.owner.kind === 'stage') return 'stage';
    if (unit.owner.kind === 'sprite') return `sprite:${unit.owner.name}`;
    return 'module:';
  }

  functionsOf(key: string): Map<string, FunctionInfo> {
    let map = this.functions.get(key);
    if (!map) {
      map = new Map();
      this.functions.set(key, map);
    }
    return map;
  }

  private globalsFor(unit: Unit): Map<string, GlobalDecl> {
    if (!unit.moduleName) return this.gameGlobals;
    let map = this.moduleGlobals.get(unit.moduleName);
    if (!map) {
      map = new Map();
      this.moduleGlobals.set(unit.moduleName, map);
    }
    return map;
  }

  private collect(unit: Unit): void {
    const bag = new DiagnosticBag(unit.path);
    const fns = this.functionsOf(this.ownerKey(unit));
    for (const stmt of unit.ast.body) {
      switch (stmt.kind) {
        case 'FunctionDef':
          this.collectFunction(unit, stmt, fns, bag);
          break;
        case 'Import':
        case 'ImportFrom':
          break;
        case 'Global':
          bag.warning(stmt.span, 'global-at-top-level', "'global' only has an effect inside a function.");
          break;
        case 'Assign':
          if (stmt.target.kind === 'Name') this.collectGlobal(unit, stmt, stmt.target, bag);
          else unit.initCode.push(stmt);
          break;
        default:
          unit.initCode.push(stmt);
      }
    }
    this.diagnostics.push(...bag.items);
  }

  private collectGlobal(unit: Unit, stmt: A.Assign, target: A.Name, bag: DiagnosticBag): void {
    const markers = storageMarkers(stmt.annotation);
    const isListValue = stmt.value ? isListExpr(stmt.value) : false;
    const name = target.id;
    checkUserName(name, target.span, 'variable', bag);

    if (markers.has('Local') && unit.owner.kind !== 'sprite') {
      bag.error(
        stmt.span,
        'local-outside-sprite',
        'Local[...] variables belong to one sprite, but this file is not attached to a sprite.',
        'Pick a sprite as the owner of this script, or remove Local[...] to make a global.',
      );
    }
    if (markers.has('Cloud') && isListValue) {
      bag.error(stmt.span, 'cloud-list', 'Scratch cloud variables hold numbers only, not lists.');
    }

    const decl: GlobalDecl = {
      name,
      kind: isListValue ? 'list' : 'variable',
      cloud: markers.has('Cloud'),
      spriteLocal: markers.has('Local') && unit.owner.kind === 'sprite',
      initial: isListValue ? [] : 0,
      unit,
      span: target.span,
    };

    const value = stmt.value;
    let constant = false;
    if (value) {
      const literal = literalValue(value);
      if (literal !== undefined) {
        decl.initial = literal;
        constant = true;
      } else if (value.kind === 'Call' && value.func.kind === 'Name' && value.func.id === 'load_list') {
        const path = value.args[0];
        if (path?.kind !== 'Str' || value.args.length !== 1) {
          bag.error(
            value.span,
            'load-list-path',
            'load_list() needs one file path written in quotes.',
            'For example: load_list("assets/level1.json")',
          );
        } else {
          const data = this.input.data?.[path.value];
          if (!data) {
            const reason = this.input.dataErrors?.[path.value];
            if (reason) bag.error(path.span, 'load-list-invalid', `"${path.value}" couldn't be read: ${reason}`);
            else
              bag.error(
                path.span,
                'load-list-missing',
                `The data file "${path.value}" wasn't found.`,
                'Put the file in assets/ and check the spelling of the path.',
              );
          } else {
            decl.initial = data;
            decl.dataPath = path.value;
            constant = true;
          }
        }
      }
    }
    if (decl.cloud) {
      if (typeof decl.initial !== 'number') {
        bag.error(
          stmt.span,
          'cloud-number',
          'Scratch cloud variables can only hold numbers.',
          'Start it at a number, like 0.',
        );
      }
    }

    const scope = decl.spriteLocal ? this.spriteLocalsOf((unit.owner as { name: string }).name) : this.globalsFor(unit);
    const existing = scope.get(name);
    if (existing) {
      if (existing.kind !== decl.kind) {
        bag.error(
          stmt.span,
          'global-kind-changed',
          `"${name}" is a ${existing.kind} elsewhere, so it can't also be a ${decl.kind}.`,
        );
      }
      if (constant && existing.unit !== unit) {
        bag.warning(
          stmt.span,
          'global-redefined',
          `"${name}" is also set at the top of ${existing.unit.path}. Both run when the game starts.`,
        );
      }
    } else {
      scope.set(name, decl);
    }
    // Literal values become the initial value in project.json. They are also set again when
    // the game starts, because Scratch keeps whatever value a variable had when the game stopped.
    // Keeping it is the point of Saved and Cloud variables, so those are left alone.
    if (!markers.has('Saved') && !markers.has('Cloud')) unit.initCode.push(stmt);
    else if (stmt.value && !constant) {
      bag.error(
        stmt.value.span,
        'saved-start',
        `"${name}" keeps its value between games, so it needs a plain starting value.`,
        'Start it at a number, text or a list written out, and change it from a script.',
      );
    }
  }

  spriteLocalsOf(sprite: string): Map<string, GlobalDecl> {
    let map = this.spriteLocals.get(sprite);
    if (!map) {
      map = new Map();
      this.spriteLocals.set(sprite, map);
    }
    return map;
  }

  private collectFunction(unit: Unit, def: A.FunctionDef, fns: Map<string, FunctionInfo>, bag: DiagnosticBag): void {
    const decoratorNames = def.decorators.map(decoratorName);
    const isEvent = decoratorNames.some((n) => n !== null && !SPECIAL_DECORATORS.has(n));
    if (!isEvent) checkUserName(def.name, def.nameSpan, 'function', bag);

    if (isEvent && def.params.length) {
      bag.error(
        def.nameSpan,
        'event-params',
        "Event scripts can't take inputs.",
        'Remove the inputs, or drop the @when_... line to make this a custom block you can call.',
      );
    }
    if (isEvent && decoratorNames.includes('no_refresh')) {
      bag.error(
        def.span,
        'no-refresh-event',
        '@no_refresh only works on custom blocks, not on event scripts.',
        'Move the work into a custom block marked @no_refresh and call it from the event.',
      );
    }
    for (let i = 0; i < def.decorators.length; i++) {
      const name = decoratorNames[i] ?? null;
      const deco = def.decorators[i] as A.Expr;
      if (name === null) {
        bag.error(deco.span, 'bad-decorator', 'Decorators must be a name like @when_flag_clicked.');
      } else if (!HAT_BY_NAME.has(name) && name !== RAW_HAT && !SPECIAL_DECORATORS.has(name)) {
        const hint = didYouMean(name, [...HAT_BY_NAME.keys(), ...SPECIAL_DECORATORS]);
        bag.error(deco.span, 'unknown-decorator', `@${name} isn't an event Pyrite knows.`, hint);
      }
    }

    const qualified = unit.moduleName ? `${unit.moduleName}.${def.name}` : def.name;
    const params = def.params.map((p) => p.name);
    const scan = scanBody(def.body);
    for (const g of scan.globals) scan.assigned.delete(g);
    const assignedParams = new Set(params.filter((p) => scan.assigned.has(p)));
    for (const p of params) scan.assigned.delete(p);

    const info: FunctionInfo = {
      def,
      unit,
      qualified,
      isEvent,
      warp: decoratorNames.includes('no_refresh'),
      params,
      assignedParams,
      locals: scan.assigned,
      localLists: new Set([...scan.lists].filter((n) => scan.assigned.has(n))),
      globals: scan.globals,
      returnsValue: scan.returnsValue,
    };

    if (isEvent && info.returnsValue) {
      bag.error(
        def.span,
        'event-return-value',
        'Event scripts have nobody to return a value to.',
        'Use a plain return to stop the script, or set a global variable.',
      );
    }

    const key = isEvent ? `${def.name}@${def.span.line}` : def.name;
    if (!isEvent && fns.has(key)) {
      const other = fns.get(key) as FunctionInfo;
      bag.error(
        def.nameSpan,
        'duplicate-function',
        `There are two functions called ${def.name}() here; the other is in ${other.unit.path} line ${other.def.span.line}.`,
        'Rename one of them.',
      );
      return;
    }
    fns.set(key, info);
  }

  // A classic Python surprise: assigning to a global inside a function makes a new local.
  // Runs after every file is collected, since the global may be declared in another file.
  private warnShadowedGlobals(): void {
    for (const fns of this.functions.values()) {
      for (const info of fns.values()) {
        const globals = info.unit.moduleName ? this.moduleGlobals.get(info.unit.moduleName) : this.gameGlobals;
        const sprite = info.unit.owner.kind === 'sprite' ? this.spriteLocals.get(info.unit.owner.name) : undefined;
        const bag = new DiagnosticBag(info.unit.path);
        for (const name of info.locals) {
          if (!globals?.has(name) && !sprite?.has(name)) continue;
          bag.warning(
            findAssignment(info.def.body, name) ?? info.def.nameSpan,
            'local-shadows-global',
            `This makes a new variable "${name}" that only exists inside ${info.def.name}(), separate from the global "${name}".`,
            `If you meant to change the global, add "global ${name}" as the first line of ${info.def.name}().`,
          );
        }
        this.diagnostics.push(...bag.items);
      }
    }
  }
}

export function decoratorName(deco: A.Expr): string | null {
  const f = deco.kind === 'Call' ? deco.func : deco;
  return f.kind === 'Name' ? f.id : null;
}

export type StorageMarker = 'Local' | 'Cloud' | 'Saved';
const STORAGE_MARKERS: readonly string[] = ['Local', 'Cloud', 'Saved'] satisfies StorageMarker[];

// The markers in an annotation, which can be nested: `hp: Local[Saved[int]] = 3`.
export function storageMarkers(annotation: A.Expr | undefined): Set<StorageMarker> {
  const markers = new Set<StorageMarker>();
  let e = annotation;
  while (e) {
    const base: A.Expr = e.kind === 'Subscript' ? e.object : e;
    if (base.kind === 'Name' && STORAGE_MARKERS.includes(base.id)) markers.add(base.id as StorageMarker);
    e = e.kind === 'Subscript' ? e.index : undefined;
  }
  return markers;
}

export function isListExpr(e: A.Expr): boolean {
  return e.kind === 'List' || (e.kind === 'Call' && e.func.kind === 'Name' && LIST_FACTORIES.has(e.func.id));
}

export function literalValue(e: A.Expr): ScalarValue | ScalarValue[] | undefined {
  switch (e.kind) {
    case 'Num':
      return e.value;
    case 'Str':
      return e.value;
    case 'Bool':
      return e.value;
    case 'None':
      return '';
    case 'List': {
      const items: ScalarValue[] = [];
      for (const elt of e.elts) {
        const v = literalValue(elt);
        if (v === undefined || Array.isArray(v)) return undefined;
        items.push(v);
      }
      return items;
    }
    default:
      return undefined;
  }
}

export const STDLIB: ReadonlySet<string> = new Set(['math', 'random', 'time']);
const RESERVED_NAMES = new Set([
  ...API_BY_NAME.keys(),
  ...BUILTIN_NAMES,
  ...HAT_BY_NAME.keys(),
  'math',
  'random',
  'Local',
  'Cloud',
  'Saved',
  RAW_BLOCK,
  RAW_HAT,
]);

function checkUserName(name: string, span: Span, what: 'function' | 'variable', bag: DiagnosticBag): void {
  if (!RESERVED_NAMES.has(name)) return;
  if (what === 'function') {
    bag.error(
      span,
      'name-clash',
      `${name} is already the name of a Scratch block, so your function needs a different name.`,
      `Try ${name}_custom or a name that says what it does.`,
    );
  } else {
    bag.warning(
      span,
      'name-clash',
      `The variable "${name}" has the same name as the block ${name}(), which can be confusing.`,
      'Pick a different name for the variable.',
    );
  }
}

interface BodyScan {
  assigned: Set<string>;
  lists: Set<string>;
  globals: Set<string>;
  returnsValue: boolean;
}

function scanBody(body: A.Stmt[]): BodyScan {
  const scan: BodyScan = { assigned: new Set(), lists: new Set(), globals: new Set(), returnsValue: false };
  const visit = (stmts: A.Stmt[]) => {
    for (const s of stmts) {
      switch (s.kind) {
        case 'Assign':
          if (s.target.kind === 'Name') {
            scan.assigned.add(s.target.id);
            if (s.value && isListExpr(s.value)) scan.lists.add(s.target.id);
          }
          break;
        case 'AugAssign':
          if (s.target.kind === 'Name') scan.assigned.add(s.target.id);
          break;
        case 'For':
          scan.assigned.add(s.target.id);
          visit(s.body);
          break;
        case 'If':
          visit(s.body);
          visit(s.orelse);
          break;
        case 'While':
          visit(s.body);
          break;
        case 'Global':
          s.names.forEach((n) => scan.globals.add(n));
          break;
        case 'Return':
          if (s.value) scan.returnsValue = true;
          break;
      }
    }
  };
  visit(body);
  return scan;
}

function findAssignment(body: A.Stmt[], name: string): Span | undefined {
  for (const s of body) {
    if ((s.kind === 'Assign' || s.kind === 'AugAssign') && s.target.kind === 'Name' && s.target.id === name) {
      return s.target.span;
    }
    if (s.kind === 'For' && s.target.id === name) return s.target.span;
    const nested = s.kind === 'If' ? [...s.body, ...s.orelse] : s.kind === 'While' || s.kind === 'For' ? s.body : [];
    const found = findAssignment(nested, name);
    if (found) return found;
  }
  return undefined;
}
