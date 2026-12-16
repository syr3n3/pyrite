import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { decompile, type Decompiled, type ImportNote, type MonitorInput } from '@pyrite/compiler';
import { PROJECT_EXTENSION } from '@shared/app';
import {
  PROJECT_FORMAT,
  STAGE_FILE,
  checkName,
  spriteFile,
  toJsonText,
  type CostumeEntry,
  type ProjectManifest,
  type RotationStyle,
  type SoundEntry,
  type SpriteData,
  type StageData,
} from '@shared/project';
import { uniquePath } from '../project/assets';
import { writeFileAtomic } from '../project/project-io';
import { projectPath } from '../project/paths';
import { GITIGNORE } from '../project/templates';
import { formatOf, readSb3, type SourceMonitor, type SourceProject, type SourceTarget } from './sb3-file';
import { importedSettings } from './settings';

// Turns an .sb3 file into a Pyrite project folder.

const IMAGE_FORMATS = new Set(['svg', 'png', 'jpg', 'jpeg', 'gif', 'bmp']);
const SOUND_FORMATS = new Set(['wav', 'mp3']);

// Shown for a costume whose image isn't in the file.
const EMPTY_IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2" viewBox="0 0 2 2"></svg>\n';

// The file name, without what Windows doesn't allow in a folder name.
function projectName(path: string): string {
  const stem = basename(path).replace(/\.sb3$/i, '');
  const name = stem
    .replace(/[<>:"/\\|?*]/g, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[. ]+$/, '');
  return checkName(name, 'project') ? 'Imported' : name;
}

function freeFolder(location: string, name: string): { root: string; name: string } {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name} ${n}`;
    const root = join(location, candidate);
    if (!existsSync(root)) return { root, name: candidate };
  }
}

export async function importSb3(
  path: string,
  location: string,
): Promise<{ manifestPath: string; notes: ImportNote[] }> {
  const source = await readSb3(path);
  const title = basename(path).replace(/\.sb3$/i, '');
  const { root, name } = freeFolder(location, projectName(path));
  try {
    return { manifestPath: join(root, `${name}${PROJECT_EXTENSION}`), notes: await write(source, root, name, title) };
  } catch (err) {
    rmSync(root, { recursive: true, force: true });
    throw err;
  }
}

async function write(source: SourceProject, root: string, name: string, title: string): Promise<ImportNote[]> {
  const notes: ImportNote[] = [];
  const put = (rel: string, content: string | Uint8Array) => writeFileAtomic(projectPath(root, rel), content);
  for (const dir of ['assets', 'scripts']) mkdirSync(join(root, dir), { recursive: true });

  // Before the scripts are written, so blocks that play a sound that isn't there can tell.
  for (const target of source.targets) {
    target.sounds = target.sounds.filter((s) => {
      const usable = SOUND_FORMATS.has(formatOf(s)) && source.has(s);
      const where = target.isStage ? 'Stage' : target.name;
      if (!usable) notes.push({ where, message: `The sound "${s.name}" isn't in the file, so it was left out.` });
      return usable;
    });
  }
  const code = decompile(source.targets);
  notes.push(...code.notes);
  const nameOf = new Map(code.sprites.map((s) => [s.scratchName, s.name]));

  const [stageTarget, ...spriteTargets] = source.targets as [SourceTarget, ...SourceTarget[]];
  const stageAssets = await writeAssets(source, stageTarget, root, 'stage', 'backdrops', notes);
  const stage: StageData = {
    backdrops: stageAssets.costumes,
    sounds: stageAssets.sounds,
    currentBackdrop: currentOf(stageTarget),
    volume: stageTarget.volume ?? 100,
    monitors: source.monitors.flatMap((m) => monitor(m, code, nameOf) ?? []),
  };
  put(STAGE_FILE, toJsonText(stage));
  put('scripts/stage.py', code.stageScript);

  for (const [i, t] of spriteTargets.entries()) {
    const sprite = code.sprites[i] as Decompiled['sprites'][number];
    const assets = await writeAssets(source, t, root, `sprites/${sprite.name}`, 'costumes', notes);
    const data: SpriteData = {
      ...assets,
      currentCostume: currentOf(t),
      x: t.x ?? 0,
      y: t.y ?? 0,
      size: t.size ?? 100,
      direction: t.direction ?? 90,
      visible: t.visible ?? true,
      draggable: t.draggable ?? false,
      rotationStyle: (t.rotationStyle ?? 'all around') as RotationStyle,
      volume: t.volume ?? 100,
    };
    put(spriteFile(sprite.name), toJsonText(data));
    put(uniquePath(root, 'scripts', `${sprite.name.toLowerCase()}.py`), sprite.script);
  }
  for (const [file, values] of Object.entries(code.data)) put(file, `${JSON.stringify(values)}\n`);

  const { oddFrameRate, ...settings } = importedSettings(stageTarget);
  if (oddFrameRate !== null) {
    const message = `The project ran at ${oddFrameRate} frames per second. It now runs at ${settings.settings.fps}.`;
    notes.push({ where: 'Stage', message });
  }
  const manifest: ProjectManifest = {
    format: PROJECT_FORMAT,
    name,
    title,
    kind: '2d',
    ...settings,
    spriteOrder: code.sprites.map((s) => s.name),
  };
  put('.gitignore', GITIGNORE);
  // Last, so a folder with a project file in it is always a whole project.
  put(`${name}${PROJECT_EXTENSION}`, toJsonText(manifest));
  return notes;
}

const currentOf = (t: SourceTarget): number =>
  Math.max(0, Math.min(t.currentCostume ?? 0, Math.max(0, t.costumes.length - 1)));

async function writeAssets(
  source: SourceProject,
  target: SourceTarget,
  root: string,
  folder: string,
  images: string,
  notes: ImportNote[],
): Promise<{ costumes: CostumeEntry[]; sounds: SoundEntry[] }> {
  const where = target.isStage ? 'Stage' : target.name;
  // Costumes and sounds made by duplicating share one file in the .sb3, and here too.
  const written = new Map<string, string>();
  const store = async (
    entry: SourceTarget['costumes'][number] | SourceTarget['sounds'][number],
    into: string,
    formats: Set<string>,
  ): Promise<string | null> => {
    const format = formatOf(entry);
    const key = `${entry.md5ext ?? entry.assetId}`;
    const known = written.get(key);
    if (known) return known;
    const bytes = formats.has(format) ? await source.asset(entry) : null;
    if (!bytes) return null;
    const file = uniquePath(root, `${folder}/${into}`, `${entry.name.replace(/\./g, '-')}.${format}`);
    writeFileAtomic(projectPath(root, file), bytes);
    written.set(key, file);
    return file;
  };

  const costumes: CostumeEntry[] = [];
  for (const c of target.costumes) {
    let file = await store(c, images, IMAGE_FORMATS);
    if (!file) {
      file = uniquePath(root, `${folder}/${images}`, 'missing.svg');
      writeFileAtomic(projectPath(root, file), EMPTY_IMAGE);
      notes.push({ where, message: `The image of "${c.name}" isn't in the file, so it's blank.` });
    }
    const entry: CostumeEntry = {
      name: c.name,
      file,
      rotationCenterX: c.rotationCenterX ?? 0,
      rotationCenterY: c.rotationCenterY ?? 0,
    };
    if (c.bitmapResolution === 2 && !file.endsWith('.svg')) entry.bitmapResolution = 2;
    costumes.push(entry);
  }

  const sounds: SoundEntry[] = [];
  for (const s of target.sounds) {
    const file = await store(s, 'sounds', SOUND_FORMATS);
    if (!file) continue;
    const entry: SoundEntry = { name: s.name, file };
    if (s.rate) entry.rate = s.rate;
    if (s.sampleCount) entry.sampleCount = s.sampleCount;
    sounds.push(entry);
  }
  return { costumes, sounds };
}

const MODES = ['default', 'large', 'slider', 'list'] as const;

function monitor(m: SourceMonitor, code: Decompiled, nameOf: Map<string, string>): MonitorInput | null {
  const sprite = m.spriteName == null ? null : nameOf.get(m.spriteName);
  if (sprite === undefined) return null;
  const common = {
    sprite,
    mode: MODES.find((x) => x === m.mode) ?? 'default',
    visible: m.visible ?? true,
    x: m.x ?? 5,
    y: m.y ?? 5,
    width: m.width ?? 0,
    height: m.height ?? 0,
    sliderMin: m.sliderMin ?? 0,
    sliderMax: m.sliderMax ?? 100,
    isDiscrete: m.isDiscrete ?? true,
  };
  const kind = m.opcode === 'data_variable' ? 'variable' : m.opcode === 'data_listcontents' ? 'list' : 'block';
  if (kind === 'block') {
    const params = Object.fromEntries(Object.entries(m.params ?? {}).map(([k, v]) => [k, String(v)]));
    return { kind, name: m.opcode, id: m.id, params, ...common };
  }
  const variable = code.variables.find((v) => v.kind === kind && v.id === m.id && v.sprite === (m.spriteName ?? null));
  if (!variable) return null;
  const label = variable.scratchName === variable.name || variable.cloud ? {} : { label: variable.scratchName };
  return { kind, name: variable.name, ...label, ...common };
}
