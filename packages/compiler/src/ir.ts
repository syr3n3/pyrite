import type { Slot } from './api/types';
import type { Span } from './diagnostics';

// The Scratch IR: a tree of blocks that mirrors Scratch's model closely, but with
// object references instead of ids. Lowering builds it; emit.ts flattens it into
// project.json, assigning ids in a fixed traversal order so builds are reproducible.

export type ScalarValue = string | number | boolean;

export interface VariableSym {
  kind: 'variable';
  id: string;
  name: string;
  // 'stage' for globals, otherwise the sprite that owns it ("for this sprite only").
  owner: string;
  cloud: boolean;
  initial: ScalarValue;
}

export interface ListSym {
  kind: 'list';
  id: string;
  name: string;
  owner: string;
  initial: ScalarValue[];
}

export interface BroadcastSym {
  id: string;
  name: string;
}

export type Value =
  | { k: 'lit'; v: string }
  | { k: 'var'; sym: VariableSym }
  | { k: 'list'; sym: ListSym }
  | { k: 'block'; block: Block; bool: boolean };

export type Input =
  | { k: 'slot'; slot: Slot; value: Value }
  | { k: 'bool'; value: Value | null }
  | { k: 'stack'; body: Block[] }
  | { k: 'menu'; opcode: string; field: string; value: string; reporter?: Value }
  | { k: 'broadcast'; sym: BroadcastSym; reporter?: Value }
  | { k: 'shadow'; block: Block };

export type Field = [string, string | null];

export interface Origin {
  file: string;
  span: Span;
}

export interface Block {
  opcode: string;
  inputs: Record<string, Input>;
  fields: Record<string, Field>;
  mutation?: Record<string, string | unknown[]>;
  shadow?: boolean;
  origin?: Origin;
}

export interface Script {
  blocks: Block[];
  x: number;
  y: number;
  comment?: string;
}

export const lit = (v: string | number): Value => ({ k: 'lit', v: String(v) });
export const reporter = (block: Block, bool = false): Value => ({ k: 'block', block, bool });

export function block(
  opcode: string,
  inputs: Record<string, Input> = {},
  fields: Record<string, Field> = {},
  extra: Partial<Pick<Block, 'mutation' | 'shadow' | 'origin'>> = {},
): Block {
  return { opcode, inputs, fields, ...extra };
}

export const slot = (s: Slot, value: Value): Input => ({ k: 'slot', slot: s, value });
export const num = (value: Value): Input => slot('number', value);
export const text = (value: Value): Input => slot('text', value);
export const cond = (value: Value | null): Input => ({ k: 'bool', value });
export const stack = (body: Block[]): Input => ({ k: 'stack', body });
