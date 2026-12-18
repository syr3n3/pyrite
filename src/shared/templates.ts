export type ProjectKind = '2d' | '3d';

// A choice made in the setup wizard. Its id is the name of a constant in the template's
// scripts/settings.py, which gets the chosen value, except ART, which picks the pictures.
export type TemplateOption =
  | { id: string; label: string; type: 'toggle'; default: boolean }
  | { id: string; label: string; type: 'number'; min: number; max: number; default: number }
  | { id: string; label: string; type: 'choice'; choices: { value: string; label: string }[]; default: string };

export type OptionValue = boolean | number | string;

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  kind: ProjectKind;
  options?: readonly TemplateOption[];
}

const MUSIC: TemplateOption = { id: 'MUSIC', label: 'Music', type: 'toggle', default: true };
const DIFFICULTY: TemplateOption = {
  id: 'DIFFICULTY',
  label: 'Difficulty',
  type: 'choice',
  choices: [
    { value: 'easy', label: 'Easy' },
    { value: 'normal', label: 'Normal' },
    { value: 'hard', label: 'Hard' },
  ],
  default: 'normal',
};
export const ART: TemplateOption = {
  id: 'ART',
  label: 'Art',
  type: 'choice',
  choices: [
    { value: 'finished', label: 'Finished pictures' },
    { value: 'outline', label: 'Outlines to draw over' },
  ],
  default: 'finished',
};

// The template's options with the given values, where they're allowed, and defaults elsewhere.
export function resolveChoices(
  template: TemplateInfo,
  given: Record<string, OptionValue> = {},
): Record<string, OptionValue> {
  const choices: Record<string, OptionValue> = {};
  for (const option of template.options ?? []) {
    const value = given[option.id];
    if (option.type === 'toggle') choices[option.id] = typeof value === 'boolean' ? value : option.default;
    else if (option.type === 'number')
      choices[option.id] =
        typeof value === 'number' && Number.isFinite(value)
          ? Math.min(option.max, Math.max(option.min, Math.round(value)))
          : option.default;
    else choices[option.id] = option.choices.some((c) => c.value === value) ? (value as string) : option.default;
  }
  return choices;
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
    id: 'creaky-manor',
    name: 'Creaky Manor',
    description: 'Sneak through three floors of an old house for the key, while the butler listens for your steps.',
    kind: '2d',
  },
  {
    id: 'crypt-run',
    name: 'Crypt Run',
    description:
      'A first-person run through three crypt levels, with a six-shot revolver, a red key, and bats, ghouls and knights.',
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
    description: 'Walk through rooms, find the coins and keys, and stay away from the slimes.',
    kind: '2d',
    options: [
      { id: 'COINS', label: 'Coins', type: 'toggle', default: true },
      { id: 'KEYS', label: 'Keys and locked doors', type: 'toggle', default: true },
      { id: 'ENEMIES', label: 'Enemies', type: 'toggle', default: true },
      { id: 'HEARTS', label: 'Hearts', type: 'number', min: 1, max: 9, default: 3 },
      { id: 'ROOMS', label: 'Rooms', type: 'number', min: 1, max: 5, default: 5 },
      MUSIC,
      DIFFICULTY,
      ART,
    ],
  },
  {
    id: '2d-platformer',
    name: '2D Platformer',
    description: 'Run and jump through scrolling levels with coins, spikes, slimes and a flag to reach.',
    kind: '2d',
    options: [
      { id: 'COINS', label: 'Coins', type: 'toggle', default: true },
      { id: 'ENEMIES', label: 'Enemies', type: 'toggle', default: true },
      { id: 'LIVES', label: 'Lives', type: 'number', min: 1, max: 9, default: 3 },
      { id: 'LEVELS', label: 'Levels', type: 'number', min: 1, max: 5, default: 5 },
      MUSIC,
      DIFFICULTY,
      ART,
    ],
  },
  {
    id: '3d-sector',
    name: '3D Sector',
    description: 'A first-person game with doors, a key, a secret and imps, made in the map editor.',
    kind: '3d',
    options: [
      { id: 'ENEMIES', label: 'Enemies', type: 'toggle', default: true },
      { id: 'LEVELS', label: 'Levels', type: 'number', min: 1, max: 3, default: 3 },
      MUSIC,
      DIFFICULTY,
      ART,
    ],
  },
];
