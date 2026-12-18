import * as Blockly from 'blockly/core';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  API,
  formatSource,
  fromBlocks,
  isProgramStack,
  parse,
  toBlocks,
  type BlockJson,
  type BlockProgram,
} from '@pyrite/compiler';
import { registerBlocks } from '../src/renderer/blocks/definitions';
import { ScriptFuzzer } from './fuzz';

const ROOT = join(import.meta.dirname, '..');
// Scripts that ship with Pyrite or show how people write it. PYRITE_CORPUS adds a folder.
const CORPUS = ['packages/compiler/test/fixtures', 'examples', 'libraries', 'resources/templates']
  .map((d) => join(ROOT, d))
  .concat(process.env['PYRITE_CORPUS'] ?? [])
  .filter(existsSync);

const scripts = CORPUS.flatMap((dir) =>
  (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.py')).map((f) => join(dir, f)),
);

// Loads blocks into a real Blockly workspace and reads them back, which checks that every
// block, field and input the converter uses exists and keeps its value.
function throughBlockly(program: BlockProgram): BlockProgram {
  const workspace = new Blockly.Workspace();
  try {
    const stacks = program.stacks.map(
      (s) =>
        Blockly.serialization.blocks.save(
          Blockly.serialization.blocks.append(s as unknown as Blockly.serialization.blocks.State, workspace),
        ) as unknown as BlockJson,
    );
    return { header: program.header, stacks };
  } finally {
    workspace.dispose();
  }
}

function roundTrip(source: string): { canonical: string; again: string; viaBlockly: string; program: BlockProgram } {
  const canonical = formatSource(source);
  if (canonical === null) {
    const problems = parse(source).diagnostics.map((d) => `${d.line}: ${d.message}`);
    throw new Error(`syntax errors: ${problems.join(' ')}\n${source}`);
  }
  const program = toBlocks(source) as BlockProgram;
  return { canonical, program, again: fromBlocks(program), viaBlockly: fromBlocks(throughBlockly(program)) };
}

// Goes through a list instead of calling itself, because a long script nests deeper than that allows.
function count(program: BlockProgram, type: string): number {
  let found = 0;
  const todo: unknown[] = [...program.stacks];
  while (todo.length) {
    const item = todo.pop();
    if (typeof item !== 'object' || item === null) continue;
    if ((item as { type?: unknown }).type === type) found++;
    todo.push(...Object.values(item));
  }
  return found;
}

beforeAll(() => {
  registerBlocks();
  // Events wait for a timer, which never runs while thousands of scripts are converted.
  Blockly.Events.disable();
});

describe('Python to blocks and back', () => {
  for (const file of scripts) {
    it(`keeps ${file.slice(ROOT.length + 1)}`, () => {
      const { canonical, again, viaBlockly, program } = roundTrip(readFileSync(file, 'utf8'));
      expect(again).toBe(canonical);
      expect(viaBlockly).toBe(canonical);
      expect(program.stacks.every(isProgramStack)).toBe(true);
      expect(count(program, 'python')).toBe(0);
    });
  }

  it('keeps random scripts', () => {
    let scriptsWithText = 0;
    const runs = Number(process.env['PYRITE_FUZZ'] ?? 1500);
    for (let seed = 1; seed <= runs; seed++) {
      const source = new ScriptFuzzer(seed).script();
      const { canonical, again, viaBlockly, program } = roundTrip(source);
      if (again !== canonical || viaBlockly !== canonical) {
        expect(again, `seed ${seed}`).toBe(canonical);
        expect(viaBlockly, `seed ${seed}, through Blockly`).toBe(canonical);
      }
      expect(formatSource(canonical), `seed ${seed}, formatted twice`).toBe(canonical);
      // A whole script in one Python block means the converter gave up.
      const whole =
        program.stacks[0]?.fields?.['CODE'] === canonical.trimEnd() && parse(canonical).module.body.length > 1;
      if (whole) scriptsWithText++;
    }
    expect(scriptsWithText).toBe(0);
    // 1,500 scripts take about 20 seconds, and more on a slow machine.
  }, 120000);

  it('has a block for every API function', () => {
    for (const e of API) {
      const args = e.params.map((p) => (p.type.kind === 'boolean' ? 'x > 1' : '"a"')).join(', ');
      const call = `${e.name}(${args})`;
      const value = e.shape === 'reporter' || e.shape === 'boolean';
      const { viaBlockly, program } = roundTrip(`def f():\n    ${value ? `x = ${call}` : call}\n`);
      expect(viaBlockly).toContain(call);
      expect(count(program, `api_${e.name}`), e.name).toBe(1);
    }
  });
});
