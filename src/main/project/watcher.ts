import { createHash } from 'node:crypto';
import { readFileSync, watch, type FSWatcher } from 'node:fs';
import { join, sep } from 'node:path';

const IGNORED = /^(build|\.git|node_modules)(\/|$)|\.tmp$|(^|\/)__pycache__(\/|$)/;

const hash = (data: Buffer | string) => createHash('sha1').update(data).digest('hex');

// Reports files changed by something other than Pyrite. Pyrite's own writes are recorded
// first with expectWrite(), and a change event whose file content matches is dropped.
export class ProjectWatcher {
  private watcher: FSWatcher | null = null;
  private readonly expected = new Map<string, string>();
  private pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly root: string,
    private readonly onChange: (paths: string[]) => void,
    private readonly debounceMs = 150,
  ) {}

  start(): void {
    // Recursive watching is native on Windows and macOS, and supported on Linux since Node 20.
    this.watcher = watch(this.root, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      const rel = filename.toString().split(sep).join('/');
      if (IGNORED.test(rel)) return;
      this.pending.add(rel);
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), this.debounceMs);
    });
    this.watcher.on('error', () => this.stop());
  }

  expectWrite(rel: string, content: string | Buffer): void {
    this.expected.set(rel, hash(content));
  }

  private flush(): void {
    this.timer = null;
    const changed: string[] = [];
    for (const rel of this.pending) {
      const expected = this.expected.get(rel);
      if (expected !== undefined) {
        let current: string | null = null;
        try {
          current = hash(readFileSync(join(this.root, rel)));
        } catch {
          // Deleted since; that's a real change.
        }
        if (current === expected) continue;
        this.expected.delete(rel);
      }
      changed.push(rel);
    }
    this.pending = new Set();
    if (changed.length) this.onChange(changed.sort());
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.watcher?.close();
    this.watcher = null;
  }
}
