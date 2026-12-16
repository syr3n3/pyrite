import { SLOT_CODES } from './api/types';
import type { Block, Input, Origin, Script, Value } from './ir';

// project.json shapes, as written by Scratch 3.
export type SbInput = [number, ...unknown[]];

export interface SbBlock {
  opcode: string;
  next: string | null;
  parent: string | null;
  inputs: Record<string, SbInput>;
  fields: Record<string, [string, string | null]>;
  shadow: boolean;
  topLevel: boolean;
  x?: number;
  y?: number;
  mutation?: Record<string, unknown>;
  comment?: string;
}

export interface SbComment {
  blockId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  text: string;
}

export interface EmittedTarget {
  blocks: Record<string, SbBlock>;
  comments: Record<string, SbComment>;
}

export type SourceMap = Record<string, Origin>;

// Primitive codes for inputs holding a variable or list reporter directly.
const VARIABLE_PRIMITIVE = 12;
const LIST_PRIMITIVE = 13;
const BROADCAST_PRIMITIVE = 11;

// Ids are short, stable and unique across the whole project. Scratch only needs
// uniqueness within a target, but project-wide ids make source maps simpler.
export class IdGenerator {
  private n = 0;
  constructor(private readonly prefix: string) {}
  next(): string {
    return `${this.prefix}${(this.n++).toString(36)}`;
  }
}

export function emitScripts(scripts: Script[], ids: IdGenerator, sourceMap: SourceMap): EmittedTarget {
  const blocks: Record<string, SbBlock> = {};
  const comments: Record<string, SbComment> = {};

  const emitBlock = (b: Block, parent: string | null): string => {
    const id = ids.next();
    const out: SbBlock = {
      opcode: b.opcode,
      next: null,
      parent,
      inputs: {},
      fields: b.fields,
      shadow: !!b.shadow,
      topLevel: false,
    };
    if (b.mutation) out.mutation = { tagName: 'mutation', children: [], ...b.mutation };
    blocks[id] = out;
    if (b.origin) sourceMap[id] = b.origin;
    for (const [name, input] of Object.entries(b.inputs)) {
      const encoded = emitInput(input, id);
      if (encoded) out.inputs[name] = encoded;
    }
    return id;
  };

  const emitChain = (chain: Block[], parent: string | null): string | null => {
    let first: string | null = null;
    let prev: string | null = null;
    for (const b of chain) {
      const id = emitBlock(b, prev ?? parent);
      if (prev) (blocks[prev] as SbBlock).next = id;
      else first = id;
      prev = id;
    }
    return first;
  };

  const valueRef = (v: Value, parent: string): unknown => {
    switch (v.k) {
      case 'var':
        return [VARIABLE_PRIMITIVE, v.sym.name, v.sym.id];
      case 'list':
        return [LIST_PRIMITIVE, v.sym.name, v.sym.id];
      case 'block':
        return emitBlock(v.block, parent);
      case 'lit':
        throw new Error('literal values are encoded inline, not referenced');
    }
  };

  const emitInput = (input: Input, parent: string): SbInput | null => {
    switch (input.k) {
      case 'slot': {
        const code = SLOT_CODES[input.slot];
        if (input.value.k === 'lit') return [1, [code, input.value.v]];
        const empty = input.slot === 'color' ? '#000000' : '';
        return [3, valueRef(input.value, parent), [code, empty]];
      }
      case 'bool':
        if (!input.value) return null;
        if (input.value.k === 'lit') throw new Error('boolean inputs take a block, not a literal');
        return [2, valueRef(input.value, parent)];
      case 'stack': {
        const first = emitChain(input.body, parent);
        return first ? [2, first] : null;
      }
      case 'menu': {
        const shadowId = emitBlock(
          { opcode: input.opcode, inputs: {}, fields: { [input.field]: [input.value, null] }, shadow: true },
          parent,
        );
        if (!input.reporter) return [1, shadowId];
        return [3, valueRef(input.reporter, parent), shadowId];
      }
      case 'broadcast': {
        const shadow = [BROADCAST_PRIMITIVE, input.sym.name, input.sym.id];
        if (!input.reporter) return [1, shadow];
        return [3, valueRef(input.reporter, parent), shadow];
      }
      case 'shadow':
        return [1, emitBlock(input.block, parent)];
    }
  };

  for (const script of scripts) {
    const first = emitChain(script.blocks, null);
    if (!first) continue;
    const top = blocks[first] as SbBlock;
    top.topLevel = true;
    top.x = script.x;
    top.y = script.y;
    if (script.comment) {
      const commentId = ids.next();
      top.comment = commentId;
      comments[commentId] = {
        blockId: first,
        x: script.x + 400,
        y: script.y,
        width: 300,
        height: Math.min(400, 40 + 18 * script.comment.split('\n').length),
        minimized: false,
        text: script.comment,
      };
    }
  }
  return { blocks, comments };
}
