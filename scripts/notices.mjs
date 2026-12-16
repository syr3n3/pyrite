// Writes THIRD_PARTY_NOTICES.md: every package that ends up in the app, with its licence.
//   npm run docs:notices
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));

// Installed with the app, or built into its window. The rest of devDependencies only make it.
const BUILT_IN = [
  '@blockly/field-multilineinput',
  '@fontsource/inter',
  '@fontsource/jetbrains-mono',
  '@monaco-editor/react',
  '@turbowarp/scaffolding',
  'blockly',
  'electron',
  'lucide-react',
  'marked',
  'monaco-editor',
  'react',
  'react-dom',
  'zustand',
];

function folderOf(name, from) {
  for (let at = from; ; at = resolve(at, '..')) {
    const folder = join(at, 'node_modules', name);
    if (existsSync(join(folder, 'package.json'))) return folder;
    if (at === resolve(at, '..')) return null;
  }
}

const found = new Map();
function add(name, from) {
  const folder = folderOf(name, from);
  if (!folder) return;
  const info = read(join(folder, 'package.json'));
  const key = `${info.name} ${info.version}`;
  if (found.has(key)) return;
  const file = readdirSync(folder).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f));
  const link = typeof info.repository === 'string' ? info.repository : info.repository?.url;
  found.set(key, {
    key,
    licence: typeof info.license === 'string' ? info.license : (info.license?.type ?? 'See the text'),
    link: info.homepage ?? link?.replace(/^git\+|\.git$/g, '') ?? '',
    text: file ? readFileSync(join(folder, file), 'utf8').trim() : '',
  });
  // Electron's own dependencies only download it.
  if (name === 'electron') return;
  for (const next of Object.keys({ ...info.dependencies, ...info.optionalDependencies })) add(next, folder);
}

for (const name of [...Object.keys(read(join(root, 'package.json')).dependencies), ...BUILT_IN]) add(name, root);

const packages = [...found.values()].sort((a, b) => (a.key.toLowerCase() < b.key.toLowerCase() ? -1 : 1));
const parts = packages.map(({ key, licence, link, text }) =>
  [`## ${key}`, `${licence}${link ? `. <${link}>` : ''}`, text && `\`\`\`text\n${text.replace(/\r/g, '')}\n\`\`\``]
    .filter(Boolean)
    .join('\n\n'),
);
const intro = `# Third-party notices

Pyrite is made with these open source packages. Thank you to the people behind them.

\`npm run docs:notices\` writes this file.`;
writeFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), `${[intro, ...parts].join('\n\n')}\n`);
console.warn(`${packages.length} packages`);
