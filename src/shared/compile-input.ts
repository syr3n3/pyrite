import { readOwner, type CostumeInput, type ServiceInput, type SoundInput } from '@pyrite/compiler';
import type { CostumeEntry, ProjectSnapshot, SoundEntry } from './project';

// Builds the compiler's view of a project from the snapshot and the text of every script.
// Scripts with a "# pyrite: ..." header belong to a sprite or the stage; other .py files
// are modules, imported by file name.

const extension = (file: string) => file.slice(file.lastIndexOf('.') + 1).toLowerCase();

// Asset ids are filled in for real when a project is built; checking code only needs names.
function costume(c: CostumeEntry): CostumeInput {
  const input: CostumeInput = {
    name: c.name,
    assetId: c.file,
    md5ext: c.file,
    dataFormat: extension(c.file),
    rotationCenterX: c.rotationCenterX,
    rotationCenterY: c.rotationCenterY,
  };
  if (c.bitmapResolution) input.bitmapResolution = c.bitmapResolution;
  return input;
}

const sound = (s: SoundEntry): SoundInput => ({
  name: s.name,
  assetId: s.file,
  md5ext: s.file,
  dataFormat: extension(s.file),
  rate: 48000,
  sampleCount: 0,
});

export const moduleName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/i, '');

export function compileInput(snapshot: ProjectSnapshot, texts: Record<string, string>): ServiceInput {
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
    stage: { name: 'Stage', costumes: snapshot.stage.backdrops.map(costume), sounds: snapshot.stage.sounds.map(sound) },
    sprites: snapshot.sprites.map((s) => ({
      name: s.name,
      costumes: s.data.costumes.map(costume),
      sounds: s.data.sounds.map(sound),
    })),
    scripts,
    modules,
    dataFiles: snapshot.files.filter((f) => f.kind === 'data').map((f) => f.path),
  };
}
