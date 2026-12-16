import type { SbComment, SbInput } from '../emit';
import type { ScalarValue } from '../ir';

// A project.json written by Scratch or TurboWarp, read leniently: these files come from
// many tools, so only what the decompiler needs is assumed to be there.

export interface SbSourceBlock {
  opcode: string;
  next: string | null;
  inputs: Record<string, SbInput>;
  fields: Record<string, [string, (string | null)?]>;
  shadow?: boolean;
  topLevel?: boolean;
  mutation?: Record<string, unknown>;
}

export interface SbSourceTarget {
  isStage: boolean;
  name: string;
  variables: Record<string, [string, ScalarValue, boolean?]>;
  lists: Record<string, [string, ScalarValue[]]>;
  // A variable left lying on the canvas is stored as an array instead of a block.
  blocks: Record<string, SbSourceBlock | unknown[]>;
  comments?: Record<string, SbComment>;
  costumes: { name: string }[];
  sounds: { name: string }[];
}

// A variable or list, with the name it goes by in Python.
export interface Declared {
  id: string;
  kind: 'variable' | 'list';
  scratchName: string;
  name: string;
  // The sprite it belongs to, or null for everyone.
  sprite: string | null;
  cloud: boolean;
  initial: ScalarValue | ScalarValue[];
}

export interface ImportNote {
  // The sprite or "Stage".
  where: string;
  message: string;
}
