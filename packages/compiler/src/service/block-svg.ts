import type { BlockShape, Category } from '../api/types';

// A small picture of a block as Scratch draws it, for hover cards and the docs. It is an
// approximation (fixed-width text metrics, simplified notches), not Scratch's renderer.

export const CATEGORY_COLORS: Record<Category, string> = {
  motion: '#4c97ff',
  looks: '#9966ff',
  sound: '#cf63cf',
  events: '#ffbf00',
  control: '#ffab19',
  sensing: '#5cb1d6',
  operators: '#59c059',
  variables: '#ff8c1a',
  pen: '#0fbd8c',
  animation: '#e8654a',
  python: '#ff6680',
};

const FONT = 'font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="12" font-weight="500"';
const CHAR = 6.6;
const H = 40;
const HAT_TOP = 16;

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function blockSvg(label: string, category: Category, shape: BlockShape): string {
  const color = CATEGORY_COLORS[category];
  const parts = label.split(/(\[[^\]]*\])/).filter((p) => p.trim() !== '');
  const top = shape === 'hat' ? HAT_TOP : 0;
  const pad = shape === 'boolean' ? 16 : 10;
  const pieces: string[] = [];
  let x = pad;
  const mid = top + H / 2;
  for (const raw of parts) {
    const input = raw.startsWith('[');
    const text = input ? raw.slice(1, -1) : raw.trim();
    const w = Math.max(text.length * CHAR, input ? 16 : 0);
    if (input) {
      const iw = w + 16;
      pieces.push(
        `<rect x="${x}" y="${mid - 12}" width="${iw}" height="24" rx="12" fill="#fff" stroke="rgba(0,0,0,.15)"/>`,
        `<text x="${x + iw / 2}" y="${mid + 4}" text-anchor="middle" fill="#575e75" ${FONT}>${xml(text)}</text>`,
      );
      x += iw + 6;
    } else {
      pieces.push(`<text x="${x}" y="${mid + 4}" fill="#fff" ${FONT}>${xml(text)}</text>`);
      x += w + 6;
    }
  }
  const width = Math.max(x - 6 + pad, shape === 'hat' ? 100 : 48);
  const height = top + H + (shape === 'stack' || shape === 'hat' ? 6 : 0);
  const outline = `fill="${color}" stroke="rgba(0,0,0,.2)"`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2}" height="${height + 2}" viewBox="-1 -1 ${width + 2} ${height + 2}">` +
    `<path d="${path(shape, width, top)}" ${outline}/>${pieces.join('')}</svg>`
  );
}

function path(shape: BlockShape, w: number, top: number): string {
  const b = top + H;
  const r = 4;
  // The notch on top of stack blocks and the tab underneath that it fits.
  const notchTop = `H12 l4 4 h8 l4 -4`;
  const tabBottom = `H28 l-4 4 h-8 l-4 -4`;
  switch (shape) {
    case 'reporter':
      return `M${H / 2} 0 H${w - H / 2} A${H / 2} ${H / 2} 0 0 1 ${w - H / 2} ${H} H${H / 2} A${H / 2} ${H / 2} 0 0 1 ${H / 2} 0 Z`;
    case 'boolean':
      return `M${H / 2} 0 H${w - H / 2} L${w} ${H / 2} L${w - H / 2} ${H} H${H / 2} L0 ${H / 2} Z`;
    case 'hat':
      return `M0 ${top} C24 -4 64 -4 88 ${top} H${w - r} Q${w} ${top} ${w} ${top + r} V${b - r} Q${w} ${b} ${w - r} ${b} ${tabBottom} H${r} Q0 ${b} 0 ${b - r} Z`;
    case 'cap':
      return `M0 ${r} Q0 0 ${r} 0 ${notchTop} H${w - r} Q${w} 0 ${w} ${r} V${b - r} Q${w} ${b} ${w - r} ${b} H${r} Q0 ${b} 0 ${b - r} Z`;
    default:
      return `M0 ${r} Q0 0 ${r} 0 ${notchTop} H${w - r} Q${w} 0 ${w} ${r} V${b - r} Q${w} ${b} ${w - r} ${b} ${tabBottom} H${r} Q0 ${b} 0 ${b - r} Z`;
  }
}
