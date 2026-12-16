import { create } from 'zustand';
import type { AppInfo, UpdateState } from '@shared/ipc';
import type { Settings } from '@shared/settings';

export type View = { kind: 'hub' } | { kind: 'editor' };

interface AppState {
  view: View;
  info: AppInfo | null;
  settings: Settings | null;
  settingsOpen: boolean;
  updates: UpdateState;
  // True until the news is read, after Pyrite was replaced by a newer version.
  updated: boolean;
  // The help page showing on top of the app.
  help: string | null;
  // Why the last project couldn't be opened, for the main page.
  openError: string | null;
  load: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  setView: (view: View) => void;
  setSettingsOpen: (open: boolean) => void;
  setHelp: (page: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  view: { kind: 'hub' },
  info: null,
  settings: null,
  settingsOpen: false,
  updates: { status: 'idle' },
  updated: false,
  help: null,
  openError: null,
  load: async () => {
    const [info, settings, updates] = await Promise.all([
      window.pyrite.invoke('app:info'),
      window.pyrite.invoke('settings:get'),
      window.pyrite.invoke('updates:state'),
    ]);
    window.pyrite.on('updates:changed', (state) => set({ updates: state }));
    set({ info, settings, updates, updated: !!settings.lastVersion && settings.lastVersion !== info.version });
    if (settings.lastVersion !== info.version)
      await window.pyrite.invoke('settings:update', { lastVersion: info.version });
  },
  updateSettings: async (patch) => {
    set({ settings: await window.pyrite.invoke('settings:update', patch) });
  },
  setView: (view) => set({ view }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setHelp: (help) => set({ help }),
}));
