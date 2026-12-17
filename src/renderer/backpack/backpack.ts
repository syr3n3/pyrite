import { create } from 'zustand';
import type { BackpackItem, NewBackpackItem } from '@shared/backpack';
import type { ReadyMade } from '@shared/ready-made';
import type { CostumeEntry, ProjectSnapshot, SoundEntry, SpriteData, TargetRef } from '@shared/project';
import { insertAtCursor } from '../code/active-editor';
import { errorText } from '../state/errors';
import { addCostume, addSound, costumesOf, soundsOf, uniqueName, useSelection } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';

// Putting things in the backpack and taking them out into the open project.

interface BackpackState {
  items: BackpackItem[];
  loaded: boolean;
  // What the last action did, or why it couldn't.
  message: string | null;
  load: () => Promise<void>;
  setMessage: (message: string | null) => void;
}

export const useBackpack = create<BackpackState>((set) => ({
  items: [],
  loaded: false,
  message: null,
  load: async () => set({ items: await window.pyrite.invoke('backpack:list'), loaded: true }),
  setMessage: (message) => set({ message }),
}));

const project = () => useProjectStore.getState();
const say = (message: string) => useBackpack.getState().setMessage(message);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const stem = (path: string) => baseName(path).replace(/\.[^.]*$/, '');
const extension = (path: string) => /\.[^./]*$/.exec(path)?.[0].toLowerCase() ?? '';

const HEADER = /^# pyrite: (?:sprite=.*|stage)[ \t]*$/m;

// A script's owner line, pointed at a new owner. Modules have none and stay modules.
export function withOwner(source: string, target: TargetRef): string {
  if (!HEADER.test(source)) return source;
  const line = target.kind === 'stage' ? '# pyrite: stage' : `# pyrite: sprite=${target.name}`;
  return source.replace(HEADER, line);
}

export function freeScriptPath(snapshot: ProjectSnapshot, name: string): string {
  const base = name.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'script';
  const taken = new Set(snapshot.files.map((f) => f.path.toLowerCase()));
  for (let n = 1; ; n++) {
    const path = `scripts/${n === 1 ? base : `${base}_${n}`}.py`;
    if (!taken.has(path)) return path;
  }
}

// A small picture of an image, for the backpack's list.
async function previewOf(bytes: Uint8Array, file: string): Promise<string | undefined> {
  try {
    const type = extension(file) === '.svg' ? 'image/svg+xml' : 'image/png';
    const bitmap = await createImageBitmap(new Blob([bytes.slice()], { type }));
    const scale = Math.min(1, 64 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    // Pixel art stays crisp when it is made smaller.
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return undefined;
  }
}

async function put(item: NewBackpackItem): Promise<void> {
  try {
    const items = await window.pyrite.invoke('backpack:add', item);
    useBackpack.setState({ items, loaded: true });
    say(`Put ${item.name} in the backpack.`);
  } catch (err) {
    say(`Couldn't put ${item.name} in the backpack: ${errorText(err)}`);
  }
}

const readBytes = (path: string) => window.pyrite.invoke('project:readBytes', path);

export async function packCode(code: string, name: string): Promise<void> {
  await put({ kind: 'code', name, files: { 'code.py': encoder.encode(code) } });
}

export async function packScript(path: string): Promise<void> {
  const text = project().buffers[path]?.current ?? (await window.pyrite.invoke('project:readText', path));
  await put({ kind: 'script', name: stem(path), files: { 'script.py': encoder.encode(text) } });
}

export async function packCostume(target: TargetRef, index: number): Promise<void> {
  const snapshot = project().snapshot;
  const costume = snapshot && costumesOf(snapshot, target)[index];
  if (!costume) return;
  const bytes = await readBytes(costume.file);
  const file = `image${extension(costume.file)}`;
  const entry: CostumeEntry = { ...costume, file };
  await put({
    kind: 'costume',
    name: costume.name,
    files: { [file]: bytes, 'costume.json': encoder.encode(JSON.stringify(entry)) },
    preview: await previewOf(bytes, costume.file),
  });
}

export async function packSound(target: TargetRef, index: number): Promise<void> {
  const snapshot = project().snapshot;
  const sound = snapshot && soundsOf(snapshot, target)[index];
  if (!sound) return;
  const file = `sound${extension(sound.file)}`;
  const entry: SoundEntry = { ...sound, file };
  await put({
    kind: 'sound',
    name: sound.name,
    files: { [file]: await readBytes(sound.file), 'sound.json': encoder.encode(JSON.stringify(entry)) },
  });
}

// A sprite with its costumes, sounds, animations and the scripts that belong to it.
export async function packSprite(name: string): Promise<void> {
  const snapshot = project().snapshot;
  const sprite = snapshot?.sprites.find((s) => s.name === name);
  if (!sprite) return;
  const files: Record<string, Uint8Array> = {};
  const stored = new Map<string, string>();
  const keep = async (path: string) => {
    const known = stored.get(path);
    if (known) return known;
    const file = `files/${stored.size + 1}${extension(path)}`;
    files[file] = await readBytes(path);
    stored.set(path, file);
    return file;
  };
  const costumes: CostumeEntry[] = [];
  for (const c of sprite.data.costumes) costumes.push({ ...c, file: await keep(c.file) });
  const sounds: SoundEntry[] = [];
  for (const s of sprite.data.sounds) sounds.push({ ...s, file: await keep(s.file) });
  for (const path of await window.pyrite.invoke('sprite:scripts', name)) {
    const text = project().buffers[path]?.current ?? (await window.pyrite.invoke('project:readText', path));
    files[`scripts/${baseName(path)}`] = encoder.encode(text);
  }
  const data: SpriteData = { ...sprite.data, costumes, sounds };
  files['sprite.json'] = encoder.encode(JSON.stringify(data));
  const shown = sprite.data.costumes[sprite.data.currentCostume];
  await put({
    kind: 'sprite',
    name,
    files,
    preview: shown ? await previewOf(await readBytes(shown.file), shown.file) : undefined,
  });
}

const json = <T>(files: Record<string, Uint8Array>, name: string): T => JSON.parse(decoder.decode(files[name])) as T;

async function importAsset(name: string, bytes: Uint8Array): Promise<string> {
  const kind = /\.(wav|mp3|ogg)$/i.test(name) ? 'sound' : 'image';
  return (await window.pyrite.invoke('assets:import', { kind, name, bytes })).file;
}

async function addScript(name: string, source: string): Promise<string> {
  const snapshot = project().snapshot;
  if (!snapshot) throw new Error('no project is open.');
  const path = freeScriptPath(snapshot, name);
  await window.pyrite.invoke('project:writeText', path, source);
  await project().refresh();
  return path;
}

async function unpackSprite(item: BackpackItem, files: Record<string, Uint8Array>): Promise<string> {
  const snapshot = project().snapshot;
  if (!snapshot) throw new Error('no project is open.');
  const name = uniqueName(
    item.name,
    snapshot.sprites.map((s) => s.name),
  );
  const data = json<SpriteData>(files, 'sprite.json');
  const placed = new Map<string, string>();
  const place = async (file: string, label: string) => {
    let path = placed.get(file);
    if (!path) {
      const bytes = files[file];
      if (!bytes) throw new Error(`a file of ${item.name} is missing.`);
      path = await importAsset(`${label}${extension(file)}`, bytes);
      placed.set(file, path);
    }
    return path;
  };
  const costumes: CostumeEntry[] = [];
  for (const c of data.costumes) costumes.push({ ...c, file: await place(c.file, c.name) });
  const sounds: SoundEntry[] = [];
  for (const s of data.sounds) sounds.push({ ...s, file: await place(s.file, s.name) });
  project().updateModel((s) => ({
    ...s,
    manifest: { ...s.manifest, spriteOrder: [...s.manifest.spriteOrder, name] },
    sprites: [...s.sprites, { name, data: { ...data, costumes, sounds } }],
  }));
  await project().flushModel();
  const target: TargetRef = { kind: 'sprite', name };
  for (const [file, bytes] of Object.entries(files)) {
    if (file.startsWith('scripts/')) await addScript(stem(file), withOwner(decoder.decode(bytes), target));
  }
  await project().refresh();
  useSelection.getState().select(target);
  return `Added the sprite ${name}.`;
}

// Takes an item out of the backpack into the open project. Costumes and sounds go to `target`.
export async function unpack(item: BackpackItem, target: TargetRef | null): Promise<void> {
  try {
    const files = await window.pyrite.invoke('backpack:files', item.id);
    const snapshot = project().snapshot;
    if (!snapshot) return;
    const to = target ?? { kind: 'stage' };
    const where = to.kind === 'stage' ? 'the Stage' : to.name;
    switch (item.kind) {
      case 'code': {
        const code = decoder.decode(files['code.py']);
        if (insertAtCursor(code)) say(`Put ${item.name} into the script.`);
        else {
          await navigator.clipboard.writeText(code);
          say('Open a script to put code in. The code is copied, ready to paste.');
        }
        return;
      }
      case 'script': {
        const path = await addScript(item.name, withOwner(decoder.decode(files['script.py']), to));
        await project().openFile(path);
        say(`Added ${baseName(path)}.`);
        return;
      }
      case 'sprite':
        say(await unpackSprite(item, files));
        return;
      case 'costume': {
        const entry = json<CostumeEntry>(files, 'costume.json');
        const bytes = files[entry.file];
        if (!bytes) throw new Error('its picture is missing.');
        const file = await importAsset(`${item.name}${extension(entry.file)}`, bytes);
        const name = uniqueName(
          item.name,
          costumesOf(snapshot, to).map((c) => c.name),
        );
        addCostume(to, { ...entry, name, file });
        say(`Added the costume ${name} to ${where}.`);
        return;
      }
      case 'sound': {
        const entry = json<SoundEntry>(files, 'sound.json');
        const bytes = files[entry.file];
        if (!bytes) throw new Error('its sound file is missing.');
        const file = await importAsset(`${item.name}${extension(entry.file)}`, bytes);
        const name = uniqueName(
          item.name,
          soundsOf(snapshot, to).map((s) => s.name),
        );
        addSound(to, { ...entry, name, file });
        say(`Added the sound ${name} to ${where}.`);
        return;
      }
    }
  } catch (err) {
    say(`Couldn't add ${item.name}: ${errorText(err)}`);
  }
}

// Adds a ready-made script: to a sprite, or as a module of its own.
export async function addReadyMade(script: ReadyMade, sprite: string | null): Promise<void> {
  try {
    const source = script.kind === 'sprite' && sprite ? `# pyrite: sprite=${sprite}\n${script.source}` : script.source;
    const path = await addScript(script.id, source);
    await project().openFile(path);
    say(
      script.kind === 'module'
        ? `Added ${baseName(path)}. Other scripts use it with "import ${stem(path)}".`
        : `Added ${baseName(path)} to ${sprite ?? 'the project'}.`,
    );
  } catch (err) {
    say(`Couldn't add ${script.title}: ${errorText(err)}`);
  }
}

export async function removeItem(item: BackpackItem): Promise<void> {
  try {
    useBackpack.setState({ items: await window.pyrite.invoke('backpack:remove', item.id) });
    say(`Took ${item.name} out of the backpack.`);
  } catch (err) {
    say(errorText(err));
  }
}

// Drags between the project tree and the backpack. Backpack items carry their id; things in the
// project carry what to pack.
export const BACKPACK_DRAG = 'application/x-pyrite-backpack';
export const PACK_DRAG = 'application/x-pyrite-pack';

export type Packable =
  | { kind: 'sprite'; name: string }
  | { kind: 'script'; path: string }
  | { kind: 'costume' | 'sound'; target: TargetRef; index: number };

export function pack(thing: Packable): Promise<void> {
  switch (thing.kind) {
    case 'sprite':
      return packSprite(thing.name);
    case 'script':
      return packScript(thing.path);
    case 'costume':
      return packCostume(thing.target, thing.index);
    case 'sound':
      return packSound(thing.target, thing.index);
  }
}

export function unpackDropped(id: string, target: TargetRef | null): void {
  const item = useBackpack.getState().items.find((i) => i.id === id);
  if (item) void unpack(item, target);
}
