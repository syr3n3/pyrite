import { MAX_PALETTE, type ArtDocument } from './document';

// Pyrite's own 32 colours, used by the templates. Dark to light along each ramp, with
// shadows that lean cool and highlights that lean warm.
export const PYRITE_32: readonly string[] = [
  // Neutrals, from the outline colour to white.
  '#1a1423',
  '#372a3f',
  '#5d5466',
  '#8b8794',
  '#c3c1c9',
  '#f4f0e8',
  // Reds and pinks.
  '#5e1f33',
  '#a8323e',
  '#e5534b',
  '#f59b8a',
  '#f2bcd0',
  // Browns, oranges and yellows.
  '#4a2c24',
  '#7d4a32',
  '#b6703f',
  '#e89b4c',
  '#f6c766',
  '#fbe9a0',
  // Skin.
  '#f3c5a0',
  '#c58b66',
  // Greens.
  '#1f3d2f',
  '#2f6b3a',
  '#4f9d43',
  '#8ccc55',
  '#cdea8c',
  // Teals and blues.
  '#1c4a57',
  '#2b8a8c',
  '#5ccbbf',
  '#1d2a5c',
  '#2f53a3',
  '#4f8fe0',
  '#93c6f4',
  // Purple.
  '#6a3c9a',
];

export class PaletteError extends Error {}

const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

export const rgbOf = (color: string): [number, number, number] => [
  parseInt(color.slice(1, 3), 16),
  parseInt(color.slice(3, 5), 16),
  parseInt(color.slice(5, 7), 16),
];

function checked(colors: string[], what: string): string[] {
  const unique = [...new Set(colors)];
  if (!unique.length) throw new PaletteError(`${what} has no colours.`);
  if (unique.length > MAX_PALETTE) throw new PaletteError(`${what} has more than ${MAX_PALETTE} colours.`);
  return unique;
}

// GIMP and Aseprite palettes: "R G B name" lines after a "GIMP Palette" header.
export function parseGpl(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (!/^GIMP Palette/i.test(lines[0]?.trim() ?? ''))
    throw new PaletteError('This .gpl file has no "GIMP Palette" header.');
  const colors: string[] = [];
  for (const line of lines.slice(1)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)/.exec(line);
    if (m) colors.push(hex(Number(m[1]), Number(m[2]), Number(m[3])));
  }
  return checked(colors, 'This palette');
}

// One colour per line, like "ff8800", as Lospec shares them.
export function parseHex(text: string): string[] {
  const colors = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^#/, ''))
    .filter((l) => /^[0-9a-f]{6}$/i.test(l))
    .map((l) => `#${l.toLowerCase()}`);
  return checked(colors, 'This palette');
}

// The colours of an image, in the order they first appear, for palettes saved as a strip of
// swatches. See-through pixels are skipped.
export function paletteFromPixels(rgba: Uint8Array | Uint8ClampedArray): string[] {
  const colors: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rgba.length; i += 4) {
    if ((rgba[i + 3] as number) < 128) continue;
    const c = hex(rgba[i] as number, rgba[i + 1] as number, rgba[i + 2] as number);
    if (seen.has(c)) continue;
    seen.add(c);
    colors.push(c);
    if (colors.length > MAX_PALETTE) break;
  }
  return checked(colors, 'This image');
}

export function formatGpl(name: string, colors: readonly string[]): string {
  const rows = colors.map((c) => {
    const [r, g, b] = rgbOf(c);
    return `${String(r).padStart(3)} ${String(g).padStart(3)} ${String(b).padStart(3)}\t${c}`;
  });
  return `GIMP Palette\nName: ${name}\n#\n${rows.join('\n')}\n`;
}

// The index in `palette` (counting from 1) of the colour closest to `color`.
export function nearestIndex(palette: readonly string[], color: string): number {
  const [r, g, b] = rgbOf(color);
  let best = 1;
  let bestDistance = Infinity;
  palette.forEach((c, i) => {
    const [pr, pg, pb] = rgbOf(c);
    // Weighted for how eyes see green most and blue least.
    const d = 2 * (pr - r) ** 2 + 4 * (pg - g) ** 2 + 3 * (pb - b) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = i + 1;
    }
  });
  return best;
}

// Puts a new palette in place of the old one, colour for colour, which recolours the art.
// Pixels using colours the new palette doesn't reach take its closest colour instead.
export function swapPalette(doc: ArtDocument, palette: string[]): ArtDocument {
  const remap = new Uint8Array(doc.palette.length + 1);
  doc.palette.forEach((c, i) => {
    remap[i + 1] = i < palette.length ? i + 1 : nearestIndex(palette, c);
  });
  return {
    ...doc,
    palette: [...palette],
    frames: doc.frames.map((f) => ({ ...f, pixels: f.pixels.map((p) => p.map((v) => remap[v] as number)) })),
  };
}
