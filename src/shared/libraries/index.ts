import { readOwner, type SourceFile } from '@pyrite/compiler';
import type { CostumeEntry, ProjectSnapshot } from '../project';
import save from '../../../libraries/save.py?raw';
import text from '../../../libraries/text.py?raw';
import { FONT_CENTER, FONT_LETTERS, letterSvg } from './font';

// The libraries that come with Pyrite. They are ordinary Pyrite Python, compiled into a game
// that imports them, and can be opened from the editor to be read.

const SOURCES: Record<string, string> = { save, text };

const FOLDER = 'pyrite/';
const LETTER_FOLDER = 'pyrite:font/';

// Library paths aren't in the project folder, and their files can't be changed.
export const isLibraryPath = (path: string): boolean => path.startsWith(FOLDER);

export const LIBRARIES: Record<string, SourceFile> = Object.fromEntries(
  Object.entries(SOURCES).map(([name, source]) => [name, { path: `${FOLDER}${name}.py`, source, readOnly: true }]),
);

export const librarySource = (path: string): string | undefined =>
  Object.values(LIBRARIES).find((l) => l.path === path)?.source;

// The bytes of a costume that comes from a library, or null for a project file.
export function libraryAsset(file: string): string | null {
  if (!file.startsWith(LETTER_FOLDER)) return null;
  return letterSvg(String.fromCharCode(parseInt(file.slice(LETTER_FOLDER.length), 10)));
}

const FONT: CostumeEntry[] = FONT_LETTERS.map((letter) => ({
  name: `font:${letter}`,
  file: `${LETTER_FOLDER}${letter.charCodeAt(0)}.svg`,
  rotationCenterX: FONT_CENTER.x,
  rotationCenterY: FONT_CENTER.y,
}));

export const moduleName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/i, '');

// Everything a script can import. A module of the project's own hides a library of that name.
export function importableModules(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
): Record<string, SourceFile> {
  const modules = { ...LIBRARIES };
  for (const file of snapshot.files) {
    const source = texts[file.path];
    if (file.kind === 'script' && source !== undefined && !readOwner(source))
      modules[moduleName(file.path)] = { path: file.path, source };
  }
  return modules;
}

const importsOf = (source: string): string[] =>
  [...source.matchAll(/^(?:import|from)[ \t]+([^#\r\n]+)/gm)].flatMap((m) =>
    (m[0].startsWith('from') ? [(m[1] as string).split(/\s/)[0] as string] : (m[1] as string).split(',')).map(
      (part) => part.trim().split(/\s/)[0] as string,
    ),
  );

// Everything a script imports, directly or through the modules it imports.
function reachable(source: string, modules: Record<string, SourceFile>): Set<string> {
  const found = new Set<string>();
  const queue = importsOf(source);
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    const file = modules[name];
    if (!file || found.has(name)) continue;
    found.add(name);
    queue.push(...importsOf(file.source));
  }
  return found;
}

// Gives every sprite that uses the text library the letters it stamps. They go after the
// sprite's own costumes, whose numbers stay the same.
export function withLibraryCostumes(snapshot: ProjectSnapshot, texts: Record<string, string>): ProjectSnapshot {
  const modules = importableModules(snapshot, texts);
  if (modules['text'] !== LIBRARIES['text']) return snapshot;
  const writers = new Set<string>();
  for (const source of Object.values(texts)) {
    const owner = readOwner(source);
    if (owner?.kind === 'sprite' && reachable(source, modules).has('text')) writers.add(owner.name);
  }
  if (!writers.size) return snapshot;
  return {
    ...snapshot,
    sprites: snapshot.sprites.map((s) =>
      writers.has(s.name) ? { ...s, data: { ...s.data, costumes: [...s.data.costumes, ...FONT] } } : s,
    ),
  };
}
