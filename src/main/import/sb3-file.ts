import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import type { SbSourceTarget } from '@pyrite/compiler';

// Reads an .sb3 file. The shapes below are what Scratch and TurboWarp write; fields that older
// or third-party tools leave out are optional.

export interface SourceCostume {
  name: string;
  assetId?: string;
  md5ext?: string;
  dataFormat?: string;
  bitmapResolution?: number;
  rotationCenterX?: number;
  rotationCenterY?: number;
}

export interface SourceSound {
  name: string;
  assetId?: string;
  md5ext?: string;
  dataFormat?: string;
  rate?: number;
  sampleCount?: number;
}

export interface SourceTarget extends SbSourceTarget {
  costumes: SourceCostume[];
  sounds: SourceSound[];
  currentCostume?: number;
  layerOrder?: number;
  volume?: number;
  visible?: boolean;
  x?: number;
  y?: number;
  size?: number;
  direction?: number;
  draggable?: boolean;
  rotationStyle?: string;
}

export interface SourceMonitor {
  id: string;
  mode?: string;
  opcode: string;
  params?: Record<string, unknown>;
  spriteName?: string | null;
  width?: number;
  height?: number;
  x?: number | null;
  y?: number | null;
  visible?: boolean;
  sliderMin?: number;
  sliderMax?: number;
  isDiscrete?: boolean;
}

export interface SourceProject {
  // The stage, then sprites from back to front.
  targets: SourceTarget[];
  monitors: SourceMonitor[];
  has: (entry: SourceCostume | SourceSound) => boolean;
  asset: (entry: SourceCostume | SourceSound) => Promise<Uint8Array | null>;
}

export const formatOf = (entry: SourceCostume | SourceSound): string =>
  (entry.dataFormat ?? entry.md5ext?.split('.').pop() ?? '').toLowerCase();

export async function readSb3(path: string): Promise<SourceProject> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(readFileSync(path));
  } catch {
    throw new Error("This file isn't a Scratch project, or it's damaged.");
  }
  const json = zip.file('project.json');
  if (!json) throw new Error("This file isn't a Scratch project: there is no project.json in it.");
  const project = JSON.parse(await json.async('string')) as {
    targets?: SourceTarget[];
    monitors?: SourceMonitor[];
    objName?: string;
  };
  if (project.objName)
    throw new Error(
      'This project was made with Scratch 2. Open it in Scratch, save it to your computer, and import that.',
    );
  if (!Array.isArray(project.targets) || !project.targets.some((t) => t.isStage))
    throw new Error("This Scratch project can't be read: it has no stage.");

  const fileOf = (entry: SourceCostume | SourceSound) =>
    zip.file(entry.md5ext ?? `${entry.assetId}.${formatOf(entry)}`);
  const sprites = project.targets.filter((t) => !t.isStage);
  sprites.sort((a, b) => (a.layerOrder ?? 0) - (b.layerOrder ?? 0));
  const stage = project.targets.find((t) => t.isStage) as SourceTarget;
  return {
    targets: [stage, ...sprites].map((t) => ({
      ...t,
      variables: t.variables ?? {},
      lists: t.lists ?? {},
      blocks: t.blocks ?? {},
      costumes: t.costumes ?? [],
      sounds: t.sounds ?? [],
    })),
    monitors: project.monitors ?? [],
    has: (entry) => !!fileOf(entry),
    asset: async (entry) => (await fileOf(entry)?.async('uint8array')) ?? null,
  };
}
