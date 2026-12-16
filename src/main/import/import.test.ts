import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { goldenFile, goldenGames } from '../../../packages/compiler/test/golden';
import { buildSb3 } from '../build/sb3';
import { loadProject } from '../project/project-io';
import { importSb3 } from './import-sb3';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pyrite-import-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';

async function sb3(project: unknown, files: Record<string, string> = { 'a.svg': SVG }): Promise<string> {
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify(project));
  for (const [name, text] of Object.entries(files)) zip.file(name, text);
  const path = join(dir, 'Cat game.sb3');
  writeFileSync(path, await zip.generateAsync({ type: 'uint8array' }));
  return path;
}

const costume = { name: 'c', assetId: 'a', md5ext: 'a.svg', dataFormat: 'svg', rotationCenterX: 5, rotationCenterY: 5 };
const target = { variables: {}, lists: {}, blocks: {}, comments: {}, costumes: [costume], sounds: [] };
const twconfig = {
  blockId: null,
  text: 'Configuration\n{"framerate":60,"runtimeOptions":{"maxClones":Infinity},"width":640}_twconfig_',
};
const play = {
  hat: { opcode: 'event_whenflagclicked', next: 'play', inputs: {}, fields: {}, topLevel: true },
  play: { opcode: 'sound_play', next: null, inputs: { SOUND_MENU: [1, 'menu'] }, fields: {} },
  menu: { opcode: 'sound_sounds_menu', next: null, inputs: {}, fields: { SOUND_MENU: ['pop', null] }, shadow: true },
};
const small = {
  targets: [
    { ...target, isStage: true, name: 'Stage', variables: { v: ['high score!', 12] }, comments: { c: twconfig } },
    { ...target, isStage: false, name: 'Front', layerOrder: 2, x: 30, rotationStyle: 'left-right' },
    {
      ...target,
      isStage: false,
      name: 'Back Wall',
      layerOrder: 1,
      blocks: play,
      costumes: [costume, { ...costume, name: 'lost', assetId: 'b', md5ext: 'b.png', dataFormat: 'png' }],
      sounds: [{ name: 'pop', assetId: 'p', dataFormat: 'wav' }],
    },
  ],
  monitors: [
    {
      id: 'v',
      mode: 'large',
      opcode: 'data_variable',
      params: { VARIABLE: 'high score!' },
      spriteName: null,
      x: 9,
      y: 8,
    },
    { id: 'x_xposition', mode: 'default', opcode: 'motion_xposition', params: {}, spriteName: 'Back Wall', x: 1, y: 2 },
    { id: 'gone', mode: 'default', opcode: 'data_variable', params: {}, spriteName: null },
  ],
};

async function rebuild(manifestPath: string) {
  const { snapshot } = loadProject(manifestPath);
  const result = await buildSb3(snapshot, {}, { print: 'none' });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics.slice(0, 5)));
  const zip = await JSZip.loadAsync(result.sb3);
  const project = JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string'));
  return { snapshot, zip, project };
}

describe('importing an .sb3', () => {
  it('brings across sprites, settings and what is shown on the stage', async () => {
    const { manifestPath } = await importSb3(await sb3(small), dir);
    const { snapshot, project } = await rebuild(manifestPath);
    expect(snapshot.manifest).toMatchObject({
      title: 'Cat game',
      stage: { width: 640, height: 360 },
      settings: { fps: 60, removeLimits: true },
      spriteOrder: ['Back_Wall', 'Front'],
    });
    expect(snapshot.sprites[1]?.data).toMatchObject({ x: 30, rotationStyle: 'left-right' });
    const [id, variable] = Object.entries(project.targets[0].variables)[0] as [string, unknown];
    // Players still see the name it had in Scratch.
    expect(variable).toEqual(['high score!', 12]);
    expect(project.monitors).toHaveLength(2);
    expect(project.monitors[0]).toMatchObject({ id, mode: 'large', params: { VARIABLE: 'high score!' }, x: 9, y: 8 });
    expect(project.monitors[1]).toMatchObject({ opcode: 'motion_xposition', spriteName: 'Back_Wall' });
  });

  it('says what could not be brought across, and still builds', async () => {
    const { manifestPath, notes } = await importSb3(await sb3(small), dir);
    expect(notes).toEqual([
      { where: 'Back Wall', message: 'The sound "pop" isn\'t in the file, so it was left out.' },
      { where: 'Back Wall', message: 'The sprite is called Back_Wall in Python.' },
      { where: 'Back Wall', message: 'The image of "lost" isn\'t in the file, so it\'s blank.' },
    ]);
    await rebuild(manifestPath);
  });

  it('never writes into a folder that exists', async () => {
    const path = await sb3(small);
    const first = await importSb3(path, dir);
    const second = await importSb3(path, dir);
    expect(second.manifestPath).toBe(join(dir, 'Cat game 2', 'Cat game 2.pyrite'));
    expect(existsSync(first.manifestPath)).toBe(true);
  });

  it('explains files it cannot read, leaving nothing behind', async () => {
    const junk = join(dir, 'junk.sb3');
    writeFileSync(junk, 'not a zip');
    await expect(importSb3(junk, dir)).rejects.toThrow("isn't a Scratch project");
    await expect(importSb3(await sb3({ objName: 'Stage' }), dir)).rejects.toThrow('Scratch 2');
    expect(existsSync(join(dir, 'junk'))).toBe(false);
  });

  it.skipIf(!goldenGames.length).each(goldenGames)(
    'rebuilds %s with the same images and sounds',
    async (game) => {
      const file = goldenFile(game);
      const { manifestPath, notes } = await importSb3(file, dir);
      expect(notes).toEqual([]);
      const { project } = await rebuild(manifestPath);
      const original = await JSZip.loadAsync(readFileSync(file));
      const source = JSON.parse(await (original.file('project.json') as JSZip.JSZipObject).async('string'));
      const looks = (p: typeof source) =>
        p.targets.map((t: { costumes: (typeof costume)[]; sounds: (typeof costume)[] }) => ({
          costumes: t.costumes.map((c) => [c.name, c.assetId, c.rotationCenterX, c.rotationCenterY]),
          sounds: t.sounds.map((s) => [s.name, s.assetId]),
        }));
      expect(looks(project)).toEqual(looks(source));
    },
    120_000,
  );
});
