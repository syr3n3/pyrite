import type { ProjectFile, ProjectSnapshot } from '@shared/project';

export type NodeKind = 'section' | 'stage' | 'sprite' | 'group' | 'script' | 'costume' | 'sound' | 'file';

export interface ProjectNode {
  id: string;
  label: string;
  kind: NodeKind;
  // The project file this node stands for, if any.
  path?: string;
  detail?: string;
  children?: ProjectNode[];
}

export function ownerLabel(file: ProjectFile): string {
  const owner = file.owner;
  if (!owner) return 'no owner';
  if (owner.kind === 'sprite') return owner.name;
  return owner.kind === 'stage' ? 'Stage' : 'module';
}

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

function scriptNodes(files: ProjectFile[], prefix: string, detail?: (f: ProjectFile) => string): ProjectNode[] {
  return files.map((f) => ({
    id: `${prefix}:${f.path}`,
    label: baseName(f.path),
    kind: 'script',
    path: f.path,
    detail: detail?.(f),
  }));
}

// The Project panel's tree: Stage, Sprites, every script, and Assets. Scripts appear both
// under their owner and in the flat Scripts list, which is what you want when hunting
// for a file by name.
export function buildProjectTree(snapshot: ProjectSnapshot): ProjectNode[] {
  const scripts = snapshot.files.filter((f) => f.kind === 'script');
  const ownedBy = (match: (f: ProjectFile) => boolean) => scripts.filter(match);

  const stage: ProjectNode = {
    id: 'stage',
    label: 'Stage',
    kind: 'stage',
    children: [
      {
        id: 'stage/backdrops',
        label: 'Backdrops',
        kind: 'group',
        detail: String(snapshot.stage.backdrops.length),
        children: snapshot.stage.backdrops.map((b) => ({
          id: `stage/backdrop:${b.file}`,
          label: b.name,
          kind: 'costume',
          path: b.file,
        })),
      },
      {
        id: 'stage/scripts',
        label: 'Scripts',
        kind: 'group',
        children: scriptNodes(
          ownedBy((f) => f.owner?.kind === 'stage'),
          'stage/script',
        ),
      },
    ],
  };

  const sprites: ProjectNode = {
    id: 'sprites',
    label: 'Sprites',
    kind: 'section',
    detail: String(snapshot.sprites.length),
    // Shown front to back, the way layers read in other tools; spriteOrder is back to front.
    children: [...snapshot.sprites].reverse().map((s) => ({
      id: `sprite:${s.name}`,
      label: s.name,
      kind: 'sprite',
      children: [
        {
          id: `sprite:${s.name}/costumes`,
          label: 'Costumes',
          kind: 'group',
          detail: String(s.data.costumes.length),
          children: s.data.costumes.map((c) => ({
            id: `sprite:${s.name}/costume:${c.file}`,
            label: c.name,
            kind: 'costume',
            path: c.file,
          })),
        },
        {
          id: `sprite:${s.name}/sounds`,
          label: 'Sounds',
          kind: 'group',
          detail: String(s.data.sounds.length),
          children: s.data.sounds.map((c) => ({
            id: `sprite:${s.name}/sound:${c.file}`,
            label: c.name,
            kind: 'sound',
            path: c.file,
          })),
        },
        {
          id: `sprite:${s.name}/scripts`,
          label: 'Scripts',
          kind: 'group',
          children: scriptNodes(
            ownedBy((f) => f.owner?.kind === 'sprite' && f.owner.name === s.name),
            `sprite:${s.name}/script`,
          ),
        },
      ],
    })),
  };

  const allScripts: ProjectNode = {
    id: 'scripts',
    label: 'Scripts',
    kind: 'section',
    detail: String(scripts.length),
    children: scriptNodes(scripts, 'script', ownerLabel),
  };

  const assetFiles = snapshot.files.filter(
    (f) => f.path.startsWith('assets/') || f.path.startsWith('generators/') || f.path.startsWith('levels/'),
  );
  const assets: ProjectNode = {
    id: 'assets',
    label: 'Assets',
    kind: 'section',
    detail: String(assetFiles.length),
    children: assetFiles.map((f) => ({
      id: `asset:${f.path}`,
      label: f.path,
      kind: f.kind === 'script' || f.kind === 'generator' ? 'script' : 'file',
      path: f.path,
    })),
  };

  return [stage, sprites, allScripts, assets];
}
