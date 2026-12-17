import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { API, BUILTINS, HATS } from '../packages/compiler/src';
import { apiDoc, builtinDoc, codeBlock, hatDoc, type Doc } from '../packages/compiler/src/service/docs';

// Writes docs/api.md and the block pictures in docs/blocks from the compiler's own tables.
// tests/docs.test.ts checks that they are up to date. "npm run docs:api" writes them again.

const SECTIONS: Record<string, string> = {
  events: 'Events',
  motion: 'Motion',
  looks: 'Looks',
  sound: 'Sound',
  control: 'Control',
  sensing: 'Sensing',
  operators: 'Operators',
  variables: 'Variables and lists',
  pen: 'Pen',
  animation: 'Animation',
  python: 'Python',
};

const LIBRARIES = ['text', 'ui', 'tilemap', 'save', 'leaderboard', 'sector3d'];
// Functions the libraries use themselves. They can be called, but few games have a reason to.
const INTERNAL: Record<string, string[]> = {
  tilemap: ['index_at', 'update_tag', 'find_layer', 'place', 'fit_autotile', 'find_marker', 'draw_layers'],
  save: ['checksum'],
  leaderboard: ['digits', 'part', 'store', 'clean', 'refresh'],
  sector3d: ['in_sector', 'wall_clear', 'add_sprite_in', 'mark_visit'],
};
// Everything in sector3d from here on is its drawing code.
const SECTOR3D_END = 'def mark_visit(';

interface Entry {
  section: string;
  doc: Doc;
  note?: string;
}

const ONLY = { sprite: 'Only for sprites.', stage: 'Only for the stage.' };
const only = (who: 'sprite' | 'stage' | undefined) => (who ? { note: ONLY[who] } : {});

const entries: Entry[] = [
  ...HATS.map((h) => ({ section: h.category ?? 'events', doc: hatDoc(h), ...only(h.only) })),
  ...API.map((e) => ({ section: e.category, doc: apiDoc(e), ...only(e.only) })),
  ...BUILTINS.map((b) => ({ section: b.category, doc: builtinDoc(b) })),
];

const pictureName = (name: string) => `${name.replace(/\W+/g, '-')}.svg`;

export function blockPictures(): Record<string, string> {
  return Object.fromEntries(
    entries.flatMap(({ doc }) => (doc.block ? [[pictureName(doc.name), `${doc.block}\n`]] : [])),
  );
}

function describe({ doc, note }: Entry): string {
  const parts = [`### \`${doc.signature}\``];
  if (doc.block) parts.push(`![The block](blocks/${pictureName(doc.name)})`);
  parts.push(note ? `${doc.doc} ${note}` : doc.doc);
  if (doc.example) parts.push(codeBlock(doc.example));
  return parts.join('\n\n');
}

// A library's own introduction, and the comment above each of its functions.
function describeLibrary(name: string): string {
  const source =
    readFileSync(join(import.meta.dirname, '../libraries', `${name}.py`), 'utf8').split(SECTOR3D_END)[0] ?? '';
  const intro = /^(?:#.*\r?\n)+/.exec(source)?.[0] ?? '';
  const lines = intro
    .trimEnd()
    .split(/\r?\n/)
    .map((l) => l.replace(/^# ?/, ''));
  // Code in the comments is indented, which Markdown reads as code too.
  const parts = [`### ${name}`, lines.join('\n')];
  const functions = [...source.matchAll(/((?:^#.*\r?\n)*)(?:^@no_refresh\r?\n)?^def (\w+)(\(.*\)):/gm)];
  const rows = functions
    .filter((f) => !INTERNAL[name]?.includes(f[2] as string))
    .map((f) => {
      const comment = (f[1] as string).replace(/^# ?/gm, '').trim().replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
      return `| \`${name}.${f[2]}${f[3]}\` | ${comment} |`;
    });
  parts.push(['| Function | What it does |', '| --- | --- |', ...rows].join('\n'));
  return parts.join('\n\n');
}

export function apiReference(): string {
  const parts = [
    '# API reference',
    'Every block, with how to write it in Python. The picture shows the block it becomes.',
    'In the editor, hold the mouse over a name to see the same text, or press Ctrl+Space for a list of everything that fits.',
  ];
  for (const [id, title] of Object.entries(SECTIONS)) {
    const list = entries.filter((e) => e.section === id);
    if (list.length) parts.push(`## ${title}`, ...list.map(describe));
  }
  parts.push(
    '## Libraries',
    'Python files that come with Pyrite. Write `import text` at the top of a script to use one. They are in the Project panel under Libraries, where you can read how they work.',
    ...LIBRARIES.map(describeLibrary),
  );
  return `${parts.join('\n\n')}\n`;
}
