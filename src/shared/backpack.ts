// The backpack: things kept in Pyrite's settings folder to use again in any project.

export type BackpackKind = 'code' | 'script' | 'sprite' | 'costume' | 'sound';

export interface BackpackItem {
  id: string;
  kind: BackpackKind;
  name: string;
  added: number;
  // The item's files, relative to its folder.
  files: string[];
  // Bytes, all files together.
  size: number;
  // A small picture for costumes and sprites, as a data: URL.
  preview?: string;
}

export interface NewBackpackItem {
  kind: BackpackKind;
  name: string;
  files: Record<string, Uint8Array>;
  preview?: string;
}

export const BACKPACK_KINDS: BackpackKind[] = ['code', 'script', 'sprite', 'costume', 'sound'];

// Big enough for a sprite with plenty of sounds, small enough that the backpack stays quick.
export const MAX_ITEM_BYTES = 20 * 1024 * 1024;

// File names inside an item: plain names, one folder deep at most, nothing that climbs out.
export const isItemPath = (path: string): boolean =>
  /^[\w][\w .-]*(\/[\w][\w .-]*)?$/.test(path) && !path.split('/').some((part) => part.startsWith('..'));

export const isItemId = (id: string): boolean => /^[a-z0-9]{6,32}$/.test(id);
