import { existsSync, readFileSync, renameSync } from 'node:fs';
import { readOwner, setOwner } from '@pyrite/compiler';
import type { ImportRequest, ImportedAsset, NewSprite } from '@shared/ipc';
import { checkName, type ProjectFile } from '@shared/project';
import { imageSize } from '../build/images';
import { writeFileAtomic } from './project-io';
import { projectPath } from './paths';

// Where imported files go, by kind. The originals are kept as imported; conversion to
// Scratch's formats happens at build time.
const FOLDERS: Record<ImportRequest['kind'], string> = {
  image: 'assets/images',
  sound: 'assets/sounds',
  data: 'assets/data',
};

// A file name that is safe on every platform and in a URL, keeping as much of the original as possible.
export function safeStem(name: string): string {
  const stem = name.replace(/\.[^.]*$/, '');
  const cleaned = stem
    .normalize('NFKD')
    .replace(/[^\w\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return cleaned || 'file';
}

// The first free path for `name` in `folder`: hero.png, then hero-2.png, hero-3.png...
export function uniquePath(root: string, folder: string, name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
  const stem = safeStem(name);
  for (let n = 1; ; n++) {
    const rel = `${folder}/${stem}${n === 1 ? '' : `-${n}`}${ext}`;
    if (!existsSync(projectPath(root, rel))) return rel;
  }
}

export async function importAsset(root: string, request: ImportRequest): Promise<ImportedAsset> {
  const file = uniquePath(root, FOLDERS[request.kind], request.name);
  if (request.kind === 'image') {
    // Read the size first, so a file that isn't really an image is refused before it's copied.
    const { width, height } = await imageSize(request.bytes);
    writeFileAtomic(projectPath(root, file), request.bytes);
    return { file, width, height };
  }
  writeFileAtomic(projectPath(root, file), request.bytes);
  return { file };
}

// A simple flame-coloured diamond, so a new sprite is visible on the stage straight away.
const NEW_SPRITE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <path d="M32 4 58 32 32 60 6 32Z" fill="#e0b341" stroke="#8a6a1c" stroke-width="3" stroke-linejoin="round"/>
</svg>
`;

const scriptFor = (name: string) =>
  `# pyrite: sprite=${name}\n\n@when_flag_clicked\ndef start():\n    go_to_xy(0, 0)\n`;

// Writes a new sprite's costume and script. The sprite itself is added to the model by the
// editor, which saves it with any other unsaved inspector changes.
export function createSpriteFiles(root: string, name: string, taken: string[]): NewSprite {
  const problem = checkName(name, 'sprite');
  if (problem) throw new Error(problem);
  if (taken.some((t) => t.toLowerCase() === name.toLowerCase()))
    throw new Error(`There is already a sprite called ${name}.`);
  const costume = uniquePath(root, FOLDERS.image, `${name}.svg`);
  writeFileAtomic(projectPath(root, costume), NEW_SPRITE_SVG);
  const script = uniquePath(root, 'scripts', `${name.toLowerCase()}.py`);
  writeFileAtomic(projectPath(root, script), scriptFor(name));
  return {
    costume: { name: 'costume1', file: costume, rotationCenterX: 32, rotationCenterY: 32 },
    script,
  };
}

// The scripts whose header names the sprite.
export function scriptsOf(root: string, files: ProjectFile[], sprite: string): string[] {
  return files
    .filter((f) => f.kind === 'script')
    .filter((f) => {
      const owner = readOwner(readFileSync(projectPath(root, f.path), 'utf8'));
      return owner?.kind === 'sprite' && owner.name === sprite;
    })
    .map((f) => f.path);
}

// Renames a sprite's folder and points its scripts' headers at the new name. Returns the
// new text of every rewritten script so the editor can update open copies.
export function renameSpriteFiles(
  root: string,
  files: ProjectFile[],
  from: string,
  to: string,
  write: (rel: string, text: string) => void,
): Record<string, string> {
  const problem = checkName(to, 'sprite');
  if (problem) throw new Error(problem);
  const oldFolder = projectPath(root, `sprites/${from}`);
  const newFolder = projectPath(root, `sprites/${to}`);
  if (from.toLowerCase() !== to.toLowerCase() && existsSync(newFolder)) {
    throw new Error(`There is already a sprite called ${to}.`);
  }
  if (existsSync(oldFolder)) renameSync(oldFolder, newFolder);
  const rewritten: Record<string, string> = {};
  for (const path of scriptsOf(root, files, from)) {
    const text = setOwner(readFileSync(projectPath(root, path), 'utf8'), { kind: 'sprite', name: to });
    write(path, text);
    rewritten[path] = text;
  }
  return rewritten;
}
