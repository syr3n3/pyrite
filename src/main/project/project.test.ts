import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compileProject, formatSource } from '@pyrite/compiler';
import {
  migrateProject,
  ProjectFormatError,
  type Migration,
  type NewProjectOptions,
  type RawProject,
} from '@shared/project';
import { createProject, listFiles, loadProject, saveModel } from './project-io';
import { projectPath } from './paths';
import { RecentProjects } from './recent';
import { RecoveryJournal } from './recovery';
import { ProjectWatcher } from './watcher';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pyrite-test-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = (over: Partial<NewProjectOptions> = {}): NewProjectOptions => ({
  templateId: 'blank-2d',
  name: 'My Game',
  title: 'My Game!',
  location: dir,
  stageWidth: 480,
  stageHeight: 360,
  fps: 30,
  ...over,
});

describe('creating and loading projects', () => {
  it('creates the Blank 2D template and loads it back', () => {
    const manifestPath = createProject(options());
    expect(manifestPath).toBe(join(dir, 'My Game', 'My Game.pyrite'));
    const { snapshot, migratedFrom } = loadProject(manifestPath);
    expect(migratedFrom).toBeUndefined();
    expect(snapshot.manifest).toMatchObject({ name: 'My Game', title: 'My Game!', kind: '2d', spriteOrder: ['Pyro'] });
    expect(snapshot.sprites.map((s) => s.name)).toEqual(['Pyro']);
    expect(snapshot.files.map((f) => f.path)).toEqual(
      expect.arrayContaining([
        '.gitignore',
        'My Game.pyrite',
        'scripts/pyro.py',
        'sprites/Pyro/costumes/pyro.svg',
        'stage/stage.json',
      ]),
    );
    expect(snapshot.files.find((f) => f.path === 'scripts/pyro.py')?.kind).toBe('script');
  });

  it('creates a starter script that compiles cleanly and is already formatted', () => {
    const root = join(dir, 'My Game');
    createProject(options());
    const source = readFileSync(join(root, 'scripts/pyro.py'), 'utf8');
    expect(formatSource(source)).toBe(source);
    const costume = {
      name: 'pyro',
      assetId: 'a',
      md5ext: 'a.svg',
      dataFormat: 'svg',
      rotationCenterX: 48,
      rotationCenterY: 56,
    };
    const result = compileProject({
      stage: { name: 'Stage', costumes: [{ ...costume, name: 'backdrop1' }], sounds: [] },
      sprites: [{ name: 'Pyro', costumes: [costume], sounds: [] }],
      scripts: [{ path: 'scripts/pyro.py', source }],
    });
    expect(result.diagnostics).toEqual([]);
  });

  it('refuses to create a project in a folder that already has files', () => {
    mkdirSync(join(dir, 'Taken'));
    writeFileSync(join(dir, 'Taken', 'notes.txt'), 'mine');
    expect(() => createProject(options({ name: 'Taken' }))).toThrow(/already exists/);
    expect(readFileSync(join(dir, 'Taken', 'notes.txt'), 'utf8')).toBe('mine');
  });

  it('rejects names Windows cannot use', () => {
    expect(() => createProject(options({ name: 'con' }))).toThrow(/reserved/);
    expect(() => createProject(options({ name: 'a/b' }))).toThrow(/can't contain/);
  });

  it('picks up sprite folders added outside Pyrite', () => {
    const manifestPath = createProject(options());
    const root = join(dir, 'My Game');
    mkdirSync(join(root, 'sprites', 'Enemy'));
    writeFileSync(join(root, 'sprites', 'Enemy', 'sprite.json'), '{"costumes": []}');
    const { snapshot } = loadProject(manifestPath);
    expect(snapshot.manifest.spriteOrder).toEqual(['Pyro', 'Enemy']);
    expect(snapshot.sprites[1]?.data).toMatchObject({ x: 0, size: 100, rotationStyle: 'all around' });
  });

  it('explains a broken file by name', () => {
    const manifestPath = createProject(options());
    writeFileSync(join(dir, 'My Game', 'stage', 'stage.json'), '{ nope');
    expect(() => loadProject(manifestPath)).toThrow(/stage\/stage\.json: the file isn't valid JSON/);
  });

  it('refuses projects from a newer Pyrite', () => {
    const manifestPath = createProject(options());
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, format: 99 }));
    expect(() => loadProject(manifestPath)).toThrow(/newer version of Pyrite/);
  });

  it('only rewrites model files whose content changed', () => {
    const manifestPath = createProject(options());
    const { snapshot } = loadProject(manifestPath);
    expect(saveModel(snapshot)).toEqual([]);
    const moved = { ...snapshot, sprites: [{ name: 'Pyro', data: { ...snapshot.sprites[0]!.data, x: 50 } }] };
    expect(saveModel(moved)).toEqual(['sprites/Pyro/sprite.json']);
  });

  it('never resolves a path outside the project', () => {
    expect(() => projectPath(dir, '../escape.txt')).toThrow(/outside/);
    const elsewhere = process.platform === 'win32' ? 'C:/Windows/win.ini' : '/etc/hosts';
    expect(() => projectPath(dir, elsewhere)).toThrow(/outside/);
    expect(projectPath(dir, 'scripts/a.py')).toBe(join(dir, 'scripts', 'a.py'));
  });

  it('leaves build output and temp files out of the file list', () => {
    createProject(options());
    const root = join(dir, 'My Game');
    mkdirSync(join(root, 'build'));
    writeFileSync(join(root, 'build', 'game.sb3'), 'x');
    writeFileSync(join(root, 'scripts', 'a.py.123.tmp'), 'x');
    expect(listFiles(root).some((f) => f.path.startsWith('build/') || f.path.endsWith('.tmp'))).toBe(false);
  });
});

describe('migrations', () => {
  const raw = (format: number): RawProject => ({
    manifest: { format, name: 'Old' },
    stage: {},
    sprites: { A: { costumes: [] } },
  });

  it('runs each migration in order from the saved format', () => {
    const steps: Migration[] = [
      (p) => ({ ...p, manifest: { ...p.manifest, step1: true } }),
      (p) => ({ ...p, sprites: { A: { ...p.sprites['A'], step2: p.manifest['step1'] } } }),
    ];
    const out = migrateProject(raw(1), 'Old.pyrite', steps);
    expect(out.manifest).toMatchObject({ format: 3, step1: true });
    expect(out.sprites['A']).toMatchObject({ step2: true });
    expect(migrateProject(raw(2), 'Old.pyrite', steps).manifest['step1']).toBeUndefined();
  });

  it('returns the same object when nothing needs migrating', () => {
    const project = raw(1);
    expect(migrateProject(project, 'Old.pyrite')).toBe(project);
  });

  it('rejects a missing or invalid format', () => {
    expect(() => migrateProject({ ...raw(1), manifest: { name: 'x' } }, 'x.pyrite')).toThrow(ProjectFormatError);
  });
});

describe('recent projects', () => {
  it('keeps the newest first, without duplicates, and flags missing ones', () => {
    const file = join(dir, 'recent.json');
    const recent = new RecentProjects(file);
    recent.touch(join(dir, 'a.pyrite'), 'A', '2d');
    recent.touch(join(dir, 'b.pyrite'), 'B', '3d');
    recent.touch(join(dir, 'a.pyrite'), 'A', '2d');
    const reloaded = new RecentProjects(file).list();
    expect(reloaded.map((r) => r.name)).toEqual(['A', 'B']);
    expect(reloaded.every((r) => r.missing)).toBe(true);
    recent.setPicture(join(dir, 'a.pyrite'), 'data:image/jpeg;base64,AA');
    recent.setPicture(join(dir, 'b.pyrite'), 'https://example.com/a.jpg');
    recent.touch(join(dir, 'a.pyrite'), 'A', '2d');
    expect(new RecentProjects(file).list().map((r) => r.picture)).toEqual(['data:image/jpeg;base64,AA', undefined]);
    recent.remove(join(dir, 'a.pyrite'));
    expect(new RecentProjects(file).list().map((r) => r.name)).toEqual(['B']);
  });
});

describe('recovery journal', () => {
  it('offers unsaved buffers back and forgets them once saved', () => {
    createProject(options());
    const root = join(dir, 'My Game');
    const journal = new RecoveryJournal(join(dir, 'recovery'));
    journal.write(root, 'scripts/pyro.py', '# unsaved work');
    journal.write(root, 'scripts/new.py', '# never saved');
    expect(journal.pending(root).map((r) => r.path)).toEqual(['scripts/new.py', 'scripts/pyro.py']);
    journal.clear(root, 'scripts/new.py');
    expect(journal.pending(root).map((r) => r.path)).toEqual(['scripts/pyro.py']);
  });

  it('drops entries older than the file on disk', () => {
    createProject(options());
    const root = join(dir, 'My Game');
    const journal = new RecoveryJournal(join(dir, 'recovery'));
    journal.write(root, 'scripts/pyro.py', '# stale');
    const future = new Date(Date.now() + 60_000);
    utimesSync(join(root, 'scripts/pyro.py'), future, future);
    expect(journal.pending(root)).toEqual([]);
    expect(journal.pending(root)).toEqual([]);
  });
});

describe('watcher', () => {
  it('reports outside edits but not Pyrite’s own writes', async () => {
    createProject(options());
    const root = join(dir, 'My Game');
    const seen: string[][] = [];
    const watcher = new ProjectWatcher(root, (paths) => seen.push(paths), 50);
    watcher.start();
    try {
      watcher.expectWrite('scripts/pyro.py', '# ours');
      writeFileSync(join(root, 'scripts/pyro.py'), '# ours');
      await new Promise((r) => setTimeout(r, 300));
      expect(seen).toEqual([]);
      writeFileSync(join(root, 'scripts/other.py'), '# theirs');
      await waitFor(() => seen.length > 0);
      expect(seen.flat()).toContain('scripts/other.py');
      expect(seen.flat()).not.toContain('scripts/pyro.py');
    } finally {
      watcher.stop();
    }
    expect(existsSync(root)).toBe(true);
  });
});

async function waitFor(check: () => boolean, timeout = 3000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeout) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 25));
  }
}
