import type { Diagnostic, ImportNote, SourceMap } from '@pyrite/compiler';
import type {
  CostumeEntry,
  NewProjectOptions,
  ProjectManifest,
  ProjectSnapshot,
  SpriteModel,
  StageData,
} from './project';
import type { BackpackItem, NewBackpackItem } from './backpack';
import type { ExtensionInfo } from './extensions';
import type { PlayFrom } from './libraries/sector3d';
import type { Settings } from './settings';
import type { ProjectKind } from './templates';

export interface RecentProject {
  // The .pyrite manifest file.
  path: string;
  name: string;
  kind: ProjectKind;
  lastOpened: number;
  // The game as it last looked while running, as a small data: URL.
  picture?: string;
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

export interface ImportedProject extends OpenedProject {
  // What couldn't be brought across, or changed on the way. `where` is a sprite or "Stage".
  notes: ImportNote[];
}

export interface BuildRequest {
  // The model as the editor has it, including inspector edits not yet written to disk.
  model: ProjectModel;
  // Unsaved script text. Other scripts are read from disk.
  texts: Record<string, string>;
  // Starts a 3D game at a place in one of its levels instead of at its start.
  playFrom?: PlayFrom;
}

export type BuildResult =
  | { ok: true; sb3: Uint8Array; diagnostics: Diagnostic[]; sourceMap: SourceMap; report: ExportReport }
  | { ok: false; diagnostics: Diagnostic[] };

export type ExportFormat = 'sb3' | 'html' | 'exe';

// How the project measures up against scratch.mit.edu.
export interface ExportReport {
  jsonBytes: number;
  assetCount: number;
  assetBytes: number;
  blocks: number;
  // Settings Scratch doesn't have, so the game plays differently there.
  turboWarpOnly: string[];
  // Limits the project is over.
  problems: string[];
}

export type ExportResult =
  | { status: 'done'; path: string; bytes: number; report: ExportReport }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string; diagnostics: Diagnostic[] };

export interface ExportProgress {
  step: 'compile' | 'download' | 'package' | 'write';
  // 0 to 1, when known.
  fraction?: number;
}

export interface GeneratorResult {
  changed: string[];
  // Why it stopped early, or null when every script finished.
  failure: string | null;
}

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

export interface UpdateState {
  // 'available' is only for the portable version, which can't replace itself.
  // 'unsupported' is Pyrite run from its source code.
  status: 'unsupported' | 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'error';
  version?: string;
  // How much has been downloaded, 0 to 100.
  percent?: number;
  message?: string;
  checkedAt?: number;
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
  // The project Pyrite was started with, the first time it's asked.
  'app:startupProject': () => string | null;
  'window:toggleFullScreen': () => void;
  // The answer to 'window:closing', with the files that couldn't be saved.
  'window:finishClosing': (unsaved: string[]) => void;
  'window:setTitleBarColors': (colors: TitleBarColors) => void;
  'settings:get': () => Settings;
  'settings:update': (patch: Partial<Settings>) => Settings;
  'updates:state': () => UpdateState;
  'updates:check': () => void;
  // Restarts into the new version. Everything must be saved first.
  'updates:install': () => void;
  'dialog:pickFolder': (defaultPath: string) => string | null;
  'dialog:pickProject': () => string | null;
  'dialog:pickScratchProject': () => string | null;
  'shell:showInFolder': (path: string) => void;
  'recent:list': () => RecentProject[];
  'recent:remove': (path: string) => RecentProject[];
  // Keeps a small picture of the open project for the list.
  'recent:picture': (picture: string) => void;
  'project:create': (options: NewProjectOptions) => OpenedProject;
  'project:open': (path: string) => OpenedProject;
  // Makes a new project from an .sb3 file, in the default project folder.
  'project:import': (path: string) => ImportedProject;
  // Copies an example game into the default project folder and opens the copy.
  'project:example': (id: string) => OpenedProject;
  'project:close': () => void;
  'project:refresh': () => ProjectSnapshot;
  'project:readText': (path: string) => string;
  'project:writeText': (path: string, content: string) => void;
  'project:saveModel': (model: ProjectModel) => ProjectSnapshot;
  'recovery:write': (path: string, content: string) => void;
  'recovery:clear': (path: string) => void;
  // Compiles the project for the preview: print() goes to the log list the Output panel reads.
  'preview:build': (request: BuildRequest) => BuildResult;
  // Asks where to save, then builds. Nothing in the project folder is changed, apart from
  // files saved to its build/ folder.
  'export:run': (request: BuildRequest, format: ExportFormat) => ExportResult;
  'export:cancel': () => void;
  'generators:run': () => GeneratorResult;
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
  // Extensions. Lists cover the installed ones and those kept in the open project.
  'extensions:list': () => ExtensionInfo[];
  // Asks for a .pyrext file and installs it. Gives its name, or null if none was chosen.
  'extensions:install': () => string | null;
  'extensions:setEnabled': (id: string, enabled: boolean) => void;
  'extensions:remove': (id: string) => void;
  'extensions:file': (id: string, path: string) => Uint8Array;
  // Keeps a copy of an extension in the open project.
  'extensions:keep': (id: string) => void;
  // The backpack, shared by every project.
  'backpack:list': () => BackpackItem[];
  'backpack:add': (item: NewBackpackItem) => BackpackItem[];
  'backpack:files': (id: string) => Record<string, Uint8Array>;
  'backpack:rename': (id: string, name: string) => BackpackItem[];
  'backpack:remove': (id: string) => BackpackItem[];
}

// Main-to-renderer push events, keyed by channel with their payload type.
export interface IpcEvents {
  // The window wants to close. Save, then call 'window:finishClosing'.
  'window:closing': null;
  // A project was opened from outside while Pyrite was running.
  'app:openProject': string;
  'updates:changed': UpdateState;
  // Project-relative paths changed by another program.
  'project:externalChange': string[];
  'export:progress': ExportProgress;
  // One line of output from a generator script.
  'generators:output': string;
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
