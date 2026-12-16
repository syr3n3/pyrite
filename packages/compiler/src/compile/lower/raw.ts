import { SLOT_CODES, type Slot } from '../../api/types';
import { block, cond, slot, type Block, type Input } from '../../ir';
import type * as A from '../../syntax/ast';
import type { FnContext } from './context';
import { lowerCondition, lowerExpr, origin } from './expr';

// scratch_block() and @scratch_hat() write out a Scratch block that has no Python spelling,
// such as one from the Music extension. The first argument describes the block:
//
//   scratch_block("music_playDrumForBeats DRUM=music_menu_DRUM:DRUM BEATS=number", 1, 0.25)
//
// After the opcode comes one NAME=kind for each value that follows. A kind is an input type
// (number, text, angle...), "boolean", "field" for a fixed option, or menuOpcode:FIELD for an
// input with a dropdown. A "?" after the opcode marks a block that is true or false.

export const RAW_BLOCK = 'scratch_block';
export const RAW_HAT = 'scratch_hat';

// Extensions that are part of Scratch itself. A project that names any other won't load.
export const SCRATCH_EXTENSIONS: ReadonlySet<string> = new Set([
  'pen',
  'music',
  'videoSensing',
  'text2speech',
  'translate',
  'makeymakey',
  'microbit',
  'ev3',
  'boost',
  'wedo2',
  'gdxfor',
]);
const CORE: ReadonlySet<string> = new Set([
  'motion',
  'looks',
  'sound',
  'event',
  'control',
  'sensing',
  'operator',
  'data',
  'argument',
  'procedures',
]);

export const opcodePrefix = (opcode: string): string => opcode.slice(0, Math.max(0, opcode.indexOf('_')));
export const isKnownOpcode = (opcode: string): boolean =>
  CORE.has(opcodePrefix(opcode)) || SCRATCH_EXTENSIONS.has(opcodePrefix(opcode));

interface RawBlock {
  block: Block;
  boolean: boolean;
}

export function lowerRaw(ctx: FnContext, call: A.Call, pre: Block[]): RawBlock | null {
  const [spec, ...args] = call.args;
  const bad = (message: string) => {
    ctx.error(
      call.span,
      'scratch-block',
      message,
      'These come from imported Scratch projects and are best left as they are.',
    );
    return null;
  };
  if (spec?.kind !== 'Str') return bad('The first value must describe the Scratch block, in quotes.');
  const [head = '', ...words] = spec.value.split(' ').filter(Boolean);
  const boolean = head.endsWith('?');
  const opcode = boolean ? head.slice(0, -1) : head;
  if (!isKnownOpcode(opcode)) return bad(`Scratch has no block called "${opcode}".`);
  if (words.length !== args.length)
    return bad(`"${opcode}" describes ${words.length} values, but ${args.length} were given.`);

  const out = block(opcode, {}, {}, origin(ctx, call.span));
  for (const [i, word] of words.entries()) {
    const at = word.indexOf('=');
    const name = word.slice(0, at);
    const kind = word.slice(at + 1);
    const arg = args[i] as A.Expr;
    if (kind === 'field') {
      if (arg.kind !== 'Str') return bad(`${name} must be written in quotes.`);
      out.fields[name] = [arg.value, null];
    } else if (kind === 'boolean') out.inputs[name] = cond(lowerCondition(ctx, arg, pre));
    else {
      const input = rawInput(ctx, kind, arg, pre);
      if (!input) return bad(`"${word}" isn't a kind of value Pyrite knows.`);
      out.inputs[name] = input;
    }
  }
  const extension = opcodePrefix(opcode);
  if (SCRATCH_EXTENSIONS.has(extension)) ctx.target.project.extensions.add(extension);
  return { block: out, boolean };
}

function rawInput(ctx: FnContext, kind: string, arg: A.Expr, pre: Block[]): Input | null {
  if (kind in SLOT_CODES) return slot(kind as Slot, lowerExpr(ctx, arg, pre));
  const colon = kind.indexOf(':');
  if (colon < 1) return null;
  const menu = { k: 'menu' as const, opcode: kind.slice(0, colon), field: kind.slice(colon + 1) };
  const value = lowerExpr(ctx, arg, pre);
  return value.k === 'lit' ? { ...menu, value: value.v } : { ...menu, value: '', reporter: value };
}
