import { CompileError, DiagnosticBag, spanFrom, type Diagnostic, type Span } from '../diagnostics';
import type * as A from './ast';
import { tokenize, type Token } from './tokenizer';

export interface ParseResult {
  module: A.Module;
  diagnostics: Diagnostic[];
}

const AUG_OPS: Record<string, A.AugOperator> = {
  '+=': '+',
  '-=': '-',
  '*=': '*',
  '/=': '/',
  '//=': '//',
  '%=': '%',
  '**=': '**',
};

const COMPARE_OPS = new Set(['==', '!=', '<', '>', '<=', '>=']);

function describe(t: Token): string {
  switch (t.kind) {
    case 'newline':
      return 'the end of the line';
    case 'eof':
      return 'the end of the file';
    case 'indent':
      return 'an indent';
    case 'dedent':
      return 'the end of the block';
    case 'string':
      return 'some text';
    default:
      return `'${t.value}'`;
  }
}

export function parse(source: string, file = '<input>'): ParseResult {
  const bag = new DiagnosticBag(file);
  let tokens: Token[];
  let comments: A.Module['comments'];
  try {
    ({ tokens, comments } = tokenize(source));
  } catch (err) {
    if (!(err instanceof CompileError)) throw err;
    bag.fromError(err);
    return { module: { body: [], comments: [] }, diagnostics: bag.items };
  }
  const parser = new Parser(tokens, bag);
  const module = parser.module(comments);
  return { module, diagnostics: bag.items };
}

// Parses a single expression, used for f-string fields and the blocks editor's inline edits.
export function parseExpression(source: string): A.Expr {
  const { tokens } = tokenize(source);
  const parser = new Parser(tokens, new DiagnosticBag('<expr>'));
  const expr = parser.expr();
  parser.expectEnd();
  return expr;
}

class Parser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly bag: DiagnosticBag,
  ) {}

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)] as Token;
  }

  private get prev(): Token {
    return this.tokens[Math.max(0, this.pos - 1)] as Token;
  }

  private next(): Token {
    const t = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return t;
  }

  private at(kind: Token['kind'], value?: string): boolean {
    const t = this.peek();
    return t.kind === kind && (value === undefined || t.value === value);
  }

  private atOp(value: string): boolean {
    return this.at('op', value);
  }

  private atKw(value: string): boolean {
    return this.at('keyword', value);
  }

  private fail(t: Token, code: string, message: string, hint?: string): never {
    throw new CompileError(t, code, message, hint);
  }

  private expect(kind: Token['kind'], value?: string): Token {
    if (this.at(kind, value)) return this.next();
    const t = this.peek();
    const wanted = value ? `'${value}'` : kind === 'name' ? 'a name' : describe({ ...t, kind });
    return this.fail(t, 'expected-token', `Expected ${wanted} here, but found ${describe(t)}.`);
  }

  private span(start: Span): Span {
    return spanFrom(start, this.prev);
  }

  expectEnd(): void {
    while (this.at('newline')) this.next();
    if (!this.at('eof')) this.fail(this.peek(), 'unexpected-token', `Unexpected ${describe(this.peek())}.`);
  }

  module(comments: A.Module['comments']): A.Module {
    const body: A.Stmt[] = [];
    while (!this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      try {
        if (this.at('indent')) {
          this.fail(this.peek(), 'unexpected-indent', 'This line is indented, but nothing above it starts a block.');
        }
        body.push(this.statement());
      } catch (err) {
        if (!(err instanceof CompileError)) throw err;
        this.bag.fromError(err);
        this.recover();
      }
    }
    const module: A.Module = { body, comments };
    const doc = takeDocstring(body);
    if (doc !== undefined) module.docstring = doc;
    return module;
  }

  // Skip to the start of the next top-level statement so one mistake doesn't hide the rest.
  private recover(): void {
    let depth = 0;
    while (!this.at('eof')) {
      const t = this.next();
      if (t.kind === 'indent') depth++;
      else if (t.kind === 'dedent') depth--;
      if ((t.kind === 'newline' || t.kind === 'dedent') && depth <= 0 && !this.at('indent') && !this.at('dedent')) {
        return;
      }
    }
  }

  private block(): A.Stmt[] {
    this.expect('op', ':');
    if (!this.at('newline')) return [this.simpleStatement()];
    this.next();
    if (!this.at('indent')) {
      this.fail(
        this.peek(),
        'expected-indent',
        'Expected an indented block after the colon.',
        'Indent the next line by 4 spaces.',
      );
    }
    this.next();
    const body: A.Stmt[] = [];
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      body.push(this.statement());
    }
    if (this.at('dedent')) this.next();
    return body;
  }

  private statement(): A.Stmt {
    const t = this.peek();
    if (this.atOp('@')) return this.decorated();
    if (t.kind === 'keyword') {
      switch (t.value) {
        case 'def':
          return this.functionDef([], t);
        case 'if':
          return this.ifStatement();
        case 'while':
          return this.whileStatement();
        case 'for':
          return this.forStatement();
        case 'class':
          return this.fail(
            t,
            'unsupported-class',
            'Classes have no Scratch equivalent.',
            'Use a sprite instead: each sprite has its own variables and scripts.',
          );
        case 'try':
          return this.fail(
            t,
            'unsupported-try',
            'Scratch has no errors to catch, so try has nothing to do.',
            'Remove the try and check for the problem with an if instead.',
          );
        case 'except':
        case 'finally':
        case 'raise':
          return this.fail(t, 'unsupported-try', `'${t.value}' is for error handling, and Scratch has no errors.`);
        case 'with':
          return this.fail(
            t,
            'unsupported-with',
            "'with' has no Scratch equivalent.",
            'Choose which sprite a script belongs to with the owner dropdown on its tab.',
          );
        case 'async':
          return this.fail(
            t,
            'unsupported-async',
            "Scratch scripts already run side by side, so 'async' isn't needed.",
            'Use an event like @when_i_receive to start another script.',
          );
        case 'elif':
        case 'else':
          return this.fail(
            t,
            'stray-else',
            `'${t.value}' needs a matching 'if' above it.`,
            'Check that it is indented to the same column as its if.',
          );
      }
    }
    return this.simpleStatement();
  }

  private decorated(): A.FunctionDef {
    const decorators: A.Expr[] = [];
    const first = this.peek();
    while (this.atOp('@')) {
      this.next();
      decorators.push(this.expr());
      this.expect('newline');
    }
    if (!this.atKw('def')) {
      this.fail(this.peek(), 'decorator-without-def', 'A decorator like @when_flag_clicked must be followed by a def.');
    }
    return this.functionDef(decorators, first);
  }

  private functionDef(decorators: A.Expr[], start: Token): A.FunctionDef {
    this.expect('keyword', 'def');
    const nameTok = this.expect('name');
    this.expect('op', '(');
    const params: A.Param[] = [];
    while (!this.atOp(')')) {
      if (this.atOp('*') || this.atOp('**')) {
        this.fail(
          this.peek(),
          'unsupported-star-args',
          '*args and **kwargs have no Scratch equivalent.',
          'List each input by name.',
        );
      }
      const p = this.expect('name');
      const param: A.Param = { name: p.value, span: p };
      if (this.atOp(':')) {
        this.next();
        param.annotation = this.expr();
      }
      if (this.atOp('=')) {
        this.fail(
          this.peek(),
          'unsupported-default',
          "Scratch custom blocks can't have default values for inputs.",
          'Pass every value when you call the function.',
        );
      }
      params.push(param);
      if (!this.atOp(')')) this.expect('op', ',');
    }
    this.next();
    let returns: A.Expr | undefined;
    if (this.atOp('->')) {
      this.next();
      returns = this.expr();
    }
    const body = this.block();
    const def: A.FunctionDef = {
      kind: 'FunctionDef',
      name: nameTok.value,
      nameSpan: { ...nameTok },
      params,
      body,
      decorators,
      span: this.span(start),
    };
    if (returns) def.returns = returns;
    const doc = takeDocstring(body);
    if (doc !== undefined) def.docstring = doc;
    for (const s of body) {
      if (s.kind === 'FunctionDef') {
        throw new CompileError(
          s.span,
          'nested-function',
          'Functions inside other functions have no Scratch equivalent.',
          'Move this def to the top level of the file.',
        );
      }
    }
    return def;
  }

  private ifStatement(): A.If {
    const start = this.next();
    const test = this.expr();
    const body = this.block();
    let orelse: A.Stmt[] = [];
    let elif = false;
    if (this.atKw('elif')) {
      orelse = [this.ifStatement()];
      elif = true;
    } else if (this.atKw('else')) {
      this.next();
      orelse = this.block();
    }
    return { kind: 'If', test, body, orelse, elif, span: this.span(start) };
  }

  private whileStatement(): A.While {
    const start = this.next();
    const test = this.expr();
    const body = this.block();
    if (this.atKw('else')) {
      this.fail(
        this.peek(),
        'unsupported-loop-else',
        "A loop's 'else' part has no Scratch equivalent.",
        'Use a variable to remember whether the loop ended early.',
      );
    }
    return { kind: 'While', test, body, span: this.span(start) };
  }

  private forStatement(): A.For {
    const start = this.next();
    const targetTok = this.expect('name');
    if (this.atOp(',')) {
      this.fail(
        this.peek(),
        'unsupported-tuple',
        'Looping with two variables (like enumerate) has no Scratch block.',
        'Loop over range(len(items)) and read items[i] inside.',
      );
    }
    this.expect('keyword', 'in');
    const iter = this.expr();
    const body = this.block();
    if (this.atKw('else')) {
      this.fail(this.peek(), 'unsupported-loop-else', "A loop's 'else' part has no Scratch equivalent.");
    }
    const target: A.Name = { kind: 'Name', id: targetTok.value, span: { ...targetTok } };
    return { kind: 'For', target, iter, body, span: this.span(start) };
  }

  private simpleStatement(): A.Stmt {
    const start = this.peek();
    const stmt = this.smallStatement();
    if (this.atOp(';')) {
      this.fail(this.peek(), 'semicolon', 'Put each statement on its own line.', 'Replace the ; with a new line.');
    }
    if (!this.at('eof') && !this.at('dedent')) this.expect('newline');
    stmt.span = spanFrom(start, stmt.span);
    return stmt;
  }

  private smallStatement(): A.Stmt {
    const t = this.peek();
    if (t.kind === 'keyword') {
      switch (t.value) {
        case 'pass':
        case 'break':
        case 'continue':
          this.next();
          return { kind: t.value === 'pass' ? 'Pass' : t.value === 'break' ? 'Break' : 'Continue', span: { ...t } };
        case 'return': {
          this.next();
          const value = this.at('newline') || this.at('eof') || this.at('dedent') ? null : this.expr();
          if (this.atOp(','))
            this.fail(this.peek(), 'unsupported-tuple', 'A function can return only one value in Scratch.');
          return { kind: 'Return', value, span: this.span(t) };
        }
        case 'global': {
          this.next();
          const names = [this.expect('name').value];
          while (this.atOp(',')) {
            this.next();
            names.push(this.expect('name').value);
          }
          return { kind: 'Global', names, span: this.span(t) };
        }
        case 'nonlocal':
          return this.fail(
            t,
            'unsupported-nonlocal',
            "'nonlocal' has no meaning without nested functions.",
            "Use 'global' for module variables.",
          );
        case 'import':
          return this.importStatement();
        case 'from':
          return this.fromImport();
        case 'del': {
          this.next();
          const target = this.expr();
          return { kind: 'Del', target, span: this.span(t) };
        }
        case 'assert':
          return this.fail(
            t,
            'unsupported-assert',
            'Scratch has no errors, so assert has nothing to stop.',
            'Use an if with say() or print() to report the problem.',
          );
        case 'yield':
          return this.fail(
            t,
            'unsupported-generator',
            'Generators (yield) have no Scratch equivalent.',
            'Use a list, or broadcast a message for each value.',
          );
        case 'lambda':
          return this.fail(t, 'unsupported-lambda', 'lambda has no Scratch equivalent.', 'Write a normal def instead.');
      }
    }

    const target = this.expr();
    if (this.atOp(',')) {
      this.fail(
        this.peek(),
        'unsupported-tuple',
        'Tuples and multiple assignment (a, b = ...) have no Scratch equivalent.',
        'Use one line per variable.',
      );
    }
    if (this.atOp(':')) {
      this.next();
      const annotation = this.expr();
      let value: A.Expr | null = null;
      if (this.atOp('=')) {
        this.next();
        value = this.expr();
      }
      return { kind: 'Assign', target, value, annotation, span: this.span(t) };
    }
    if (this.atOp('=')) {
      this.next();
      const value = this.expr();
      if (this.atOp('=')) {
        this.fail(
          this.peek(),
          'chained-assignment',
          'Chained assignment (a = b = 0) has no Scratch equivalent.',
          'Use one line per variable.',
        );
      }
      if (this.atOp(','))
        this.fail(this.peek(), 'unsupported-tuple', 'Tuples have no Scratch equivalent.', 'Use a list instead.');
      return { kind: 'Assign', target, value, span: this.span(t) };
    }
    const aug = this.peek().kind === 'op' ? AUG_OPS[this.peek().value] : undefined;
    if (aug) {
      this.next();
      return { kind: 'AugAssign', target, op: aug, value: this.expr(), span: this.span(t) };
    }
    if (this.peek().kind === 'op' && /^(<<|>>|&|\||\^)=$/.test(this.peek().value)) {
      this.fail(this.peek(), 'unsupported-bitwise', 'Bitwise operators have no Scratch block.');
    }
    return { kind: 'ExprStmt', value: target, span: this.span(t) };
  }

  private importStatement(): A.Import {
    const start = this.next();
    const names: A.ImportName[] = [this.importName(true)];
    while (this.atOp(',')) {
      this.next();
      names.push(this.importName(true));
    }
    return { kind: 'Import', names, span: this.span(start) };
  }

  private fromImport(): A.ImportFrom {
    const start = this.next();
    const module = this.dottedName();
    this.expect('keyword', 'import');
    if (this.atOp('*')) {
      this.fail(
        this.peek(),
        'unsupported-star-import',
        "'import *' hides where names come from.",
        'List the names you need: from text import draw, center',
      );
    }
    const paren = this.atOp('(');
    if (paren) this.next();
    const names = [this.importName(false)];
    while (this.atOp(',')) {
      this.next();
      if (paren && this.atOp(')')) break;
      names.push(this.importName(false));
    }
    if (paren) this.expect('op', ')');
    return { kind: 'ImportFrom', module, names, span: this.span(start) };
  }

  private importName(dotted: boolean): A.ImportName {
    const start = this.peek();
    const name = dotted ? this.dottedName() : this.expect('name').value;
    const result: A.ImportName = { name, span: start };
    if (this.atKw('as')) {
      this.next();
      result.alias = this.expect('name').value;
    }
    result.span = this.span(start);
    return result;
  }

  private dottedName(): string {
    let name = this.expect('name').value;
    while (this.atOp('.')) {
      this.next();
      name += `.${this.expect('name').value}`;
    }
    return name;
  }

  expr(): A.Expr {
    const start = this.peek();
    if (this.atKw('lambda')) {
      this.fail(start, 'unsupported-lambda', 'lambda has no Scratch equivalent.', 'Write a normal def instead.');
    }
    const body = this.orTest();
    if (this.atKw('if')) {
      this.next();
      const test = this.orTest();
      this.expect('keyword', 'else');
      const orelse = this.expr();
      return { kind: 'IfExp', test, body, orelse, span: this.span(start) };
    }
    if (this.atKw('for')) {
      this.fail(
        this.peek(),
        'unsupported-comprehension',
        'List comprehensions have no Scratch equivalent.',
        'Use a for loop that calls .append().',
      );
    }
    if (this.atOp(':=')) {
      this.fail(
        this.peek(),
        'unsupported-walrus',
        'The := operator has no Scratch equivalent.',
        'Assign the variable on its own line first.',
      );
    }
    return body;
  }

  private orTest(): A.Expr {
    let left = this.andTest();
    while (this.atKw('or')) {
      this.next();
      left = { kind: 'BoolOp', op: 'or', left, right: this.andTest(), span: spanFrom(left.span, this.prev) };
    }
    return left;
  }

  private andTest(): A.Expr {
    let left = this.notTest();
    while (this.atKw('and')) {
      this.next();
      left = { kind: 'BoolOp', op: 'and', left, right: this.notTest(), span: spanFrom(left.span, this.prev) };
    }
    return left;
  }

  private notTest(): A.Expr {
    if (this.atKw('not')) {
      const start = this.next();
      const operand = this.notTest();
      return { kind: 'UnaryOp', op: 'not', operand, span: this.span(start) };
    }
    return this.comparison();
  }

  private comparison(): A.Expr {
    const left = this.arith();
    const ops: A.CompareOperator[] = [];
    const comparators: A.Expr[] = [];
    for (;;) {
      const t = this.peek();
      let op: A.CompareOperator | null = null;
      if (t.kind === 'op' && COMPARE_OPS.has(t.value)) {
        this.next();
        op = t.value as A.CompareOperator;
      } else if (this.atKw('in')) {
        this.next();
        op = 'in';
      } else if (this.atKw('not') && this.peek(1).kind === 'keyword' && this.peek(1).value === 'in') {
        this.next();
        this.next();
        op = 'not in';
      } else if (this.atKw('is')) {
        this.next();
        op = 'is';
        if (this.atKw('not')) {
          this.next();
          op = 'is not';
        }
      }
      if (!op) break;
      ops.push(op);
      comparators.push(this.arith());
    }
    if (!ops.length) return left;
    return { kind: 'Compare', left, ops, comparators, span: spanFrom(left.span, this.prev) };
  }

  private arith(): A.Expr {
    let left = this.term();
    while (this.atOp('+') || this.atOp('-')) {
      const op = this.next().value as A.BinOperator;
      left = { kind: 'BinOp', op, left, right: this.term(), span: spanFrom(left.span, this.prev) };
    }
    if (this.atOp('<<') || this.atOp('>>') || this.atOp('&') || this.atOp('|') || this.atOp('^')) {
      this.fail(
        this.peek(),
        'unsupported-bitwise',
        'Bitwise operators have no Scratch block.',
        'Use arithmetic instead, for example x * 2 for x << 1.',
      );
    }
    return left;
  }

  private term(): A.Expr {
    let left = this.factor();
    while (this.atOp('*') || this.atOp('/') || this.atOp('//') || this.atOp('%')) {
      const op = this.next().value as A.BinOperator;
      left = { kind: 'BinOp', op, left, right: this.factor(), span: spanFrom(left.span, this.prev) };
    }
    if (this.atOp('@')) this.fail(this.peek(), 'unsupported-matmul', 'The @ operator has no Scratch block.');
    return left;
  }

  private factor(): A.Expr {
    if (this.atOp('-') || this.atOp('+')) {
      const start = this.next();
      const operand = this.factor();
      // Fold the sign into number literals so `-1` stays a literal in blocks and lists.
      if (operand.kind === 'Num' && start.value === '-') {
        return { kind: 'Num', value: -operand.value, text: `-${operand.text}`, span: this.span(start) };
      }
      return { kind: 'UnaryOp', op: start.value as '-' | '+', operand, span: this.span(start) };
    }
    if (this.atOp('~')) this.fail(this.peek(), 'unsupported-bitwise', 'Bitwise operators have no Scratch block.');
    return this.power();
  }

  private power(): A.Expr {
    const base = this.postfix();
    if (this.atOp('**')) {
      this.next();
      const exponent = this.factor();
      return { kind: 'BinOp', op: '**', left: base, right: exponent, span: spanFrom(base.span, this.prev) };
    }
    return base;
  }

  private postfix(): A.Expr {
    let e = this.atom();
    for (;;) {
      if (this.atOp('(')) {
        this.next();
        const args: A.Expr[] = [];
        const keywords: A.Keyword[] = [];
        while (!this.atOp(')')) {
          if (this.atOp('*') || this.atOp('**')) {
            this.fail(this.peek(), 'unsupported-star-args', 'Unpacking with * or ** has no Scratch equivalent.');
          }
          if (this.at('name') && this.peek(1).kind === 'op' && this.peek(1).value === '=') {
            const nameTok = this.next();
            this.next();
            const value = this.expr();
            keywords.push({ name: nameTok.value, value, span: spanFrom(nameTok, value.span) });
          } else {
            if (keywords.length) {
              this.fail(
                this.peek(),
                'positional-after-keyword',
                'Values without a name must come before name=value ones.',
              );
            }
            args.push(this.expr());
          }
          if (this.atKw('for')) {
            this.fail(
              this.peek(),
              'unsupported-comprehension',
              'Generator expressions have no Scratch equivalent.',
              'Use a for loop instead.',
            );
          }
          if (!this.atOp(')')) this.expect('op', ',');
        }
        this.next();
        e = { kind: 'Call', func: e, args, keywords, span: spanFrom(e.span, this.prev) };
      } else if (this.atOp('[')) {
        this.next();
        if (this.atOp(':')) this.failSlice();
        const index = this.expr();
        if (this.atOp(':')) this.failSlice();
        if (this.atOp(','))
          this.fail(this.peek(), 'unsupported-tuple', 'Indexing with several values has no Scratch equivalent.');
        this.expect('op', ']');
        e = { kind: 'Subscript', object: e, index, span: spanFrom(e.span, this.prev) };
      } else if (this.atOp('.')) {
        this.next();
        const attr = this.expect('name').value;
        e = { kind: 'Attribute', object: e, attr, span: spanFrom(e.span, this.prev) };
      } else {
        return e;
      }
    }
  }

  private failSlice(): never {
    return this.fail(
      this.peek(),
      'unsupported-slice',
      'Slices like a[1:3] have no single Scratch block.',
      'Loop over the positions you need instead.',
    );
  }

  private atom(): A.Expr {
    const t = this.next();
    switch (t.kind) {
      case 'number':
        return { kind: 'Num', value: Number(t.value), text: t.text ?? t.value, span: { ...t } };
      case 'string':
        return this.strings(t);
      case 'name':
        return { kind: 'Name', id: t.value, span: { ...t } };
      case 'keyword':
        if (t.value === 'True' || t.value === 'False')
          return { kind: 'Bool', value: t.value === 'True', span: { ...t } };
        if (t.value === 'None') return { kind: 'None', span: { ...t } };
        if (t.value === 'lambda')
          this.fail(t, 'unsupported-lambda', 'lambda has no Scratch equivalent.', 'Write a normal def instead.');
        if (t.value === 'yield')
          this.fail(t, 'unsupported-generator', 'Generators (yield) have no Scratch equivalent.');
        if (t.value === 'await')
          this.fail(t, 'unsupported-async', "Scratch scripts already run side by side, so 'await' isn't needed.");
        break;
      case 'op':
        if (t.value === '(') {
          if (this.atOp(')'))
            this.fail(t, 'unsupported-tuple', 'Tuples have no Scratch equivalent.', 'Use a list instead.');
          const inner = this.expr();
          if (this.atOp(','))
            this.fail(this.peek(), 'unsupported-tuple', 'Tuples have no Scratch equivalent.', 'Use a list instead.');
          this.expect('op', ')');
          return { ...inner, span: this.span(t) };
        }
        if (t.value === '[') {
          const elts: A.Expr[] = [];
          while (!this.atOp(']')) {
            elts.push(this.expr());
            if (this.atKw('for')) {
              this.fail(
                this.peek(),
                'unsupported-comprehension',
                'List comprehensions have no Scratch equivalent.',
                'Use a for loop that calls .append().',
              );
            }
            if (!this.atOp(']')) this.expect('op', ',');
          }
          this.next();
          return { kind: 'List', elts, span: this.span(t) };
        }
        if (t.value === '{') {
          this.fail(
            t,
            'unsupported-dict',
            'Dictionaries and sets have no Scratch equivalent.',
            'Use two lists side by side: one for keys and one for values.',
          );
        }
        if (t.value === '...')
          this.fail(t, 'unsupported-ellipsis', '... has no Scratch equivalent.', 'Use pass for an empty block.');
        break;
    }
    return this.fail(t, 'unexpected-token', `Unexpected ${describe(t)}.`);
  }

  // Adjacent string literals join, as in Python: "a" "b" == "ab".
  private strings(first: Token): A.Expr {
    let node = this.stringPart(first);
    while (this.at('string')) {
      const right = this.stringPart(this.next());
      if (node.kind === 'Str' && right.kind === 'Str') {
        node = { kind: 'Str', value: node.value + right.value, span: spanFrom(node.span, right.span) };
      } else {
        const parts = [
          ...(node.kind === 'FStr' ? node.parts : [node]),
          ...(right.kind === 'FStr' ? right.parts : [right]),
        ];
        node = { kind: 'FStr', parts, span: spanFrom(node.span, right.span) };
      }
    }
    return node;
  }

  private stringPart(t: Token): A.Str | A.FStr {
    const span: Span = { ...t };
    if (!t.prefix?.includes('f')) return { kind: 'Str', value: t.value, span };
    return { kind: 'FStr', parts: parseFStringParts(t.value, span), span };
  }
}

function parseFStringParts(s: string, span: Span): (A.Str | A.FStrPart)[] {
  const parts: (A.Str | A.FStrPart)[] = [];
  let text = '';
  let i = 0;
  const flush = () => {
    if (text) parts.push({ kind: 'Str', value: text, span });
    text = '';
  };
  while (i < s.length) {
    const c = s[i];
    if ((c === '{' || c === '}') && s[i + 1] === c) {
      text += c;
      i += 2;
      continue;
    }
    if (c === '}') {
      throw new CompileError(
        span,
        'fstring-brace',
        'This f-string has a } without a matching {.',
        'Write }} to show a literal brace.',
      );
    }
    if (c !== '{') {
      text += c;
      i++;
      continue;
    }
    let depth = 1;
    let j = i + 1;
    let quote: string | null = null;
    for (; j < s.length; j++) {
      const ch = s[j] as string;
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '{' || ch === '[' || ch === '(') depth++;
      else if (ch === '}' || ch === ']' || ch === ')') {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) {
      throw new CompileError(
        span,
        'fstring-brace',
        'This f-string has a { without a matching }.',
        'Write {{ to show a literal brace.',
      );
    }
    flush();
    const source = s.slice(i + 1, j);
    const field: A.FStrPart = { expr: { kind: 'None', span }, source };
    let exprText = source;
    const fmt = /^(.*?)(?:!([rsa]))?(?::([^:'"()[\]]*))?$/s.exec(source);
    if (fmt) {
      exprText = fmt[1] ?? source;
      if (fmt[2]) field.conversion = fmt[2];
      if (fmt[3] !== undefined) field.format = fmt[3];
    }
    if (exprText.trimEnd().endsWith('=')) exprText = exprText.trimEnd().slice(0, -1);
    try {
      field.expr = withSpan(parseExpression(exprText.trim()), span);
    } catch (err) {
      if (!(err instanceof CompileError)) throw err;
      throw new CompileError(span, err.code, `Inside this f-string: ${err.message}`, err.hint);
    }
    parts.push(field);
    i = j + 1;
  }
  flush();
  return parts;
}

// f-string fields are parsed separately, so their positions are relative to the field.
// Point them all at the whole string instead, which is what a reader would expect.
function withSpan<T extends A.Expr>(node: T, span: Span): T {
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value && typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      if ('span' in obj) obj['span'] = span;
      for (const key of Object.keys(obj)) if (key !== 'span') visit(obj[key]);
    }
  };
  visit(node);
  return node;
}

function takeDocstring(body: A.Stmt[]): string | undefined {
  const first = body[0];
  if (first?.kind === 'ExprStmt' && first.value.kind === 'Str') {
    body.shift();
    return first.value.value;
  }
  return undefined;
}
