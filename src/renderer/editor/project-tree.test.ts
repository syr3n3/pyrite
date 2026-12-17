import { describe, expect, it } from 'vitest';
import { defaultBuild, defaultSprite, type ProjectSnapshot } from '@shared/project';
import { buildProjectTree } from './project-tree';

const snapshot: ProjectSnapshot = {
  root: 'C:/p',
  manifestPath: 'C:/p/Game.pyrite',
  manifest: {
    format: 1,
    name: 'Game',
    title: 'Game',
    kind: '2d',
    stage: { width: 480, height: 360 },
    settings: { fps: 30, highQualityPen: false, removeLimits: false, pixelScale: 2 },
    build: defaultBuild({ width: 480, height: 360 }),
    spriteOrder: ['Back', 'Front'],
  },
  stage: {
    backdrops: [{ name: 'sky', file: 'stage/sky.svg', rotationCenterX: 240, rotationCenterY: 180 }],
    sounds: [],
    currentBackdrop: 0,
    volume: 100,
    monitors: [],
  },
  sprites: [
    { name: 'Back', data: defaultSprite([]) },
    {
      name: 'Front',
      data: defaultSprite([{ name: 'idle', file: 'sprites/Front/idle.svg', rotationCenterX: 0, rotationCenterY: 0 }]),
    },
  ],
  files: [
    { path: 'scripts/front.py', kind: 'script', size: 1, modified: 0, owner: { kind: 'sprite', name: 'Front' } },
    { path: 'scripts/stage.py', kind: 'script', size: 1, modified: 0, owner: { kind: 'stage' } },
    { path: 'scripts/util.py', kind: 'script', size: 1, modified: 0, owner: { kind: 'module' } },
    { path: 'assets/level.json', kind: 'data', size: 1, modified: 0 },
  ],
};

describe('buildProjectTree', () => {
  const tree = buildProjectTree(snapshot);
  const [stage, sprites, scripts] = tree;
  const assets = tree.find((n) => n.id === 'assets');

  it('lists sprites front to back with their costumes and scripts', () => {
    expect(sprites!.children!.map((s) => s.label)).toEqual(['Front', 'Back']);
    const front = sprites!.children![0]!;
    expect(front.children!.map((g) => `${g.label}:${g.children!.map((c) => c.label).join(',')}`)).toEqual([
      'Costumes:idle',
      'Sounds:',
      'Scripts:front.py',
    ]);
  });

  it('puts stage scripts under the stage', () => {
    expect(stage!.children![2]!.children!.map((c) => c.path)).toEqual(['scripts/stage.py']);
  });

  it('lists every script with its owner', () => {
    expect(scripts!.children!.map((c) => `${c.label} (${c.detail})`)).toEqual([
      'front.py (Front)',
      'stage.py (Stage)',
      'util.py (module)',
    ]);
  });

  it('has an Art section, even when there is no art yet', () => {
    expect(tree.find((n) => n.id === 'art')).toMatchObject({ label: 'Art', detail: '0', children: [] });
  });

  it('lists asset files', () => {
    expect(assets!.children!.map((c) => c.path)).toEqual(['assets/level.json']);
  });
});
