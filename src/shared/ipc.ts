import type { Diagnostic, SourceMap } from '@pyrite/compiler';
import type {
  CostumeEntry,
  NewProjectOptions,
  ProjectManifest,
  ProjectSnapshot,
  SpriteModel,
  StageData,
} from './project';
import type { Settings } from './settings';
import type { ProjectKind } from './templates';

export interface RecentProject {
  // The .pyrite manifest file.
  path: string;
  name: string;
  kind: ProjectKind;
  lastOpened: number;
  missing?: boolean;
}

export interface RecoveredFile {
  path: string;
  content: string;
  savedAt: number;
}

export interface OpenedProject {
  snapshot: ProjectSnapshot;
  // Unsaved changes from a session that ended without saving, newest first.
  recovered: RecoveredFile[];
  migratedFrom?: number;
}

export interface ProjectModel {
  manifest: ProjectManifest;
  stage: StageData;
  sprites: SpriteModel[];
}

export interface BuildRequest {
  // The model as the editor has it, including inspector edits not yet written to disk.
  model: ProjectModel;
  // Unsaved script text. Other scripts are read from disk.
  texts: Record<string, string>;
}

export type BuildResult =
  | { ok: true; sb3: Uint8Array; diagnostics: Diagnostic[]; sourceMap: SourceMap }
  | { ok: false; diagnostics: Diagnostic[] };

export interface ImportRequest {
  kind: 'image' | 'sound' | 'data';
  // The original file name; the stored copy keeps as much of it as is safe.
  name: string;
  bytes: Uint8Array;
}

export interface ImportedAsset {
  // Where the copy was stored, relative to the project.
  file: string;
  // Images only.
  width?: number;
  height?: number;
}

export interface NewSprite {
  costume: CostumeEntry;
  script: string;
}

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
}

export interface TitleBarColors {
  color: string;
  symbolColor: string;
}

// Request/response channels. Each key is the channel name; the function type is
// the contract both the main-process handler and the preload bridge must follow.
export interface IpcInvoke {
  'app:info': () => AppInfo;
  'window:minimize': () => void;
  'window:toggleMaximize': () => void;
  'window:close': () => void;
  'window:isMaximized': () => boolean;
  'window:setTitleBarColors': (colors: TitleBarColors) => void;
  'settings:get': () => Settings;
  'settings:update': (patch: Partial<Settings>) => Settings;
  'dialog:pickFolder': (defaultPath: string) => string | null;
  'dialog:pickProject': () => string | null;
  'shell:showInFolder': (path: string) => void;
  'recent:list': () => RecentProject[];
  'recent:remove': (path: string) => RecentProject[];
  'project:create': (options: NewProjectOptions) => OpenedProject;
  'project:open': (path: string) => OpenedProject;
  'project:close': () => void;
  'project:refresh': () => ProjectSnapshot;
  'project:readText': (path: string) => string;
  'project:writeText': (path: string, content: string) => void;
  'project:saveModel': (model: ProjectModel) => ProjectSnapshot;
  'recovery:write': (path: string, content: string) => void;
  'recovery:clear': (path: string) => void;
  // Compiles the project for the preview: print() goes to the log list the Output panel reads.
  'preview:build': (request: BuildRequest) => BuildResult;
  'project:readBytes': (path: string) => Uint8Array;
  'project:writeBytes': (path: string, bytes: Uint8Array) => void;
  // Moves files or folders to the Recycle Bin, so a mistaken delete can be undone there.
  'project:trash': (paths: string[]) => void;
  'assets:import': (request: ImportRequest) => ImportedAsset;
  'assets:imageSize': (path: string) => { width: number; height: number };
  'sprite:create': (name: string, taken: string[]) => NewSprite;
  // Returns the new text of every script whose header was rewritten.
  'sprite:rename': (from: string, to: string) => Record<string, string>;
  'sprite:scripts': (name: string) => string[];
}

// Main-to-renderer push events, keyed by channel with their payload type.
export interface IpcEvents {
  'window:maximizedChanged': boolean;
  // Project-relative paths changed by another program.
  'project:externalChange': string[];
}

export type InvokeChannel = keyof IpcInvoke;
export type EventChannel = keyof IpcEvents;

export interface PyriteBridge {
  invoke<K extends InvokeChannel>(
    channel: K,
    ...args: Parameters<IpcInvoke[K]>
  ): Promise<Awaited<ReturnType<IpcInvoke[K]>>>;
  on<K extends EventChannel>(channel: K, listener: (payload: IpcEvents[K]) => void): () => void;
}
