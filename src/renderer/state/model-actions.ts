import { create } from 'zustand';
import { setOwner } from '@pyrite/compiler';
import {
  classifyFile,
  defaultSprite,
  type AnimationEntry,
  type CostumeEntry,
  type ProjectSnapshot,
  type SoundEntry,
  type TargetRef,
} from '@shared/project';
import { newLevel } from '@shared/levels/edit';
import { formatLevel } from '@shared/levels/format';
import { levelPaths, texturesOf } from '@shared/libraries/sector3d';
import { decodeAudio, encodeWav } from '../assets/audio';
import { currentTexts, useCodeStore } from './code-store';
import { errorText } from './errors';
import { useProjectStore } from './project-store';
import { sameTarget, targetId } from './target';

// Operations on sprites, the stage and their costumes and sounds. Model changes go through
// the project store, which saves them; anything that moves files on disk saves first.

// The sprite or stage selected in the Project panel, shown in the Inspector.
interface SelectionState {
  target: TargetRef | null;
  // The highlighted row in the panel: the target itself, or something inside it.
  node: string | null;
  select: (target: TargetRef | null, node?: string) => void;
}

export const useSelection = create<SelectionState>((set) => ({
  target: null,
  node: null,
  select: (target, node) => set({ target, node: node ?? (target && targetId(target)) }),
}));

useProjectStore.subscribe((state, prev) => {
  if (state.snapshot?.root !== prev.snapshot?.root) useSelection.setState({ target: null, node: null });
});

const project = () => useProjectStore.getState();

export function costumesOf(snapshot: ProjectSnapshot, target: TargetRef): CostumeEntry[] {
  if (target.kind === 'stage') return snapshot.stage.backdrops;
  return snapshot.sprites.find((s) => s.name === target.name)?.data.costumes ?? [];
}

export function soundsOf(snapshot: ProjectSnapshot, target: TargetRef): SoundEntry[] {
  if (target.kind === 'stage') return snapshot.stage.sounds;
  return snapshot.sprites.find((s) => s.name === target.name)?.data.sounds ?? [];
}

interface TargetChange {
  costumes?: (list: CostumeEntry[]) => CostumeEntry[];
  // A costume renamed, so animations that show it keep doing so.
  renamed?: { from: string; to: string };
  sounds?: (list: SoundEntry[]) => SoundEntry[];
  current?: (index: number, count: number) => number;
}

// Applies a change to a sprite's or the stage's costumes and sounds, keeping the current
// costume pointing at a costume that exists.
function changeTarget(target: TargetRef, change: TargetChange): void {
  project().updateModel((s) => {
    const fix = (current: number, costumes: CostumeEntry[]) =>
      Math.max(0, Math.min(change.current ? change.current(current, costumes.length) : current, costumes.length - 1));
    if (target.kind === 'stage') {
      const backdrops = change.costumes ? change.costumes(s.stage.backdrops) : s.stage.backdrops;
      const sounds = change.sounds ? change.sounds(s.stage.sounds) : s.stage.sounds;
      return {
        ...s,
        stage: { ...s.stage, backdrops, sounds, currentBackdrop: fix(s.stage.currentBackdrop, backdrops) },
      };
    }
    return {
      ...s,
      sprites: s.sprites.map((sp) => {
        if (sp.name !== target.name) return sp;
        const costumes = change.costumes ? change.costumes(sp.data.costumes) : sp.data.costumes;
        const sounds = change.sounds ? change.sounds(sp.data.sounds) : sp.data.sounds;
        const data = { ...sp.data, costumes, sounds, currentCostume: fix(sp.data.currentCostume, costumes) };
        if (sp.data.animations) data.animations = withCostumes(sp.data.animations, costumes, change.renamed);
        return { ...sp, data };
      }),
    };
  });
}

// Scratch's own rule for duplicate names: "walk", then "walk2", "walk3"...
export function uniqueName(base: string, taken: string[]): string {
  const lower = new Set(taken.map((t) => t.toLowerCase()));
  if (!lower.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!lower.has(`${base}${n}`.toLowerCase())) return `${base}${n}`;
}

const stemOf = (name: string) => name.replace(/\.[^.]*$/, '');

export const addCostume = (target: TargetRef, entry: CostumeEntry) =>
  changeTarget(target, { costumes: (list) => [...list, entry], current: (_c, n) => n - 1 });

export function patchCostume(target: TargetRef, index: number, patch: Partial<CostumeEntry>): void {
  const snapshot = project().snapshot;
  const from = snapshot && costumesOf(snapshot, target)[index]?.name;
  const renamed = from && patch.name && patch.name !== from ? { from, to: patch.name } : undefined;
  changeTarget(target, {
    costumes: (list) => list.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    ...(renamed && { renamed }),
  });
}

// Animation frames follow a renamed costume. Frames whose costume is gone are dropped,
// unless another costume of that name is left.
export function withCostumes(
  animations: AnimationEntry[],
  costumes: CostumeEntry[],
  renamed?: { from: string; to: string },
): AnimationEntry[] {
  const names = new Set(costumes.map((c) => c.name));
  return animations.map((a) => ({
    ...a,
    frames: a.frames.map((f) => (renamed && f === renamed.from ? renamed.to : f)).filter((f) => names.has(f)),
  }));
}

export function setAnimations(sprite: string, animations: AnimationEntry[]): void {
  useProjectStore.getState().updateSprite(sprite, { animations: animations.length ? animations : undefined });
}

export const removeCostume = (target: TargetRef, index: number) =>
  changeTarget(target, {
    costumes: (list) => list.filter((_c, i) => i !== index),
    current: (c) => (c > index ? c - 1 : c),
  });

export const moveCostume = (target: TargetRef, from: number, to: number) =>
  changeTarget(target, {
    costumes: (list) => {
      const next = [...list];
      const [moved] = next.splice(from, 1);
      if (moved) next.splice(to, 0, moved);
      return next;
    },
  });

export const addSound = (target: TargetRef, entry: SoundEntry) =>
  changeTarget(target, { sounds: (list) => [...list, entry] });

export const patchSound = (target: TargetRef, index: number, patch: Partial<SoundEntry>) =>
  changeTarget(target, { sounds: (list) => list.map((c, i) => (i === index ? { ...c, ...patch } : c)) });

export const removeSound = (target: TargetRef, index: number) =>
  changeTarget(target, { sounds: (list) => list.filter((_c, i) => i !== index) });

// Points every costume and sound using `from` at `to`, after a sound edit saved a new file.
export function replaceFile(from: string, to: string, patch: Partial<SoundEntry> = {}): void {
  project().updateModel((s) => {
    const sound = (e: SoundEntry) => (e.file === from ? { ...e, ...patch, file: to } : e);
    return {
      ...s,
      stage: { ...s.stage, sounds: s.stage.sounds.map(sound) },
      sprites: s.sprites.map((sp) => ({ ...sp, data: { ...sp.data, sounds: sp.data.sounds.map(sound) } })),
    };
  });
}

export interface FileUse {
  target: TargetRef;
  // Position in the target's costumes or sounds.
  index: number;
  name: string;
}

// Every costume, backdrop and sound entry that uses a file.
export function usesOf(snapshot: ProjectSnapshot, file: string): FileUse[] {
  const targets: [TargetRef, CostumeEntry[], SoundEntry[]][] = [
    [{ kind: 'stage' }, snapshot.stage.backdrops, snapshot.stage.sounds],
    ...snapshot.sprites.map((s): [TargetRef, CostumeEntry[], SoundEntry[]] => [
      { kind: 'sprite', name: s.name },
      s.data.costumes,
      s.data.sounds,
    ]),
  ];
  return targets.flatMap(([target, costumes, sounds]) =>
    [costumes, sounds].flatMap((list) =>
      list.flatMap((e, index) => (e.file === file ? [{ target, index, name: e.name }] : [])),
    ),
  );
}

// --- Importing ---

async function importImage(file: File, bytes: Uint8Array, target: TargetRef | null): Promise<void> {
  const stored = await window.pyrite.invoke('assets:import', { kind: 'image', name: file.name, bytes });
  if (!target) return;
  const snapshot = project().snapshot;
  if (!snapshot) return;
  addCostume(target, {
    name: uniqueName(
      stemOf(file.name),
      costumesOf(snapshot, target).map((c) => c.name),
    ),
    file: stored.file,
    rotationCenterX: (stored.width ?? 0) / 2,
    rotationCenterY: (stored.height ?? 0) / 2,
  });
}

// WAV for everything, except an MP3 that is smaller than its WAV would be.
export async function prepareSound(name: string, bytes: Uint8Array) {
  const samples = await decodeAudio(bytes);
  const wav = encodeWav(samples);
  const keepMp3 = /\.mp3$/i.test(name) && bytes.length <= wav.length;
  return {
    name: keepMp3 ? name : `${stemOf(name)}.wav`,
    bytes: keepMp3 ? bytes : wav,
    rate: samples.rate,
    sampleCount: samples.data.length,
  };
}

async function importSound(file: File, bytes: Uint8Array, target: TargetRef | null): Promise<void> {
  const sound = await prepareSound(file.name, bytes);
  const stored = await window.pyrite.invoke('assets:import', { kind: 'sound', name: sound.name, bytes: sound.bytes });
  if (!target) return;
  const snapshot = project().snapshot;
  if (!snapshot) return;
  addSound(target, {
    name: uniqueName(
      stemOf(file.name),
      soundsOf(snapshot, target).map((c) => c.name),
    ),
    file: stored.file,
    rate: sound.rate,
    sampleCount: sound.sampleCount,
  });
}

// Copies files into the project's assets folder. Images and sounds become costumes and
// sounds of `target` when one is given. Returns how many files were imported.
export async function importFiles(files: File[], target: TargetRef | null): Promise<number> {
  let imported = 0;
  const failed: string[] = [];
  for (const file of files) {
    const kind = classifyFile(file.name);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (kind === 'image') await importImage(file, bytes, target);
      else if (kind === 'sound') await importSound(file, bytes, target);
      else if (kind === 'data') await window.pyrite.invoke('assets:import', { kind: 'data', name: file.name, bytes });
      else {
        failed.push(`${file.name} (not an image, sound or data file)`);
        continue;
      }
      imported++;
    } catch (err) {
      failed.push(`${file.name} (${errorText(err)})`);
    }
  }
  await project().refresh();
  if (failed.length) useProjectStore.setState({ lastError: `Couldn't import ${failed.join(', ')}.` });
  return imported;
}

// Adds an existing project file as a costume or sound, for drags from the Assets list.
export async function attachFile(target: TargetRef, file: string): Promise<void> {
  const snapshot = project().snapshot;
  if (!snapshot) return;
  const name = stemOf(file.slice(file.lastIndexOf('/') + 1));
  const kind = classifyFile(file);
  if (kind === 'image') {
    const { width, height } = await window.pyrite.invoke('assets:imageSize', file);
    addCostume(target, {
      name: uniqueName(
        name,
        costumesOf(snapshot, target).map((c) => c.name),
      ),
      file,
      rotationCenterX: width / 2,
      rotationCenterY: height / 2,
    });
  } else if (kind === 'sound') {
    addSound(target, {
      name: uniqueName(
        name,
        soundsOf(snapshot, target).map((c) => c.name),
      ),
      file,
    });
  }
}

// Copies a data file into the project and declares a list that loads it, at the top of one
// of the target's scripts. The script is left open and unsaved, so the new line is seen.
export async function importList(target: TargetRef, file: File): Promise<void> {
  const script = project().snapshot?.files.find(
    (f) =>
      f.owner?.kind === target.kind && (target.kind === 'stage' || (f.owner as { name: string }).name === target.name),
  );
  if (!script) throw new Error('Add a script here first; the list is declared in it.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const stored = await window.pyrite.invoke('assets:import', { kind: 'data', name: file.name, bytes });
  await project().refresh();
  const base = stemOf(file.name)
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^(?=\d|$)/, 'LIST_');
  const taken = useCodeStore.getState().declarations.map((d) => d.name);
  const source = currentTexts()[script.path] ?? '';
  await project().openFile(script.path);
  project().edit(script.path, insertDeclaration(source, `${uniqueName(base, taken)} = load_list("${stored.file}")`));
}

// Puts a top-level line after the header comments and imports, before any other code.
export function insertDeclaration(source: string, line: string): string {
  const lines = source.split('\n');
  let at = 0;
  lines.some((l, i) => {
    if (/^(#|import\s|from\s)/.test(l)) at = i + 1;
    return !/^(#|import\s|from\s|\s*$)/.test(l);
  });
  const rest = lines.slice(at);
  while (rest[0]?.trim() === '') rest.shift();
  // Keep declarations together; functions and hats get a blank line first.
  const gap = /^(def|@)/.test(rest[0] ?? '') ? [''] : [];
  return [...lines.slice(0, at), ...(at ? [''] : []), line, ...gap, ...rest].join('\n');
}

// --- Levels ---

// The number at the start of the file name puts the level after the others.
export function levelFile(name: string, existing: string[]): string {
  const numbers = existing.map((p) => Number(/^levels\/(\d+)/.exec(p)?.[1] ?? 0));
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `levels/${Math.max(existing.length, ...numbers) + 1}${slug && `-${slug}`}.map`;
}

export async function addLevel(name: string): Promise<void> {
  const snapshot = project().snapshot;
  if (!snapshot) return;
  const path = levelFile(name, levelPaths(snapshot));
  const texture = texturesOf(snapshot)[0]?.name ?? '';
  await window.pyrite.invoke('project:writeText', path, formatLevel(newLevel(name, texture)));
  await project().refresh();
  await project().openFile(path);
}

// --- Sprites ---

export async function addSprite(name: string): Promise<void> {
  const snapshot = project().snapshot;
  if (!snapshot) return;
  const created = await window.pyrite.invoke(
    'sprite:create',
    name,
    snapshot.sprites.map((s) => s.name),
  );
  project().updateModel((s) => ({
    ...s,
    // Added in front of the others, as Scratch does.
    manifest: { ...s.manifest, spriteOrder: [...s.manifest.spriteOrder, name] },
    sprites: [...s.sprites, { name, data: defaultSprite([created.costume]) }],
  }));
  await project().flushModel();
  await project().refresh();
  useSelection.getState().select({ kind: 'sprite', name });
  await project().openFile(created.script);
}

// Files stored in a sprite's own folder move with it when it is renamed.
export function withRenamedSprite(s: ProjectSnapshot, from: string, to: string): ProjectSnapshot {
  const moved = <T extends { file: string }>(list: T[]): T[] =>
    list.map((e) =>
      e.file.startsWith(`sprites/${from}/`) ? { ...e, file: e.file.replace(`sprites/${from}/`, `sprites/${to}/`) } : e,
    );
  return {
    ...s,
    manifest: { ...s.manifest, spriteOrder: s.manifest.spriteOrder.map((n) => (n === from ? to : n)) },
    stage: {
      ...s.stage,
      backdrops: moved(s.stage.backdrops),
      sounds: moved(s.stage.sounds),
      monitors: s.stage.monitors.map((m) => (m.sprite === from ? { ...m, sprite: to } : m)),
    },
    sprites: s.sprites.map((sp) => ({
      name: sp.name === from ? to : sp.name,
      data: { ...sp.data, costumes: moved(sp.data.costumes), sounds: moved(sp.data.sounds) },
    })),
  };
}

// Closes a deleted file for good, so unsaved edits can't write it back.
function forget(path: string): void {
  project().closeTab(path);
  useProjectStore.setState((s) => ({
    buffers: Object.fromEntries(Object.entries(s.buffers).filter(([p]) => p !== path)),
  }));
  window.pyrite.invoke('recovery:clear', path).catch(() => undefined);
}

export async function renameSprite(from: string, to: string): Promise<void> {
  if (from === to) return;
  await project().flushModel();
  const rewritten = await window.pyrite.invoke('sprite:rename', from, to);
  // Open copies of the rewritten scripts get the new header too, keeping any unsaved edits.
  useProjectStore.setState((s) => {
    const buffers = { ...s.buffers };
    for (const [path, text] of Object.entries(rewritten)) {
      const b = buffers[path];
      if (b) buffers[path] = { saved: text, current: setOwner(b.current, { kind: 'sprite', name: to }) };
    }
    const moved = (path: string) =>
      path.startsWith(`sprites/${from}/`) ? path.replace(`sprites/${from}/`, `sprites/${to}/`) : path;
    return { buffers, tabs: s.tabs.map(moved), activeTab: s.activeTab && moved(s.activeTab) };
  });
  project().updateModel((s) => withRenamedSprite(s, from, to));
  await useCodeStore.getState().reloadFromDisk(Object.keys(rewritten));
  await project().flushModel();
  await project().refresh();
  if (sameTarget(useSelection.getState().target, { kind: 'sprite', name: from }))
    useSelection.getState().select({ kind: 'sprite', name: to });
}

// Moves the sprite's folder and its scripts to the Recycle Bin.
export async function deleteSprite(name: string): Promise<void> {
  const scripts = await window.pyrite.invoke('sprite:scripts', name);
  project().updateModel((s) => ({
    ...s,
    manifest: { ...s.manifest, spriteOrder: s.manifest.spriteOrder.filter((n) => n !== name) },
    stage: { ...s.stage, monitors: s.stage.monitors.filter((m) => m.sprite !== name) },
    sprites: s.sprites.filter((sp) => sp.name !== name),
  }));
  // The folder goes before the model is saved, or saving would write the sprite back.
  await window.pyrite.invoke('project:trash', [`sprites/${name}`, ...scripts]);
  await project().flushModel();
  scripts.forEach(forget);
  await project().refresh();
  if (sameTarget(useSelection.getState().target, { kind: 'sprite', name })) useSelection.getState().select(null);
}

// The front-to-back order after dropping `dragged` next to `target`.
export function movedNextTo(order: string[], dragged: string, target: string, where: 'before' | 'after'): string[] {
  if (dragged === target) return order;
  const rest = order.filter((n) => n !== dragged);
  rest.splice(rest.indexOf(target) + (where === 'after' ? 1 : 0), 0, dragged);
  return rest;
}

// `order` is back to front, like spriteOrder.
export function reorderSprites(order: string[]): void {
  project().updateModel((s) => {
    const byName = new Map(s.sprites.map((sp) => [sp.name, sp]));
    const sprites = order.flatMap((n) => byName.get(n) ?? []);
    return { ...s, manifest: { ...s.manifest, spriteOrder: order }, sprites };
  });
}

// Moves a project file to the Recycle Bin and drops the costumes and sounds that used it.
export async function deleteFile(file: string): Promise<void> {
  project().updateModel((s) => {
    const keep = <T extends { file: string }>(list: T[]) => list.filter((e) => e.file !== file);
    return {
      ...s,
      stage: { ...s.stage, backdrops: keep(s.stage.backdrops), sounds: keep(s.stage.sounds) },
      sprites: s.sprites.map((sp) => {
        const data = { ...sp.data, costumes: keep(sp.data.costumes), sounds: keep(sp.data.sounds) };
        if (sp.data.animations) data.animations = withCostumes(sp.data.animations, data.costumes);
        return { ...sp, data };
      }),
    };
  });
  await window.pyrite.invoke('project:trash', [file]);
  forget(file);
  await project().flushModel();
  await project().refresh();
}
