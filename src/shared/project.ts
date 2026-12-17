import type { MonitorInput, Owner } from '@pyrite/compiler';
import type { OptionValue, ProjectKind } from './templates';

// Bumped whenever the files on disk change shape. Every bump needs a migration below.
export const PROJECT_FORMAT = 1;

export type FrameRate = 30 | 60;
export type RotationStyle = 'all around' | 'left-right' | "don't rotate";

export interface ProjectSettings {
  // 60 needs TurboWarp; Scratch always runs at 30.
  fps: FrameRate;
  // Pen drawn at full screen resolution. TurboWarp only.
  highQualityPen: boolean;
  // Removes Scratch's limits on clone count, sprite fencing and list length. TurboWarp only.
  removeLimits: boolean;
  // How many screen pixels across each pixel of pixel art is, from 1 to 4.
  pixelScale: number;
}

export type WindowMode = 'window' | 'maximize' | 'fullscreen';

// How the game is exported. Only .html and .exe use these, apart from `print`.
export interface BuildSettings {
  // What print() does in an exported game.
  print: 'none' | 'say';
  // An image in the project, or empty for assets/icon.png or the first sprite's costume.
  icon: string;
  windowMode: WindowMode;
  width: number;
  height: number;
  turbo: boolean;
  interpolation: boolean;
  // Loading screen colours.
  background: string;
  foreground: string;
  accent: string;
  exeOutput: 'zip' | 'folder';
  // Set when cloud variables are shared between players through TurboWarp's public server.
  // It names the game there, so it stays the same once made.
  cloudId: string;
}

export interface ProjectManifest {
  format: number;
  name: string;
  title: string;
  kind: ProjectKind;
  // A stage other than 480x360 needs TurboWarp.
  stage: { width: number; height: number };
  settings: ProjectSettings;
  build: BuildSettings;
  // Back to front: the first sprite is drawn behind the rest.
  spriteOrder: string[];
}

export interface CostumeEntry {
  name: string;
  // Relative to the project folder, with forward slashes.
  file: string;
  rotationCenterX: number;
  rotationCenterY: number;
  // 2 for bitmaps already stored at Scratch's double resolution, as in imported .sb3 files.
  // Without it, bitmaps are doubled when the project is built.
  bitmapResolution?: number;
  // Doubles bitmaps with nearest-neighbour scaling so hard pixel edges stay crisp.
  pixelArt?: boolean;
}

export interface SoundEntry {
  name: string;
  file: string;
  // Recorded at import, since only WAV headers are cheap to read at build time.
  rate?: number;
  sampleCount?: number;
}

// What costumes, sounds and the Inspector belong to.
export type TargetRef = { kind: 'stage' } | { kind: 'sprite'; name: string };

export interface StageData {
  backdrops: CostumeEntry[];
  sounds: SoundEntry[];
  currentBackdrop: number;
  volume: number;
  // Variables and values shown on the stage from the start.
  monitors: MonitorInput[];
}

export type AnimationMode = 'loop' | 'once' | 'ping-pong' | 'manual';
export const ANIMATION_MODES: readonly AnimationMode[] = ['loop', 'once', 'ping-pong', 'manual'];

// A named run of the sprite's costumes, played by play_animation().
export interface AnimationEntry {
  name: string;
  // Costume names, in order. A costume can appear more than once.
  frames: string[];
  // Frames per second.
  fps: number;
  mode: AnimationMode;
}

export const MAX_ANIMATION_FPS = 60;

export interface SpriteData {
  costumes: CostumeEntry[];
  // Left out of sprite.json when there are none.
  animations?: AnimationEntry[];
  sounds: SoundEntry[];
  currentCostume: number;
  x: number;
  y: number;
  size: number;
  direction: number;
  visible: boolean;
  draggable: boolean;
  rotationStyle: RotationStyle;
  volume: number;
}

export interface SpriteModel {
  name: string;
  data: SpriteData;
}

export type ProjectFileKind =
  'script' | 'image' | 'sound' | 'data' | 'level' | 'tilemap' | 'tileset' | 'art' | 'song' | 'generator' | 'other';

export interface ProjectFile {
  // Relative to the project folder, with forward slashes.
  path: string;
  kind: ProjectFileKind;
  size: number;
  modified: number;
  // For scripts: the owner from the "# pyrite: ..." header, or null when there is none.
  owner?: Owner | null;
}

export interface ProjectSnapshot {
  root: string;
  manifestPath: string;
  manifest: ProjectManifest;
  stage: StageData;
  sprites: SpriteModel[];
  files: ProjectFile[];
}

export interface NewProjectOptions {
  templateId: string;
  name: string;
  title: string;
  // The folder the project folder is created in.
  location: string;
  stageWidth: number;
  stageHeight: number;
  fps: FrameRate;
  // The setup wizard's choices, by option id. Missing ones take the template's default.
  choices?: Record<string, OptionValue>;
}

export const STAGE_FILE = 'stage/stage.json';
export const spriteFile = (name: string): string => `sprites/${name}/sprite.json`;

export function defaultSettings(): ProjectSettings {
  return { fps: 30, highQualityPen: false, removeLimits: false, pixelScale: 2 };
}

export function defaultBuild(stage: { width: number; height: number }): BuildSettings {
  return {
    print: 'none',
    icon: '',
    windowMode: 'window',
    width: stage.width * 2,
    height: stage.height * 2,
    turbo: false,
    interpolation: false,
    background: '#000000',
    foreground: '#ffffff',
    accent: '#e0b13c',
    exeOutput: 'zip',
    cloudId: '',
  };
}

export function defaultSprite(costumes: CostumeEntry[]): SpriteData {
  return {
    costumes,
    sounds: [],
    currentCostume: 0,
    x: 0,
    y: 0,
    size: 100,
    direction: 90,
    visible: true,
    draggable: false,
    rotationStyle: 'all around',
    volume: 100,
  };
}

// Settings that make a project behave differently from scratch.mit.edu.
export function turboWarpOnly(manifest: ProjectManifest): string[] {
  const reasons: string[] = [];
  if (manifest.stage.width !== 480 || manifest.stage.height !== 360) reasons.push('custom stage size');
  if (manifest.settings.fps !== 30) reasons.push(`${manifest.settings.fps} frames per second`);
  if (manifest.settings.highQualityPen) reasons.push('high quality pen');
  if (manifest.settings.removeLimits) reasons.push('limits removed');
  return reasons;
}

export class ProjectFormatError extends Error {
  constructor(
    readonly file: string,
    message: string,
  ) {
    super(`${file}: ${message}`);
    this.name = 'ProjectFormatError';
  }
}

export type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

// Every JSON file of a project, as read from disk and not yet validated.
export interface RawProject {
  manifest: Json;
  stage: Json;
  sprites: Record<string, Json>;
}

// MIGRATIONS[i] upgrades a project from format i + 1 to format i + 2. A migration sees all of
// the project's JSON files, since a format change can move data between them. Format 1 is the
// first format, so the list starts empty; it exists so the first real change has an obvious
// home and a test that already runs.
export type Migration = (project: RawProject) => RawProject;
export const MIGRATIONS: readonly Migration[] = [];

export function formatOf(manifest: unknown, file: string): number {
  if (!isObject(manifest)) throw new ProjectFormatError(file, 'the project file is not a JSON object.');
  const format = manifest['format'];
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 1) {
    throw new ProjectFormatError(file, '"format" should be a whole number from 1 up.');
  }
  return format;
}

// Returns the project upgraded to the current format, or the same object if it already was.
export function migrateProject(
  raw: RawProject,
  file: string,
  migrations: readonly Migration[] = MIGRATIONS,
): RawProject {
  const latest = migrations.length + 1;
  const format = formatOf(raw.manifest, file);
  if (format > latest) {
    throw new ProjectFormatError(
      file,
      `this project was saved by a newer version of Pyrite (format ${format}). Update Pyrite to open it.`,
    );
  }
  let project = raw;
  for (let f = format; f < latest; f++) {
    const migrate = migrations[f - 1] as Migration;
    const next = migrate(project);
    project = { ...next, manifest: { ...next.manifest, format: f + 1 } };
  }
  return project;
}

function str(o: Json, key: string, file: string, fallback?: string): string {
  const v = o[key];
  if (typeof v === 'string') return v;
  if (fallback !== undefined && v === undefined) return fallback;
  throw new ProjectFormatError(file, `"${key}" should be text.`);
}

function num(o: Json, key: string, file: string, fallback: number): number {
  const v = o[key];
  if (v === undefined) return fallback;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  throw new ProjectFormatError(file, `"${key}" should be a number.`);
}

function bool(o: Json, key: string, file: string, fallback: boolean): boolean {
  const v = o[key];
  if (v === undefined) return fallback;
  if (typeof v === 'boolean') return v;
  throw new ProjectFormatError(file, `"${key}" should be true or false.`);
}

function obj(o: Json, key: string, file: string): Json {
  const v = o[key];
  if (v === undefined) return {};
  if (isObject(v)) return v;
  throw new ProjectFormatError(file, `"${key}" should be an object.`);
}

function arr(o: Json, key: string, file: string): unknown[] {
  const v = o[key];
  if (v === undefined) return [];
  if (Array.isArray(v)) return v;
  throw new ProjectFormatError(file, `"${key}" should be a list.`);
}

function choice<T extends string>(o: Json, key: string, file: string, options: readonly T[], fallback: T): T {
  const v = str(o, key, file, fallback) as T;
  if (options.includes(v)) return v;
  throw new ProjectFormatError(file, `"${key}" should be one of ${options.map((x) => `"${x}"`).join(', ')}.`);
}

function colour(o: Json, key: string, file: string, fallback: string): string {
  const v = str(o, key, file, fallback);
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  throw new ProjectFormatError(file, `"${key}" should be a colour like "#ffcc00".`);
}

function parseBuild(o: Json, file: string, stage: { width: number; height: number }): BuildSettings {
  const d = defaultBuild(stage);
  return {
    print: choice(o, 'print', file, ['none', 'say'], d.print),
    icon: str(o, 'icon', file, d.icon),
    windowMode: choice(o, 'windowMode', file, ['window', 'maximize', 'fullscreen'], d.windowMode),
    width: num(o, 'width', file, d.width),
    height: num(o, 'height', file, d.height),
    turbo: bool(o, 'turbo', file, d.turbo),
    interpolation: bool(o, 'interpolation', file, d.interpolation),
    background: colour(o, 'background', file, d.background),
    foreground: colour(o, 'foreground', file, d.foreground),
    accent: colour(o, 'accent', file, d.accent),
    exeOutput: choice(o, 'exeOutput', file, ['zip', 'folder'], d.exeOutput),
    cloudId: str(o, 'cloudId', file, d.cloudId),
  };
}

export function parseManifest(raw: unknown, file: string): ProjectManifest {
  if (!isObject(raw)) throw new ProjectFormatError(file, 'the project file is not a JSON object.');
  const kind = str(raw, 'kind', file, '2d');
  if (kind !== '2d' && kind !== '3d') throw new ProjectFormatError(file, '"kind" should be "2d" or "3d".');
  const rawStage = obj(raw, 'stage', file);
  const stage = { width: num(rawStage, 'width', file, 480), height: num(rawStage, 'height', file, 360) };
  const settings = obj(raw, 'settings', file);
  const fps = num(settings, 'fps', file, 30);
  if (fps !== 30 && fps !== 60) throw new ProjectFormatError(file, '"fps" should be 30 or 60.');
  const name = str(raw, 'name', file);
  const order = arr(raw, 'spriteOrder', file);
  if (!order.every((s): s is string => typeof s === 'string')) {
    throw new ProjectFormatError(file, '"spriteOrder" should be a list of sprite names.');
  }
  return {
    format: PROJECT_FORMAT,
    name,
    title: str(raw, 'title', file, name),
    kind,
    stage,
    settings: {
      fps,
      highQualityPen: bool(settings, 'highQualityPen', file, false),
      removeLimits: bool(settings, 'removeLimits', file, false),
      pixelScale: Math.min(4, Math.max(1, Math.round(num(settings, 'pixelScale', file, 2)))),
    },
    build: parseBuild(obj(raw, 'build', file), file, stage),
    spriteOrder: order,
  };
}

function costumes(o: Json, key: string, file: string): CostumeEntry[] {
  return arr(o, key, file).map((c, i) => {
    if (!isObject(c)) throw new ProjectFormatError(file, `${key}[${i}] should be an object.`);
    const entry: CostumeEntry = {
      name: str(c, 'name', file),
      file: str(c, 'file', file),
      rotationCenterX: num(c, 'rotationCenterX', file, 0),
      rotationCenterY: num(c, 'rotationCenterY', file, 0),
    };
    if (c['bitmapResolution'] !== undefined) entry.bitmapResolution = num(c, 'bitmapResolution', file, 1);
    if (c['pixelArt'] !== undefined) entry.pixelArt = bool(c, 'pixelArt', file, false);
    return entry;
  });
}

function sounds(o: Json, file: string): SoundEntry[] {
  return arr(o, 'sounds', file).map((s, i) => {
    if (!isObject(s)) throw new ProjectFormatError(file, `sounds[${i}] should be an object.`);
    const entry: SoundEntry = { name: str(s, 'name', file), file: str(s, 'file', file) };
    if (s['rate'] !== undefined) entry.rate = num(s, 'rate', file, 48000);
    if (s['sampleCount'] !== undefined) entry.sampleCount = num(s, 'sampleCount', file, 0);
    return entry;
  });
}

function animations(o: Json, file: string): AnimationEntry[] {
  return arr(o, 'animations', file).map((a, i) => {
    if (!isObject(a)) throw new ProjectFormatError(file, `animations[${i}] should be an object.`);
    const frames = arr(a, 'frames', file).map((f) => String(f));
    const fps = num(a, 'fps', file, 8);
    return {
      name: str(a, 'name', file),
      frames,
      fps: Math.min(MAX_ANIMATION_FPS, Math.max(0.1, fps)),
      mode: choice(a, 'mode', file, ANIMATION_MODES, 'loop'),
    };
  });
}

function monitors(o: Json, file: string): MonitorInput[] {
  return arr(o, 'monitors', file).map((m, i) => {
    if (!isObject(m)) throw new ProjectFormatError(file, `monitors[${i}] should be an object.`);
    const entry: MonitorInput = {
      kind: choice(m, 'kind', file, ['variable', 'list', 'block'], 'variable'),
      name: str(m, 'name', file),
      sprite: m['sprite'] == null ? null : str(m, 'sprite', file),
      mode: choice(m, 'mode', file, ['default', 'large', 'slider', 'list'], 'default'),
      visible: bool(m, 'visible', file, true),
      x: num(m, 'x', file, 5),
      y: num(m, 'y', file, 5),
      width: num(m, 'width', file, 0),
      height: num(m, 'height', file, 0),
      sliderMin: num(m, 'sliderMin', file, 0),
      sliderMax: num(m, 'sliderMax', file, 100),
      isDiscrete: bool(m, 'isDiscrete', file, true),
    };
    if (m['label'] !== undefined) entry.label = str(m, 'label', file);
    if (m['id'] !== undefined) entry.id = str(m, 'id', file);
    if (m['params'] !== undefined) {
      const params = obj(m, 'params', file);
      entry.params = Object.fromEntries(Object.keys(params).map((k) => [k, str(params, k, file)]));
    }
    return entry;
  });
}

export function parseStage(raw: unknown, file = STAGE_FILE): StageData {
  if (!isObject(raw)) throw new ProjectFormatError(file, 'the stage file is not a JSON object.');
  return {
    backdrops: costumes(raw, 'backdrops', file),
    sounds: sounds(raw, file),
    currentBackdrop: num(raw, 'currentBackdrop', file, 0),
    volume: num(raw, 'volume', file, 100),
    monitors: monitors(raw, file),
  };
}

const ROTATION_STYLES: readonly RotationStyle[] = ['all around', 'left-right', "don't rotate"];

export function parseSprite(raw: unknown, file: string): SpriteData {
  if (!isObject(raw)) throw new ProjectFormatError(file, 'the sprite file is not a JSON object.');
  const rotationStyle = str(raw, 'rotationStyle', file, 'all around') as RotationStyle;
  if (!ROTATION_STYLES.includes(rotationStyle)) {
    throw new ProjectFormatError(
      file,
      `"rotationStyle" should be one of ${ROTATION_STYLES.map((s) => `"${s}"`).join(', ')}.`,
    );
  }
  const data: SpriteData = {
    costumes: costumes(raw, 'costumes', file),
    sounds: sounds(raw, file),
    currentCostume: num(raw, 'currentCostume', file, 0),
    x: num(raw, 'x', file, 0),
    y: num(raw, 'y', file, 0),
    size: num(raw, 'size', file, 100),
    direction: num(raw, 'direction', file, 90),
    visible: bool(raw, 'visible', file, true),
    draggable: bool(raw, 'draggable', file, false),
    rotationStyle,
    volume: num(raw, 'volume', file, 100),
  };
  const list = animations(raw, file);
  if (list.length) data.animations = list;
  return data;
}

// Stable formatting keeps diffs small: two-space JSON with a trailing newline.
export function toJsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

const RESERVED_FOLDER_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

// Sprite and project names become folder names, and sprite names also appear in code
// (Player.x), so they must be valid in both.
export function checkName(name: string, what: 'project' | 'sprite'): string | null {
  const trimmed = name.trim();
  if (!trimmed) return `The ${what} needs a name.`;
  if (trimmed.length > 64) return 'Keep the name under 64 characters.';
  if (/[<>:"/\\|?*]/.test(trimmed) || [...trimmed].some((c) => c.charCodeAt(0) < 32))
    return 'Names can\'t contain < > : " / \\ | ? or *.';
  if (RESERVED_FOLDER_NAMES.test(trimmed)) return `"${trimmed}" is reserved by Windows.`;
  if (/[. ]$/.test(trimmed)) return "Names can't end with a dot or a space.";
  if (what === 'sprite' && !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(trimmed)) {
    return 'Sprite names are used in code, so use letters, digits and _ only, starting with a letter.';
  }
  return null;
}

export function classifyFile(path: string): ProjectFileKind {
  const lower = path.toLowerCase();
  if (lower.startsWith('generators/') && lower.endsWith('.py')) return 'generator';
  if (lower.endsWith('.py')) return 'script';
  if (/\.(png|svg|jpe?g|gif|bmp)$/.test(lower)) return 'image';
  if (/\.(wav|mp3|ogg)$/.test(lower)) return 'sound';
  if (lower.endsWith('.tilemap.json')) return 'tilemap';
  if (lower.endsWith('.tileset.json')) return 'tileset';
  if (/\.(json|csv|npy)$/.test(lower)) return 'data';
  if (lower.endsWith('.map')) return 'level';
  if (lower.endsWith('.pyart')) return 'art';
  if (lower.endsWith('.pysong')) return 'song';
  return 'other';
}
