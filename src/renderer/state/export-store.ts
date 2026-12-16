import { create } from 'zustand';
import type { ExportFormat, ExportProgress, ExportResult } from '@shared/ipc';
import { useAppStore } from './app-store';
import { currentTexts } from './code-store';
import { usePanelStore } from './panel-store';
import { appendOutput } from './preview-store';
import { useProjectStore } from './project-store';

// Exports and generator scripts: what is running, and how the last export went.

interface ExportState {
  settingsOpen: boolean;
  // The export being made or just finished, shown in a dialog until it's closed.
  job: { format: ExportFormat; progress: ExportProgress | null; result: ExportResult | null } | null;
  generating: boolean;
  setSettingsOpen: (open: boolean) => void;
  start: (format: ExportFormat) => Promise<void>;
  cancel: () => void;
  dismiss: () => void;
  runGenerators: () => Promise<boolean>;
}

export const generatorsOf = (paths: string[]): string[] =>
  paths.filter((p) => /^generators\/[^_/][^/]*\.py$/.test(p)).sort();

// Generators are programs that can do anything on this computer, so they run as part of an
// export only for projects the user has allowed.
export function generatorsAllowed(): boolean {
  const settings = useAppStore.getState().settings;
  const path = useProjectStore.getState().snapshot?.manifestPath;
  return !!settings?.pythonPath && !!path && settings.generatorProjects.includes(path);
}

export const useExportStore = create<ExportState>((set, get) => ({
  settingsOpen: false,
  job: null,
  generating: false,
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  start: async (format) => {
    const files = useProjectStore.getState().snapshot?.files ?? [];
    if (get().job || get().generating) return;
    if (generatorsOf(files.map((f) => f.path)).length && generatorsAllowed() && !(await get().runGenerators())) return;
    const snapshot = useProjectStore.getState().snapshot;
    if (!snapshot) return;
    const { manifest, stage, sprites } = snapshot;
    set({ job: { format, progress: null, result: null } });
    const result = await window.pyrite
      .invoke('export:run', { model: { manifest, stage, sprites }, texts: currentTexts() }, format)
      .catch((err: unknown): ExportResult => ({
        status: 'failed',
        message: err instanceof Error ? err.message : String(err),
        diagnostics: [],
      }));
    set({ job: result.status === 'cancelled' ? null : { format, progress: null, result } });
  },
  cancel: () => void window.pyrite.invoke('export:cancel'),
  dismiss: () => set({ job: null }),
  runGenerators: async () => {
    if (get().generating) return false;
    set({ generating: true });
    usePanelStore.getState().show('output');
    try {
      await useProjectStore.getState().saveAll();
      const { changed, failure } = await window.pyrite.invoke('generators:run');
      if (changed.length) await useProjectStore.getState().externalChange(changed);
      if (failure) appendOutput([{ kind: 'error', text: failure }]);
      else {
        const what = changed.length ? `Changed: ${changed.join(', ')}` : 'Nothing changed.';
        appendOutput([{ kind: 'info', text: `Generators finished. ${what}` }]);
      }
      return !failure;
    } catch (err) {
      appendOutput([{ kind: 'error', text: err instanceof Error ? err.message : String(err) }]);
      return false;
    } finally {
      set({ generating: false });
    }
  },
}));

export function listenForExports(): () => void {
  const offProgress = window.pyrite.on('export:progress', (progress) =>
    useExportStore.setState((s) => (s.job ? { job: { ...s.job, progress } } : s)),
  );
  const offOutput = window.pyrite.on('generators:output', (text) => appendOutput([{ kind: 'log', text }]));
  return () => {
    offProgress();
    offOutput();
  };
}
