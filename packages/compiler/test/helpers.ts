import {
  compileProject,
  type AnimationInput,
  type CompileResult,
  type ProjectInput,
  type SbProject,
  type SbTarget,
} from '../src';
import type { SbBlock } from '../src/emit';

const costume = (name: string) => ({
  name,
  assetId: '0'.repeat(32),
  md5ext: `${'0'.repeat(32)}.svg`,
  dataFormat: 'svg',
  rotationCenterX: 0,
  rotationCenterY: 0,
});

export interface Fixture {
  sprites?: Record<string, string>;
  stage?: string;
  modules?: Record<string, string>;
  costumes?: string[];
  animations?: Record<string, AnimationInput[]>;
  backdrops?: string[];
  options?: ProjectInput['options'];
  data?: ProjectInput['data'];
}

// Compiles a project from source strings. A sprite named "Player" gets the
// "# pyrite: sprite=Player" header added for it.
export function build(fixture: Fixture | string): CompileResult {
  const f: Fixture = typeof fixture === 'string' ? { sprites: { Sprite1: fixture } } : fixture;
  const sprites = f.sprites ?? {};
  const scripts = Object.entries(sprites).map(([name, source]) => ({
    path: `scripts/${name}.py`,
    source: `# pyrite: sprite=${name}\n${source}`,
  }));
  if (f.stage !== undefined) scripts.push({ path: 'scripts/stage.py', source: `# pyrite: stage\n${f.stage}` });
  const modules = Object.fromEntries(
    Object.entries(f.modules ?? {}).map(([name, source]) => [name, { path: `${name}.py`, source }]),
  );
  return compileProject({
    stage: { name: 'Stage', costumes: (f.backdrops ?? ['backdrop1']).map(costume), sounds: [] },
    sprites: Object.keys(sprites).map((name) => ({
      name,
      costumes: (f.costumes ?? ['costume1']).map(costume),
      sounds: [],
      animations: f.animations?.[name],
    })),
    scripts,
    modules,
    data: f.data,
    options: f.options,
  });
}

export function errors(result: CompileResult): string[] {
  return result.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code}: ${d.message}`);
}

export function codes(result: CompileResult, severity?: string): string[] {
  return result.diagnostics.filter((d) => !severity || d.severity === severity).map((d) => d.code);
}

interface HasProject {
  project: SbProject;
}

export function target(result: HasProject, name: string): SbTarget {
  const t = result.project.targets.find((x) => x.name === name);
  if (!t) throw new Error(`no target ${name}`);
  return t;
}

// Renders every top-level script of a target as indented text, one block per line,
// with inputs written inline: "data_setvariableto VARIABLE=x VALUE:(operator_add NUM1:[x] NUM2:"1")".
export function scripts(result: HasProject, name = 'Sprite1'): string[] {
  const t = target(result, name);
  const names = varNames(result);
  return Object.entries(t.blocks)
    .filter(([, b]) => b.topLevel)
    .map(([id]) => renderStack(t.blocks, id, 0, names).join('\n'));
}

function varNames(result: HasProject): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of result.project.targets) {
    for (const [id, v] of Object.entries(t.variables)) m.set(id, v[0]);
    for (const [id, l] of Object.entries(t.lists)) m.set(id, l[0]);
  }
  return m;
}

function renderStack(
  blocks: Record<string, SbBlock>,
  id: string | null,
  depth: number,
  names: Map<string, string>,
): string[] {
  const lines: string[] = [];
  while (id) {
    const b = blocks[id] as SbBlock;
    lines.push('  '.repeat(depth) + renderBlock(blocks, b, names));
    for (const [key, input] of Object.entries(b.inputs)) {
      if (key.startsWith('SUBSTACK') && typeof input[1] === 'string') {
        lines.push(`${'  '.repeat(depth + 1)}${key}:`);
        lines.push(...renderStack(blocks, input[1], depth + 2, names));
      }
    }
    id = b.next;
  }
  return lines;
}

function renderBlock(blocks: Record<string, SbBlock>, b: SbBlock, names: Map<string, string>): string {
  const parts: string[] = [b.opcode];
  for (const [key, field] of Object.entries(b.fields)) parts.push(`${key}=${String((field as unknown[])[0])}`);
  if (b.mutation?.proccode) parts.push(`"${String(b.mutation.proccode)}"`);
  for (const [key, input] of Object.entries(b.inputs)) {
    if (key.startsWith('SUBSTACK') || key === 'custom_block') continue;
    parts.push(`${key}:${renderInput(blocks, input, names)}`);
  }
  return parts.join(' ');
}

function renderInput(blocks: Record<string, SbBlock>, input: unknown[], names: Map<string, string>): string {
  const main = input[1];
  if (Array.isArray(main)) return renderPrimitive(main, names);
  if (typeof main !== 'string') return '_';
  const b = blocks[main] as SbBlock;
  if (b.shadow && Object.keys(b.fields).length === 1 && !Object.keys(b.inputs).length) {
    return String((Object.values(b.fields)[0] as unknown[])[0]);
  }
  return `(${renderBlock(blocks, b, names)})`;
}

function renderPrimitive(p: unknown[], names: Map<string, string>): string {
  const [code, value] = p as [number, string];
  if (code === 12 || code === 13) return `[${names.get(p[2] as string) ?? value}]`;
  if (code === 11) return `<${value}>`;
  return JSON.stringify(value);
}

// The integrity rules Scratch relies on when loading: every parent/next/input link points at a
// block that exists and links back, and every variable or list a block uses is declared.
export function validate(project: SbProject): string[] {
  const problems: string[] = [];
  const stage = project.targets.find((t) => t.isStage);
  for (const t of project.targets) {
    const B = t.blocks;
    const vars = new Set([...Object.keys(t.variables), ...Object.keys(stage?.variables ?? {})]);
    const lists = new Set([...Object.keys(t.lists), ...Object.keys(stage?.lists ?? {})]);
    for (const [id, b] of Object.entries(B)) {
      const where = `${t.name}/${id} ${b.opcode}`;
      if (b.topLevel && b.parent) problems.push(`${where}: top-level block has a parent`);
      if (!b.topLevel && !b.parent) problems.push(`${where}: orphan`);
      if (b.parent && !B[b.parent]) problems.push(`${where}: missing parent`);
      if (b.next && B[b.next]?.parent !== id) problems.push(`${where}: next doesn't link back`);
      if (b.parent && B[b.parent]) {
        const p = B[b.parent] as SbBlock;
        const linked = p.next === id || Object.values(p.inputs).some((input) => input.includes(id));
        if (!linked) problems.push(`${where}: not linked from its parent`);
      }
      for (const [key, input] of Object.entries(b.inputs)) {
        for (const x of input.slice(1)) {
          if (typeof x === 'string' && B[x]?.parent !== id) problems.push(`${where}.${key}: child doesn't link back`);
          if (Array.isArray(x) && x[0] === 12 && !vars.has(x[2] as string))
            problems.push(`${where}.${key}: undeclared variable ${String(x[1])}`);
          if (Array.isArray(x) && x[0] === 13 && !lists.has(x[2] as string))
            problems.push(`${where}.${key}: undeclared list ${String(x[1])}`);
        }
      }
      const v = b.fields['VARIABLE'];
      if (v && !vars.has(v[1] as string)) problems.push(`${where}: undeclared variable ${v[0]}`);
      const l = b.fields['LIST'];
      if (l && !lists.has(l[1] as string)) problems.push(`${where}: undeclared list ${l[0]}`);
    }
  }
  return problems;
}

export function allOpcodes(result: HasProject, name = 'Sprite1'): string[] {
  return Object.values(target(result, name).blocks).map((b) => b.opcode);
}
