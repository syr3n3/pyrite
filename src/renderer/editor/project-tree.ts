import type { CostumeEntry, ProjectFile, ProjectSnapshot, SoundEntry, TargetRef } from '@shared/project';
import { allLibraries } from '@shared/libraries';
import { byLevelOrder } from '@shared/levels/format';
import { targetId } from '../state/target';

export type NodeKind =
  | 'section'
  | 'stage'
  | 'sprite'
  | 'group'
  | 'script'
  | 'costume'
  | 'sound'
  | 'level'
  | 'tilemap'
  | 'tileset'
  | 'art'
  | 'song'
  | 'file'
  | 'library';

export interface ProjectNode {
  id: string;
  label: string;
  kind: NodeKind;
  // The project file this node stands for, if any.
  path?: string;
  detail?: string;
  // The sprite or stage this node belongs to.
  target?: TargetRef;
  // For costumes and sounds: position in the target's list.
  index?: number;
  children?: ProjectNode[];
}

export function ownerLabel(file: ProjectFile): string {
  const owner = file.owner;
  if (!owner) return 'no owner';
  if (owner.kind === 'sprite') return owner.name;
  return owner.kind === 'stage' ? 'Stage' : 'module';
}

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

function scriptNodes(files: ProjectFile[], prefix: string, extra: (f: ProjectFile) => Partial<ProjectNode>) {
  return files.map((f): ProjectNode => ({
    id: `${prefix}:${f.path}`,
    label: baseName(f.path),
    kind: 'script',
    path: f.path,
    ...extra(f),
  }));
}

// The Costumes (or Backdrops), Sounds and Scripts groups under a sprite or the stage.
function targetGroups(
  target: TargetRef,
  costumes: CostumeEntry[],
  sounds: SoundEntry[],
  scripts: ProjectFile[],
): ProjectNode[] {
  const id = targetId(target);
  const entries = (kind: 'costume' | 'sound', list: (CostumeEntry | SoundEntry)[]) =>
    list.map((e, index): ProjectNode => ({
      id: `${id}/${kind}:${index}`,
      label: e.name,
      kind,
      path: e.file,
      target,
      index,
    }));
  return [
    {
      id: `${id}/costumes`,
      label: target.kind === 'stage' ? 'Backdrops' : 'Costumes',
      kind: 'group',
      detail: String(costumes.length),
      target,
      children: entries('costume', costumes),
    },
    {
      id: `${id}/sounds`,
      label: 'Sounds',
      kind: 'group',
      detail: String(sounds.length),
      target,
      children: entries('sound', sounds),
    },
    {
      id: `${id}/scripts`,
      label: 'Scripts',
      kind: 'group',
      target,
      children: scriptNodes(scripts, `${id}/script`, () => ({ target })),
    },
  ];
}

// The Project panel's tree: Stage, Sprites, every script, Assets and the libraries. Scripts appear both
// under their owner and in the flat Scripts list, which is what you want when hunting
// for a file by name.
export function buildProjectTree(snapshot: ProjectSnapshot): ProjectNode[] {
  const scripts = snapshot.files.filter((f) => f.kind === 'script');
  const stageRef: TargetRef = { kind: 'stage' };

  const stage: ProjectNode = {
    id: 'stage',
    label: 'Stage',
    kind: 'stage',
    target: stageRef,
    children: targetGroups(
      stageRef,
      snapshot.stage.backdrops,
      snapshot.stage.sounds,
      scripts.filter((f) => f.owner?.kind === 'stage'),
    ),
  };

  const sprites: ProjectNode = {
    id: 'sprites',
    label: 'Sprites',
    kind: 'section',
    detail: String(snapshot.sprites.length),
    // Shown front to back, the way layers read in other tools; spriteOrder is back to front.
    children: [...snapshot.sprites].reverse().map((s) => {
      const target: TargetRef = { kind: 'sprite', name: s.name };
      return {
        id: targetId(target),
        label: s.name,
        kind: 'sprite',
        target,
        children: targetGroups(
          target,
          s.data.costumes,
          s.data.sounds,
          scripts.filter((f) => f.owner?.kind === 'sprite' && f.owner.name === s.name),
        ),
      };
    }),
  };

  const allScripts: ProjectNode = {
    id: 'scripts',
    label: 'Scripts',
    kind: 'section',
    detail: String(scripts.length),
    children: scriptNodes(scripts, 'script', (f) => ({ detail: ownerLabel(f) })),
  };

  const levelFiles = snapshot.files.filter((f) => f.kind === 'level').sort((a, b) => byLevelOrder(a.path, b.path));
  const byPath = (a: { path: string }, b: { path: string }) => byLevelOrder(a.path, b.path);
  const tilemapFiles = snapshot.files.filter((f) => f.kind === 'tilemap').sort(byPath);
  const tilesetFiles = snapshot.files.filter((f) => f.kind === 'tileset').sort(byPath);
  const levels: ProjectNode = {
    id: 'levels',
    label: 'Levels',
    kind: 'section',
    detail: String(levelFiles.length + tilemapFiles.length),
    children: [
      ...levelFiles.map((f): ProjectNode => ({
        id: `level:${f.path}`,
        label: baseName(f.path),
        kind: 'level',
        path: f.path,
      })),
      ...tilemapFiles.map((f): ProjectNode => ({
        id: `tilemap:${f.path}`,
        label: baseName(f.path).replace(/\.tilemap\.json$/i, ''),
        kind: 'tilemap',
        path: f.path,
      })),
      ...tilesetFiles.map((f): ProjectNode => ({
        id: `tileset:${f.path}`,
        label: baseName(f.path).replace(/\.tileset\.json$/i, ' (tileset)'),
        kind: 'tileset',
        path: f.path,
      })),
    ],
  };

  const assetFiles = snapshot.files.filter((f) => f.path.startsWith('assets/') || f.path.startsWith('generators/'));
  const assets: ProjectNode = {
    id: 'assets',
    label: 'Assets',
    kind: 'section',
    detail: String(assetFiles.length),
    children: assetFiles.map((f) => ({
      id: `asset:${f.path}`,
      label: f.path.replace(/^assets\//, ''),
      kind: f.kind === 'script' || f.kind === 'generator' ? 'script' : 'file',
      path: f.path,
    })),
  };

  const libraries: ProjectNode = {
    id: 'libraries',
    label: 'Libraries',
    kind: 'section',
    detail: 'read only',
    children: Object.values(allLibraries()).map((l) => ({
      id: `library:${l.path}`,
      label: baseName(l.path),
      kind: 'library',
      path: l.path,
    })),
  };

  const artFiles = snapshot.files.filter((f) => f.kind === 'art').sort((a, b) => a.path.localeCompare(b.path));
  const art: ProjectNode = {
    id: 'art',
    label: 'Art',
    kind: 'section',
    detail: String(artFiles.length),
    children: artFiles.map((f) => ({ id: `art:${f.path}`, label: baseName(f.path), kind: 'art', path: f.path })),
  };

  const songFiles = snapshot.files.filter((f) => f.kind === 'song').sort((a, b) => a.path.localeCompare(b.path));
  const music: ProjectNode = {
    id: 'music',
    label: 'Music',
    kind: 'section',
    detail: String(songFiles.length),
    children: songFiles.map((f) => ({
      id: `song:${f.path}`,
      label: baseName(f.path).replace(/\.pysong$/i, ''),
      kind: 'song',
      path: f.path,
    })),
  };

  return [stage, sprites, allScripts, levels, art, music, assets, libraries];
}
