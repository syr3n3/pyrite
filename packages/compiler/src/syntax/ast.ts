import type { Span } from '../diagnostics';
import type { Comment } from './tokenizer';

// A Python-compatible subset of the CPython AST. Node and field names follow
// CPython where it doesn't cost clarity, so the shapes are familiar to contributors.

interface Node {
  span: Span;
}

export interface Num extends Node {
  kind: 'Num';
  value: number;
  // The literal as written (`0xff0000`, `1_000`), kept so formatting round-trips.
  text: string;
}

export interface Str extends Node {
  kind: 'Str';
  value: string;
}

export interface FStrPart {
  expr: Expr;
  // The text between the braces, kept verbatim for the formatter.
  source: string;
  format?: string;
  conversion?: string;
}

export interface FStr extends Node {
  kind: 'FStr';
  parts: (Str | FStrPart)[];
}

export interface Bool extends Node {
  kind: 'Bool';
  value: boolean;
}

export interface NoneLit extends Node {
  kind: 'None';
}

export interface Name extends Node {
  kind: 'Name';
  id: string;
}

export interface Attribute extends Node {
  kind: 'Attribute';
  object: Expr;
  attr: string;
}

export interface Subscript extends Node {
  kind: 'Subscript';
  object: Expr;
  index: Expr;
}

export interface Keyword {
  name: string;
  value: Expr;
  span: Span;
}

export interface Call extends Node {
  kind: 'Call';
  func: Expr;
  args: Expr[];
  keywords: Keyword[];
}

export type BinOperator = '+' | '-' | '*' | '/' | '//' | '%' | '**';

export interface BinOp extends Node {
  kind: 'BinOp';
  op: BinOperator;
  left: Expr;
  right: Expr;
}

export interface UnaryOp extends Node {
  kind: 'UnaryOp';
  op: '-' | '+' | 'not';
  operand: Expr;
}

export interface BoolOp extends Node {
  kind: 'BoolOp';
  op: 'and' | 'or';
  left: Expr;
  right: Expr;
}

export type CompareOperator = '==' | '!=' | '<' | '>' | '<=' | '>=' | 'in' | 'not in' | 'is' | 'is not';

export interface Compare extends Node {
  kind: 'Compare';
  left: Expr;
  ops: CompareOperator[];
  comparators: Expr[];
}

export interface IfExp extends Node {
  kind: 'IfExp';
  test: Expr;
  body: Expr;
  orelse: Expr;
}

export interface ListLit extends Node {
  kind: 'List';
  elts: Expr[];
}

export type Expr =
  | Num
  | Str
  | FStr
  | Bool
  | NoneLit
  | Name
  | Attribute
  | Subscript
  | Call
  | BinOp
  | UnaryOp
  | BoolOp
  | Compare
  | IfExp
  | ListLit;

export interface ExprStmt extends Node {
  kind: 'ExprStmt';
  value: Expr;
}

export interface Assign extends Node {
  kind: 'Assign';
  target: Expr;
  value: Expr | null;
  // `hp: Local[int] = 100` keeps its annotation; plain assignments have none.
  annotation?: Expr;
}

export type AugOperator = BinOperator;

export interface AugAssign extends Node {
  kind: 'AugAssign';
  target: Expr;
  op: AugOperator;
  value: Expr;
}

export interface If extends Node {
  kind: 'If';
  test: Expr;
  body: Stmt[];
  orelse: Stmt[];
  // True when `orelse` is a single If written as `elif`, so the formatter can keep it that way.
  elif: boolean;
}

export interface While extends Node {
  kind: 'While';
  test: Expr;
  body: Stmt[];
}

export interface For extends Node {
  kind: 'For';
  target: Name;
  iter: Expr;
  body: Stmt[];
}

export interface Simple extends Node {
  kind: 'Break' | 'Continue' | 'Pass';
}

export interface Return extends Node {
  kind: 'Return';
  value: Expr | null;
}

export interface Param {
  name: string;
  span: Span;
  annotation?: Expr;
}

export interface FunctionDef extends Node {
  kind: 'FunctionDef';
  name: string;
  nameSpan: Span;
  params: Param[];
  returns?: Expr;
  body: Stmt[];
  decorators: Expr[];
  docstring?: string;
}

export interface Global extends Node {
  kind: 'Global';
  names: string[];
}

export interface ImportName {
  name: string;
  alias?: string;
  span: Span;
}

export interface Import extends Node {
  kind: 'Import';
  names: ImportName[];
}

export interface ImportFrom extends Node {
  kind: 'ImportFrom';
  module: string;
  names: ImportName[];
}

export interface Del extends Node {
  kind: 'Del';
  target: Expr;
}

export type Stmt =
  ExprStmt | Assign | AugAssign | If | While | For | Simple | Return | FunctionDef | Global | Import | ImportFrom | Del;

export interface Module {
  body: Stmt[];
  comments: Comment[];
  docstring?: string;
}
