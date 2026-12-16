import { create } from 'zustand';
import type { AppInfo } from '@shared/ipc';
import type { Settings } from '@shared/settings';

export type View = { kind: 'hub' } | { kind: 'editor'; projectPath: string };

interface AppState {
  view: View;
  info: AppInfo | null;
  settings: Settings | null;
  settingsOpen: boolean;
  load: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  setView: (view: View) => void;
  setSettingsOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  view: { kind: 'hub' },
  info: null,
  settings: null,
  settingsOpen: false,
  load: async () => {
    const [info, settings] = await Promise.all([
      window.pyrite.invoke('app:info'),
      window.pyrite.invoke('settings:get'),
    ]);
    set({ info, settings });
  },
  updateSettings: async (patch) => {
    set({ settings: await window.pyrite.invoke('settings:update', patch) });
  },
  setView: (view) => set({ view }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
}));
