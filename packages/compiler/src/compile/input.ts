import type { ScalarValue } from '../ir';

export interface CostumeInput {
  name: string;
  assetId: string;
  md5ext: string;
  dataFormat: string;
  bitmapResolution?: number;
  rotationCenterX: number;
  rotationCenterY: number;
}

export interface SoundInput {
  name: string;
  assetId: string;
  md5ext: string;
  dataFormat: string;
  rate: number;
  sampleCount: number;
}

export interface TargetInput {
  name: string;
  costumes: CostumeInput[];
  sounds: SoundInput[];
  currentCostume?: number;
  volume?: number;
}

export interface SpriteInput extends TargetInput {
  x?: number;
  y?: number;
  size?: number;
  direction?: number;
  visible?: boolean;
  draggable?: boolean;
  rotationStyle?: 'all around' | 'left-right' | "don't rotate";
}

export interface SourceFile {
  path: string;
  source: string;
}

export type PrintMode = 'log' | 'say' | 'none';

export interface CompileOptions {
  // How print() compiles: to the IDE's log list during preview, to say(), or to nothing.
  print?: PrintMode;
}

export interface ProjectInput {
  stage: TargetInput;
  sprites: SpriteInput[];
  // Script files. Each declares its owner in a "# pyrite: sprite=Name" header line.
  scripts: SourceFile[];
  // Importable modules: shared project modules and bundled libraries, keyed by module name.
  modules?: Record<string, SourceFile>;
  // Contents for load_list("path") calls, already decoded by the caller.
  data?: Record<string, ScalarValue[]>;
  // Why a data file that exists couldn't be decoded, by path.
  dataErrors?: Record<string, string>;
  options?: CompileOptions;
}
