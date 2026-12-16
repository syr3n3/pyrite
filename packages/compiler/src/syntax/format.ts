import type * as A from './ast';
import { parse } from './parser';
import type { Comment } from './tokenizer';

// The canonical layout for Pyrite code: 4-space indents, one statement per line, one blank
// line around top-level functions, and the author's own blank lines kept (at most one in a
// row). Comments stay where they were. Blocks-to-Python generation uses this too, so code
// looks the same whichever view wrote it.

const INDENT = '    ';

// Higher binds tighter. A child needs parentheses when it binds looser than its slot allows.
const enum Prec {
  IfExp = 1,
  Or,
  And,
  Not,
  Compare,
  Sum,
  Product,
  Unary,
  Power,
  Atom,
}

// Returns null when the file has syntax errors: the parser drops broken statements, so
// formatting would delete the user's code.
export function formatSource(source: string): string | null {
  const { module, diagnostics } = parse(source);
  if (diagnostics.some((d) => d.severity === 'error')) return null;
  return new Formatter(source, module.comments).module(module);
}

class Formatter {
  private readonly out: string[] = [];
  private readonly lines: string[];
  private ownLine: Comment[];
  private readonly trailing = new Map<number, Comment>();
  // True right after a line ending in ':', where a blank line would look detached.
  private opened = false;

  constructor(source: string, comments: Comment[]) {
    this.lines = source.replace(/\r\n?/g, '\n').split('\n');
    this.ownLine = comments.filter((c) => c.ownLine);
    for (const c of comments) if (!c.ownLine) this.trailing.set(c.line, c);
  }

  module(m: A.Module): string {
    if (m.docstring !== undefined) {
      const at = this.lines.findIndex((l) => l.trim() !== '' && !l.trim().startsWith('#')) + 1;
      this.flushComments(at, 0, 0);
      if (this.blankBefore(at)) this.blank();
      this.push(docstring(m.docstring, ''));
    }
    m.body.forEach((s, i) => {
      if (i > 0 || m.docstring !== undefined) {
        const prev = m.body[i - 1];
        if (s.kind === 'FunctionDef' || prev?.kind === 'FunctionDef') this.blank();
      }
      this.flushComments(s.span.line, 0, 0);
      if (this.blankBefore(s.span.line)) this.blank();
      this.statement(s, 0, m.body[i + 1]?.span.line ?? Infinity);
    });
    this.flushComments(Infinity, 0, 0);
    while (this.out.length && this.out[this.out.length - 1] === '') this.out.pop();
    return this.out.length ? `${this.out.join('\n')}\n` : '';
  }

  private push(text: string, opens = false): void {
    this.out.push(text);
    this.opened = opens;
  }

  private blankBefore(line: number): boolean {
    return line > 1 && (this.lines[line - 2] ?? '').trim() === '';
  }

  private blank(): void {
    if (this.out.length && this.out[this.out.length - 1] !== '' && !this.opened) this.out.push('');
  }

  // Writes own-line comments that come before `line`. Comments indented at least `minCol`
  // belong to the block being written; shallower ones wait for an outer block.
  private flushComments(line: number, depth: number, minCol: number): void {
    const keep: Comment[] = [];
    for (const c of this.ownLine) {
      if (c.line >= line || c.col < minCol) {
        keep.push(c);
        continue;
      }
      if (this.blankBefore(c.line)) this.blank();
      this.push(INDENT.repeat(depth) + commentText(c));
    }
    this.ownLine = keep;
  }

  private withTrailing(text: string, first: number, last: number): string {
    for (let l = first; l <= last; l++) {
      const c = this.trailing.get(l);
      if (c) {
        this.trailing.delete(l);
        return `${text}  ${commentText(c)}`;
      }
    }
    return text;
  }

  private line(depth: number, text: string, first: number, last = first): void {
    this.push(INDENT.repeat(depth) + this.withTrailing(text, first, last), text.endsWith(':'));
  }

  // `end` is the line of whatever follows the block, so comments before it can be placed.
  private block(stmts: A.Stmt[], depth: number, end: number): void {
    if (!stmts.length) {
      this.push(`${INDENT.repeat(depth)}pass`);
      return;
    }
    const minCol = (stmts[0] as A.Stmt).span.col;
    stmts.forEach((s, i) => {
      this.flushComments(s.span.line, depth, minCol);
      if (this.blankBefore(s.span.line)) this.blank();
      this.statement(s, depth, stmts[i + 1]?.span.line ?? end);
    });
    this.flushComments(end, depth, minCol);
  }

  private headerEnd(start: number, body: A.Stmt[]): number {
    return Math.max(start, (body[0]?.span.line ?? start) - 1);
  }

  private statement(s: A.Stmt, depth: number, end: number): void {
    const { line, endLine } = s.span;
    switch (s.kind) {
      case 'FunctionDef': {
        for (const d of s.decorators) this.line(depth, `@${expr(d)}`, d.span.line);
        const params = s.params.map((p) => (p.annotation ? `${p.name}: ${expr(p.annotation)}` : p.name)).join(', ');
        const returns = s.returns ? ` -> ${expr(s.returns)}` : '';
        this.line(
          depth,
          `def ${s.name}(${params})${returns}:`,
          s.nameSpan.line,
          this.headerEnd(s.nameSpan.line, s.body),
        );
        if (s.docstring !== undefined) this.push(docstring(s.docstring, INDENT.repeat(depth + 1)));
        if (s.docstring === undefined || s.body.length) this.block(s.body, depth + 1, end);
        return;
      }
      case 'If': {
        let node: A.If = s;
        this.line(depth, `if ${expr(node.test)}:`, line, this.headerEnd(line, node.body));
        for (;;) {
          const orelse = node.orelse[0];
          const elseLine = orelse && !node.elif ? this.findLine(orelse.span.line, /^\s*else\s*:/) : 0;
          this.block(node.body, depth + 1, elseLine || (orelse?.span.line ?? end));
          if (!orelse) return;
          if (node.elif) {
            node = orelse as A.If;
            const at = node.span.line;
            this.line(depth, `elif ${expr(node.test)}:`, at, this.headerEnd(at, node.body));
            continue;
          }
          this.line(depth, 'else:', elseLine);
          this.block(node.orelse, depth + 1, end);
          return;
        }
      }
      case 'While':
        this.line(depth, `while ${expr(s.test)}:`, line, this.headerEnd(line, s.body));
        this.block(s.body, depth + 1, end);
        return;
      case 'For':
        this.line(depth, `for ${s.target.id} in ${expr(s.iter)}:`, line, this.headerEnd(line, s.body));
        this.block(s.body, depth + 1, end);
        return;
      default:
        this.line(depth, simple(s), line, endLine);
    }
  }

  // The nearest line at or above `from` that matches, for keywords the AST doesn't record.
  private findLine(from: number, pattern: RegExp): number {
    for (let l = from; l >= 1; l--) if (pattern.test(this.lines[l - 1] ?? '')) return l;
    return from;
  }
}

function simple(s: A.Stmt): string {
  switch (s.kind) {
    case 'ExprStmt':
      return expr(s.value);
    case 'Assign': {
      const target = expr(s.target);
      if (!s.annotation) return `${target} = ${s.value ? expr(s.value) : 'None'}`;
      const annotated = `${target}: ${expr(s.annotation)}`;
      return s.value ? `${annotated} = ${expr(s.value)}` : annotated;
    }
    case 'AugAssign':
      return `${expr(s.target)} ${s.op}= ${expr(s.value)}`;
    case 'Return':
      return s.value ? `return ${expr(s.value)}` : 'return';
    case 'Global':
      return `global ${s.names.join(', ')}`;
    case 'Import':
      return `import ${s.names.map(importName).join(', ')}`;
    case 'ImportFrom':
      return `from ${s.module} import ${s.names.map(importName).join(', ')}`;
    case 'Del':
      return `del ${expr(s.target)}`;
    case 'Break':
      return 'break';
    case 'Continue':
      return 'continue';
    case 'Pass':
      return 'pass';
    default:
      throw new Error(`not a simple statement: ${s.kind}`);
  }
}

const importName = (n: A.ImportName): string => (n.alias ? `${n.name} as ${n.alias}` : n.name);

function commentText(c: Comment): string {
  return `#${c.text}`.trimEnd();
}

export function docstring(text: string, indent: string): string {
  if (text.includes('"""') || text.endsWith('"') || text.includes('\\')) return indent + quote(text);
  return `${indent}"""${text}"""`;
}

function prec(e: A.Expr): Prec {
  switch (e.kind) {
    case 'IfExp':
      return Prec.IfExp;
    case 'BoolOp':
      return e.op === 'or' ? Prec.Or : Prec.And;
    case 'UnaryOp':
      return e.op === 'not' ? Prec.Not : Prec.Unary;
    case 'Compare':
      return Prec.Compare;
    case 'BinOp':
      if (e.op === '+' || e.op === '-') return Prec.Sum;
      return e.op === '**' ? Prec.Power : Prec.Product;
    case 'Num':
      return e.text.startsWith('-') ? Prec.Unary : Prec.Atom;
    default:
      return Prec.Atom;
  }
}

// Wraps `e` in parentheses unless it binds at least as tightly as `min`.
function sub(e: A.Expr, min: Prec): string {
  const text = expr(e);
  return prec(e) < min ? `(${text})` : text;
}

export function expr(e: A.Expr): string {
  switch (e.kind) {
    case 'Num':
      return e.text;
    case 'Str':
      return quote(e.value);
    case 'FStr':
      return fstring(e);
    case 'Bool':
      return e.value ? 'True' : 'False';
    case 'None':
      return 'None';
    case 'Name':
      return e.id;
    case 'Attribute':
      return `${sub(e.object, Prec.Atom)}.${e.attr}`;
    case 'Subscript':
      return `${sub(e.object, Prec.Atom)}[${expr(e.index)}]`;
    case 'Call': {
      const args = [...e.args.map(expr), ...e.keywords.map((k) => `${k.name}=${expr(k.value)}`)];
      return `${sub(e.func, Prec.Atom)}(${args.join(', ')})`;
    }
    case 'List':
      return `[${e.elts.map(expr).join(', ')}]`;
    case 'BinOp': {
      if (e.op === '**') return `${sub(e.left, Prec.Atom)} ** ${sub(e.right, Prec.Unary)}`;
      const p = prec(e);
      return `${sub(e.left, p)} ${e.op} ${sub(e.right, p + 1)}`;
    }
    case 'UnaryOp':
      return e.op === 'not' ? `not ${sub(e.operand, Prec.Not)}` : `${e.op}${sub(e.operand, Prec.Unary)}`;
    case 'BoolOp': {
      const p = prec(e);
      return `${sub(e.left, p)} ${e.op} ${sub(e.right, p + 1)}`;
    }
    case 'Compare': {
      const parts = [sub(e.left, Prec.Sum)];
      e.ops.forEach((op, i) => parts.push(op, sub(e.comparators[i] as A.Expr, Prec.Sum)));
      return parts.join(' ');
    }
    case 'IfExp':
      return `${sub(e.body, Prec.Or)} if ${sub(e.test, Prec.Or)} else ${sub(e.orelse, Prec.IfExp)}`;
  }
}

const ESCAPES: Record<string, string> = { '\\': '\\\\', '\n': '\\n', '\t': '\\t', '\r': '\\r', '\0': '\\0' };

function escape(s: string, q: string): string {
  let out = '';
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    const mapped = ESCAPES[ch];
    if (mapped) out += mapped;
    else if (ch === q) out += `\\${q}`;
    else if (code < 32 || code === 0x7f || code === 0xfeff) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return out;
}

// Double quotes, unless the text has double quotes and no single ones.
function pickQuote(text: string): string {
  return text.includes('"') && !text.includes("'") ? "'" : '"';
}

function quote(s: string): string {
  const q = pickQuote(s);
  return q + escape(s, q) + q;
}

const isText = (p: A.Str | A.FStrPart): p is A.Str => 'kind' in p;

function fstring(e: A.FStr): string {
  const fields = e.parts.filter((p) => !isText(p)).map((p) => (p as A.FStrPart).source);
  const literal = e.parts.map((p) => (isText(p) ? p.value : '')).join('');
  // Field sources are kept verbatim, so the quote must not appear inside them.
  const q = fields.some((f) => f.includes('"')) ? "'" : pickQuote(literal);
  const body = e.parts
    .map((p) => (isText(p) ? escape(p.value, q).replace(/[{}]/g, (b) => b + b) : `{${p.source}}`))
    .join('');
  return `f${q}${body}${q}`;
}
