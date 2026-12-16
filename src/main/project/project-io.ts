import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { readOwner } from '@pyrite/compiler';
import { PROJECT_EXTENSION } from '@shared/app';
import {
  STAGE_FILE,
  ProjectFormatError,
  checkName,
  classifyFile,
  migrateProject,
  parseManifest,
  parseSprite,
  parseStage,
  spriteFile,
  toJsonText,
  type Json,
  type NewProjectOptions,
  type ProjectFile,
  type ProjectSnapshot,
  type RawProject,
  type SpriteModel,
} from '@shared/project';
import { templateFiles } from './templates';

// Folders that are never part of the project as Pyrite sees it.
const IGNORED_DIRS = new Set(['build', '.git', 'node_modules', '__pycache__']);

// Resolves a project-relative path, refusing anything that would land outside the project.
export function projectPath(root: string, rel: string): string {
  const full = resolve(root, rel);
  const back = relative(resolve(root), full);
  if (!back || back.startsWith('..') || resolve(back) === back)
    throw new Error(`"${rel}" is outside the project folder.`);
  return full;
}

export const toRel = (root: string, full: string): string => relative(root, full).split(sep).join('/');

function readJsonFile(path: string, rel: string): Json {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new ProjectFormatError(rel, 'the file is missing.');
    throw err;
  }
  try {
    // Some editors save JSON with a byte order mark, which JSON.parse rejects.
    const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    return JSON.parse(body) as Json;
  } catch (err) {
    throw new ProjectFormatError(rel, `the file isn't valid JSON (${(err as Error).message}).`);
  }
}

// Writes through a temporary file and a rename, so a crash never leaves half a file behind.
export function writeFileAtomic(path: string, content: string | Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

export function findManifest(folderOrFile: string): string {
  if (folderOrFile.toLowerCase().endsWith(PROJECT_EXTENSION)) return folderOrFile;
  const found = readdirSync(folderOrFile).filter((f) => f.toLowerCase().endsWith(PROJECT_EXTENSION));
  if (found.length === 0) throw new Error(`There is no ${PROJECT_EXTENSION} file in ${folderOrFile}.`);
  if (found.length > 1)
    throw new Error(`${folderOrFile} has more than one ${PROJECT_EXTENSION} file. Open the one you want directly.`);
  return join(folderOrFile, found[0] as string);
}

// The owner header sits in the leading comments, so the first few KB of a script is enough.
function readHead(path: string): string {
  const fd = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(4096);
    const n = readSync(fd, buffer, 0, buffer.length, 0);
    return buffer.subarray(0, n).toString('utf8');
  } finally {
    closeSync(fd);
  }
}

export function listFiles(root: string): ProjectFile[] {
  const out: ProjectFile[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !(dir === join(root, 'scripts') && entry.name === '.layout')) walk(full);
      } else if (entry.isFile() && !entry.name.endsWith('.tmp')) {
        const st = statSync(full);
        const path = toRel(root, full);
        const file: ProjectFile = { path, kind: classifyFile(path), size: st.size, modified: st.mtimeMs };
        if (file.kind === 'script') file.owner = readOwner(readHead(full));
        out.push(file);
      }
    }
  };
  walk(root);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

// Sprites are the folders under sprites/ with a sprite.json, drawn in manifest order. Folders
// the manifest doesn't list yet (added outside Pyrite) go on top, in name order.
function spriteNames(root: string, order: string[]): string[] {
  const dir = join(root, 'sprites');
  const onDisk = existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'sprite.json')))
        .map((e) => e.name)
    : [];
  const listed = order.filter((n) => onDisk.includes(n));
  const extra = onDisk.filter((n) => !order.includes(n)).sort();
  return [...listed, ...extra];
}

export interface LoadResult {
  snapshot: ProjectSnapshot;
  // Set when the project was saved in an older format and has just been upgraded on disk.
  migratedFrom?: number;
}

export function loadProject(manifestPath: string): LoadResult {
  const root = dirname(manifestPath);
  const manifestRel = basename(manifestPath);
  const rawManifest = readJsonFile(manifestPath, manifestRel);
  const order = Array.isArray(rawManifest['spriteOrder'])
    ? (rawManifest['spriteOrder'] as unknown[]).filter((s): s is string => typeof s === 'string')
    : [];
  const names = spriteNames(root, order);
  const raw: RawProject = {
    manifest: rawManifest,
    stage: existsSync(join(root, STAGE_FILE)) ? readJsonFile(join(root, STAGE_FILE), STAGE_FILE) : {},
    sprites: Object.fromEntries(names.map((n) => [n, readJsonFile(join(root, spriteFile(n)), spriteFile(n))])),
  };
  const migrated = migrateProject(raw, manifestRel);
  const manifest = parseManifest(migrated.manifest, manifestRel);
  manifest.spriteOrder = names;
  const stage = parseStage(migrated.stage);
  const sprites: SpriteModel[] = names.map((name) => {
    const problem = checkName(name, 'sprite');
    if (problem) throw new ProjectFormatError(spriteFile(name), problem);
    return { name, data: parseSprite(migrated.sprites[name], spriteFile(name)) };
  });

  const snapshot: ProjectSnapshot = { root, manifestPath, manifest, stage, sprites, files: listFiles(root) };
  if (migrated === raw) return { snapshot };

  // Keep the old files next to the new ones until the user is happy, then they can delete them.
  const from = raw.manifest['format'] as number;
  const backup = join(root, 'build', `format-${from}-backup`);
  writeFileAtomic(join(backup, manifestRel), toJsonText(raw.manifest));
  writeFileAtomic(join(backup, STAGE_FILE), toJsonText(raw.stage));
  for (const [name, data] of Object.entries(raw.sprites))
    writeFileAtomic(join(backup, spriteFile(name)), toJsonText(data));
  saveModel(snapshot);
  return { snapshot: { ...snapshot, files: listFiles(root) }, migratedFrom: from };
}

// Writes the manifest, stage and sprite files from a snapshot, skipping unchanged ones.
// beforeWrite runs just before each file is written.
export function saveModel(
  snapshot: Pick<ProjectSnapshot, 'root' | 'manifestPath' | 'manifest' | 'stage' | 'sprites'>,
  beforeWrite: (rel: string, text: string) => void = () => undefined,
): string[] {
  const { root } = snapshot;
  const writes: [string, string][] = [
    [toRel(root, snapshot.manifestPath), toJsonText(snapshot.manifest)],
    [STAGE_FILE, toJsonText(snapshot.stage)],
    ...snapshot.sprites.map((s): [string, string] => [spriteFile(s.name), toJsonText(s.data)]),
  ];
  const changed: string[] = [];
  for (const [rel, text] of writes) {
    const full = projectPath(root, rel);
    if (existsSync(full) && readFileSync(full, 'utf8') === text) continue;
    beforeWrite(rel, text);
    writeFileAtomic(full, text);
    changed.push(rel);
  }
  return changed;
}

export function createProject(o: NewProjectOptions): string {
  const nameProblem = checkName(o.name, 'project');
  if (nameProblem) throw new Error(nameProblem);
  const root = join(o.location, o.name.trim());
  if (existsSync(root) && readdirSync(root).length > 0) {
    throw new Error(`The folder ${root} already exists and isn't empty. Pick another name or location.`);
  }
  const files = templateFiles({ ...o, name: o.name.trim() });
  try {
    for (const [rel, content] of Object.entries(files)) writeFileAtomic(projectPath(root, rel), content);
    for (const dir of ['assets', 'scripts']) mkdirSync(join(root, dir), { recursive: true });
  } catch (err) {
    rmSync(root, { recursive: true, force: true });
    throw err;
  }
  return join(root, `${o.name.trim()}${PROJECT_EXTENSION}`);
}
