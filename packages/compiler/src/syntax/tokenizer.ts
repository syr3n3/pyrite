import { CompileError, type Span } from '../diagnostics';

export type TokenKind = 'name' | 'keyword' | 'number' | 'string' | 'op' | 'newline' | 'indent' | 'dedent' | 'eof';

export interface Token extends Span {
  kind: TokenKind;
  value: string;
  // For strings: the prefix letters (f, r, b...) lower-cased, and the raw source text,
  // which the f-string parser needs to map inner expressions back to columns.
  prefix?: string;
  raw?: string;
  // For numbers: the literal exactly as written, so `0xff0000` survives a round trip.
  text?: string;
}

export interface Comment extends Span {
  text: string;
  // True when the comment sits on a line of its own rather than after code.
  ownLine: boolean;
}

export interface TokenizeResult {
  tokens: Token[];
  comments: Comment[];
}

export const KEYWORDS = new Set([
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
]);

const OPERATORS = [
  '**=',
  '//=',
  '>>=',
  '<<=',
  '...',
  '==',
  '!=',
  '<=',
  '>=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '//',
  '**',
  '->',
  '&=',
  '|=',
  '^=',
  '<<',
  '>>',
  ':=',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ',',
  ':',
  '.',
  '@',
  ';',
  '&',
  '|',
  '^',
  '~',
];

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0' };

// Width of an indentation tab. Python uses 8, but nobody mixing tabs into Pyrite code
// expects that, and the editor inserts 4 spaces.
const TAB_WIDTH = 4;

export function tokenize(source: string): TokenizeResult {
  const src = source.replace(/\r\n?/g, '\n');
  const tokens: Token[] = [];
  const comments: Comment[] = [];
  const indents = [0];
  let i = 0;
  let line = 1;
  let lineStart = 0;
  let depth = 0;
  let atLineStart = true;

  const col = (pos: number) => pos - lineStart + 1;
  const push = (kind: TokenKind, value: string, startLine: number, startCol: number, extra?: Partial<Token>) =>
    tokens.push({ kind, value, line: startLine, col: startCol, endLine: line, endCol: col(i), ...extra });

  while (i < src.length) {
    if (atLineStart) {
      atLineStart = false;
      let width = 0;
      while (src[i] === ' ' || src[i] === '\t') {
        width = src[i] === '\t' ? (Math.floor(width / TAB_WIDTH) + 1) * TAB_WIDTH : width + 1;
        i++;
      }
      // Blank and comment-only lines don't affect indentation.
      if (i >= src.length || src[i] === '\n' || src[i] === '#') {
        if (src[i] === '#') readComment(true);
        if (src[i] === '\n') newline();
        atLineStart = true;
        continue;
      }
      if (depth === 0) {
        const top = indents[indents.length - 1] ?? 0;
        const here = { line, col: col(i), endLine: line, endCol: col(i) };
        if (width > top) {
          indents.push(width);
          tokens.push({ kind: 'indent', value: '', ...here });
        } else if (width < top) {
          while (width < (indents[indents.length - 1] ?? 0)) {
            indents.pop();
            tokens.push({ kind: 'dedent', value: '', ...here });
          }
          if (width !== indents[indents.length - 1]) {
            throw new CompileError(
              { ...here, col: 1 },
              'indent-mismatch',
              "This line's indentation doesn't line up with any block above it.",
              'Indent with 4 spaces per level, and make lines in the same block start in the same column.',
            );
          }
        }
      }
    }

    const c = src[i] as string;
    if (c === '\n') {
      if (depth === 0 && tokens.length && tokens[tokens.length - 1]?.kind !== 'newline') {
        tokens.push({ kind: 'newline', value: '', line, col: col(i), endLine: line, endCol: col(i) + 1 });
      }
      newline();
      atLineStart = depth === 0;
      continue;
    }
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '#') {
      readComment(false);
      continue;
    }
    if (c === '\\' && src[i + 1] === '\n') {
      i++;
      newline();
      continue;
    }

    const startLine = line;
    const startCol = col(i);
    const start = i;

    const stringMatch = /^([fFrRbBuU]{0,2})('''|"""|'|")/.exec(src.slice(i, i + 5));
    if (stringMatch) {
      readString(stringMatch[1] ?? '', stringMatch[2] ?? '"', start, startLine, startCol);
      continue;
    }

    const numberMatch =
      /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)/.exec(
        src.slice(i, i + 64),
      );
    if (numberMatch && /[\d.]/.test(c) && !(c === '.' && !/\d/.test(src[i + 1] ?? ''))) {
      const text = numberMatch[0];
      i += text.length;
      push('number', String(parseNumber(text)), startLine, startCol, { text });
      continue;
    }

    const nameMatch = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(src.slice(i, i + 256));
    if (nameMatch) {
      const word = nameMatch[0];
      i += word.length;
      push(KEYWORDS.has(word) ? 'keyword' : 'name', word, startLine, startCol);
      continue;
    }

    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (op) {
      if ('([{'.includes(op)) depth++;
      else if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
      i += op.length;
      push('op', op, startLine, startCol);
      continue;
    }

    throw new CompileError(
      { line, col: col(i), endLine: line, endCol: col(i) + 1 },
      'unexpected-character',
      `Python doesn't understand the character '${c}' here.`,
    );
  }

  if (tokens.length && tokens[tokens.length - 1]?.kind !== 'newline') {
    tokens.push({ kind: 'newline', value: '', line, col: col(i), endLine: line, endCol: col(i) });
  }
  while (indents.length > 1) {
    indents.pop();
    tokens.push({ kind: 'dedent', value: '', line, col: 1, endLine: line, endCol: 1 });
  }
  tokens.push({ kind: 'eof', value: '', line, col: col(i), endLine: line, endCol: col(i) });
  return { tokens, comments };

  function newline() {
    i++;
    line++;
    lineStart = i;
  }

  function readComment(ownLine: boolean) {
    const startCol = col(i);
    const end = src.indexOf('\n', i);
    const stop = end === -1 ? src.length : end;
    comments.push({ text: src.slice(i + 1, stop), ownLine, line, col: startCol, endLine: line, endCol: col(stop) });
    i = stop;
  }

  function readString(prefixRaw: string, quote: string, start: number, startLine: number, startCol: number) {
    const prefix = prefixRaw.toLowerCase();
    if (prefix.includes('b')) {
      throw new CompileError(
        { line, col: startCol, endLine: line, endCol: startCol + 2 },
        'bytes-literal',
        'Byte strings (b"...") have no Scratch equivalent.',
        'Use a normal string instead.',
      );
    }
    const escapes = !prefix.includes('r');
    i += prefixRaw.length + quote.length;
    let value = '';
    for (;;) {
      if (i >= src.length || (quote.length === 1 && src[i] === '\n')) {
        throw new CompileError(
          { line: startLine, col: startCol, endLine: startLine, endCol: startCol + 1 },
          'unclosed-string',
          'This text (string) is never closed with a matching quote.',
          `Add a ${quote} at the end of the text.`,
        );
      }
      if (src.startsWith(quote, i)) {
        i += quote.length;
        break;
      }
      const ch = src[i] as string;
      if (ch === '\\' && escapes) {
        const next = src[i + 1] ?? '';
        const mapped = ESCAPES[next];
        if (mapped !== undefined) {
          value += mapped;
          i += 2;
          continue;
        }
        if (next === '\n') {
          i++;
          newline();
          continue;
        }
        if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(src.slice(i + 2, i + 6))) {
          value += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16));
          i += 6;
          continue;
        }
        if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(src.slice(i + 2, i + 4))) {
          value += String.fromCharCode(parseInt(src.slice(i + 2, i + 4), 16));
          i += 4;
          continue;
        }
      }
      if (ch === '\n') {
        value += ch;
        newline();
        continue;
      }
      value += ch;
      i++;
    }
    push('string', value, startLine, startCol, { prefix, raw: src.slice(start, i) });
  }
}

function parseNumber(text: string): number {
  const clean = text.replace(/_/g, '');
  if (/^0[xX]/.test(clean)) return parseInt(clean.slice(2), 16);
  if (/^0[bB]/.test(clean)) return parseInt(clean.slice(2), 2);
  if (/^0[oO]/.test(clean)) return parseInt(clean.slice(2), 8);
  return Number(clean);
}
