import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PROJECT_EXTENSION } from '@shared/app';
import { EXAMPLES } from '@shared/templates';
import { examplePath } from '../resources';
import { freeFolder } from './free-folder';
import { projectPath } from './paths';
import { GITIGNORE, readFolder } from './templates';

// Copies an example game into a new folder in `location` and returns the copy's manifest.
export function copyExample(id: string, location: string): string {
  const example = EXAMPLES.find((e) => e.id === id);
  if (!example) throw new Error(`Unknown example "${id}".`);
  const files: Record<string, string | Uint8Array> = { '.gitignore': GITIGNORE, ...readFolder(examplePath(id)) };
  const manifest = Object.keys(files).find((f) => f.endsWith(PROJECT_EXTENSION));
  if (!manifest) throw new Error(`The example "${example.name}" is missing from this copy of Pyrite.`);
  const { root } = freeFolder(location, example.name);
  delete files['preview.png'];
  for (const [rel, content] of Object.entries(files)) {
    const path = projectPath(root, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return join(root, manifest);
}
