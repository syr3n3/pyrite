import { BUILTINS } from '../api/builtins';
import { API_BY_NAME, HAT_BY_NAME, type HatEntry } from '../api/table';
import type { ApiEntry, ApiParam, BuiltinDoc } from '../api/types';
import { expr } from '../syntax/format';
import type * as A from '../syntax/ast';
import { blockSvg } from './block-svg';

// Signatures and documentation for everything Pyrite knows about, in one shape, so
// completions, hover and signature help describe things the same way.

export interface Doc {
  name: string;
  signature: string;
  params: string[];
  doc: string;
  example?: string;
  // An SVG picture of the block, when there is one.
  block?: string;
  // Text inserted by completion, in Monaco snippet syntax.
  snippet: string;
  shape: 'stack' | 'cap' | 'reporter' | 'boolean' | 'hat' | 'value';
}

const BUILTIN_BY_NAME = new Map(BUILTINS.map((b) => [b.name, b]));

const FRIENDLY_TARGETS: Record<string, string> = {
  _random_: 'random position',
  _mouse_: 'mouse-pointer',
  _myself_: 'myself',
  _edge_: 'edge',
  _stage_: 'stage',
};

const placeholderEscape = (s: string) => s.replace(/[$}\\]/g, '\\$&');

function paramPlaceholder(p: ApiParam): string {
  switch (p.type.kind) {
    case 'menu':
    case 'field': {
      const d = FRIENDLY_TARGETS[p.default] ?? p.default.toLowerCase();
      return d ? `"${d}"` : p.name;
    }
    case 'broadcast':
      return `"${p.default}"`;
    case 'value':
      return p.default === '' ? p.name : p.type.slot === 'text' ? `"${p.default}"` : p.default;
    default:
      return p.name;
  }
}

function callSnippet(name: string, placeholders: string[]): string {
  const args = placeholders.map((p, i) => `\${${i + 1}:${placeholderEscape(p)}}`);
  return `${name}(${args.join(', ')})`;
}

export function apiDoc(e: ApiEntry): Doc {
  const params = e.params.map((p) => p.name);
  return {
    name: e.name,
    signature: `${e.name}(${params.join(', ')})`,
    params,
    doc: e.doc,
    example: e.example,
    block: blockSvg(e.label, e.category, e.shape),
    snippet: callSnippet(e.name, e.params.map(paramPlaceholder)),
    shape: e.shape,
  };
}

const HAT_PLACEHOLDER: Record<HatEntry['params'][number]['kind'], string> = {
  key: '"space"',
  backdrop: '"backdrop1"',
  message: '"message1"',
  greaterThan: '"timer"',
  value: '10',
  animation: '"jump"',
};

export function hatDoc(h: HatEntry): Doc {
  const params = h.params.map((p) => p.name);
  const args = h.params.length ? `(${params.join(', ')})` : '';
  const call = h.params.length
    ? callSnippet(
        h.name,
        h.params.map((p) => HAT_PLACEHOLDER[p.kind]),
      )
    : h.name;
  return {
    name: h.name,
    signature: `@${h.name}${args}`,
    params,
    doc: h.doc,
    example: h.example,
    block: blockSvg(h.label, h.category ?? (h.name === 'when_i_start_as_clone' ? 'control' : 'events'), 'hat'),
    // Only its own line. With a function in it too, pressing Enter after typing the name in full
    // would put a second one around the function being typed next.
    snippet: call,
    shape: 'hat',
  };
}

export function builtinDoc(b: BuiltinDoc): Doc {
  const params =
    /\((.*)\)/
      .exec(b.signature)?.[1]
      ?.split(',')
      .map((p) => p.trim())
      .filter(Boolean) ?? [];
  const isValue = !b.signature.includes('(');
  const short = b.name.includes('.') ? b.name.slice(b.name.indexOf('.') + 1) : b.name;
  return {
    name: b.name,
    signature: b.signature,
    params,
    doc: b.doc,
    example: b.example,
    snippet: isValue
      ? short
      : callSnippet(
          short,
          params.filter((p) => !p.startsWith('*') && p !== '...'),
        ),
    shape: isValue ? 'value' : b.shape,
  };
}

export function lookupDoc(name: string): Doc | null {
  const api = API_BY_NAME.get(name);
  if (api) return apiDoc(api);
  const builtin = BUILTIN_BY_NAME.get(name);
  if (builtin) return builtinDoc(builtin);
  const hat = HAT_BY_NAME.get(name);
  return hat ? hatDoc(hat) : null;
}

export function functionDoc(fn: A.FunctionDef): Doc {
  const params = fn.params.map((p) => (p.annotation ? `${p.name}: ${expr(p.annotation)}` : p.name));
  const returns = fn.returns ? ` -> ${expr(fn.returns)}` : '';
  return {
    name: fn.name,
    signature: `def ${fn.name}(${params.join(', ')})${returns}`,
    params: fn.params.map((p) => p.name),
    doc: fn.docstring?.trim() ?? '',
    snippet: callSnippet(
      fn.name,
      fn.params.map((p) => p.name),
    ),
    shape: 'stack',
  };
}

export const codeBlock = (code: string): string => `\`\`\`python\n${code}\n\`\`\``;

export function markdown(d: Doc, extra?: string): string {
  const parts = [codeBlock(d.signature)];
  if (d.doc) parts.push(d.doc);
  if (extra) parts.push(extra);
  if (d.example) parts.push('**Example**', codeBlock(d.example));
  return parts.join('\n\n');
}
