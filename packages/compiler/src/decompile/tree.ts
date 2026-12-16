import type * as A from '../syntax/ast';
import { fmtNum } from '../compile/lower/expr';

// Builders for syntax trees that come from blocks and so have no place in a file.

const span = { line: 1, col: 1, endLine: 1, endCol: 1 };

export const name = (id: string): A.Name => ({ kind: 'Name', id, span });
export const str = (value: string): A.Str => ({ kind: 'Str', value, span });
export const bool = (value: boolean): A.Bool => ({ kind: 'Bool', value, span });
export const num = (value: number): A.Expr => {
  const n: A.Num = { kind: 'Num', value: Math.abs(value), text: String(Math.abs(value)), span };
  return value < 0 ? { kind: 'UnaryOp', op: '-', operand: n, span } : n;
};
export const attribute = (object: A.Expr, attr: string): A.Attribute => ({ kind: 'Attribute', object, attr, span });
export const call = (func: string | A.Expr, ...args: A.Expr[]): A.Call => ({
  kind: 'Call',
  func: typeof func === 'string' ? name(func) : func,
  args,
  keywords: [],
  span,
});
export const subscript = (object: A.Expr, index: A.Expr): A.Subscript => ({ kind: 'Subscript', object, index, span });
export const binary = (op: A.BinOperator, left: A.Expr, right: A.Expr): A.BinOp => ({
  kind: 'BinOp',
  op,
  left,
  right,
  span,
});
export const compare = (op: A.CompareOperator, left: A.Expr, right: A.Expr): A.Compare => ({
  kind: 'Compare',
  left,
  ops: [op],
  comparators: [right],
  span,
});
export const logic = (op: 'and' | 'or', left: A.Expr, right: A.Expr): A.BoolOp => ({
  kind: 'BoolOp',
  op,
  left,
  right,
  span,
});
export const not = (operand: A.Expr): A.UnaryOp => ({ kind: 'UnaryOp', op: 'not', operand, span });

// Text that Python and the compiler would write back exactly the same as a number.
export const isPlainNumber = (text: string): boolean =>
  /^-?\d+(\.\d+)?$/.test(text) && text !== '-0' && fmtNum(Number(text)) === text;

// A value typed into a block. Scratch doesn't tell 5 from "5", so numbers are written as numbers.
export const literal = (text: string): A.Expr => (isPlainNumber(text) ? num(Number(text)) : str(text));
