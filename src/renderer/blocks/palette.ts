import { CATEGORY_COLORS, type Category } from '@pyrite/compiler';

// Scratch's block colours: the fill, the darker shade for dropdowns and nested blocks, and
// the outline. With the tokens file, the only place in the app where colours are written.

export type BlockStyle = Category | 'code' | 'note' | 'extension';

export interface StyleColors {
  colourPrimary: string;
  colourSecondary: string;
  colourTertiary: string;
}

const shades = (category: Category, colourSecondary: string, colourTertiary: string): StyleColors => ({
  colourPrimary: CATEGORY_COLORS[category],
  colourSecondary,
  colourTertiary,
});

export const BLOCK_STYLES: Record<BlockStyle, StyleColors> = {
  motion: shades('motion', '#4280d7', '#3373cc'),
  looks: shades('looks', '#855cd6', '#774dcb'),
  sound: shades('sound', '#c94fc9', '#bd42bd'),
  events: shades('events', '#e6ac00', '#cc9900'),
  control: shades('control', '#ec9c13', '#cf8b17'),
  sensing: shades('sensing', '#47a8d1', '#2e8eb8'),
  operators: shades('operators', '#46b946', '#389438'),
  variables: shades('variables', '#ff8000', '#db6e00'),
  pen: shades('pen', '#0da57a', '#0b8e69'),
  animation: shades('animation', '#d4553a', '#bf4a31'),
  python: shades('python', '#ff4d6a', '#ff3355'),
  // Python text that has no block, and comments.
  code: { colourPrimary: '#3b3b45', colourSecondary: '#2b2b33', colourTertiary: '#5a5a66' },
  note: { colourPrimary: '#6b6557', colourSecondary: '#585346', colourTertiary: '#4a4639' },
  // Blocks that extensions add.
  extension: { colourPrimary: '#2f8f9d', colourSecondary: '#287a86', colourTertiary: '#21666f' },
};

// The white box Scratch draws for a number or text you can type.
export const TYPED_INPUT: StyleColors = {
  colourPrimary: '#ffffff',
  colourSecondary: '#ffffff',
  colourTertiary: '#c9c9d1',
};
