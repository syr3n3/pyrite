import { app } from 'electron';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  BACKPACK_KINDS,
  MAX_ITEM_BYTES,
  isItemId,
  isItemPath,
  type BackpackItem,
  type NewBackpackItem,
} from '@shared/backpack';
import { readJson, writeJsonAtomic } from './json-file';

// Each item is a folder in userData/backpack, holding item.json and the item's files. Folders
// that can't be read are skipped, so one broken item never hides the others.
export class Backpack {
  constructor(private readonly root = join(app.getPath('userData'), 'backpack')) {}

  list(): BackpackItem[] {
    let ids: string[];
    try {
      ids = readdirSync(this.root).filter(isItemId);
    } catch {
      return [];
    }
    const items: BackpackItem[] = [];
    for (const id of ids) {
      const item = readJson<BackpackItem | null>(join(this.root, id, 'item.json'), null);
      if (item && item.id === id && BACKPACK_KINDS.includes(item.kind)) items.push(item);
    }
    return items.sort((a, b) => b.added - a.added);
  }

  add(request: NewBackpackItem): BackpackItem[] {
    if (!BACKPACK_KINDS.includes(request.kind))
      throw new Error(`Pyrite can't keep a ${String(request.kind)} in the backpack.`);
    const names = Object.keys(request.files);
    const bad = names.find((n) => !isItemPath(n) || n === 'item.json');
    if (bad) throw new Error(`"${bad}" isn't a name the backpack can keep.`);
    const size = Object.values(request.files).reduce((sum, bytes) => sum + bytes.byteLength, 0);
    if (size > MAX_ITEM_BYTES) throw new Error('That is too big for the backpack. Items can be up to 20 MB.');
    const id = `${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;
    const folder = join(this.root, id);
    for (const [name, bytes] of Object.entries(request.files)) {
      const path = join(folder, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
    }
    const item: BackpackItem = {
      id,
      kind: request.kind,
      name: request.name.trim() || request.kind,
      added: Date.now(),
      files: names,
      size,
      ...(request.preview?.startsWith('data:image/') && request.preview.length < 200_000
        ? { preview: request.preview }
        : {}),
    };
    writeJsonAtomic(join(folder, 'item.json'), item);
    return this.list();
  }

  files(id: string): Record<string, Uint8Array> {
    const item = this.find(id);
    const folder = join(this.root, id);
    return Object.fromEntries(
      item.files.filter(isItemPath).map((name) => [name, new Uint8Array(readFileSync(join(folder, name)))]),
    );
  }

  rename(id: string, name: string): BackpackItem[] {
    const item = this.find(id);
    writeJsonAtomic(join(this.root, id, 'item.json'), { ...item, name: name.trim() || item.name });
    return this.list();
  }

  remove(id: string): BackpackItem[] {
    this.find(id);
    rmSync(join(this.root, id), { recursive: true, force: true });
    return this.list();
  }

  private find(id: string): BackpackItem {
    if (!isItemId(id) || !statSync(join(this.root, id), { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error('That item is no longer in the backpack.');
    }
    const item = readJson<BackpackItem | null>(join(this.root, id, 'item.json'), null);
    if (!item) throw new Error('That item in the backpack can no longer be read.');
    return item;
  }
}
