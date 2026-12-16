import * as Blockly from 'blockly/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { formatSource, fromBlocks, type BlockJson } from '@pyrite/compiler';
import { registerBlocks } from './definitions';
import { myBlocksFlyout, toolbox, variablesFlyout } from './toolbox';

type Item = BlockJson & { kind: string };

const REPORTERS = new Set(['reporter', 'value']);

// Drops a toolbox item into a function, the way a user would, and gives the Python.
function python(item: Item): string {
  const workspace = new Blockly.Workspace();
  const block = Blockly.serialization.blocks.append(item as unknown as Blockly.serialization.blocks.State, workspace);
  const saved = Blockly.serialization.blocks.save(block) as unknown as BlockJson;
  const kind = block.outputConnection
    ? 'value'
    : item.type === 'define' || item.type.startsWith('hat_')
      ? 'hat'
      : 'stack';
  workspace.dispose();
  if (kind === 'hat') return fromBlocks({ header: null, stacks: [saved] });
  const body: BlockJson = REPORTERS.has(kind)
    ? { type: 'set', fields: { NAME: 'x' }, inputs: { VALUE: { block: saved } } }
    : saved;
  return fromBlocks({ header: null, stacks: [{ type: 'define', fields: { NAME: 'f' }, next: { block: body } }] });
}

beforeAll(() => {
  registerBlocks();
  Blockly.Events.disable();
});

describe('the toolbox', () => {
  const { contents } = toolbox() as { contents: { name: string; contents?: Item[] }[] };
  for (const category of contents) {
    if (!category.contents) continue;
    it(`has working blocks in ${category.name}`, () => {
      expect(category.contents?.length).toBeGreaterThan(3);
      for (const item of category.contents ?? []) {
        const text = python(item);
        expect(formatSource(text), `${item.type}:\n${text}`).toBe(text);
      }
    });
  }

  it('offers blocks for the variables, lists and functions a script has', () => {
    const items = [
      ...variablesFlyout({ variables: ['score'], lists: ['items'] }),
      ...myBlocksFlyout([
        { name: 'greet', params: ['name'], returnsValue: false },
        { name: 'double', params: ['x'], returnsValue: true },
      ]),
    ].filter((i) => (i as Item).kind === 'block') as Item[];
    const all = items.map(python).join('\n');
    for (const code of ['score += 1', 'items.append(0)', 'for item in items:', 'greet(0)', 'x = double(0)']) {
      expect(all).toContain(code);
    }
  });
});
