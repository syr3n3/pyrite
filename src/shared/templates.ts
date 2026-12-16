export type ProjectKind = '2d' | '3d';

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  kind: ProjectKind;
}

export const TEMPLATES: readonly TemplateInfo[] = [
  { id: 'blank-2d', name: 'Blank 2D', description: 'An empty stage and one sprite.', kind: '2d' },
  {
    id: 'topdown-2d',
    name: '2D Top-down',
    description: 'A player that walks around a tile map.',
    kind: '2d',
  },
  {
    id: 'platformer-2d',
    name: '2D Platformer',
    description: 'Run, jump and land on platforms.',
    kind: '2d',
  },
  {
    id: 'sector-3d',
    name: '3D Sector',
    description: 'A first-person level built on sector3d.',
    kind: '3d',
  },
];
