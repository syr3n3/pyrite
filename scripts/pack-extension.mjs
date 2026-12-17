// Packs a folder into a Pyrite extension: npm run extension -- examples/extensions/weather
// The .pyrext is written next to the folder. Pyrite checks it when it is installed.
import JSZip from 'jszip';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

const folder = process.argv[2];
if (!folder) {
  console.error('Give the folder to pack: npm run extension -- path/to/folder');
  process.exit(1);
}
const root = resolve(folder);
const manifest = JSON.parse(readFileSync(join(root, 'extension.json'), 'utf8'));

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(relative(root, path).replace(/\\/g, '/'));
  }
};
walk(root);

const zip = new JSZip();
// A fixed date, so packing the same files always gives the same bytes.
for (const file of files) zip.file(file, readFileSync(join(root, file)), { date: new Date(1980, 0, 1) });
const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
const out = join(root, '..', `${manifest.id ?? basename(root)}.pyrext`);
writeFileSync(out, bytes);
console.warn(`Packed ${files.length} files into ${out} (${Math.round(bytes.length / 1024)} KB).`);
