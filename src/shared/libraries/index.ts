import { readOwner, type SourceFile } from '@pyrite/compiler';
import type { CostumeEntry, ProjectSnapshot, SpriteModel } from '../project';
import leaderboard from '../../../libraries/leaderboard.py?raw';
import save from '../../../libraries/save.py?raw';
import sector3d from '../../../libraries/sector3d.py?raw';
import text from '../../../libraries/text.py?raw';
import tilemap from '../../../libraries/tilemap.py?raw';
import ui from '../../../libraries/ui.py?raw';
import { stripCostumes, texturesOf } from './sector3d';
import { tileCostumes, type TilesetPicture } from './tilemap';
import { FONT_CENTER, FONT_LETTERS, letterSvg } from './font';

// The libraries that come with Pyrite. They are ordinary Pyrite Python, compiled into a game
// that imports them, and can be opened from the editor to be read.

const SOURCES: Record<string, string> = { leaderboard, save, sector3d, text, tilemap, ui };

const FOLDER = 'pyrite/';
const LETTER_FOLDER = 'pyrite:font/';
const BIG_FILE = 'pyrite:big.svg';

// An invisible costume the size of the stage.
const BIG_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><path fill="#000" fill-opacity="0" d="M0 0h480v360H0z"/></svg>';

// Library paths aren't in the project folder, and their files can't be changed.
export const isLibraryPath = (path: string): boolean => path.startsWith(FOLDER);

export const LIBRARIES: Record<string, SourceFile> = Object.fromEntries(
  Object.entries(SOURCES).map(([name, source]) => [name, { path: `${FOLDER}${name}.py`, source, readOnly: true }]),
);

// Libraries from extensions, set by whoever knows which are in use: the editor from the
// extensions list, the build from the extensions installed and kept in the project.
let extensionLibraries: Record<string, SourceFile> = {};

export function setExtensionLibraries(sources: Record<string, string>): void {
  extensionLibraries = Object.fromEntries(
    Object.entries(sources)
      .filter(([name]) => !SOURCES[name])
      .map(([name, source]) => [name, { path: `${FOLDER}${name}.py`, source, readOnly: true }]),
  );
}

// Pyrite's libraries and those of extensions in use.
export const allLibraries = (): Record<string, SourceFile> => ({ ...extensionLibraries, ...LIBRARIES });

export const librarySource = (path: string): string | undefined =>
  Object.values(allLibraries()).find((l) => l.path === path)?.source;

// The bytes of a costume that comes from a library, or null for a project file.
export function libraryAsset(file: string): string | null {
  if (file === BIG_FILE) return BIG_SVG;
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
  const modules = allLibraries();
  for (const file of snapshot.files) {
    const source = texts[file.path];
    if (file.kind === 'script' && source !== undefined && !readOwner(source))
      modules[moduleName(file.path)] = { path: file.path, source };
  }
  return modules;
}

// The costumes each library needs, by library.
const COSTUMES: Record<string, CostumeEntry[]> = {
  text: FONT,
  tilemap: [{ name: 'pyrite:big', file: BIG_FILE, rotationCenterX: 240, rotationCenterY: 180 }],
};

// The modules a script imports by name.
export const importsOf = (source: string): string[] =>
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

// The libraries each sprite uses, by sprite name.
function librariesUsed(snapshot: ProjectSnapshot, texts: Record<string, string>): Map<string, Set<string>> {
  const modules = importableModules(snapshot, texts);
  const used = new Map<string, Set<string>>();
  for (const source of Object.values(texts)) {
    const owner = readOwner(source);
    if (owner?.kind !== 'sprite') continue;
    const libraries = used.get(owner.name) ?? new Set<string>();
    for (const name of reachable(source, modules)) if (modules[name] === LIBRARIES[name]) libraries.add(name);
    used.set(owner.name, libraries);
  }
  return used;
}

const usesLibrary = (used: Map<string, Set<string>>, name: string) => [...used.values()].some((s) => s.has(name));

// Whether any sprite uses a library, directly or through another module.
export const projectUses = (snapshot: ProjectSnapshot, texts: Record<string, string>, name: string): boolean =>
  usesLibrary(librariesUsed(snapshot, texts), name);

// The sprites that draw with sector3d. Their costumes can stand in a 3D level.
export function sprites3d(snapshot: ProjectSnapshot, texts: Record<string, string>): SpriteModel[] {
  const used = librariesUsed(snapshot, texts);
  return snapshot.sprites.filter((s) => used.get(s.name)?.has('sector3d'));
}

// Gives every sprite the costumes its libraries stamp. They go after the sprite's own, whose
// numbers stay the same.
// Tile costumes need the tileset pictures, which only the build reads.
export function withLibraryCostumes(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  pictures: Record<string, TilesetPicture> = {},
): ProjectSnapshot {
  const used = librariesUsed(snapshot, texts);
  const costumes = { ...COSTUMES };
  if (usesLibrary(used, 'sector3d')) costumes['sector3d'] = stripCostumes(texturesOf(snapshot));
  if (usesLibrary(used, 'tilemap')) {
    costumes['tilemap'] = [...(COSTUMES['tilemap'] ?? []), ...tileCostumes(snapshot, texts, pictures)];
  }
  return {
    ...snapshot,
    sprites: snapshot.sprites.map((s) => {
      const extra = Object.entries(costumes).flatMap(([name, list]) => (used.get(s.name)?.has(name) ? list : []));
      return extra.length ? { ...s, data: { ...s.data, costumes: [...s.data.costumes, ...extra] } } : s;
    }),
  };
}
