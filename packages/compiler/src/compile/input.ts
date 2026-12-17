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

// A named run of costumes. "manual" ones only change frame when a script says so.
export interface AnimationInput {
  name: string;
  frames: string[];
  // Frames per second.
  fps: number;
  mode: 'loop' | 'once' | 'ping-pong' | 'manual';
}

export interface SpriteInput extends TargetInput {
  animations?: AnimationInput[];
  x?: number;
  y?: number;
  size?: number;
  direction?: number;
  visible?: boolean;
  draggable?: boolean;
  rotationStyle?: 'all around' | 'left-right' | "don't rotate";
}

// Something shown on the stage while the game runs: a variable, a list, or a value such as
// the timer that a block reports.
export interface MonitorInput {
  kind: 'variable' | 'list' | 'block';
  // The variable's name in Python, or the block's opcode.
  name: string;
  // The sprite it belongs to, or null for the stage and everyone.
  sprite: string | null;
  // What players see instead of the Python name.
  label?: string;
  // Blocks only: the id Scratch gives the monitor, and the block's dropdown choices.
  id?: string;
  params?: Record<string, string>;
  mode: 'default' | 'large' | 'slider' | 'list';
  visible: boolean;
  x: number;
  y: number;
  // 0 for the usual size.
  width: number;
  height: number;
  sliderMin: number;
  sliderMax: number;
  isDiscrete: boolean;
}

export interface SourceFile {
  path: string;
  source: string;
  // Set for libraries, which can be read in the editor but not changed.
  readOnly?: boolean;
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
  monitors?: MonitorInput[];
  options?: CompileOptions;
}
