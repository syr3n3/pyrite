import { BUILTINS } from '../api/builtins';
import { ANIMATION_FOLDER } from '../compile/animation';
import { CHOICES, KEYS } from '../api/menus';
import { API, HATS, HAT_BY_NAME } from '../api/table';
import type { ApiEntry, MenuValues } from '../api/types';
import type { ProjectInput } from '../compile/input';
import { LIST_METHODS } from '../compile/lower/calls';
import { SPRITE_PROPERTIES } from '../compile/lower/expr';
import { SPRITE_COMMANDS } from '../compile/lower/sprites';
import { decoratorName, storageMarkers } from '../compile/program';
import { compileProject, type CompileResult } from '../compile/project';
import type { Diagnostic, Span } from '../diagnostics';
import type * as A from '../syntax/ast';
import { expr, formatSource } from '../syntax/format';
import { KEYWORDS } from '../syntax/tokenizer';
import { lineContext, wordBefore, type CallFrame } from './context';
import { apiDoc, builtinDoc, codeBlock, functionDoc, hatDoc, lookupDoc, markdown, type Doc } from './docs';
import { ownerLabel, ProjectIndex, STDLIB_MODULES, type FileIndex } from './symbols';

export interface ServiceInput extends ProjectInput {
  // Project-relative paths of JSON, CSV and .npy files, offered inside load_list("").
  dataFiles?: string[];
}

export interface TextEdit {
  file: string;
  span: Span;
  text: string;
}

export interface Location {
  file: string;
  span: Span;
}

export type CompletionKind =
  | 'block'
  | 'hat'
  | 'function'
  | 'variable'
  | 'module'
  | 'keyword'
  | 'snippet'
  | 'value'
  | 'sprite'
  | 'builtin'
  | 'method'
  | 'constant';

export interface CompletionItem {
  label: string;
  kind: CompletionKind;
  detail?: string;
  documentation?: string;
  insertText: string;
  snippet?: boolean;
  sortText: string;
}

export interface Completions {
  items: CompletionItem[];
  // The column where the text being completed starts; it is replaced up to the cursor.
  fromCol: number;
}

export interface HoverInfo {
  markdown: string;
  block?: string;
  span: Span;
}

export interface SignatureInfo {
  label: string;
  params: string[];
  active: number;
  doc: string;
}

export interface CodeAction {
  title: string;
  edits: TextEdit[];
}

export type RenameResult = { edits: TextEdit[] } | { error: string };

const SNIPPETS: { label: string; detail: string; body: string }[] = [
  {
    label: 'event script',
    detail: 'A script that runs when the green flag is clicked',
    body: '@when_flag_clicked\ndef ${1:start}():\n    ${0:pass}',
  },
  {
    label: 'custom block',
    detail: 'A function you can call from your scripts',
    body: 'def ${1:name}(${2}):\n    """${3:What it does.}"""\n    ${0:pass}',
  },
  {
    label: 'game loop',
    detail: 'A loop that runs every frame while the game runs',
    body: '@when_flag_clicked\ndef ${1:game_loop}():\n    while True:\n        ${0:pass}',
  },
  {
    label: 'clone pattern',
    detail: 'Spawn clones of this sprite and give each one its own script',
    body:
      '@when_flag_clicked\ndef ${1:spawn}():\n    hide()\n    while True:\n        create_clone_of("myself")\n        wait(${2:1})\n\n' +
      '@when_i_start_as_clone\ndef ${3:on_clone}():\n    show()\n    ${0:pass}',
  },
];

const STDLIB_DOCS: Record<string, string> = {
  math: "Python's math module, built into Pyrite. Trigonometry uses degrees, like Scratch.",
  random: "Python's random module, built into Pyrite.",
  time: "Python's time module. Only time.sleep() is available.",
};

const PYTHON_KEYWORDS = [...KEYWORDS].filter(
  (k) =>
    ![
      'as',
      'assert',
      'async',
      'await',
      'class',
      'except',
      'finally',
      'lambda',
      'nonlocal',
      'raise',
      'try',
      'with',
      'yield',
    ].includes(k),
);

const IDENT = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const isListValue = (v: A.Expr | undefined) =>
  v?.kind === 'List' || (v?.kind === 'Call' && v.func.kind === 'Name' && ['list', 'load_list'].includes(v.func.id));

export class LanguageService {
  private input: ServiceInput = { stage: { name: 'Stage', costumes: [], sounds: [] }, sprites: [], scripts: [] };
  private cached: ProjectIndex | null = null;
  // The last version of each file that parsed cleanly, used to find the enclosing function
  // while the current text is broken.
  private readonly lastGood = new Map<string, FileIndex>();

  update(input: ServiceInput): void {
    this.input = input;
    this.cached = null;
  }

  private get index(): ProjectIndex {
    if (!this.cached) {
      this.cached = new ProjectIndex(this.input);
      for (const f of this.cached.files.values()) if (!f.hasErrors) this.lastGood.set(f.path, f);
    }
    return this.cached;
  }

  // The real compiler's verdict, so the editor shows exactly the problems a build would hit.
  compile(): CompileResult {
    return compileProject(this.input);
  }

  format(file: string): string | null {
    const f = this.index.files.get(file);
    return f ? formatSource(f.source) : null;
  }

  // ---- Completion ----

  completions(file: string, line: number, col: number): Completions {
    const f = this.index.files.get(file);
    const empty = { items: [], fromCol: col };
    if (!f) return empty;
    const before = (f.lines[line - 1] ?? '').slice(0, col - 1);
    if (/^\s*#/.test(before)) return empty;
    const ctx = lineContext(before);
    if (ctx.inComment) return empty;
    if (ctx.string) {
      const frame = ctx.calls[ctx.calls.length - 1];
      if (!frame) return empty;
      const hat = /^\s*@/.test(before) ? frame.name : null;
      const values = this.valuesFor(f, frame, hat);
      const quote = ctx.string.quote;
      return {
        fromCol: ctx.string.startCol,
        items: values.map((v, i) => ({
          label: v,
          kind: 'value',
          insertText: v.split(quote).join(`\\${quote}`),
          sortText: String(i).padStart(4, '0'),
        })),
      };
    }

    const word = wordBefore(before);
    const fromCol = col - word.length;
    const lead = before.slice(0, before.length - word.length);
    if (/^\s*@$/.test(lead)) return { fromCol, items: HATS.filter((h) => this.allowed(f, h.only)).map(hatItem) };
    if (/\b(def|class|global|for)\s+$/.test(lead) || /\bas\s+$/.test(lead)) return empty;
    if (/^\s*import\s+$/.test(lead)) return { fromCol, items: this.moduleItems() };
    const fromImport = /^\s*from\s+([\w.]+)\s+import\s+(?:[\w, ]*,\s*)?$/.exec(lead);
    if (fromImport) return { fromCol, items: this.memberItems(f, fromImport[1] ?? '') };
    if (/^\s*from\s+$/.test(lead)) return { fromCol, items: this.moduleItems() };
    const member = /([A-Za-z_]\w*)\.$/.exec(lead);
    if (member) return { fromCol, items: this.memberItems(f, member[1] ?? '') };
    // Right after a number or a closing bracket there is nothing sensible to suggest.
    if (/[\w)\]]$/.test(lead)) return empty;
    return { fromCol, items: this.generalItems(f, line) };
  }

  private allowed(f: FileIndex, only: 'sprite' | 'stage' | undefined): boolean {
    if (!only) return true;
    return f.owner.kind === 'module' || f.owner.kind === only;
  }

  private moduleItems(): CompletionItem[] {
    return [
      ...STDLIB_MODULES.map((m) => ({
        label: m,
        kind: 'module' as const,
        detail: 'built in',
        documentation: STDLIB_DOCS[m],
        insertText: m,
        sortText: `1${m}`,
      })),
      ...[...this.index.moduleNames].map((m) => ({
        label: m,
        kind: 'module' as const,
        detail: 'project module',
        insertText: m,
        sortText: `0${m}`,
      })),
    ];
  }

  private memberItems(f: FileIndex, object: string): CompletionItem[] {
    if (STDLIB_MODULES.includes(object)) {
      return BUILTINS.filter((b) => b.name.startsWith(`${object}.`)).map((b) => {
        const d = builtinDoc(b);
        return docItem(d, d.shape === 'value' ? 'constant' : 'function', d.name.slice(object.length + 1), '1');
      });
    }
    if (this.index.moduleNames.has(object)) {
      const items: CompletionItem[] = [];
      for (const s of this.index.symbols.values()) {
        if (s.key.startsWith(`fn:module:${object}:`) && s.fn) {
          items.push(docItem(functionDoc(s.fn), 'function', s.name, '0', `module ${object}`));
        } else if (s.key.startsWith(`global:module:${object}:`)) {
          items.push({
            label: s.name,
            kind: 'variable',
            detail: `module ${object}`,
            insertText: s.name,
            sortText: `0${s.name}`,
          });
        }
      }
      return items;
    }
    const key = this.index.resolve(f, object, null) ?? '';
    if (key.startsWith('sprite:')) return this.spriteItems(key.slice(7));
    if (key.startsWith('api:')) return [];
    return LIST_METHODS.map((m) => {
      const d = lookupDoc(`list.${m}`) as Doc;
      return docItem({ ...d, snippet: d.snippet.replace(/^list\./, '') }, 'method', m, '0', 'list');
    });
  }

  private spriteItems(sprite: string): CompletionItem[] {
    const items: CompletionItem[] = Object.entries(SPRITE_PROPERTIES).map(([name, block]) => ({
      label: name,
      kind: 'variable',
      detail: `${block} of ${sprite}`,
      insertText: name,
      sortText: `0${name}`,
    }));
    items.push({
      label: 'var',
      kind: 'method',
      detail: 'Local variable',
      documentation: `Reads a Local variable of ${sprite}, or sets it when given a second value.`,
      insertText: 'var("${1:name}")',
      snippet: true,
      sortText: '0var',
    });
    for (const s of this.index.symbols.values()) {
      if (
        s.fn &&
        s.key === `fn:sprite:${sprite}:${s.name}` &&
        !s.fn.decorators.some((d) => HAT_BY_NAME.has(decoratorName(d) ?? ''))
      )
        items.push(docItem(functionDoc(s.fn), 'function', s.name, '1', ownerLabel(`sprite:${sprite}`)));
    }
    for (const e of API) {
      if (e.only !== 'stage' && SPRITE_COMMANDS.includes(e.name))
        items.push(docItem(apiDoc(e), 'block', e.name, '2', e.category));
    }
    return items;
  }

  private generalItems(f: FileIndex, line: number): CompletionItem[] {
    const items: CompletionItem[] = [];
    const seen = new Set<string>();
    const add = (item: CompletionItem) => {
      if (seen.has(item.label)) return;
      seen.add(item.label);
      items.push(item);
    };
    const scope = this.index.scopeAt(f, line) ?? this.scopeFromLastGood(f.path, line);
    if (scope) {
      const where = `${scope.fn.name}()`;
      for (const p of scope.params)
        add({ label: p, kind: 'variable', detail: `input of ${where}`, insertText: p, sortText: `0${p}` });
      for (const l of scope.locals) {
        if (!scope.globals.has(l))
          add({ label: l, kind: 'variable', detail: `local in ${where}`, insertText: l, sortText: `0${l}` });
      }
    }
    for (const s of this.index.symbols.values()) {
      // The script made from a sprite's animations is Pyrite's, not the user's.
      if (s.file?.startsWith(ANIMATION_FOLDER)) continue;
      if (s.kind === 'function' && s.key.startsWith(`fn:${f.ownerKey}:`) && s.fn) {
        add(docItem(functionDoc(s.fn), 'function', s.name, '1', ownerLabel(f.ownerKey)));
      } else if (s.kind === 'global' && s.key.startsWith(`global:${f.globalNs}:`)) {
        add({
          label: s.name,
          kind: 'variable',
          detail: isListValue(s.value) ? 'global list' : 'global variable',
          insertText: s.name,
          sortText: `1${s.name}`,
        });
      }
    }
    for (const [name] of f.imports) add({ label: name, kind: 'module', insertText: name, sortText: `1${name}` });
    for (const name of this.index.spriteNames) {
      add({ label: name, kind: 'sprite', detail: 'sprite', insertText: name, sortText: `2${name}` });
    }
    for (const e of API) if (this.allowed(f, e.only)) add(docItem(apiDoc(e), 'block', e.name, '2', e.category));
    for (const b of BUILTINS) if (!b.name.includes('.')) add(docItem(builtinDoc(b), 'builtin', b.name, '3'));
    for (const m of STDLIB_MODULES) {
      add({ label: m, kind: 'module', documentation: STDLIB_DOCS[m], insertText: m, sortText: `3${m}` });
    }
    for (const k of PYTHON_KEYWORDS) add({ label: k, kind: 'keyword', insertText: k, sortText: `4${k}` });
    for (const s of SNIPPETS) {
      add({
        label: s.label,
        kind: 'snippet',
        detail: s.detail,
        insertText: s.body,
        snippet: true,
        sortText: `5${s.label}`,
      });
    }
    return items;
  }

  private scopeFromLastGood(path: string, line: number) {
    const good = this.lastGood.get(path);
    return good ? this.index.scopeAt(good, line) : null;
  }

  private ownTarget(f: FileIndex) {
    if (f.owner.kind === 'stage') return this.input.stage;
    const owner = f.owner;
    return owner.kind === 'sprite' ? this.input.sprites.find((s) => s.name === owner.name) : undefined;
  }

  private menuValues(f: FileIndex, values: MenuValues, specials: readonly string[] = []): string[] {
    const friendly: Record<string, string> = {
      _random_: 'random position',
      _mouse_: 'mouse-pointer',
      _myself_: 'myself',
      _edge_: 'edge',
      _stage_: 'stage',
    };
    const self = f.owner.kind === 'sprite' ? f.owner.name : null;
    switch (values) {
      case 'costume':
        return (this.ownTarget(f)?.costumes ?? []).map((c) => c.name);
      case 'backdrop':
        return this.input.stage.costumes.map((c) => c.name);
      case 'sound':
        return (this.ownTarget(f)?.sounds ?? []).map((s) => s.name);
      case 'key':
        return [...KEYS];
      case 'penParam':
        return [...CHOICES.penParam.options];
      case 'target':
      case 'sprite':
        return [
          ...specials.map((s) => friendly[s] ?? s),
          ...[...this.index.spriteNames].filter((n) => n !== self || values === 'sprite'),
        ];
    }
  }

  private animationsOf(f: FileIndex): string[] {
    if (f.owner.kind !== 'sprite') return [];
    const name = f.owner.name;
    return this.input.sprites.find((s) => s.name === name)?.animations?.map((a) => a.name) ?? [];
  }

  private localsOf(sprite: string): string[] {
    const names = new Set<string>();
    for (const f of this.index.files.values()) {
      if (f.owner.kind !== 'sprite' || f.owner.name !== sprite || f.path.startsWith(ANIMATION_FOLDER)) continue;
      for (const s of f.module.body) {
        if (s.kind === 'Assign' && s.target.kind === 'Name' && storageMarkers(s.annotation).has('Local'))
          names.add(s.target.id);
      }
    }
    return [...names];
  }

  private valuesFor(f: FileIndex, frame: CallFrame, hat: string | null): string[] {
    if (hat) {
      const param = HAT_BY_NAME.get(hat)?.params[frame.arg];
      switch (param?.kind) {
        case 'key':
          return [...KEYS];
        case 'backdrop':
          return this.input.stage.costumes.map((c) => c.name);
        case 'message':
          return [...this.index.messages].sort();
        case 'greaterThan':
          return ['timer', 'loudness'];
        case 'animation':
          return this.animationsOf(f);
        default:
          return [];
      }
    }
    const [object, member] = frame.name.split('.') as [string, string | undefined];
    if (member && this.index.spriteNames.has(object)) {
      if (member === 'var') return this.localsOf(object);
      // Costume and sound names are the commanded sprite's, not this file's.
      return this.valuesFor({ ...f, owner: { kind: 'sprite', name: object } }, { ...frame, name: member }, null);
    }
    switch (frame.name) {
      case 'play_animation':
        return this.animationsOf(f);
      case 'costume':
        return this.menuValues(f, 'costume');
      case 'load_list':
        return this.input.dataFiles ?? [];
      case 'show_variable':
      case 'hide_variable':
      case 'show_list':
      case 'hide_list': {
        const lists = frame.name.endsWith('list');
        return [...this.index.symbols.values()]
          .filter(
            (s) => s.kind === 'global' && s.key.startsWith(`global:${f.globalNs}:`) && isListValue(s.value) === lists,
          )
          .map((s) => s.name);
      }
    }
    const entry: ApiEntry | undefined = API.find((e) => e.name === frame.name);
    const type = entry?.params[frame.arg]?.type;
    switch (type?.kind) {
      case 'menu':
        return this.menuValues(f, type.menu.values, type.menu.specials);
      case 'field':
        return CHOICES[type.choice].options.map((o) => o.toLowerCase());
      case 'broadcast':
        return [...this.index.messages].sort();
      default:
        return [];
    }
  }

  // ---- Hover and signatures ----

  hover(file: string, line: number, col: number): HoverInfo | null {
    const occ = this.index.at(file, line, col);
    if (!occ) return null;
    const info = this.describe(occ.key);
    return info ? { ...info, span: occ.span } : null;
  }

  private describe(key: string): { markdown: string; block?: string } | null {
    const [kind] = key.split(':', 1);
    const name = key.slice(key.lastIndexOf(':') + 1);
    if (kind === 'api' || kind === 'hat') {
      const id = key.slice(kind.length + 1);
      if (STDLIB_DOCS[id]) return { markdown: `${codeBlock(`import ${id}`)}\n\n${STDLIB_DOCS[id]}` };
      const d = lookupDoc(id);
      if (!d) return null;
      const info: { markdown: string; block?: string } = { markdown: markdown(d) };
      if (d.block) info.block = d.block;
      return info;
    }
    if (kind === 'sprite') {
      const sprite = this.input.sprites.find((s) => s.name === name);
      const costumes = sprite?.costumes.length ?? 0;
      return { markdown: `${codeBlock(name)}\n\nSprite with ${costumes} costume${costumes === 1 ? '' : 's'}.` };
    }
    const sym = this.index.symbols.get(key);
    if (!sym) return null;
    switch (sym.kind) {
      case 'function': {
        const d = functionDoc(sym.fn as A.FunctionDef);
        const hat = (sym.fn as A.FunctionDef).decorators
          .map((x) => (x.kind === 'Call' ? x.func : x))
          .find((x): x is A.Name => x.kind === 'Name' && HAT_BY_NAME.has(x.id));
        const where = sym.where ?? '';
        const extra = hat
          ? `Event script in ${where}. ${HAT_BY_NAME.get(hat.id)?.doc ?? ''}`
          : `Custom block in ${where}.`;
        return { markdown: markdown(d, extra) };
      }
      case 'module': {
        const f = sym.file ? this.index.files.get(sym.file) : undefined;
        const doc = f?.module.docstring?.trim();
        return {
          markdown: `${codeBlock(`import ${name}`)}\n\nProject module \`${sym.file ?? ''}\`.${doc ? `\n\n${doc}` : ''}`,
        };
      }
      default: {
        const shown = sym.value ? `${name} = ${expr(sym.value)}` : name;
        const list = isListValue(sym.value);
        const what =
          sym.kind === 'param'
            ? `Input of ${sym.where ?? 'this function'}.`
            : sym.kind === 'local'
              ? `Local ${list ? 'list' : 'variable'} of ${sym.where ?? 'this function'}. Each clone has its own copy.`
              : key.startsWith('global:game:')
                ? `Global ${list ? 'list' : 'variable'}, shared by every sprite and the stage.`
                : `${list ? 'List' : 'Variable'} of ${ownerLabel(key.split(':').slice(1, 3).join(':'))}.`;
        return { markdown: `${codeBlock(shown)}\n\n${what}` };
      }
    }
  }

  signatureHelp(file: string, line: number, col: number): SignatureInfo | null {
    const f = this.index.files.get(file);
    if (!f) return null;
    const ctx = lineContext((f.lines[line - 1] ?? '').slice(0, col - 1));
    const frame = [...ctx.calls].reverse().find((c) => c.name !== '');
    if (!frame) return null;
    const d = this.calleeDoc(f, frame.name, /^\s*@/.test(f.lines[line - 1] ?? ''));
    if (!d) return null;
    return { label: d.signature, params: d.params, active: frame.arg, doc: d.doc };
  }

  private calleeDoc(f: FileIndex, name: string, decorator: boolean): Doc | null {
    if (decorator) {
      const hat = HAT_BY_NAME.get(name);
      return hat ? hatDoc(hat) : null;
    }
    const dot = name.lastIndexOf('.');
    if (dot >= 0) {
      const object = name.slice(0, dot);
      const member = name.slice(dot + 1);
      if (STDLIB_MODULES.includes(object)) return lookupDoc(name);
      if (this.index.moduleNames.has(object)) {
        const fn = this.index.symbols.get(`fn:module:${object}:${member}`)?.fn;
        return fn ? functionDoc(fn) : null;
      }
      if (this.index.spriteNames.has(object)) {
        const memberKey = this.index.spriteMemberKey(object, member);
        const fn = memberKey ? this.index.symbols.get(memberKey)?.fn : undefined;
        return fn ? functionDoc(fn) : memberKey ? lookupDoc(member) : null;
      }
      return LIST_METHODS.includes(member) ? lookupDoc(`list.${member}`) : null;
    }
    const key = this.index.resolve(f, name, null);
    const fn = key ? this.index.symbols.get(key)?.fn : undefined;
    if (fn) return functionDoc(fn);
    return lookupDoc(name);
  }

  // ---- Navigation and refactoring ----

  definition(file: string, line: number, col: number): Location | null {
    const occ = this.index.at(file, line, col);
    const sym = occ ? this.index.symbols.get(occ.key) : undefined;
    if (!sym?.file) return null;
    // A module is its whole file, so its name leads to the top.
    if (sym.kind === 'module') return { file: sym.file, span: { line: 1, col: 1, endLine: 1, endCol: 1 } };
    return sym.span ? { file: sym.file, span: sym.span } : null;
  }

  references(file: string, line: number, col: number): Location[] {
    const occ = this.index.at(file, line, col);
    if (!occ || occ.key.startsWith('api:') || occ.key.startsWith('hat:')) return [];
    return (this.index.occurrences.get(occ.key) ?? []).map((o) => ({ file: o.file, span: o.span }));
  }

  rename(file: string, line: number, col: number, newName: string): RenameResult {
    const occ = this.index.at(file, line, col);
    if (!occ) return { error: 'Put the cursor on a name to rename it.' };
    const [kind] = occ.key.split(':', 1);
    if (kind === 'api' || kind === 'hat') return { error: "Pyrite's built-in blocks can't be renamed." };
    if (kind === 'sprite') return { error: 'Rename sprites in the Inspector, so their folder is renamed too.' };
    if (kind === 'module') return { error: "Rename the module's file to rename the module." };
    const sym = this.index.symbols.get(occ.key);
    if (!sym) return { error: "This name isn't defined anywhere, so there's nothing to rename." };
    const readOnly = Object.values(this.index.input.modules ?? {}).some((m) => m.readOnly && m.path === sym.file);
    if (readOnly) return { error: "This comes from one of Pyrite's libraries, so it can't be renamed." };
    const name = newName.trim();
    if (!IDENT.test(name)) return { error: `"${name}" isn't a valid Python name.` };
    if (KEYWORDS.has(name)) return { error: `"${name}" is a Python keyword.` };
    if (lookupDoc(name)) return { error: `"${name}" is already the name of a Pyrite block.` };
    if (name === sym.name) return { edits: [] };
    const clash = occ.key.slice(0, occ.key.lastIndexOf(':') + 1) + name;
    if (this.index.symbols.has(clash)) return { error: `There is already something called "${name}" here.` };
    const edits: TextEdit[] = [];
    for (const o of this.index.occurrences.get(occ.key) ?? []) {
      if (this.textAt(o.file, o.span) === sym.name) edits.push({ file: o.file, span: o.span, text: name });
    }
    return { edits };
  }

  private textAt(file: string, span: Span): string {
    const f = this.index.files.get(file);
    if (!f || span.line !== span.endLine) return '';
    return (f.lines[span.line - 1] ?? '').slice(span.col - 1, span.endCol - 1);
  }

  codeActions(d: Diagnostic): CodeAction[] {
    const actions: CodeAction[] = [];
    const suggestion = d.hint ? /^Did you mean "([^"]+)"\?$/.exec(d.hint)?.[1] : undefined;
    if (suggestion !== undefined && d.line === d.endLine) {
      const original = this.textAt(d.file, d);
      const quoted = /^(['"]).*\1$/s.exec(original);
      // Some problems cover a whole call (`mvoe(5)`); the misspelling is the name at its start.
      const name = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(original)?.[0];
      if (quoted) {
        actions.push({
          title: `Change to "${suggestion}"`,
          edits: [{ file: d.file, span: d, text: `${quoted[1]}${suggestion}${quoted[1]}` }],
        });
      } else if (name) {
        const span = { line: d.line, col: d.col, endLine: d.line, endCol: d.col + name.length };
        actions.push({ title: `Change to ${suggestion}`, edits: [{ file: d.file, span, text: suggestion }] });
      }
    }
    const renameTo = d.code === 'name-clash' && d.hint ? /^Try (\w+)/.exec(d.hint)?.[1] : undefined;
    if (renameTo) {
      const result = this.rename(d.file, d.line, d.col, renameTo);
      if ('edits' in result && result.edits.length)
        actions.push({ title: `Rename to ${renameTo}`, edits: result.edits });
    }
    return actions;
  }
}

function docItem(d: Doc, kind: CompletionKind, label: string, rank: string, detail?: string): CompletionItem {
  const item: CompletionItem = {
    label,
    kind,
    detail: detail ?? d.signature,
    documentation: markdown(d),
    insertText: d.snippet,
    snippet: d.snippet.includes('$'),
    sortText: `${rank}${label}`,
  };
  return item;
}

function hatItem(h: (typeof HATS)[number]): CompletionItem {
  const d = hatDoc(h);
  return docItem(d, 'hat', h.name, '0', h.label);
}
