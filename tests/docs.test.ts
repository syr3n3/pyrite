import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIBRARIES } from '@shared/libraries';
import { apiReference, blockPictures } from '../scripts/api-reference';
import { build, errors } from '../packages/compiler/test/helpers';

const DOCS = join(import.meta.dirname, '../docs');
const guides = [...readdirSync(DOCS).filter((f) => f.endsWith('.md')), '../README.md', '../CONTRIBUTING.md'];
const read = (file: string) => readFileSync(join(DOCS, file), 'utf8');

// The same as the app and GitHub make from a heading.
const slug = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/[^\p{L}\p{N}_ -]/gu, '')
    .trim()
    .replace(/ /g, '-');

describe('the API reference', () => {
  it('matches the compiler', async () => {
    await expect(apiReference()).toMatchFileSnapshot('../docs/api.md');
    const pictures = blockPictures();
    for (const [name, svg] of Object.entries(pictures)) await expect(svg).toMatchFileSnapshot(`../docs/blocks/${name}`);
    expect(readdirSync(join(DOCS, 'blocks')).sort()).toEqual(Object.keys(pictures).sort());
  });
});

describe('the guides', () => {
  it.each(guides)('%s has links and pictures that work', (file) => {
    const text = read(file);
    for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const link = target as string;
      if (/^https?:/.test(link)) continue;
      const [path, heading] = link.split('#') as [string, string?];
      const at = path ? join(dirname(file), path) : file;
      expect(existsSync(join(DOCS, at)), `${file}: ${link}`).toBe(true);
      if (!heading) continue;
      const headings = [...read(at).matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1] as string));
      expect(headings, `${file}: ${link}`).toContain(heading);
    }
  });

  // Whole scripts in the guides start with their owner line. Shorter pieces don't run alone.
  it.each(guides)('%s has scripts that build', (file) => {
    const modules = Object.fromEntries(Object.entries(LIBRARIES).map(([name, l]) => [name, l.source]));
    for (const [, code = ''] of read(file).matchAll(/```python\r?\n(# pyrite: [\s\S]*?)```/g)) {
      const sprite = /^# pyrite: sprite=(\w+)/.exec(code)?.[1];
      const sprites = { Player: '', Enemy: '', Pyro: '', ...(sprite && { [sprite]: code }) };
      const found = errors(build({ sprites, modules, ...(!sprite && { stage: code }) }));
      // The pictures, sounds, animations and levels they use aren't there.
      expect(
        found.filter((e) => !/costume|sound|backdrop|animation|load-list-missing/.test(e)),
        code,
      ).toEqual([]);
    }
  });
});
