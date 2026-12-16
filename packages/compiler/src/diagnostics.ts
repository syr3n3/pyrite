export interface Span {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

export type Severity = 'error' | 'warning' | 'info';

export interface Diagnostic extends Span {
  file: string;
  severity: Severity;
  code: string;
  message: string;
  hint?: string;
}

export const NO_SPAN: Span = { line: 1, col: 1, endLine: 1, endCol: 1 };

export function spanFrom(start: Span, end: Span): Span {
  return { line: start.line, col: start.col, endLine: end.endLine, endCol: end.endCol };
}

// Thrown inside the tokenizer and parser to abandon the current statement.
// Everywhere else, problems are collected into a DiagnosticBag instead.
export class CompileError extends Error {
  constructor(
    readonly span: Span,
    readonly code: string,
    message: string,
    readonly hint?: string,
  ) {
    super(message);
  }
}

export class DiagnosticBag {
  readonly items: Diagnostic[] = [];
  private readonly seen = new Set<string>();

  constructor(private file: string) {}

  withFile(file: string): this {
    this.file = file;
    return this;
  }

  add(severity: Severity, span: Span, code: string, message: string, hint?: string): void {
    const key = `${this.file}:${span.line}:${span.col}:${code}:${message}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    const d: Diagnostic = { file: this.file, ...pickSpan(span), severity, code, message };
    if (hint) d.hint = hint;
    this.items.push(d);
  }

  error(span: Span, code: string, message: string, hint?: string): void {
    this.add('error', span, code, message, hint);
  }

  warning(span: Span, code: string, message: string, hint?: string): void {
    this.add('warning', span, code, message, hint);
  }

  info(span: Span, code: string, message: string, hint?: string): void {
    this.add('info', span, code, message, hint);
  }

  fromError(err: CompileError): void {
    this.error(err.span, err.code, err.message, err.hint);
  }

  get hasErrors(): boolean {
    return this.items.some((d) => d.severity === 'error');
  }
}

function pickSpan(s: Span): Span {
  return { line: s.line, col: s.col, endLine: s.endLine, endCol: s.endCol };
}
