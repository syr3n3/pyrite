import type { Settings } from './settings';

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
}

// Main-to-renderer push events, keyed by channel with their payload type.
export interface IpcEvents {
  'window:maximizedChanged': boolean;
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
