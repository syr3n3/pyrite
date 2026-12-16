export type ProjectKind = '2d' | '3d';

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  kind: ProjectKind;
}

export const TEMPLATES: readonly TemplateInfo[] = [
  {
    id: 'blank-2d',
    name: 'Blank 2D',
    description: 'An empty stage and one sprite that walks with the arrow keys.',
    kind: '2d',
  },
  {
    id: '2d-top-down',
    name: '2D Top-down',
    description: 'Walk around a meadow, find the coins and stay away from the slimes.',
    kind: '2d',
  },
  {
    id: '2d-platformer',
    name: '2D Platformer',
    description: 'Run and jump across a scrolling level with coins, spikes and a flag to reach.',
    kind: '2d',
  },
  {
    id: '3d-sector',
    name: '3D Sector',
    description: 'A first-person game with doors, a key, a secret and imps, made in the map editor.',
    kind: '3d',
  },
];
