import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createProject, loadProject } from '../project/project-io';
import { buildSb3 } from './sb3';
import { wavInfo } from './wav';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pyrite-build-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function starter() {
  const manifest = createProject({
    templateId: 'blank-2d',
    name: 'Built',
    title: 'Built',
    location: dir,
    stageWidth: 480,
    stageHeight: 360,
    fps: 30,
  });
  return loadProject(manifest).snapshot;
}

// A tiny valid WAV: 16-bit mono at 22050 Hz with `samples` samples of silence.
function wav(samples: number): Uint8Array {
  const data = samples * 2;
  const b = Buffer.alloc(44 + data);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + data, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(22050, 24);
  b.writeUInt32LE(44100, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(data, 40);
  return b;
}

describe('buildSb3', () => {
  it('packs project.json and assets named by their MD5', async () => {
    const snapshot = starter();
    const result = await buildSb3(snapshot, {}, { print: 'log' });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const zip = await JSZip.loadAsync(result.sb3);
    const project = JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string'));
    const pyro = project.targets.find((t: { name: string }) => t.name === 'Pyro');
    const svg = readFileSync(join(snapshot.root, 'sprites/Pyro/costumes/pyro.svg'));
    const md5 = createHash('md5').update(svg).digest('hex');
    expect(pyro.costumes[0]).toMatchObject({ name: 'pyro', assetId: md5, md5ext: `${md5}.svg`, dataFormat: 'svg' });
    expect(zip.file(`${md5}.svg`)).not.toBeNull();
    expect(Object.keys(result.sourceMap).length).toBeGreaterThan(0);
  });

  it('uses unsaved script text instead of the file on disk', async () => {
    const snapshot = starter();
    const text = '# pyrite: sprite=Pyro\n@when_flag_clicked\ndef go():\n    say("unsaved")\n';
    const result = await buildSb3(snapshot, { 'scripts/pyro.py': text }, {});
    if (!result.ok) throw new Error('build failed');
    const zip = await JSZip.loadAsync(result.sb3);
    expect(await (zip.file('project.json') as JSZip.JSZipObject).async('string')).toContain('unsaved');
  });

  it('stops at compile errors and reports missing assets', async () => {
    const snapshot = starter();
    snapshot.sprites[0]?.data.costumes.push({
      name: 'gone',
      file: 'sprites/Pyro/costumes/gone.png',
      rotationCenterX: 0,
      rotationCenterY: 0,
    });
    const result = await buildSb3(snapshot, { 'scripts/pyro.py': '# pyrite: sprite=Pyro\nmvoe(1)\n' }, {});
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(expect.arrayContaining(['missing-asset']));
    expect(result.diagnostics.find((d) => d.code === 'missing-asset')?.file).toBe('sprites/Pyro/sprite.json');
  });

  it('records the sample rate and length of WAV sounds', async () => {
    const snapshot = starter();
    writeFileSync(join(snapshot.root, 'sprites/Pyro/pop.wav'), wav(1000));
    snapshot.sprites[0]?.data.sounds.push({ name: 'pop', file: 'sprites/Pyro/pop.wav' });
    const result = await buildSb3(snapshot, {}, {});
    if (!result.ok) throw new Error('build failed');
    const zip = await JSZip.loadAsync(result.sb3);
    const project = JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string'));
    expect(project.targets[1].sounds[0]).toMatchObject({ name: 'pop', rate: 22050, sampleCount: 1000, dataFormat: 'wav' });
  });
});

describe('wavInfo', () => {
  it('rejects files that are not WAV', () => {
    expect(wavInfo(new TextEncoder().encode('not a wav file at all'))).toBeNull();
  });
});
