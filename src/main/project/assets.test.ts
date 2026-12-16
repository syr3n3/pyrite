import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSpriteFiles, importAsset, renameSpriteFiles, safeStem, scriptsOf, uniquePath } from './assets';
import { createProject, listFiles, loadProject } from './project-io';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pyrite-assets-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function starter(): string {
  const manifest = createProject({
    templateId: 'blank-2d',
    name: 'Game',
    title: 'Game',
    location: dir,
    stageWidth: 480,
    stageHeight: 360,
    fps: 30,
  });
  return loadProject(manifest).snapshot.root;
}

describe('asset names', () => {
  it('keeps names safe for every file system', () => {
    expect(safeStem('Hero Walk (1).png')).toBe('Hero-Walk-1');
    expect(safeStem('Café.svg')).toBe('Cafe');
    expect(safeStem('???.png')).toBe('file');
  });

  it('never overwrites an existing file', () => {
    const root = starter();
    expect(uniquePath(root, 'assets/images', 'hero.PNG')).toBe('assets/images/hero.png');
    mkdirSync(join(root, 'assets/images'), { recursive: true });
    writeFileSync(join(root, 'assets/images/hero.png'), '');
    expect(uniquePath(root, 'assets/images', 'hero.png')).toBe('assets/images/hero-2.png');
  });
});

describe('importAsset', () => {
  it('stores images with their size and refuses files that are not images', async () => {
    const root = starter();
    const png = await sharp({ create: { width: 30, height: 20, channels: 4, background: '#ff0000' } })
      .png()
      .toBuffer();
    const imported = await importAsset(root, { kind: 'image', name: 'Red Box.png', bytes: png });
    expect(imported).toEqual({ file: 'assets/images/Red-Box.png', width: 30, height: 20 });
    expect(readFileSync(join(root, imported.file))).toEqual(png);

    const bad = importAsset(root, { kind: 'image', name: 'fake.png', bytes: new TextEncoder().encode('nope') });
    await expect(bad).rejects.toThrow();
    expect(existsSync(join(root, 'assets/images/fake.png'))).toBe(false);
  });
});

describe('sprite files', () => {
  it('creates a costume and a script for a new sprite', () => {
    const root = starter();
    const created = createSpriteFiles(root, 'Enemy', ['Pyro']);
    expect(created.script).toBe('scripts/enemy.py');
    expect(readFileSync(join(root, created.script), 'utf8')).toMatch(/^# pyrite: sprite=Enemy\n/);
    expect(existsSync(join(root, created.costume.file))).toBe(true);
    expect(() => createSpriteFiles(root, 'pyro', ['Pyro'])).toThrow('already a sprite');
    expect(() => createSpriteFiles(root, 'Bad Name', [])).toThrow();
  });

  it('renames the folder and rewrites script headers', () => {
    const root = starter();
    const written: string[] = [];
    const rewritten = renameSpriteFiles(root, listFiles(root), 'Pyro', 'Hero', (rel, text) => {
      written.push(rel);
      writeFileSync(join(root, rel), text);
    });
    expect(Object.keys(rewritten)).toEqual(['scripts/pyro.py']);
    expect(written).toEqual(['scripts/pyro.py']);
    expect(readFileSync(join(root, 'scripts/pyro.py'), 'utf8')).toMatch(/^# pyrite: sprite=Hero\n/);
    expect(existsSync(join(root, 'sprites/Hero/sprite.json'))).toBe(true);
    expect(existsSync(join(root, 'sprites/Pyro'))).toBe(false);
    expect(scriptsOf(root, listFiles(root), 'Hero')).toEqual(['scripts/pyro.py']);
  });
});
