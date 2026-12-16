// The part of Blockly's JSON save format that Pyrite uses. The compiler package has no
// Blockly dependency, so the conversion can run (and be fuzzed) without a workspace.

export interface BlockInput {
  block?: BlockJson;
  // The editable literal underneath, shown when nothing is plugged in.
  shadow?: BlockJson;
}

export interface BlockJson {
  type: string;
  id?: string;
  x?: number;
  y?: number;
  fields?: Record<string, unknown>;
  inputs?: Record<string, BlockInput>;
  next?: { block?: BlockJson };
  // What a block with a variable number of inputs needs to rebuild them.
  extraState?: unknown;
  icons?: { comment?: { text: string; pinned?: boolean; height?: number; width?: number } };
  // Layout the blocks don't draw, as JSON. See BlockNotes.
  data?: string;
}

// Kept in a block's `data`: the parts of the Python layout that have no place on a block.
export interface BlockNotes {
  // A blank line comes before this statement.
  blank?: true;
  // The last line of the block's comment goes at the end of the line of code.
  inline?: true;
  // The block's comment is a docstring.
  doc?: true;
  // Set on code outside any function, which tells it apart from blocks lying loose on the canvas.
  top?: true;
  // This assignment makes a local variable, so no `global` line is added for it.
  local?: true;
  // A function's `-> type`.
  returns?: string;
  // Comments at the end of `else:`, `elif`, `def` and decorator lines.
  ends?: Record<string, string>;
}

export interface BlockProgram {
  // The "# pyrite: ..." line, which the editor manages rather than the canvas.
  header: string | null;
  // One entry per event, function or run of top-level code, in source order.
  stacks: BlockJson[];
}

export interface CallState {
  name: string;
  // One per argument: the keyword it's passed by, or null.
  args: (string | null)[];
}

export interface IfState {
  elifs: number;
  hasElse: boolean;
}

export function readNotes(block: BlockJson): BlockNotes {
  if (!block.data) return {};
  try {
    return JSON.parse(block.data) as BlockNotes;
  } catch {
    return {};
  }
}

// Whether a text reads as a Python number. Typing 5 in a block means the number 5; the text
// "5" needs the block with quotes.
export function isNumeric(text: string): boolean {
  if (/^-?0\d/.test(text)) return false;
  return /^-?(0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*(\.[\d_]*)?|\.\d[\d_]*)([eE][+-]?\d+)?)$/.test(text);
}

// Text that can sit in a one-line field without changing.
export const isPlainText = (text: string): boolean => !/[\p{Cc}\p{Zl}\p{Zp}\p{Cf}]/u.test(text);

// The block type for a Scratch dropdown that can also hold another block.
export const menuType = (opcode: string): string => `menu_${opcode}`;

// "_mouse_" is what Scratch stores; Python code says "mouse".
export const friendlyDefault = (value: string): string => value.replace(/^_(.*)_$/, '$1');

// Comment text drops its "# " on a block. Comments written any other way keep the "#".
export const hashed = (line: string): string => (line.startsWith('#') ? line : `# ${line}`.trimEnd());

export const isFunctionBlock = (block: BlockJson): boolean => block.type === 'define' || block.type.startsWith('hat_');
