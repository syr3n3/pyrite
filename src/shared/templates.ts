export type ProjectKind = '2d' | '3d';

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  kind: ProjectKind;
}

// Finished games in examples/, named after their folders.
export const EXAMPLES: readonly TemplateInfo[] = [
  {
    id: 'rocket-shooter',
    name: 'Rocket Shooter',
    description: 'Steer a rocket, shoot the rocks and beat your best score. A good first game to read.',
    kind: '2d',
  },
  {
    id: 'dreadmoor-manor',
    name: 'Dreadmoor Manor',
    description: 'Find a way out of a manor that is different every night, while something listens for your steps.',
    kind: '2d',
  },
  {
    id: 'dreadmoor-crypt',
    name: 'Dreadmoor Crypt',
    description: 'A first-person shooter through eight levels, with keys, secrets and what waits at the end.',
    kind: '3d',
  },
];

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
