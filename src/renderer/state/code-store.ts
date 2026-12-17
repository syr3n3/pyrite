import { create } from 'zustand';
import type { Declaration, Diagnostic } from '@pyrite/compiler';
import { compileInput, dataFiles } from '@shared/compile-input';
import { decodeAll, type ProjectData } from '@shared/data-file';
import { projectUses, sprites3d, withLibraryCostumes } from '@shared/libraries';
import { tilemapLists } from '@shared/libraries/tilemap';
import { levelDiagnostics, sectorLists, stripCost } from '@shared/libraries/sector3d';
import { classifyFile, type ProjectSnapshot } from '@shared/project';
import { callWorker } from '../code/language-client';
import { useProjectStore, type TextBuffer } from './project-store';

// Keeps the language worker in step with the project: the text of every script (from disk,
// or the unsaved buffer when there is one) and the sprites, costumes and sounds they refer
// to. Problems are recomputed 250 ms after the last change.

export interface Reveal {
  path: string;
  line: number;
  col: number;
  // Bumped on every request, so revealing the same place twice still scrolls.
  seq: number;
}

interface CodeState {
  // What's on disk for every script in the project.
  disk: Record<string, string>;
  diagnostics: Diagnostic[];
  projectBytes: number;
  // The costumes generated for 3D walls, or null in a game without them.
  wallCostumes: { count: number; bytes: number } | null;
  // Variables and lists declared at the top of scripts, for the Inspector.
  declarations: Declaration[];
  reveal: Reveal | null;
  reloadFromDisk: (paths: string[]) => Promise<void>;
  revealAt: (path: string, line: number, col: number) => Promise<void>;
}

const CHECK_DELAY_MS = 250;

let checkTimer: ReturnType<typeof setTimeout> | null = null;
let inputDirty = true;
let revealSeq = 0;

export const useCodeStore = create<CodeState>((set, get) => ({
  disk: {},
  diagnostics: [],
  projectBytes: 0,
  wallCostumes: null,
  declarations: [],
  reveal: null,

  reloadFromDisk: async (paths) => {
    const scripts = paths.filter(isSource);
    const texts = await Promise.all(scripts.map((p) => window.pyrite.invoke('project:readText', p).catch(() => null)));
    const disk = Object.fromEntries(Object.entries(get().disk).filter(([p]) => !scripts.includes(p)));
    scripts.forEach((p, i) => {
      const text = texts[i];
      if (typeof text === 'string') disk[p] = text;
    });
    set({ disk });
    changed();
  },

  revealAt: async (path, line, col) => {
    await useProjectStore.getState().openFile(path);
    set({ reveal: { path, line, col, seq: ++revealSeq } });
  },
}));

// Scripts and level maps: the files whose text decides what the game does.
const isSource = (path: string) => ['script', 'level', 'tilemap', 'tileset'].includes(classifyFile(path));

// The text the language service should see for each script.
export function currentTexts(): Record<string, string> {
  const texts = { ...useCodeStore.getState().disk };
  for (const [path, b] of Object.entries(useProjectStore.getState().buffers)) {
    if (isSource(path)) texts[path] = b.current;
  }
  return texts;
}

// Sends the latest project to the worker if anything changed. Queries call this first, and
// wait for an update that is already on its way.
let syncing: Promise<void> = Promise.resolve();

export function syncWorker(): Promise<void> {
  if (inputDirty && useProjectStore.getState().snapshot) {
    inputDirty = false;
    syncing = syncing.catch(() => undefined).then(sendProject);
  }
  return syncing;
}

async function sendProject(): Promise<void> {
  const { snapshot } = useProjectStore.getState();
  if (!snapshot) return;
  const data = await loadData(snapshot);
  const texts = currentTexts();
  const sprites = sprites3d(snapshot, texts);
  if (sprites.length) {
    const costumes = sprites.flatMap((s) => s.data.costumes).map((c) => ({ name: c.name, width: 0, height: 0 }));
    Object.assign(data.data, sectorLists(snapshot, texts, costumes));
  }
  if (projectUses(snapshot, texts, 'tilemap')) Object.assign(data.data, tilemapLists(snapshot, texts));
  await callWorker('update', compileInput(withLibraryCostumes(snapshot, texts), texts, data));
}

// Data files are decoded once and again only when they change on disk.
const dataCache = new Map<string, { stamp: string; decoded: ProjectData }>();

async function loadData(snapshot: ProjectSnapshot): Promise<ProjectData> {
  const all: ProjectData = { data: {}, dataErrors: {} };
  for (const f of dataFiles(snapshot)) {
    const stamp = `${snapshot.root}:${f.modified}:${f.size}`;
    let entry = dataCache.get(f.path);
    if (entry?.stamp !== stamp) {
      const bytes = await window.pyrite.invoke('project:readBytes', f.path).catch(() => null);
      if (!bytes) continue;
      entry = { stamp, decoded: decodeAll({ [f.path]: bytes }) };
      dataCache.set(f.path, entry);
    }
    Object.assign(all.data, entry.decoded.data);
    Object.assign(all.dataErrors, entry.decoded.dataErrors);
  }
  return all;
}

async function check(): Promise<void> {
  checkTimer = null;
  if (!useProjectStore.getState().snapshot) return;
  await syncWorker();
  const result = await callWorker('check');
  // A newer change is already waiting; its check will report instead.
  if (checkTimer || !useProjectStore.getState().snapshot) return;
  const { snapshot } = useProjectStore.getState();
  const texts = currentTexts();
  const in3d = snapshot ? sprites3d(snapshot, texts).length : 0;
  useCodeStore.setState({
    diagnostics: [...result.diagnostics, ...(snapshot ? levelDiagnostics(snapshot, texts) : [])],
    wallCostumes: snapshot && in3d ? stripCost(snapshot, in3d) : null,
    projectBytes: result.projectBytes,
    declarations: result.declarations,
  });
}

function changed(): void {
  inputDirty = true;
  if (checkTimer) clearTimeout(checkTimer);
  checkTimer = setTimeout(() => void check(), CHECK_DELAY_MS);
}

async function loadProject(snapshot: ProjectSnapshot): Promise<void> {
  const scripts = snapshot.files.filter((f) => isSource(f.path)).map((f) => f.path);
  const texts = await Promise.all(scripts.map((p) => window.pyrite.invoke('project:readText', p).catch(() => null)));
  if (useProjectStore.getState().snapshot?.root !== snapshot.root) return;
  const disk: Record<string, string> = {};
  scripts.forEach((p, i) => {
    const text = texts[i];
    if (typeof text === 'string') disk[p] = text;
  });
  useCodeStore.setState({ disk });
  changed();
}

function savedChanged(prev: Record<string, TextBuffer>, next: Record<string, TextBuffer>): Record<string, string> {
  const updates: Record<string, string> = {};
  for (const [path, b] of Object.entries(next)) {
    if (b.saved !== null && b.saved !== prev[path]?.saved && isSource(path)) updates[path] = b.saved;
  }
  return updates;
}

useProjectStore.subscribe((state, prev) => {
  if (!state.snapshot) {
    if (prev.snapshot) {
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = null;
      inputDirty = true;
      useCodeStore.setState({
        disk: {},
        diagnostics: [],
        projectBytes: 0,
        wallCostumes: null,
        declarations: [],
        reveal: null,
      });
    }
    return;
  }
  if (state.snapshot.root !== prev.snapshot?.root) {
    void loadProject(state.snapshot);
    return;
  }
  if (state.snapshot !== prev.snapshot) {
    const { disk } = useCodeStore.getState();
    const missing = state.snapshot.files.filter((f) => isSource(f.path) && !(f.path in disk)).map((f) => f.path);
    const gone = Object.keys(disk).filter((p) => !state.snapshot?.files.some((f) => f.path === p));
    if (gone.length) {
      useCodeStore.setState({ disk: Object.fromEntries(Object.entries(disk).filter(([p]) => !gone.includes(p))) });
    }
    if (missing.length) void useCodeStore.getState().reloadFromDisk(missing);
    changed();
  }
  if (state.buffers !== prev.buffers) {
    const saved = savedChanged(prev.buffers, state.buffers);
    if (Object.keys(saved).length) useCodeStore.setState((s) => ({ disk: { ...s.disk, ...saved } }));
    changed();
  }
});
