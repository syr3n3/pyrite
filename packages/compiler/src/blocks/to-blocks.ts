import { API_BY_NAME, HAT_BY_NAME } from '../api/table';
import type { ApiEntry, ApiParam } from '../api/types';
import type * as A from '../syntax/ast';
import { expr, formatSource } from '../syntax/format';
import { parse } from '../syntax/parser';
import type { Comment } from '../syntax/tokenizer';
import { fromBlocks } from './from-blocks';
import {
  friendlyDefault,
  hashed,
  isNumeric,
  isPlainText,
  menuType,
  type BlockInput,
  type BlockJson,
  type BlockNotes,
  type BlockProgram,
  type CallState,
  type IfState,
} from './types';

const HEADER = /^#\s*pyrite:/;

// Thrown for code that no block can show, which becomes a Python block instead.
class NoBlock extends Error {}

// Builds blocks for a script, or returns null when it has syntax errors. Every result is
// turned back into Python and compared, so a mistake here can only cost a nicer block,
// never the user's code.
export function toBlocks(source: string): BlockProgram | null {
  const canonical = formatSource(source);
  if (canonical === null) return null;
  const program = new Builder(canonical, new Set()).program();
  if (fromBlocks(program) === canonical) return program;

  // Find the statements that don't survive on their own and keep those as text.
  const lines = canonical.split('\n');
  const raw = new Set<number>();
  for (const s of parse(canonical).module.body) {
    const text = `${lines.slice(s.span.line - 1, closingLine(s, lines)).join('\n')}\n`;
    if (fromBlocks(new Builder(text, new Set()).program()) !== text) raw.add(s.span.line);
  }
  const careful = new Builder(canonical, raw).program();
  if (fromBlocks(careful) === canonical) return careful;
  return {
    header: null,
    stacks: [withNotes({ type: 'python', fields: { CODE: canonical.trimEnd() } }, { top: true })],
  };
}

// The last line of a statement in canonical source. A compound statement's own span runs on
// to the next token, past any blank lines and comments.
function lastLine(s: A.Stmt, lines: string[]): number {
  if (s.kind === 'FunctionDef' && !s.body.length) {
    const doc = s.nameSpan.line + 1;
    const long = (lines[doc - 1] as string).startsWith('    """');
    return long ? doc + (s.docstring ?? '').split('\n').length - 1 : doc;
  }
  if (!('body' in s)) return s.span.endLine;
  return Math.max(...[...s.body, ...(s.kind === 'If' ? s.orelse : [])].map((inner) => lastLine(inner, lines)));
}

// The last line that belongs to a statement, counting comments that close its body.
function closingLine(s: A.Stmt, lines: string[]): number {
  let end = lastLine(s, lines);
  if (!('body' in s)) return end;
  for (let l = end + 1; l <= lines.length; l++) {
    const indent = (lines[l - 1] as string).search(/\S/);
    if (indent >= 0 && indent < s.span.col) break;
    if (indent >= 0) end = l;
  }
  return end;
}

function withNotes(block: BlockJson, notes: BlockNotes): BlockJson {
  if (Object.keys(notes).length) block.data = JSON.stringify(notes);
  return block;
}

function commentLine(c: Comment): string {
  const text = c.text.trimEnd();
  return text.startsWith(' ') && text[1] !== '#' ? text.slice(1) : `#${text}`;
}

function chain(blocks: BlockJson[]): BlockJson | undefined {
  blocks.slice(0, -1).forEach(uncap);
  for (let i = blocks.length - 2; i >= 0; i--) (blocks[i] as BlockJson).next = { block: blocks[i + 1] as BlockJson };
  return blocks[0];
}

interface Scope {
  params: ReadonlySet<string>;
  globals: ReadonlySet<string>;
}

// Reads canonical source, where blank lines and comments are exactly where they'll be written.
class Builder {
  private readonly lines: string[];
  private readonly module: A.Module;
  private readonly header: string | null = null;
  private readonly ownLine: Comment[];
  private readonly trailing = new Map<number, Comment>();
  private scope: Scope | null = null;

  constructor(
    source: string,
    // Lines of top-level statements to keep as text.
    private readonly raw: ReadonlySet<number>,
  ) {
    this.module = parse(source).module;
    this.lines = source.split('\n');
    this.ownLine = this.module.comments.filter((c) => c.ownLine);
    for (const c of this.module.comments) if (!c.ownLine) this.trailing.set(c.line, c);
    if (HEADER.test(this.lines[0] ?? '')) {
      this.header = this.lines[0] as string;
      this.ownLine.shift();
    }
  }

  program(): BlockProgram {
    const stacks: BlockJson[] = [];
    let run: BlockJson[] = [];
    const endRun = () => {
      const first = chain(run);
      if (first) stacks.push(first);
      run = [];
    };
    const { docstring, body } = this.module;
    if (docstring !== undefined) {
      const start = this.lines.findIndex((l) => l !== '' && !l.startsWith('#')) + 1;
      const { blocks, attached } = this.comments(start, 1, true);
      const end = (this.lines[start - 1] as string).startsWith('"""')
        ? start + docstring.split('\n').length - 1
        : start;
      run.push(...blocks, this.text(attached[0]?.line ?? start, end, true));
    }
    for (const s of body) {
      const { blocks, attached } = this.comments(s.span.line, s.span.col, true);
      run.push(...blocks);
      const first = attached[0]?.line ?? s.span.line;
      if (this.raw.has(s.span.line)) {
        run.push(this.text(first, closingLine(s, this.lines), true));
      } else if (s.kind === 'FunctionDef') {
        let block: BlockJson;
        try {
          block = this.functionDef(s, s.docstring === undefined ? attached : []);
        } catch (err) {
          if (!(err instanceof NoBlock)) throw err;
          this.scope = null;
          run.push(this.text(first, closingLine(s, this.lines), true));
          continue;
        }
        // The docstring has the function block's comment, so these get a block of their own.
        if (s.docstring !== undefined && attached.length) run.push(this.commentBlock(attached, true));
        endRun();
        stacks.push(block);
      } else {
        run.push(this.statement(s, attached, true));
      }
    }
    run.push(...this.comments(Infinity, 1, true).blocks);
    endRun();
    return { header: this.header, stacks };
  }

  private blankBefore(line: number): BlockNotes {
    return line > 1 && this.lines[line - 2] === '' ? { blank: true } : {};
  }

  // A Python block holding whole lines, comments and all.
  private text(from: number, to: number, top: boolean): BlockJson {
    while (this.ownLine[0] && this.ownLine[0].line <= to) this.ownLine.shift();
    for (let l = from; l <= to; l++) this.trailing.delete(l);
    const CODE = this.lines.slice(from - 1, to).join('\n');
    return withNotes(
      { type: 'python', fields: { CODE } },
      { ...this.blankBefore(from), ...(top ? { top: true } : {}) },
    );
  }

  private commentBlock(comments: Comment[], top: boolean): BlockJson {
    return withNotes(
      { type: 'comment', fields: { TEXT: comments.map(commentLine).join('\n') } },
      { ...this.blankBefore((comments[0] as Comment).line), ...(top ? { top: true } : {}) },
    );
  }

  // Takes the comments above `line`. The ones touching it belong to the statement there;
  // groups followed by a blank line stand on their own.
  private comments(line: number, minCol: number, top = false): { blocks: BlockJson[]; attached: Comment[] } {
    const groups: Comment[][] = [];
    while (this.ownLine[0] && this.ownLine[0].line < line && this.ownLine[0].col >= minCol) {
      const c = this.ownLine.shift() as Comment;
      const group = groups[groups.length - 1];
      if (group && group[group.length - 1]?.line === c.line - 1) group.push(c);
      else groups.push([c]);
    }
    const last = groups[groups.length - 1];
    const attached = last && last[last.length - 1]?.line === line - 1 ? last : [];
    if (attached.length) groups.pop();
    return { blocks: groups.map((g) => this.commentBlock(g, top)), attached };
  }

  private takeTrailing(from: number, to = from): string | null {
    for (let l = from; l <= to; l++) {
      const c = this.trailing.get(l);
      if (!c) continue;
      this.trailing.delete(l);
      return commentLine(c);
    }
    return null;
  }

  // Adds the comment and layout notes every statement block can carry.
  private annotate(
    block: BlockJson,
    line: number,
    attached: Comment[],
    inline: string | null,
    extra: BlockNotes,
  ): BlockJson {
    const notes: BlockNotes = { ...this.blankBefore(attached[0]?.line ?? line), ...extra };
    const text = attached.map(commentLine);
    if (inline !== null) {
      text.push(inline);
      notes.inline = true;
    }
    if (text.length) block.icons = { comment: { text: text.join('\n') } };
    return withNotes(block, notes);
  }

  private functionDef(s: A.FunctionDef, attached: Comment[]): BlockJson {
    const block = this.functionHead(s);
    const ends: Record<string, string> = {};
    const notes: BlockNotes = {};
    const decorator = s.decorators[0] ? this.takeTrailing(s.decorators[0].span.line) : null;
    if (decorator !== null) ends['decorator'] = decorator;
    let inline = this.takeTrailing(s.nameSpan.line);
    if (s.docstring !== undefined) {
      if (inline !== null) ends['def'] = inline;
      inline = null;
      notes.doc = true;
    }
    if (s.returns) notes.returns = expr(s.returns);
    if (Object.keys(ends).length) notes.ends = ends;
    this.annotate(block, s.span.line, attached, inline, notes);
    if (s.docstring !== undefined) block.icons = { comment: { text: s.docstring } };
    this.scope = { params: new Set(s.params.map((p) => p.name)), globals: globalNames(s.body) };
    const body = this.block(s.body, this.nextLine(s));
    this.scope = null;
    if (body) block.next = { block: body };
    return block;
  }

  // The hat or define block, without its body.
  private functionHead(s: A.FunctionDef): BlockJson {
    const [deco, ...others] = s.decorators;
    const func = deco?.kind === 'Call' ? deco.func : deco;
    const name = func?.kind === 'Name' ? func.id : null;
    if (others.length) throw new NoBlock();
    const hat = name ? HAT_BY_NAME.get(name) : undefined;
    if (!hat) {
      if (deco && (name !== 'no_refresh' || deco.kind === 'Call')) throw new NoBlock();
      const params = s.params.map((p) => (p.annotation ? `${p.name}: ${expr(p.annotation)}` : p.name)).join(', ');
      return { type: 'define', fields: { NAME: s.name, PARAMS: params, WARP: !!deco } };
    }
    const args = deco?.kind === 'Call' && !deco.keywords.length ? deco.args : [];
    // `@when_flag_clicked()` is an error the compiler explains, so leave it as written.
    if (s.params.length || s.returns || args.length !== hat.params.length) throw new NoBlock();
    if (deco?.kind === 'Call' && !args.length) throw new NoBlock();
    const fields: Record<string, unknown> = { NAME: s.name };
    hat.params.forEach((p, i) => {
      const arg = args[i] as A.Expr;
      if (p.kind === 'value' && arg.kind === 'Num') fields[`ARG${i}`] = arg.text;
      else if (p.kind !== 'value' && arg.kind === 'Str' && isPlainText(arg.value)) fields[`ARG${i}`] = arg.value;
      else throw new NoBlock();
    });
    return { type: `hat_${hat.name}`, fields };
  }

  // `end` is the line of whatever follows, so comments at the end of the block stay in it.
  private block(stmts: A.Stmt[], end: number): BlockJson | undefined {
    const first = stmts[0];
    if (!first) return undefined;
    const out: BlockJson[] = [];
    for (const s of stmts) {
      const { blocks, attached } = this.comments(s.span.line, first.span.col);
      out.push(...blocks, this.statement(s, attached, false));
    }
    const rest = this.comments(end, first.span.col);
    out.push(...rest.blocks);
    if (rest.attached.length) out.push(this.commentBlock(rest.attached, false));
    return chain(out);
  }

  private statement(s: A.Stmt, attached: Comment[], top: boolean): BlockJson {
    const { line } = s.span;
    const notes: BlockNotes = top ? { top: true } : {};
    if (s.kind === 'If' || s.kind === 'While' || s.kind === 'For') {
      const inline = this.takeTrailing(line);
      const ends: Record<string, string> = {};
      const block = this.compound(s, ends);
      if (Object.keys(ends).length) notes.ends = ends;
      return this.annotate(block, line, attached, inline, notes);
    }
    const inline = this.takeTrailing(line, s.span.endLine);
    let block: BlockJson;
    try {
      block = this.simple(s, notes);
    } catch (err) {
      if (!(err instanceof NoBlock)) throw err;
      const code = (this.lines[line - 1] as string).trim();
      // The comment at the end goes on the block.
      const CODE = inline === null ? code : code.slice(0, -`  ${hashed(inline)}`.length);
      block = { type: 'python', fields: { CODE } };
    }
    return this.annotate(block, line, attached, inline, notes);
  }

  private compound(s: A.If | A.While | A.For, ends: Record<string, string>): BlockJson {
    const end = this.nextLine(s);
    const body = (stmts: A.Stmt[], until = end): BlockInput => {
      const first = this.block(stmts, until);
      return first ? { block: first } : {};
    };
    if (s.kind === 'While') {
      if (s.test.kind === 'Bool' && s.test.value) return { type: 'forever', inputs: { DO: body(s.body) } };
      return { type: 'while', inputs: { TEST: this.plug(s.test), DO: body(s.body) } };
    }
    if (s.kind === 'For') {
      const fields = { NAME: s.target.id };
      const range = rangeArgs(s.iter);
      if (!range) return { type: 'for_each', fields, inputs: { LIST: this.plug(s.iter), DO: body(s.body) } };
      const [a, b, c] = range as [A.Expr, A.Expr | undefined, A.Expr | undefined];
      const inputs: Record<string, BlockInput> = b
        ? { FROM: this.number(a, '0'), TO: this.number(b, '10') }
        : { TO: this.number(a, '10') };
      if (c) inputs['STEP'] = this.number(c, '1');
      inputs['DO'] = body(s.body);
      return { type: c ? 'for_step' : b ? 'for_range' : 'for_count', fields, inputs };
    }
    const inputs: Record<string, BlockInput> = {};
    const state: IfState = { elifs: 0, hasElse: false };
    for (let node: A.If = s; ;) {
      const key = state.elifs;
      const orelse = node.orelse[0];
      const until = !orelse ? end : node.elif ? orelse.span.line : this.elseLine(s.span.col, orelse.span.line);
      inputs[`IF${key}`] = this.plug(node.test);
      inputs[`DO${key}`] = body(node.body, until);
      if (!orelse) break;
      const comment = this.takeTrailing(until);
      if (comment !== null) ends[node.elif ? `elif${key + 1}` : 'else'] = comment;
      if (!node.elif) {
        inputs['ELSE'] = body(node.orelse);
        state.hasElse = true;
        break;
      }
      node = orelse as A.If;
      state.elifs++;
    }
    const block: BlockJson = { type: 'if', inputs };
    if (state.elifs || state.hasElse) block.extraState = state;
    return block;
  }

  private elseLine(col: number, from: number): number {
    for (let l = from; l > 0; l--) {
      const text = this.lines[l - 1] as string;
      if (text.startsWith('else:', col - 1) && text.search(/\S/) === col - 1) return l;
    }
    return from;
  }

  // The first line after a compound statement that is at its level or shallower.
  private nextLine(s: A.Stmt): number {
    for (let l = lastLine(s, this.lines) + 1; l <= this.lines.length; l++) {
      const indent = (this.lines[l - 1] as string).search(/\S/);
      if (indent >= 0 && indent < s.span.col) return l;
    }
    return Infinity;
  }

  private simple(s: A.Stmt, notes: BlockNotes): BlockJson {
    const assigns = (target: A.Expr): string => {
      const name = dotted(target);
      if (name === null) throw new NoBlock();
      if (target.kind === 'Name' && this.scope && !this.scope.globals.has(name)) notes.local = true;
      return name;
    };
    switch (s.kind) {
      case 'ExprStmt': {
        if (s.value.kind !== 'Call') throw new NoBlock();
        const entry = apiEntry(s.value);
        if (entry && (entry.shape === 'stack' || entry.shape === 'cap')) return this.api(entry, s.value.args);
        return this.call(s.value, 'call');
      }
      case 'Assign': {
        if (!s.value) throw new NoBlock();
        const VALUE = this.value(s.value);
        if (s.target.kind === 'Subscript' && !s.annotation) {
          return { type: 'set_item', inputs: { ...this.item(s.target), VALUE } };
        }
        const NAME = assigns(s.target);
        if (!s.annotation) return { type: 'set', fields: { NAME }, inputs: { VALUE } };
        return { type: 'declare', fields: { NAME, KIND: expr(s.annotation) }, inputs: { VALUE } };
      }
      case 'AugAssign': {
        const VALUE = this.value(s.value, '1');
        if (s.target.kind === 'Subscript') {
          return { type: 'change_item', fields: { OP: s.op }, inputs: { ...this.item(s.target), VALUE } };
        }
        return { type: 'change', fields: { NAME: assigns(s.target), OP: s.op }, inputs: { VALUE } };
      }
      case 'Return':
        return s.value ? { type: 'return_value', inputs: { VALUE: this.value(s.value) } } : { type: 'return' };
      case 'Global':
        return { type: 'global', fields: { NAMES: s.names.join(', ') } };
      case 'Import':
        return { type: 'import', fields: { NAMES: s.names.map(importName).join(', ') } };
      case 'ImportFrom':
        return { type: 'from_import', fields: { MODULE: s.module, NAMES: s.names.map(importName).join(', ') } };
      case 'Del':
        if (s.target.kind !== 'Subscript') throw new NoBlock();
        return { type: 'delete_item', inputs: this.item(s.target) };
      case 'Break':
        return { type: 'break' };
      case 'Continue':
        return { type: 'continue' };
      case 'Pass':
        return { type: 'pass' };
      default:
        throw new NoBlock();
    }
  }

  private item(e: A.Subscript): Record<string, BlockInput> {
    return { LIST: this.plug(e.object), INDEX: this.number(e.index, '0') };
  }

  private api(entry: ApiEntry, args: A.Expr[]): BlockJson {
    const block: BlockJson = { type: `api_${entry.name}` };
    entry.params.forEach((p, i) => {
      const arg = args[i] as A.Expr;
      if (isFixed(p)) (block.fields ??= {})[`ARG${i}`] = (arg as A.Str).value;
      else (block.inputs ??= {})[`ARG${i}`] = this.argument(p, arg);
    });
    return block;
  }

  private argument(p: ApiParam, arg: A.Expr): BlockInput {
    const { type } = p;
    if (type.kind === 'boolean') return this.plug(arg);
    if (type.kind === 'menu' || type.kind === 'broadcast') {
      const menu = menuType(type.kind === 'menu' ? type.menu.opcode : 'broadcast');
      if (arg.kind === 'Str' && isPlainText(arg.value)) return { shadow: { type: menu, fields: { VALUE: arg.value } } };
      const shadow = { type: menu, fields: { VALUE: friendlyDefault(p.default) } };
      return { shadow, block: this.expression(arg) };
    }
    const numeric = type.kind === 'value' && type.slot !== 'text' && type.slot !== 'color';
    return numeric ? this.number(arg, p.default) : this.value(arg, p.default);
  }

  private call(e: A.Call, type: 'call' | 'call_value'): BlockJson {
    const name = dotted(e.func);
    if (name === null) throw new NoBlock();
    const values = [...e.args, ...e.keywords.map((k) => k.value)];
    const state: CallState = { name, args: [...e.args.map(() => null), ...e.keywords.map((k) => k.name)] };
    const block: BlockJson = { type, extraState: state };
    if (values.length) block.inputs = Object.fromEntries(values.map((v, i) => [`ARG${i}`, this.value(v)]));
    return block;
  }

  // An input with nothing to type in: conditions and lists.
  private plug(e: A.Expr): BlockInput {
    return { block: this.expression(e) };
  }

  // An input you can type a number or text into.
  private value(e: A.Expr, fallback = '0'): BlockInput {
    const shadow = literal(e);
    if (shadow) return { shadow };
    return { shadow: { type: 'value', fields: { VALUE: fallback } }, block: this.expression(e) };
  }

  private number(e: A.Expr, fallback: string): BlockInput {
    if (e.kind === 'Num') return { shadow: { type: 'number', fields: { VALUE: e.text } } };
    return { shadow: { type: 'number', fields: { VALUE: fallback } }, block: this.expression(e) };
  }

  private expression(e: A.Expr): BlockJson {
    switch (e.kind) {
      case 'Num':
        return { type: 'number', fields: { VALUE: e.text } };
      case 'Str':
        return isPlainText(e.value) ? { type: 'text', fields: { VALUE: e.value } } : pythonValue(e);
      case 'FStr':
        return { type: 'fstring', fields: { TEXT: expr(e).slice(2, -1) } };
      case 'Bool':
        return { type: 'bool', fields: { VALUE: e.value ? 'True' : 'False' } };
      case 'None':
        return { type: 'none' };
      case 'Name':
        return { type: this.scope?.params.has(e.id) ? 'param' : 'variable', fields: { NAME: e.id } };
      case 'Attribute': {
        const NAME = dotted(e);
        return NAME === null ? pythonValue(e) : { type: 'variable', fields: { NAME } };
      }
      case 'Subscript':
        return { type: 'item', inputs: this.item(e) };
      case 'Call': {
        const entry = apiEntry(e);
        if (entry && (entry.shape === 'reporter' || entry.shape === 'boolean')) return this.api(entry, e.args);
        return dotted(e.func) === null ? pythonValue(e) : this.call(e, 'call_value');
      }
      case 'BinOp':
        return { type: 'arithmetic', fields: { OP: e.op }, inputs: this.pair(e.left, e.right) };
      case 'UnaryOp':
        if (e.op === 'not') return { type: 'not', inputs: { A: this.plug(e.operand) } };
        return e.op === '-' ? { type: 'negate', inputs: { A: this.value(e.operand) } } : pythonValue(e);
      case 'BoolOp':
        return { type: 'logic', fields: { OP: e.op }, inputs: { A: this.plug(e.left), B: this.plug(e.right) } };
      case 'Compare': {
        const [b, c] = e.comparators as [A.Expr, A.Expr | undefined];
        const [OP, OP2] = e.ops;
        if (!c) return { type: 'compare', fields: { OP }, inputs: this.pair(e.left, b) };
        if (e.ops.length > 2) return pythonValue(e);
        return { type: 'between', fields: { OP, OP2 }, inputs: { ...this.pair(e.left, b), C: this.value(c) } };
      }
      case 'IfExp':
        return {
          type: 'choose',
          inputs: { A: this.value(e.body), TEST: this.plug(e.test), B: this.value(e.orelse) },
        };
      case 'List': {
        const block: BlockJson = { type: 'list', extraState: { items: e.elts.length } };
        if (e.elts.length) block.inputs = Object.fromEntries(e.elts.map((v, i) => [`ITEM${i}`, this.value(v)]));
        return block;
      }
    }
  }

  private pair(a: A.Expr, b: A.Expr): Record<string, BlockInput> {
    return { A: this.value(a), B: this.value(b) };
  }
}

const pythonValue = (e: A.Expr): BlockJson => ({ type: 'python_value', fields: { CODE: expr(e) } });

// Inputs that are a plain dropdown on the Scratch block, so only a string can go there.
const isFixed = (p: ApiParam): boolean => p.type.kind === 'field' || p.type.kind === 'property';

// The table entry for a call that fills in exactly the inputs the Scratch block has.
function apiEntry(e: A.Call): ApiEntry | undefined {
  if (e.func.kind !== 'Name' || e.keywords.length) return undefined;
  const entry = API_BY_NAME.get(e.func.id);
  if (!entry || entry.params.length !== e.args.length) return undefined;
  const fits = entry.params.every((p, i) => {
    const arg = e.args[i] as A.Expr;
    return !isFixed(p) || (arg.kind === 'Str' && isPlainText(arg.value));
  });
  return fits ? entry : undefined;
}

// Scratch's "stop" blocks have nothing underneath. Code after one can't run, but it has to
// survive, so there the call is shown as a plain block.
function uncap(block: BlockJson): void {
  const entry = API_BY_NAME.get(block.type.replace(/^api_/, ''));
  if (entry?.shape !== 'cap') return;
  const args = entry.params.map((_, i): BlockInput => {
    const VALUE = block.fields?.[`ARG${i}`];
    return block.inputs?.[`ARG${i}`] ?? { shadow: { type: 'text', fields: { VALUE } } };
  });
  block.type = 'call';
  block.extraState = { name: entry.name, args: args.map(() => null) } satisfies CallState;
  block.inputs = Object.fromEntries(args.map((a, i) => [`ARG${i}`, a]));
  delete block.fields;
}

// The shadow block for a number or text, or null when the value needs a block of its own.
// Text that looks like a number keeps its quotes.
function literal(e: A.Expr): BlockJson | null {
  if (e.kind === 'Num') return { type: 'value', fields: { VALUE: e.text } };
  if (e.kind !== 'Str' || !isPlainText(e.value)) return null;
  return { type: isNumeric(e.value) ? 'text' : 'value', fields: { VALUE: e.value } };
}

function rangeArgs(e: A.Expr): A.Expr[] | null {
  if (e.kind !== 'Call' || e.func.kind !== 'Name' || e.func.id !== 'range' || e.keywords.length) return null;
  return e.args.length >= 1 && e.args.length <= 3 ? e.args : null;
}

function dotted(e: A.Expr): string | null {
  if (e.kind === 'Name') return e.id;
  if (e.kind !== 'Attribute') return null;
  const object = dotted(e.object);
  return object === null ? null : `${object}.${e.attr}`;
}

const importName = (n: A.ImportName): string => (n.alias ? `${n.name} as ${n.alias}` : n.name);

function globalNames(body: A.Stmt[]): Set<string> {
  const names = new Set<string>();
  const visit = (s: A.Stmt) => {
    if (s.kind === 'Global') s.names.forEach((n) => names.add(n));
    if ('body' in s) s.body.forEach(visit);
    if (s.kind === 'If') s.orelse.forEach(visit);
  };
  body.forEach(visit);
  return names;
}
