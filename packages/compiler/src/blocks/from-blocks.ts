import { API_BY_NAME, HAT_BY_NAME } from '../api/table';
import type * as A from '../syntax/ast';
import { docstring, expr, formatSource } from '../syntax/format';
import { parse } from '../syntax/parser';
import {
  friendlyDefault,
  hashed,
  isFunctionBlock,
  isNumeric,
  readNotes,
  type BlockJson,
  type BlockNotes,
  type BlockProgram,
  type CallState,
  type IfState,
} from './types';

const INDENT = '    ';
const span = { line: 1, col: 1, endLine: 1, endCol: 1 };

// Writes Python for a canvas of blocks. `globals` are the project's variables: a block that
// sets one inside a function gets the `global` line Python needs. The result goes through
// the formatter, so both views write the same layout.
export function fromBlocks(program: BlockProgram, globals: ReadonlySet<string> = new Set()): string {
  const writer = new Writer(program.stacks, globals);
  const text = [...(program.header ? [program.header] : []), ...writer.lines].join('\n');
  const source = text ? `${text}\n` : '';
  return formatSource(source) ?? source;
}

// Blocks that only make sense outside a function, so a stack with one belongs to the program.
const TOP_LEVEL = new Set(['declare', 'import', 'from_import', 'python', 'comment']);

// Whether a stack on the canvas is part of the program. Blocks lying loose aren't, as in
// Scratch; code that Python had outside any function is marked when it's read.
export function isProgramStack(first: BlockJson): boolean {
  if (isFunctionBlock(first)) return true;
  for (let b: BlockJson | undefined = first; b; b = b.next?.block) {
    if (readNotes(b).top || TOP_LEVEL.has(b.type)) return true;
  }
  return false;
}

// Names the script sets outside any function.
function topLevelNames(stacks: BlockJson[]): string[] {
  const out: string[] = [];
  for (const first of stacks) {
    if (isFunctionBlock(first)) continue;
    for (let b: BlockJson | undefined = first; b; b = b.next?.block) {
      if (b.type === 'set' || b.type === 'declare') out.push(ident(field(b, 'NAME')));
    }
  }
  return out;
}

function field(b: BlockJson, name: string): string {
  const value = b.fields?.[name];
  return typeof value === 'string' ? value : '';
}

// People can type anything in a name field; Python needs letters, digits and underscores.
function ident(text: string): string {
  const name = text.trim().replace(/[^\p{L}\p{N}_.]+/gu, '_');
  if (!/[^.]/.test(name)) return 'unnamed';
  return /^\p{N}/u.test(name) ? `_${name}` : name;
}

const names = (text: string): string =>
  text
    .split(',')
    .map((n) =>
      n
        .trim()
        .split(/\s+as\s+/)
        .map(ident)
        .join(' as '),
    )
    .join(', ');

// Inputs may carry annotations. Text that isn't a valid list of them keeps just the words.
function cleanParams(text: string): string {
  if (!parse(`def f(${text}):\n    pass\n`).diagnostics.some((d) => d.severity === 'error')) return text;
  const words = text.split(/[\s,]+/).filter(Boolean);
  return [...new Set(words.map((p) => ident(p).replace(/\./g, '_')))].join(', ');
}

// The expression a piece of code stands for, so it gets parentheses where it needs them.
function parseExpr(code: string): A.Expr | null {
  const { module, diagnostics } = parse(`_ = ${code}\n`);
  const s = module.body[0];
  if (diagnostics.some((d) => d.severity === 'error') || module.body.length !== 1) return null;
  return s?.kind === 'Assign' ? s.value : null;
}

const str = (value: string): A.Str => ({ kind: 'Str', value, span });
const num = (text: string): A.Num => ({ kind: 'Num', value: Number(text), text, span });
const no: A.Bool = { kind: 'Bool', value: false, span };
// Code that goes out as it is: a dotted name, or something that isn't valid yet.
const verbatim = (id: string): A.Name => ({ kind: 'Name', id, span });
const typed = (text: string): A.Expr => (isNumeric(text) ? num(text) : str(text));

// An f-string from the text between its quotes.
function formatted(body: string): A.Expr {
  const q = /(^|[^\\])(\\\\)*"/.test(body) ? "'" : '"';
  return parseExpr(`f${q}${body}${q}`) ?? str(body);
}

// Inputs that mean False when they're empty.
const CONDITIONS = new Set(['if.IF', 'while.TEST', 'logic.A', 'logic.B', 'not.A', 'choose.TEST']);

class Writer {
  readonly lines: string[] = [];

  constructor(stacks: BlockJson[], globals: ReadonlySet<string>) {
    const known = new Set([...globals, ...topLevelNames(stacks)]);
    for (const first of stacks) {
      if (isFunctionBlock(first)) this.functionDef(first, known);
      else this.chain(first, 0);
    }
  }

  private push(depth: number, text: string): void {
    this.lines.push(text ? INDENT.repeat(depth) + text : '');
  }

  // Writes the blank line and comments above a block, and returns the comment for its end.
  private lead(b: BlockJson, depth: number, notes: BlockNotes): string {
    if (notes.blank) this.lines.push('');
    const text = b.icons?.comment?.text;
    if (text === undefined || notes.doc) return '';
    const lines = text.split('\n');
    const inline = notes.inline ? `  ${hashed(lines.pop() as string)}` : '';
    for (const l of lines) this.push(depth, hashed(l));
    return inline;
  }

  private functionDef(b: BlockJson, known: ReadonlySet<string>): void {
    const notes = readNotes(b);
    const inline = this.lead(b, 0, notes);
    const decoratorEnd = ending(notes, 'decorator');
    let params = '';
    if (b.type === 'define') {
      const warp = b.fields?.['WARP'];
      if (warp === true || warp === 'TRUE') this.push(0, `@no_refresh${decoratorEnd}`);
      params = cleanParams(field(b, 'PARAMS'));
    } else {
      const name = b.type.slice('hat_'.length);
      const args = (HAT_BY_NAME.get(name)?.params ?? []).map((p, i) => {
        const text = field(b, `ARG${i}`);
        if (p.kind !== 'value') return expr(str(text));
        return isNumeric(text) ? text : '0';
      });
      this.push(0, `@${name}${args.length ? `(${args.join(', ')})` : ''}${decoratorEnd}`);
    }
    const returns = notes.returns ? ` -> ${notes.returns}` : '';
    this.push(0, `def ${ident(field(b, 'NAME'))}(${params})${returns}:${inline}${ending(notes, 'def')}`);
    if (notes.doc) this.lines.push(docstring(b.icons?.comment?.text ?? '', INDENT));
    const body = b.next?.block;
    const missing = missingGlobals(body, known, params);
    if (missing.length) this.push(1, `global ${missing.join(', ')}`);
    if (body) this.chain(body, 1);
    if (!notes.doc || body) this.passIfEmpty(body, 1);
  }

  private chain(first: BlockJson, depth: number): void {
    for (let b: BlockJson | undefined = first; b; b = b.next?.block) this.statement(b, depth);
  }

  // Python needs a statement in every block, and comments don't count.
  private passIfEmpty(first: BlockJson | undefined, depth: number): void {
    for (let b = first; b; b = b.next?.block) if (b.type !== 'comment') return;
    this.push(depth, 'pass');
  }

  private statement(b: BlockJson, depth: number): void {
    const notes = readNotes(b);
    const inline = this.lead(b, depth, notes);
    const open = (header: string, input: string, comment = inline) => {
      this.push(depth, `${header}:${comment}`);
      const first = b.inputs?.[input]?.block;
      if (first) this.chain(first, depth + 1);
      this.passIfEmpty(first, depth + 1);
    };
    switch (b.type) {
      case 'comment':
        for (const l of field(b, 'TEXT').split('\n')) this.push(depth, hashed(l));
        return;
      case 'python': {
        const lines = field(b, 'CODE').split('\n');
        lines.forEach((l, i) => this.push(depth, i === lines.length - 1 ? l + inline : l));
        return;
      }
      case 'if': {
        const state = (b.extraState as IfState | undefined) ?? { elifs: 0, hasElse: false };
        open(`if ${this.text(b, 'IF0')}`, 'DO0');
        for (let i = 1; i <= state.elifs; i++) {
          open(`elif ${this.text(b, `IF${i}`)}`, `DO${i}`, ending(notes, `elif${i}`));
        }
        if (state.hasElse) open('else', 'ELSE', ending(notes, 'else'));
        return;
      }
      case 'forever':
        return open('while True', 'DO');
      case 'while':
        return open(`while ${this.text(b, 'TEST')}`, 'DO');
      case 'for_count':
        return open(`for ${ident(field(b, 'NAME'))} in range(${this.text(b, 'TO')})`, 'DO');
      case 'for_range':
      case 'for_step': {
        const step = b.type === 'for_step' ? `, ${this.text(b, 'STEP')}` : '';
        const range = `range(${this.text(b, 'FROM')}, ${this.text(b, 'TO')}${step})`;
        return open(`for ${ident(field(b, 'NAME'))} in ${range}`, 'DO');
      }
      case 'for_each':
        return open(`for ${ident(field(b, 'NAME'))} in ${this.text(b, 'LIST')}`, 'DO');
      default:
        this.push(depth, this.simple(b) + inline);
    }
  }

  private simple(b: BlockJson): string {
    const name = () => ident(field(b, 'NAME'));
    const value = () => this.text(b, 'VALUE');
    const item = () => expr(this.item(b));
    switch (b.type) {
      case 'set':
        return `${name()} = ${value()}`;
      case 'declare':
        return `${name()}: ${field(b, 'KIND') || 'int'} = ${value()}`;
      case 'change':
        return `${name()} ${field(b, 'OP')}= ${value()}`;
      case 'set_item':
        return `${item()} = ${value()}`;
      case 'change_item':
        return `${item()} ${field(b, 'OP')}= ${value()}`;
      case 'delete_item':
        return `del ${item()}`;
      case 'return':
        return 'return';
      case 'return_value':
        return `return ${value()}`;
      case 'global':
        return `global ${names(field(b, 'NAMES'))}`;
      case 'import':
        return `import ${names(field(b, 'NAMES'))}`;
      case 'from_import':
        return `from ${ident(field(b, 'MODULE'))} import ${names(field(b, 'NAMES'))}`;
      case 'break':
      case 'continue':
      case 'pass':
        return b.type;
      default:
        return expr(this.expression(b));
    }
  }

  private item(b: BlockJson): A.Subscript {
    return { kind: 'Subscript', object: this.input(b, 'LIST'), index: this.input(b, 'INDEX'), span };
  }

  private text(b: BlockJson, input: string): string {
    return expr(this.input(b, input));
  }

  private input(b: BlockJson, name: string): A.Expr {
    const slot = b.inputs?.[name];
    const plugged = slot?.block ?? slot?.shadow;
    if (plugged) return this.expression(plugged);
    if (CONDITIONS.has(`${b.type}.${name.replace(/\d+$/, '')}`)) return no;
    if (name === 'LIST') return { kind: 'List', elts: [], span };
    const param = API_BY_NAME.get(b.type.replace(/^api_/, ''))?.params[Number(name.slice('ARG'.length))];
    if (param?.type.kind === 'boolean') return no;
    return typed(param ? friendlyDefault(param.default) : '0');
  }

  private expression(b: BlockJson): A.Expr {
    const input = (name: string) => this.input(b, name);
    const op = field(b, 'OP');
    const value = field(b, 'VALUE');
    if (b.type.startsWith('menu_')) return str(value);
    switch (b.type) {
      case 'number':
        return num(isNumeric(value) ? value : '0');
      case 'value':
        return typed(value);
      case 'text':
        return str(value);
      case 'fstring':
        return formatted(field(b, 'TEXT'));
      case 'bool':
        return { kind: 'Bool', value: value === 'True', span };
      case 'none':
        return { kind: 'None', span };
      case 'variable':
      case 'param':
        return verbatim(ident(field(b, 'NAME')));
      case 'python_value': {
        const code = field(b, 'CODE').trim() || '0';
        return parseExpr(code) ?? verbatim(code);
      }
      case 'item':
        return this.item(b);
      case 'arithmetic':
        return { kind: 'BinOp', op: op as A.BinOperator, left: input('A'), right: input('B'), span };
      case 'logic':
        return { kind: 'BoolOp', op: op as 'and' | 'or', left: input('A'), right: input('B'), span };
      case 'compare':
        return { kind: 'Compare', left: input('A'), ops: [op as A.CompareOperator], comparators: [input('B')], span };
      case 'between': {
        const ops = [op, field(b, 'OP2')] as A.CompareOperator[];
        return { kind: 'Compare', left: input('A'), ops, comparators: [input('B'), input('C')], span };
      }
      case 'not':
        return { kind: 'UnaryOp', op: 'not', operand: input('A'), span };
      case 'negate':
        return { kind: 'UnaryOp', op: '-', operand: input('A'), span };
      case 'choose':
        return { kind: 'IfExp', body: input('A'), test: input('TEST'), orelse: input('B'), span };
      case 'list': {
        const { items } = b.extraState as { items: number };
        return { kind: 'List', elts: Array.from({ length: items }, (_, i) => input(`ITEM${i}`)), span };
      }
      case 'call':
      case 'call_value': {
        const state = b.extraState as CallState;
        const args: A.Expr[] = [];
        const keywords: A.Keyword[] = [];
        state.args.forEach((keyword, i) => {
          if (keyword === null) args.push(input(`ARG${i}`));
          else keywords.push({ name: keyword, value: input(`ARG${i}`), span });
        });
        return { kind: 'Call', func: verbatim(state.name), args, keywords, span };
      }
      default: {
        const name = b.type.slice('api_'.length);
        const args = (API_BY_NAME.get(name)?.params ?? []).map((p, i) => {
          const fixed = p.type.kind === 'field' || p.type.kind === 'property';
          return fixed ? str(field(b, `ARG${i}`)) : input(`ARG${i}`);
        });
        return { kind: 'Call', func: verbatim(name), args, keywords: [], span };
      }
    }
  }
}

const ending = (notes: BlockNotes, key: string): string => {
  const text = notes.ends?.[key];
  return text === undefined ? '' : `  ${hashed(text)}`;
};

// Project variables the blocks of a function set without saying `global`.
function missingGlobals(body: BlockJson | undefined, known: ReadonlySet<string>, params: string): string[] {
  const assigned = new Set<string>();
  const declared = new Set(params.split(',').map((p) => (p.split(':')[0] as string).trim()));
  const visit = (first: BlockJson | undefined) => {
    for (let b = first; b; b = b.next?.block) {
      if (b.type === 'global') for (const n of names(field(b, 'NAMES')).split(', ')) declared.add(n);
      if ((b.type === 'set' || b.type === 'change') && !readNotes(b).local) assigned.add(ident(field(b, 'NAME')));
      for (const input of Object.values(b.inputs ?? {})) visit(input.block);
    }
  };
  visit(body);
  return [...assigned].filter((n) => known.has(n) && !declared.has(n) && !n.includes('.'));
}
