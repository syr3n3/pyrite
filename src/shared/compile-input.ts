import { readOwner, type CostumeInput, type ServiceInput, type SoundInput } from '@pyrite/compiler';
import type { CostumeEntry, ProjectSnapshot, SoundEntry } from './project';

// Builds the compiler's view of a project from the snapshot and the text of every script.
// Scripts with a "# pyrite: ..." header belong to a sprite or the stage; other .py files
// are modules, imported by file name.

export interface AssetRef {
  assetId: string;
  md5ext: string;
  dataFormat: string;
  // Sounds only.
  rate?: number;
  sampleCount?: number;
}

// Maps a project-relative asset path to what project.json should say about it.
export type AssetResolver = (file: string) => AssetRef;

const extension = (file: string) => file.slice(file.lastIndexOf('.') + 1).toLowerCase();

// Checking code only needs names; real hashes are filled in when a project is built.
const placeholder: AssetResolver = (file) => ({ assetId: file, md5ext: file, dataFormat: extension(file) });

export const moduleName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/i, '');

export function compileInput(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  resolve: AssetResolver = placeholder,
): ServiceInput {
  const costume = (c: CostumeEntry): CostumeInput => {
    const ref = resolve(c.file);
    const input: CostumeInput = {
      name: c.name,
      assetId: ref.assetId,
      md5ext: ref.md5ext,
      dataFormat: ref.dataFormat,
      rotationCenterX: c.rotationCenterX,
      rotationCenterY: c.rotationCenterY,
    };
    if (c.bitmapResolution) input.bitmapResolution = c.bitmapResolution;
    return input;
  };
  const sound = (s: SoundEntry): SoundInput => {
    const ref = resolve(s.file);
    return {
      name: s.name,
      assetId: ref.assetId,
      md5ext: ref.md5ext,
      dataFormat: ref.dataFormat,
      rate: ref.rate ?? 48000,
      sampleCount: ref.sampleCount ?? 0,
    };
  };

  const scripts: ServiceInput['scripts'] = [];
  const modules: NonNullable<ServiceInput['modules']> = {};
  for (const file of snapshot.files) {
    if (file.kind !== 'script') continue;
    const source = texts[file.path];
    if (source === undefined) continue;
    if (readOwner(source)) scripts.push({ path: file.path, source });
    else modules[moduleName(file.path)] = { path: file.path, source };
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
    })),
    scripts,
    modules,
    dataFiles: snapshot.files.filter((f) => f.kind === 'data').map((f) => f.path),
  };
}
