// Prints a version's section of the changelog, for its GitHub release.
//   node scripts/release-notes.mjs v0.1.0
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const version = (process.argv[2] ?? '').replace(/^v/, '');
const current = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
if (version !== current) throw new Error(`The tag says ${version || 'nothing'} and package.json says ${current}.`);

const sections = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').split(/^## /m).slice(1);
const section = sections.find((s) => s.split(/\s/)[0] === version);
if (!section) throw new Error(`CHANGELOG.md has no section called ${version}.`);
process.stdout.write(section.slice(section.indexOf('\n')).trim() + '\n');
