import { BUILTIN_NAMES } from '../api/builtins';
import { API_BY_NAME, HAT_BY_NAME } from '../api/table';
import { STDLIB } from '../compile/program';
import { KEYWORDS } from '../syntax/tokenizer';

const RESERVED: readonly string[] = [
  ...KEYWORDS,
  ...API_BY_NAME.keys(),
  ...HAT_BY_NAME.keys(),
  ...BUILTIN_NAMES,
  ...STDLIB,
  'Stage',
  'Local',
  'Cloud',
  'Saved',
  'None',
  'True',
  'False',
  '_',
];

// Scratch names can be any text. Keeps the letters and digits, and joins the rest with "_".
export function identifier(raw: string, fallback: string): string {
  const words = raw.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '_');
  const name = words.replace(/^_+|_+$/g, '');
  if (!name) return fallback;
  return /^\p{L}/u.test(name) ? name : `_${name}`;
}

// Hands out names nothing else visible from the same place uses.
export class Names {
  private readonly taken: Set<string>;

  constructor(private readonly parent?: Names) {
    this.taken = new Set(parent ? [] : RESERVED);
  }

  private has(name: string): boolean {
    return this.taken.has(name) || !!this.parent?.has(name);
  }

  claim(raw: string, fallback: string): string {
    const base = identifier(raw, fallback);
    let name = base;
    for (let n = 2; this.has(name); n++) name = `${base}_${n}`;
    this.taken.add(name);
    return name;
  }
}
