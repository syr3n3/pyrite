import {
  readOwner,
  type AnimationInput,
  type CostumeInput,
  type ServiceInput,
  type SoundInput,
} from '@pyrite/compiler';
import type { ProjectData } from './data-file';
import { importableModules } from './libraries';
import type { CostumeEntry, ProjectFile, ProjectSnapshot, SoundEntry, SpriteData } from './project';

// Builds the compiler's view of a project from the snapshot and the text of every script.
// Scripts with a "# pyrite: ..." header belong to a sprite or the stage; other .py files
// are modules, imported by file name. Pyrite's libraries are modules too.

export interface AssetRef {
  assetId: string;
  md5ext: string;
  dataFormat: string;
  // Costumes only: how the stored image relates to the source file.
  bitmapResolution?: number;
  // What the rotation centre is multiplied by, for bitmaps stored at double size.
  scale?: number;
  // Sounds only.
  rate?: number;
  sampleCount?: number;
}

// Maps a project-relative asset path to what project.json should say about it. Costumes
// are passed too, since pixel-art mode changes the stored image.
export type AssetResolver = (file: string, costume?: CostumeEntry) => AssetRef;

// One stored asset per source file and conversion.
export const assetKey = (file: string, costume?: CostumeEntry): string =>
  costume ? `${file}|${costume.pixelArt ? 'pixel' : 'smooth'}|${costume.bitmapResolution ?? 1}` : file;

const extension = (file: string) => file.slice(file.lastIndexOf('.') + 1).toLowerCase();

// Checking code only needs names; real hashes are filled in when a project is built.
const placeholder: AssetResolver = (file) => ({ assetId: file, md5ext: file, dataFormat: extension(file) });

// Files load_list() can read. Sprite and stage files are JSON too, but they are the project itself.
export const dataFiles = (snapshot: ProjectSnapshot): ProjectFile[] =>
  snapshot.files.filter((f) => f.kind === 'data' && !/^(sprites|stage|build)\//.test(f.path));

// Frames whose costume is gone are skipped, and an animation left with none is too.
function playable(sprite: SpriteData): AnimationInput[] | undefined {
  const names = new Set(sprite.costumes.map((c) => c.name));
  const list = (sprite.animations ?? [])
    .map((a) => ({ ...a, frames: a.frames.filter((f) => names.has(f)) }))
    .filter((a) => a.frames.length);
  return list.length ? list : undefined;
}

export function compileInput(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  data: ProjectData,
  resolve: AssetResolver = placeholder,
): ServiceInput {
  const costume = (c: CostumeEntry): CostumeInput => {
    const ref = resolve(c.file, c);
    const scale = ref.scale ?? 1;
    const input: CostumeInput = {
      name: c.name,
      assetId: ref.assetId,
      md5ext: ref.md5ext,
      dataFormat: ref.dataFormat,
      rotationCenterX: c.rotationCenterX * scale,
      rotationCenterY: c.rotationCenterY * scale,
    };
    const resolution = ref.bitmapResolution ?? c.bitmapResolution;
    if (resolution) input.bitmapResolution = resolution;
    return input;
  };
  const sound = (s: SoundEntry): SoundInput => {
    const ref = resolve(s.file);
    return {
      name: s.name,
      assetId: ref.assetId,
      md5ext: ref.md5ext,
      dataFormat: ref.dataFormat,
      rate: ref.rate ?? s.rate ?? 48000,
      sampleCount: ref.sampleCount ?? s.sampleCount ?? 0,
    };
  };

  const scripts: ServiceInput['scripts'] = [];
  for (const file of snapshot.files) {
    if (file.kind !== 'script') continue;
    const source = texts[file.path];
    if (source === undefined) continue;
    if (readOwner(source)) scripts.push({ path: file.path, source });
  }
  return {
    stage: {
      name: 'Stage',
      costumes: snapshot.stage.backdrops.map(costume),
      sounds: snapshot.stage.sounds.map(sound),
      currentCostume: snapshot.stage.currentBackdrop,
      volume: snapshot.stage.volume,
    },
    sprites: snapshot.sprites.map((s) => ({
      name: s.name,
      costumes: s.data.costumes.map(costume),
      sounds: s.data.sounds.map(sound),
      currentCostume: s.data.currentCostume,
      volume: s.data.volume,
      x: s.data.x,
      y: s.data.y,
      size: s.data.size,
      direction: s.data.direction,
      visible: s.data.visible,
      draggable: s.data.draggable,
      rotationStyle: s.data.rotationStyle,
      animations: playable(s.data),
    })),
    scripts,
    monitors: snapshot.stage.monitors,
    modules: importableModules(snapshot, texts),
    dataFiles: dataFiles(snapshot).map((f) => f.path),
    ...data,
  };
}
