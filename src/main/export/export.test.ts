import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ExportFormat, ExportResult } from '@shared/ipc';
import type { ProjectManifest } from '@shared/project';
import { createProject } from '../project/project-io';
import { RecoveryJournal } from '../project/recovery';
import { ProjectSession } from '../project/session';
import { exportProject } from './export-project';
import { runGenerators } from './generators';
import { fileNameFor } from './package';
import { windowsPlayer } from './player-cache';

// The .exe test needs the real 92 MB player, so it only runs when pointed at a folder to
// keep it in.
const PLAYER_CACHE = process.env['PYRITE_PLAYER_CACHE'];

let dir: string;
let session: ProjectSession;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pyrite-export-'));
  const manifest = createProject({
    templateId: 'blank-2d',
    name: 'Star Run',
    title: 'Star Run: Again?',
    location: dir,
    stageWidth: 480,
    stageHeight: 360,
    fps: 30,
  });
  session = ProjectSession.open(manifest, new RecoveryJournal(join(dir, 'recovery')), () => undefined).session;
});
afterEach(() => {
  session.close();
  rmSync(dir, { recursive: true, force: true });
});

async function run(format: ExportFormat, target: string, change: (m: ProjectManifest) => ProjectManifest = (m) => m) {
  const { manifest, stage, sprites } = session.refresh();
  const result = await exportProject({
    session,
    request: { model: { manifest: change(manifest), stage, sprites }, texts: {} },
    format,
    target: join(dir, target),
    playerCache: PLAYER_CACHE ?? join(dir, 'player'),
    onProgress: () => undefined,
    signal: new AbortController().signal,
  });
  if (result.status !== 'done') throw new Error(JSON.stringify(result));
  return result as Extract<ExportResult, { status: 'done' }>;
}

const projectOf = async (path: string) => {
  const zip = await JSZip.loadAsync(readFileSync(path));
  return JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string'));
};

describe('exporting', () => {
  it('writes the same .sb3 every time and leaves the project alone', async () => {
    const hash = () =>
      session
        .refresh()
        .files.map((f) => f.path + createHash('md5').update(session.readBytes(f.path)).digest('hex'))
        .join();
    const before = hash();
    await run('sb3', 'a.sb3');
    // Zip dates have two-second steps.
    await new Promise((r) => setTimeout(r, 2100));
    await run('sb3', 'b.sb3');
    expect(readFileSync(join(dir, 'a.sb3')).equals(readFileSync(join(dir, 'b.sb3')))).toBe(true);
    expect(hash()).toBe(before);
  });

  it('reports compatibility, and stores TurboWarp settings in the file', async () => {
    const plain = await run('sb3', 'plain.sb3');
    expect(plain.report).toMatchObject({ turboWarpOnly: [], problems: [], assetCount: 2 });
    expect((await projectOf(plain.path)).targets[0].comments).toEqual({});

    const fast = await run('sb3', 'fast.sb3', (m) => ({
      ...m,
      settings: { fps: 60, highQualityPen: true, removeLimits: true, pixelScale: 2 },
    }));
    expect(fast.report.turboWarpOnly.length).toBe(3);
    const [comment] = Object.values((await projectOf(fast.path)).targets[0].comments) as { text: string }[];
    expect(comment?.text).toContain('"framerate":60');
    expect(comment?.text).toContain('"maxClones":Infinity');
    expect(comment?.text.endsWith('_twconfig_')).toBe(true);
  });

  it('packages a single web page', async () => {
    const { path } = await run('html', 'game.html');
    const html = readFileSync(path, 'utf8');
    expect(html).toContain('<title>Star Run: Again?</title>');
    // Cloud variables must not reach a server unless the project asks for it.
    expect(html).not.toContain('wss://clouddata');
  }, 60_000);

  it.runIf(PLAYER_CACHE)(
    'packages a Windows game with its own name and icon',
    async () => {
      const { path } = await run('exe', 'out', (m) => ({ ...m, build: { ...m.build, exeOutput: 'folder' } }));
      const exe = join(path, 'Star Run Again.exe');
      expect(existsSync(exe)).toBe(true);
      const info = spawnSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductName`]);
      expect(info.stdout.toString().trim()).toBe('Star Run: Again?');
    },
    300_000,
  );

  it('makes safe file names from titles', () => {
    expect(fileNameFor('What? A "game": 2/3...')).toBe('What A game 23');
    expect(fileNameFor('???')).toBe('Game');
  });
});

describe('windowsPlayer', () => {
  it('refuses a damaged download and keeps nothing', async () => {
    const fake = (() => Promise.resolve(new Response('not the player'))) as typeof fetch;
    const cache = join(dir, 'cache');
    await expect(windowsPlayer(cache, () => undefined, new AbortController().signal, fake)).rejects.toThrow('damaged');
    expect(existsSync(cache)).toBe(false);
  });
});

const hasPython = spawnSync('python', ['--version']).status === 0;

describe.runIf(hasPython)('generators', () => {
  const write = (name: string, code: string) => {
    mkdirSync(join(session.root, 'generators'), { recursive: true });
    writeFileSync(join(session.root, 'generators', name), code);
  };

  it('runs them in order and lists what changed', async () => {
    write('a_level.py', 'import os\nos.makedirs("assets", exist_ok=True)\nopen("assets/l.json", "w").write("[1]")\n');
    write('b_after.py', 'print(open("assets/l.json").read(), "héllo")\n');
    write('_shared.py', 'print("never")\n');
    const lines: string[] = [];
    const result = await runGenerators(session.root, 'python', (l) => lines.push(l));
    expect(result).toEqual({ changed: ['assets/l.json'], failure: null });
    expect(lines).toEqual(['Running generators/a_level.py', 'Running generators/b_after.py', '[1] héllo']);
    expect(readdirSync(join(session.root, 'generators')).length).toBe(3);
  });

  it('stops at the first failure and at the time limit', async () => {
    write('a.py', 'raise SystemExit(3)\n');
    write('b.py', 'print("never")\n');
    expect((await runGenerators(session.root, 'python', () => undefined)).failure).toContain('exit code 3');
    write('a.py', 'import time\ntime.sleep(60)\n');
    expect((await runGenerators(session.root, 'python', () => undefined, 500)).failure).toContain('was stopped');
    expect((await runGenerators(session.root, 'no-such-python', () => undefined)).failure).toContain("wasn't found");
  });
});
