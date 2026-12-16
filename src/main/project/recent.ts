import { existsSync } from 'node:fs';
import type { ProjectKind } from '@shared/templates';
import type { RecentProject } from '@shared/ipc';
import { readJson, writeJsonAtomic } from '../json-file';

const LIMIT = 20;
const PICTURE_LIMIT = 50_000;

export class RecentProjects {
  private entries: RecentProject[];

  constructor(private readonly file: string) {
    this.entries = readJson<{ projects: RecentProject[] }>(file, { projects: [] }).projects;
  }

  // Projects whose folder has gone (deleted, or on a drive that's unplugged) stay in the
  // list marked missing, so plugging the drive back in brings them back.
  list(): RecentProject[] {
    return this.entries.map((e) => ({ ...e, missing: !existsSync(e.path) }));
  }

  touch(path: string, name: string, kind: ProjectKind): void {
    const picture = this.entries.find((e) => samePath(e.path, path))?.picture;
    const others = this.entries.filter((e) => !samePath(e.path, path));
    this.entries = [{ path, name, kind, lastOpened: Date.now(), ...(picture && { picture }) }, ...others].slice(
      0,
      LIMIT,
    );
    this.save();
  }

  setPicture(path: string, picture: string): void {
    const entry = this.entries.find((e) => samePath(e.path, path));
    if (!entry || !picture.startsWith('data:image/jpeg;base64,') || picture.length > PICTURE_LIMIT) return;
    entry.picture = picture;
    this.save();
  }

  remove(path: string): void {
    this.entries = this.entries.filter((e) => !samePath(e.path, path));
    this.save();
  }

  private save(): void {
    writeJsonAtomic(this.file, { projects: this.entries.map(({ missing: _missing, ...e }) => e) });
  }
}

// Windows paths are case-insensitive.
function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}
