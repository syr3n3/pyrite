import { describe, expect, it } from 'vitest';
import { defaultSprite } from '../project';
import { artAnimation, artCostumes, withArt } from './costumes';
import { ArtFormatError, decodeRuns, encodeRuns, formatArt, newArt, parseArt, type ArtDocument } from './document';
import { drawEllipse, drawLine, drawRect, floodFill, lift, linePoints, place, setPixel, type Grid } from './draw';
import { PYRITE_32, PaletteError, formatGpl, parseGpl, parseHex, paletteFromPixels, swapPalette } from './palette';
import { artFromImage, enlarge, flatten } from './render';

const grid = (width: number, height: number): Grid => ({ width, height, pixels: new Uint8Array(width * height) });
// The grid as rows of characters: "." for see-through, digits for colours.
const picture = (g: Grid) =>
  Array.from({ length: g.height }, (_r, y) =>
    [...g.pixels.slice(y * g.width, (y + 1) * g.width)].map((v) => (v ? String(v) : '.')).join(''),
  );

describe('pixel art files', () => {
  it('has 32 different colours in its own palette', () => {
    expect(new Set(PYRITE_32).size).toBe(32);
  });

  it('packs runs of the same colour', () => {
    const pixels = new Uint8Array([0, 0, 0, 3, 3, 1]);
    expect(encodeRuns(pixels)).toEqual([3, 0, 2, 3, 1, 1]);
    expect(decodeRuns(encodeRuns(pixels), 6, 'x')).toEqual(pixels);
    expect(() => decodeRuns([7, 0], 6, 'Frame 1')).toThrow(/more pixels/);
  });

  it('reads back what it writes', () => {
    const doc = newArt(4, 3, PYRITE_32.slice(0, 4), 'Hero');
    doc.layers.push({ name: 'Shading', visible: false, opacity: 50 });
    doc.frames[0]?.pixels.push(new Uint8Array(12).fill(2));
    doc.frames.push({ duration: 200, pixels: [new Uint8Array(12).fill(1), new Uint8Array(12)] });
    doc.origin = [2, 3];
    const text = formatArt(doc);
    expect(parseArt(text)).toEqual(doc);
    expect(formatArt(parseArt(text))).toBe(text);
  });

  it('says what is wrong with a broken file', () => {
    const doc = JSON.parse(formatArt(newArt(2, 2, ['#000000'])));
    expect(() => parseArt('nope')).toThrow(ArtFormatError);
    expect(() => parseArt(JSON.stringify({ ...doc, width: 999 }))).toThrow(/1 to 256/);
    expect(() => parseArt(JSON.stringify({ ...doc, palette: ['red'] }))).toThrow(/#ff8800/);
    const tooBright = { ...doc, frames: [{ duration: 100, layers: [[4, 5]] }] };
    expect(() => parseArt(JSON.stringify(tooBright))).toThrow(/colour the palette doesn't have/);
  });
});

describe('drawing', () => {
  it('draws lines with no doubled corners', () => {
    expect(linePoints({ x: 0, y: 0 }, { x: 3, y: 1 })).toHaveLength(4);
    const g = grid(5, 3);
    drawLine(g, { x: 0, y: 0 }, { x: 4, y: 2 }, 1);
    expect(picture(g)).toEqual(['1....', '.11..', '...11']);
  });

  it('mirrors across and down', () => {
    const g = grid(4, 2);
    setPixel(g, 0, 0, 2, { x: true, y: true });
    expect(picture(g)).toEqual(['2..2', '2..2']);
  });

  it('draws rectangles and ellipses, outlined or filled', () => {
    const r = grid(4, 3);
    drawRect(r, { x: 0, y: 0, width: 4, height: 3 }, 1, false);
    expect(picture(r)).toEqual(['1111', '1..1', '1111']);
    const e = grid(7, 7);
    drawEllipse(e, { x: 0, y: 0, width: 7, height: 7 }, 1, false);
    expect(picture(e)).toEqual(['..111..', '.1...1.', '1.....1', '1.....1', '1.....1', '.1...1.', '..111..']);
    const filled = grid(5, 3);
    drawEllipse(filled, { x: 0, y: 0, width: 5, height: 3 }, 2, true);
    expect(picture(filled)).toEqual(['.222.', '22222', '.222.']);
  });

  it('fills through edges but not corners', () => {
    const g = grid(4, 4);
    drawLine(g, { x: 0, y: 2 }, { x: 2, y: 0 }, 1);
    floodFill(g, { x: 3, y: 3 }, 2);
    expect(picture(g)).toEqual(['..12', '.122', '1222', '2222']);
  });

  it('moves a lifted piece without wiping what is under its see-through pixels', () => {
    const g = grid(4, 2);
    g.pixels.set([1, 0, 0, 3, 0, 0, 0, 3]);
    const piece = lift(g, { x: 0, y: 0, width: 2, height: 2 });
    place(g, piece, { x: 2, y: 0 });
    expect(picture(g)).toEqual(['..13', '...3']);
  });
});

describe('palettes', () => {
  it('reads GIMP palettes and hex lists', () => {
    const gpl = formatGpl('Test', ['#ff8800', '#000000']);
    expect(parseGpl(gpl)).toEqual(['#ff8800', '#000000']);
    expect(parseHex('FF8800\n#000000\n\nnot a colour')).toEqual(['#ff8800', '#000000']);
    expect(() => parseGpl('just text')).toThrow(PaletteError);
  });

  it('reads the swatches of a palette image in order', () => {
    const strip = new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0]);
    expect(paletteFromPixels(strip)).toEqual(['#ff0000', '#0000ff']);
  });

  it('recolours art by swapping its palette', () => {
    const doc = newArt(3, 1, ['#000000', '#ffffff', '#ff0000']);
    doc.frames[0]?.pixels[0]?.set([1, 2, 3]);
    const swapped = swapPalette(doc, ['#111111', '#eeeeee']);
    expect(swapped.palette).toEqual(['#111111', '#eeeeee']);
    // Red is past the end of the new palette, so it takes the closer of the two.
    expect([...(swapped.frames[0]?.pixels[0] ?? [])]).toEqual([1, 2, 1]);
  });
});

describe('art as pictures', () => {
  const twoColours = () => {
    const doc = newArt(2, 1, ['#ff0000', '#0000ff']);
    doc.frames[0]?.pixels[0]?.set([1, 2]);
    return doc;
  };

  it('stacks layers with their opacity, skipping hidden ones', () => {
    const doc = twoColours();
    doc.layers.push({ name: 'top', visible: true, opacity: 50 }, { name: 'hidden', visible: false, opacity: 100 });
    doc.frames[0]?.pixels.push(new Uint8Array([2, 0]), new Uint8Array([1, 1]));
    expect([...flatten(doc, 0).data]).toEqual([128, 0, 128, 255, 0, 0, 255, 255]);
  });

  it('enlarges with hard edges', () => {
    const big = enlarge(flatten(twoColours(), 0), 2);
    expect([big.width, big.height]).toEqual([4, 2]);
    const reds = [...big.data].filter((_v, i) => i % 4 === 0);
    expect(reds).toEqual([255, 255, 0, 0, 255, 255, 0, 0]);
  });

  it('turns a picture into art and back', () => {
    const image = flatten(twoColours(), 0);
    const doc = artFromImage(image);
    expect(flatten(doc, 0).data).toEqual(image.data);
  });
});

describe('art as costumes', () => {
  const walk = (): ArtDocument => {
    const doc = newArt(16, 24, PYRITE_32 as string[], 'Hero');
    doc.origin = [8, 24];
    doc.frames.push({ duration: 250, pixels: [new Uint8Array(16 * 24)] });
    return doc;
  };

  it('makes a costume for each frame, enlarged by the pixel scale', () => {
    expect(artCostumes('art/walk.pyart', walk(), 2)).toEqual([
      { name: 'walk-1', file: 'assets/art/walk-1.png', rotationCenterX: 16, rotationCenterY: 48, pixelArt: true },
      { name: 'walk-2', file: 'assets/art/walk-2.png', rotationCenterX: 16, rotationCenterY: 48, pixelArt: true },
    ]);
    const still = newArt(8, 8, ['#000000']);
    expect(artCostumes('art/rock.pyart', still, 3)[0]).toMatchObject({ name: 'rock', rotationCenterX: 12 });
  });

  it('shows longer frames for longer in the animation', () => {
    expect(artAnimation('art/walk.pyart', walk())).toEqual({
      name: 'walk',
      frames: ['walk-1', 'walk-2', 'walk-2'],
      fps: 8,
      mode: 'loop',
    });
  });

  it('updates a sprite in place when saved again', () => {
    const sprite = defaultSprite([{ name: 'pyro', file: 'pyro.svg', rotationCenterX: 0, rotationCenterY: 0 }]);
    const once = withArt(sprite, 'art/walk.pyart', walk(), 2);
    expect(once.costumes.map((c) => c.name)).toEqual(['pyro', 'walk-1', 'walk-2']);
    const playOnce = { ...once, animations: once.animations?.map((a) => ({ ...a, mode: 'once' as const })) };
    const again = withArt(playOnce, 'art/walk.pyart', walk(), 3);
    expect(again.costumes.map((c) => c.name)).toEqual(['pyro', 'walk-1', 'walk-2']);
    expect(again.costumes[1]?.rotationCenterX).toBe(24);
    expect(again.animations).toHaveLength(1);
    expect(again.animations?.[0]?.mode).toBe('once');
  });
});
