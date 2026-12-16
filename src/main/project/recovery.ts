import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { RecoveredFile } from '@shared/ipc';
import { writeFileAtomic } from './project-io';
import { projectPath } from './paths';

interface JournalEntry {
  path: string;
  content: string;
  savedAt: number;
}

// Unsaved editor buffers are copied here every few seconds, one file per buffer, so a crash
// or power cut loses at most a few seconds of typing. Saving a file deletes its entry.
export class RecoveryJournal {
  constructor(private readonly dir: string) {}

  private folder(root: string): string {
    const id = createHash('sha1').update(root.toLowerCase()).digest('hex').slice(0, 16);
    return join(this.dir, id);
  }

  private entryFile(root: string, rel: string): string {
    const id = createHash('sha1').update(rel).digest('hex').slice(0, 16);
    return join(this.folder(root), `${id}.json`);
  }

  write(root: string, rel: string, content: string): void {
    const entry: JournalEntry = { path: rel, content, savedAt: Date.now() };
    writeFileAtomic(this.entryFile(root, rel), JSON.stringify(entry));
  }

  clear(root: string, rel: string): void {
    rmSync(this.entryFile(root, rel), { force: true });
  }

  clearAll(root: string): void {
    rmSync(this.folder(root), { recursive: true, force: true });
  }

  // Entries newer than the file on disk and different from it. Anything older or identical is
  // stale (the file was saved after the entry was written) and is removed.
  pending(root: string): RecoveredFile[] {
    const folder = this.folder(root);
    if (!existsSync(folder)) return [];
    const out: RecoveredFile[] = [];
    for (const name of readdirSync(folder)) {
      const file = join(folder, name);
      let entry: JournalEntry;
      try {
        entry = JSON.parse(readFileSync(file, 'utf8')) as JournalEntry;
      } catch {
        rmSync(file, { force: true });
        continue;
      }
      let onDisk: string | null = null;
      let modified = 0;
      try {
        const full = projectPath(root, entry.path);
        onDisk = readFileSync(full, 'utf8');
        // savedAt is in whole milliseconds, so a file written in the same one isn't newer.
        modified = Math.floor(statSync(full).mtimeMs);
      } catch {
        // The file was deleted or never saved; the journal is the only copy.
      }
      if (onDisk === entry.content || modified > entry.savedAt) {
        rmSync(file, { force: true });
        continue;
      }
      out.push({ path: entry.path, content: entry.content, savedAt: entry.savedAt });
    }
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }
}
