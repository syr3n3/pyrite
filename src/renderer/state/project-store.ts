import { create } from 'zustand';
import type { ImportNote } from '@pyrite/compiler';
import type { ImportedProject, OpenedProject, RecoveredFile } from '@shared/ipc';
import { isLibraryPath, librarySource } from '@shared/libraries';
import { classifyFile, type ProjectManifest, type ProjectSnapshot, type SpriteData } from '@shared/project';
import { useAppStore } from './app-store';
import { errorText } from './errors';

export interface TextBuffer {
  // What's on disk, as far as we know. null for a file that doesn't exist on disk.
  saved: string | null;
  current: string;
}

interface ProjectState {
  snapshot: ProjectSnapshot | null;
  buffers: Record<string, TextBuffer>;
  tabs: string[];
  activeTab: string | null;
  // Files changed outside Pyrite while they had unsaved edits here.
  conflicts: string[];
  recovered: RecoveredFile[];
  migratedFrom: number | null;
  // What changed when the project was imported from Scratch, until it's dismissed.
  importNotes: ImportNote[];
  lastError: string | null;

  open: (opened: OpenedProject | ImportedProject) => void;
  close: () => Promise<void>;
  // Re-reads the file list and model from disk.
  refresh: () => Promise<void>;
  openFile: (path: string) => Promise<void>;
  closeTab: (path: string) => void;
  setActive: (path: string) => void;
  // Edits a file. Files without a buffer (a rename touching a closed script) get one, with
  // `savedIfNew` as their disk text; without it the edit is ignored.
  edit: (path: string, text: string, savedIfNew?: string | null) => void;
  save: (path: string) => Promise<void>;
  // Returns the files that couldn't be saved.
  saveAll: () => Promise<string[]>;
  // Changes the manifest, stage or sprites; saved to disk shortly after.
  updateModel: (update: (snapshot: ProjectSnapshot) => ProjectSnapshot) => void;
  // Writes pending model changes now, before an operation that moves files on disk.
  flushModel: () => Promise<void>;
  updateManifest: (patch: Partial<ProjectManifest>) => void;
  updateSprite: (name: string, patch: Partial<SpriteData>) => void;
  externalChange: (paths: string[]) => Promise<void>;
  resolveConflict: (path: string, keep: 'mine' | 'disk') => Promise<void>;
  applyRecovery: () => Promise<void>;
  discardRecovery: () => Promise<void>;
  dismissMigration: () => void;
  dismissImport: () => void;
  clearError: () => void;
}

export const isDirty = (b: TextBuffer | undefined): boolean => !!b && b.saved !== b.current;

// Called after a text file is written, for files that make others when saved, like pixel art.
type SavedListener = (path: string, text: string) => void | Promise<void>;
const savedListeners = new Set<SavedListener>();

export function onFileSaved(listener: SavedListener): () => void {
  savedListeners.add(listener);
  return () => savedListeners.delete(listener);
}

export const hasViewer = (path: string): boolean => ['image', 'sound'].includes(classifyFile(path));

const without = <T>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

// Edits are copied to the recovery journal shortly after typing stops, and saved to disk
// after the autosave delay from Settings. Each file has its own timers.
const JOURNAL_DELAY_MS = 1500;
// Inspector edits are small and frequent, so they're saved quickly whatever the autosave setting.
const MODEL_SAVE_DELAY_MS = 400;

const journalTimers = new Map<string, ReturnType<typeof setTimeout>>();
const autosaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
let modelTimer: ReturnType<typeof setTimeout> | null = null;
// Counts model edits, so a save that finishes after a newer edit doesn't mark it saved.
let modelVersion = 0;
let savedModelVersion = 0;

function clearTimers(): void {
  for (const t of [...journalTimers.values(), ...autosaveTimers.values()]) clearTimeout(t);
  journalTimers.clear();
  autosaveTimers.clear();
  if (modelTimer) clearTimeout(modelTimer);
  modelTimer = null;
}

const readOrNull = (path: string) => window.pyrite.invoke('project:readText', path).catch(() => null);

export const useProjectStore = create<ProjectState>((set, get) => {
  const setBuffer = (path: string, buffer: TextBuffer) => set((s) => ({ buffers: { ...s.buffers, [path]: buffer } }));

  const write = async (path: string, text: string): Promise<boolean> => {
    clearTimeout(autosaveTimers.get(path));
    clearTimeout(journalTimers.get(path));
    try {
      await window.pyrite.invoke('project:writeText', path, text);
    } catch (err) {
      set({ lastError: `Couldn't save ${path}: ${errorText(err)}` });
      return false;
    }
    set((s) => {
      const latest = s.buffers[path];
      if (!latest) return {};
      // A closed tab's buffer was only kept to hold unsaved work.
      const buffers =
        !s.tabs.includes(path) && latest.current === text
          ? without(s.buffers, path)
          : { ...s.buffers, [path]: { ...latest, saved: text } };
      return { buffers, conflicts: s.conflicts.filter((c) => c !== path) };
    });
    if (!get().snapshot?.files.some((f) => f.path === path)) await refresh();
    for (const listener of savedListeners) {
      try {
        await listener(path, text);
      } catch (err) {
        set({ lastError: `Saved ${path}, but what it makes couldn't be written: ${errorText(err)}` });
      }
    }
    return true;
  };

  const saveModel = async () => {
    modelTimer = null;
    const { snapshot } = get();
    if (!snapshot || savedModelVersion === modelVersion) return;
    const version = modelVersion;
    try {
      const updated = await window.pyrite.invoke('project:saveModel', {
        manifest: snapshot.manifest,
        stage: snapshot.stage,
        sprites: snapshot.sprites,
      });
      savedModelVersion = version;
      set((s) => (s.snapshot ? { snapshot: { ...s.snapshot, files: updated.files } } : {}));
    } catch (err) {
      set({ lastError: `Couldn't save project settings: ${errorText(err)}` });
    }
  };

  const changeModel = (update: (snapshot: ProjectSnapshot) => ProjectSnapshot) => {
    const { snapshot } = get();
    if (!snapshot) return;
    modelVersion++;
    set({ snapshot: update(snapshot) });
    if (modelTimer) clearTimeout(modelTimer);
    modelTimer = setTimeout(() => void saveModel(), MODEL_SAVE_DELAY_MS);
  };

  const refresh = async () => {
    try {
      const snapshot = await window.pyrite.invoke('project:refresh');
      // Unsaved inspector edits win over the disk; they'll be written in a moment anyway.
      if (modelVersion !== savedModelVersion)
        set((s) => (s.snapshot ? { snapshot: { ...s.snapshot, files: snapshot.files } } : {}));
      else set({ snapshot });
    } catch (err) {
      set({ lastError: errorText(err) });
    }
  };

  return {
    snapshot: null,
    buffers: {},
    tabs: [],
    activeTab: null,
    conflicts: [],
    recovered: [],
    migratedFrom: null,
    importNotes: [],
    lastError: null,

    open: (opened) => {
      clearTimers();
      modelVersion = savedModelVersion = 0;
      set({
        snapshot: opened.snapshot,
        buffers: {},
        tabs: [],
        activeTab: null,
        conflicts: [],
        recovered: opened.recovered,
        migratedFrom: opened.migratedFrom ?? null,
        importNotes: 'notes' in opened ? opened.notes : [],
        lastError: null,
      });
      useAppStore.getState().setView({ kind: 'editor' });
    },

    close: async () => {
      // Closing would lose whatever couldn't be saved. The reason is already showing.
      if ((await get().saveAll()).length) return;
      clearTimers();
      await window.pyrite.invoke('project:close');
      set({
        snapshot: null,
        buffers: {},
        tabs: [],
        activeTab: null,
        conflicts: [],
        recovered: [],
        migratedFrom: null,
        importNotes: [],
      });
      useAppStore.getState().setView({ kind: 'hub' });
    },

    refresh,

    openFile: async (path) => {
      // Images and sounds open in viewers that read the file themselves.
      if (!get().buffers[path] && !hasViewer(path)) {
        try {
          const text = librarySource(path) ?? (await window.pyrite.invoke('project:readText', path));
          set((s) => ({ buffers: { ...s.buffers, [path]: s.buffers[path] ?? { saved: text, current: text } } }));
        } catch (err) {
          set({ lastError: `Couldn't open ${path}: ${errorText(err)}` });
          return;
        }
      }
      set((s) => ({ tabs: s.tabs.includes(path) ? s.tabs : [...s.tabs, path], activeTab: path }));
    },

    closeTab: (path) => {
      const { tabs, activeTab, buffers } = get();
      const index = tabs.indexOf(path);
      const next = tabs.filter((t) => t !== path);
      set({
        tabs: next,
        // A dirty buffer stays in memory (and in the journal) until saved, even when its tab closes.
        buffers: isDirty(buffers[path]) ? buffers : without(buffers, path),
        activeTab: activeTab === path ? (next[Math.min(index, next.length - 1)] ?? null) : activeTab,
      });
    },

    setActive: (path) => set({ activeTab: path }),

    edit: (path, text, savedIfNew) => {
      if (isLibraryPath(path)) return;
      const existing = get().buffers[path];
      if (existing?.current === text) return;
      const b = existing ?? (savedIfNew === undefined ? undefined : { saved: savedIfNew, current: text });
      if (!b) return;
      setBuffer(path, { ...b, current: text });

      clearTimeout(journalTimers.get(path));
      journalTimers.set(
        path,
        setTimeout(() => {
          journalTimers.delete(path);
          const latest = get().buffers[path];
          if (latest && isDirty(latest)) {
            window.pyrite.invoke('recovery:write', path, latest.current).catch(() => undefined);
          }
        }, JOURNAL_DELAY_MS),
      );

      clearTimeout(autosaveTimers.get(path));
      const delay = (useAppStore.getState().settings?.autosaveSeconds ?? 0) * 1000;
      if (delay > 0) {
        autosaveTimers.set(
          path,
          setTimeout(() => {
            autosaveTimers.delete(path);
            void get().save(path);
          }, delay),
        );
      }
    },

    save: async (path) => {
      const b = get().buffers[path];
      if (b && isDirty(b)) await write(path, b.current);
    },

    saveAll: async () => {
      await get().flushModel();
      for (const [path, b] of Object.entries(get().buffers)) {
        if (isDirty(b)) await write(path, b.current);
      }
      const unsaved = Object.entries(get().buffers).flatMap(([path, b]) => (isDirty(b) ? [path] : []));
      return savedModelVersion === modelVersion ? unsaved : [...unsaved, 'Sprites and project settings'];
    },

    updateModel: changeModel,

    flushModel: async () => {
      if (modelTimer) clearTimeout(modelTimer);
      await saveModel();
    },

    updateManifest: (patch) => changeModel((s) => ({ ...s, manifest: { ...s.manifest, ...patch } })),

    updateSprite: (name, patch) =>
      changeModel((s) => ({
        ...s,
        sprites: s.sprites.map((sp) => (sp.name === name ? { ...sp, data: { ...sp.data, ...patch } } : sp)),
      })),

    externalChange: async (paths) => {
      if (!get().snapshot) return;
      await refresh();
      for (const path of paths) {
        const b = get().buffers[path];
        if (!b) continue;
        const disk = await readOrNull(path);
        if (disk === b.saved) continue;
        if (!isDirty(b) || disk === b.current) {
          // Deleted outside Pyrite: keep the text open, and saving recreates the file.
          setBuffer(path, { saved: disk, current: disk ?? b.current });
        } else {
          set((s) => ({ conflicts: s.conflicts.includes(path) ? s.conflicts : [...s.conflicts, path] }));
        }
      }
    },

    resolveConflict: async (path, keep) => {
      const b = get().buffers[path];
      set((s) => ({ conflicts: s.conflicts.filter((c) => c !== path) }));
      if (!b) return;
      if (keep === 'mine') {
        await write(path, b.current);
        return;
      }
      const disk = await readOrNull(path);
      if (disk === null) return;
      setBuffer(path, { saved: disk, current: disk });
      window.pyrite.invoke('recovery:clear', path).catch(() => undefined);
    },

    applyRecovery: async () => {
      const { recovered } = get();
      set({ recovered: [] });
      for (const r of recovered) {
        const disk = await readOrNull(r.path);
        set((s) => ({
          buffers: { ...s.buffers, [r.path]: { saved: disk, current: r.content } },
          tabs: s.tabs.includes(r.path) ? s.tabs : [...s.tabs, r.path],
          activeTab: r.path,
        }));
      }
    },

    discardRecovery: async () => {
      const { recovered } = get();
      set({ recovered: [] });
      await Promise.all(recovered.map((r) => window.pyrite.invoke('recovery:clear', r.path)));
    },

    dismissMigration: () => set({ migratedFrom: null }),
    dismissImport: () => set({ importNotes: [] }),
    clearError: () => set({ lastError: null }),
  };
});
