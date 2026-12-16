import type { SourceMap } from '@pyrite/compiler';

// Messages between the editor and the preview frame. The frame runs TurboWarp, which
// compiles projects with eval, so it lives in its own page with its own CSP and no access
// to the editor's IPC bridge.

export interface PreviewSettings {
  width: number;
  height: number;
  fps: number;
  turbo: boolean;
  highQualityPen: boolean;
  removeLimits: boolean;
  // Runs blocks one by one instead of compiling them, so bad states can be reported with
  // the line of code that caused them. Slower.
  checks: boolean;
}

export interface VariableValue {
  // "Stage" for globals, otherwise the sprite.
  target: string;
  name: string;
  value: string;
  // For lists: how many items.
  length?: number;
}

export interface PerfStats {
  fps: number;
  // Average time spent running scripts per frame, in milliseconds.
  frameMs: number;
  clones: number;
  threads: number;
}

export interface RuntimeWarning {
  message: string;
  file?: string;
  line?: number;
  col?: number;
}

export type ToFrame =
  | { type: 'load'; sb3: ArrayBuffer; settings: PreviewSettings; sourceMap: SourceMap }
  | { type: 'stop' }
  | { type: 'turbo'; on: boolean };

export type FromFrame =
  | { type: 'ready' }
  | { type: 'started' }
  | { type: 'stopped' }
  | { type: 'error'; message: string }
  // A small picture of the stage, for the list of recent projects.
  | { type: 'picture'; url: string }
  | { type: 'log'; lines: string[] }
  | { type: 'variables'; values: VariableValue[] }
  | { type: 'perf'; stats: PerfStats }
  | { type: 'warning'; warning: RuntimeWarning }
  // An editor shortcut pressed while the game has the keyboard.
  | { type: 'shortcut'; key: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };

// Variables the compiler adds for its own bookkeeping, hidden from the Variables panel.
export const isInternalVariable = (name: string): boolean =>
  name.startsWith('__p') || name.includes('#') || name.endsWith('.return');
