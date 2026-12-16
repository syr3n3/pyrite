// Option lists for Scratch dropdowns. Each accepts a few friendly spellings and maps
// them to the exact value Scratch stores in project.json.

export interface Choice {
  // Values Scratch accepts, in the order the dropdown shows them.
  options: readonly string[];
  // Lower-case aliases people are likely to type.
  aliases?: Readonly<Record<string, string>>;
}

export const KEYS = ['space', 'up arrow', 'down arrow', 'left arrow', 'right arrow', 'any', 'enter'] as const;

export const CHOICES = {
  rotationStyle: {
    options: ['left-right', "don't rotate", 'all around'],
    aliases: { 'dont rotate': "don't rotate", none: "don't rotate", 'left right': 'left-right', all: 'all around' },
  },
  effect: {
    options: ['COLOR', 'FISHEYE', 'WHIRL', 'PIXELATE', 'MOSAIC', 'BRIGHTNESS', 'GHOST'],
    aliases: { colour: 'COLOR' },
  },
  soundEffect: { options: ['PITCH', 'PAN'], aliases: { 'pan left/right': 'PAN' } },
  frontBack: { options: ['front', 'back'] },
  forwardBackward: { options: ['forward', 'backward'] },
  current: {
    options: ['YEAR', 'MONTH', 'DATE', 'DAYOFWEEK', 'HOUR', 'MINUTE', 'SECOND'],
    aliases: { 'day of week': 'DAYOFWEEK', day: 'DATE' },
  },
  dragMode: { options: ['draggable', 'not draggable'] },
  penParam: { options: ['color', 'saturation', 'brightness', 'transparency'], aliases: { colour: 'color' } },
  stop: {
    options: ['all', 'this script', 'other scripts in sprite'],
    aliases: { 'other scripts in stage': 'other scripts in sprite', other: 'other scripts in sprite' },
  },
  greaterThan: { options: ['LOUDNESS', 'TIMER'] },
  numberName: { options: ['number', 'name'] },
} as const satisfies Record<string, Choice>;

export type ChoiceName = keyof typeof CHOICES;

export function resolveChoice(name: ChoiceName, value: string): string | null {
  const choice: Choice = CHOICES[name];
  const key = value.toLowerCase().trim();
  const alias = choice.aliases?.[key];
  if (alias) return alias;
  return choice.options.find((o) => o.toLowerCase() === key) ?? null;
}

const KEY_ALIASES: Record<string, string> = {
  up: 'up arrow',
  down: 'down arrow',
  left: 'left arrow',
  right: 'right arrow',
  return: 'enter',
  ' ': 'space',
};

export function resolveKey(value: string): string | null {
  const key = value.toLowerCase();
  const resolved = KEY_ALIASES[key] ?? key;
  if ((KEYS as readonly string[]).includes(resolved) || resolved.length === 1) return resolved;
  return null;
}

// Special targets in sprite menus like "go to" and "touching".
const SPECIAL_TARGETS: Record<string, string> = {
  random: '_random_',
  'random position': '_random_',
  mouse: '_mouse_',
  'mouse-pointer': '_mouse_',
  'mouse pointer': '_mouse_',
  edge: '_edge_',
  myself: '_myself_',
  stage: '_stage_',
};

export function resolveTarget(value: string): string {
  return SPECIAL_TARGETS[value.toLowerCase()] ?? value;
}

export const NAMED_COLORS: Readonly<Record<string, string>> = {
  red: '#ff0000',
  green: '#00c000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ff8c1a',
  purple: '#9966ff',
  pink: '#ff66cc',
  black: '#000000',
  white: '#ffffff',
  gray: '#808080',
  grey: '#808080',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  brown: '#8b4513',
};
