// Renders resources/icon.svg into the PNG and multi-size ICO that Electron and the installer need.
// Run with `node scripts/build-icons.mjs` after changing the SVG; the outputs are committed.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = resolve(import.meta.dirname, '..');
const svg = await readFile(resolve(root, 'resources/icon.svg'));
const render = (size) => sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();

await writeFile(resolve(root, 'resources/icon.png'), await render(512));
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
await writeFile(resolve(root, 'resources/icon.ico'), await pngToIco(await Promise.all(icoSizes.map(render))));
console.warn(`wrote icon.png and icon.ico (${icoSizes.join(', ')} px)`);
