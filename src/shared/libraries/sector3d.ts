import type { Diagnostic } from '@pyrite/compiler';
import type { DataValue } from '../data-file';
import { LEVEL_LISTS, buildLevels, cellOf, sectorAt, sectorsOf, thingPosition } from '../levels/build';
import { LIGHT_BANDS, byLevelOrder, parseLevel, type Level } from '../levels/format';
import { validateLevel } from '../levels/validate';
import type { CostumeEntry, ProjectSnapshot } from '../project';

// What libraries/sector3d.py needs from the project: its levels and textures as lists, and a
// costume for every piece of wall it can stamp.

// Textures are used at this size; others are resized to it.
export const TEXELS = 32;
// The library picks whichever of these just covers a piece of wall, since Scratch can't stretch
// a costume in one direction. Widths are in pixels of a strip image, 96 by 512.
export const STRIP_WIDTHS = [6, 12, 24, 48, 96];
export const STRIPS_PER_TEXTURE = TEXELS * STRIP_WIDTHS.length;

const TEXTURE_FILE = /^assets\/textures\/([^/]+)\.(png|jpe?g|gif|bmp|svg)$/i;
const STRIP_FOLDER = 'pyrite:strip/';

// Stands in while a project has no textures yet.
export const PLAIN_TEXTURE = 'pyrite:plain';

export interface Texture {
  name: string;
  file: string;
}

export function texturesOf(snapshot: ProjectSnapshot): Texture[] {
  const found = snapshot.files.flatMap((f): Texture[] => {
    const match = TEXTURE_FILE.exec(f.path);
    return match ? [{ name: match[1] as string, file: f.path }] : [];
  });
  return found.length ? found : [{ name: 'plain', file: PLAIN_TEXTURE }];
}

export const levelPaths = (snapshot: ProjectSnapshot): string[] =>
  snapshot.files
    .filter((f) => f.kind === 'level')
    .map((f) => f.path)
    .sort(byLevelOrder);

export function stripCostumes(textures: Texture[]): CostumeEntry[] {
  return textures.flatMap(({ file }, t) =>
    Array.from({ length: STRIPS_PER_TEXTURE }, (_, i): CostumeEntry => {
      const column = Math.floor(i / STRIP_WIDTHS.length);
      const width = i % STRIP_WIDTHS.length;
      return {
        name: `strip:${t}:${column}:${width}`,
        file: `${STRIP_FOLDER}${column}/${width}/${file}`,
        rotationCenterX: 48,
        rotationCenterY: 256,
        bitmapResolution: 2,
      };
    }),
  );
}

// What the wall costumes add to a project: how many, and how much of the 5 MB project.json.
export function stripCost(snapshot: ProjectSnapshot, sprites: number): { count: number; bytes: number } {
  const strips = stripCostumes(texturesOf(snapshot));
  const id = '0'.repeat(32);
  const bytes = strips.reduce((sum, { name, rotationCenterX, rotationCenterY, bitmapResolution }) => {
    const entry = {
      name,
      bitmapResolution,
      dataFormat: 'png',
      assetId: id,
      md5ext: `${id}.png`,
      rotationCenterX,
      rotationCenterY,
    };
    return sum + JSON.stringify(entry).length + 1;
  }, 0);
  return { count: strips.length * sprites, bytes: bytes * sprites };
}

// Which piece of which texture a strip costume's file stands for, or null for other files.
export function parseStripFile(file: string): { texture: string; column: number; width: number } | null {
  if (!file.startsWith(STRIP_FOLDER)) return null;
  const [column = '', width = '', ...texture] = file.slice(STRIP_FOLDER.length).split('/');
  return { texture: texture.join('/'), column: Number(column), width: Number(width) };
}

// Where "Play from here" starts.
export interface PlayFrom {
  path: string;
  column: number;
  row: number;
}

export interface CostumeSize {
  name: string;
  width: number;
  height: number;
}

export interface TextureTables {
  colors: number[];
  averages: number[];
}

// The right size and about the right length once written out, for checking code and estimating
// the project's size without reading any images.
const placeholderTables = (textures: number): TextureTables => ({
  colors: new Array<number>(textures * LIGHT_BANDS * TEXELS * TEXELS).fill(8000000),
  averages: new Array<number>(textures * LIGHT_BANDS * TEXELS).fill(8000000),
});

const readLevels = (snapshot: ProjectSnapshot, texts: Record<string, string>): { path: string; level: Level }[] =>
  levelPaths(snapshot).map((path) => ({ path, level: parseLevel(texts[path] ?? '').level }));

export function sectorLists(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  costumes: CostumeSize[],
  tables?: TextureTables,
  playFrom?: PlayFrom,
): Record<string, DataValue[]> {
  const textures = texturesOf(snapshot);
  const levels = readLevels(snapshot, texts);
  const data = buildLevels(
    levels.map((l) => l.level),
    textures.map((t) => t.name),
  );
  const { colors, averages } = tables ?? placeholderTables(textures.length);
  const lists: Record<string, DataValue[]> = {
    'pyrite:play_from': [],
    'pyrite:textures/colors': colors,
    'pyrite:textures/averages': averages,
    'pyrite:costumes/names': costumes.map((c) => c.name),
    'pyrite:costumes/widths': costumes.map((c) => c.width),
    'pyrite:costumes/heights': costumes.map((c) => c.height),
  };
  for (const name of LEVEL_LISTS) lists[`pyrite:levels/${name}`] = data[name];

  const index = levels.findIndex((l) => l.path === playFrom?.path);
  const level = levels[index]?.level;
  if (playFrom && level) {
    const at = thingPosition(level, { ...playFrom, offsetX: 0, offsetY: 0 });
    const sector = sectorAt(sectorsOf(level), ...cellOf(level, at));
    if (sector >= 0)
      lists['pyrite:play_from'] = [index + 1, ...at, (data.level_first_sector[index] as number) + sector];
  }
  return lists;
}

// What the map editor's checks find, for the Problems panel. A level with problems still builds,
// since a half-finished one is worth trying out.
export function levelDiagnostics(snapshot: ProjectSnapshot, texts: Record<string, string>): Diagnostic[] {
  const textures = texturesOf(snapshot).map((t) => t.name);
  return levelPaths(snapshot).flatMap((file) => {
    const { level, problems } = parseLevel(texts[file] ?? '');
    const at = (line: number, message: string): Diagnostic => ({
      file,
      line,
      col: 1,
      endLine: line,
      endCol: 1,
      severity: 'warning',
      code: 'level',
      message,
    });
    return [
      ...problems.map((p) => at(p.line, p.message)),
      ...validateLevel(level, textures).map((p) => at(1, p.message)),
    ];
  });
}
