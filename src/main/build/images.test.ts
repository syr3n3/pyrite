import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { imageSize, prepareImage } from './images';

// A 2x1 PNG: a red pixel then a blue one.
async function twoPixels(format: 'png' | 'gif' = 'png'): Promise<Uint8Array> {
  const raw = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);
  const image = sharp(raw, { raw: { width: 2, height: 1, channels: 4 } });
  return new Uint8Array(await (format === 'png' ? image.png() : image.gif()).toBuffer());
}

async function pixels(bytes: Uint8Array) {
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  return { data: [...data], width: info.width, height: info.height, channels: info.channels };
}

describe('prepareImage', () => {
  it('keeps SVG as it is', async () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    const prepared = await prepareImage('a.svg', svg, { pixelArt: false, alreadyDoubled: false });
    expect(prepared).toMatchObject({ format: 'svg', bitmapResolution: 1, scale: 1 });
    expect(prepared.bytes).toBe(svg);
  });

  it('doubles bitmaps, with hard edges in pixel-art mode', async () => {
    const prepared = await prepareImage('a.png', await twoPixels(), { pixelArt: true, alreadyDoubled: false });
    expect(prepared).toMatchObject({ format: 'png', bitmapResolution: 2, scale: 2 });
    const out = await pixels(prepared.bytes);
    expect([out.width, out.height]).toEqual([4, 2]);
    const px = (x: number, y: number) => out.data.slice((y * 4 + x) * out.channels, (y * 4 + x) * out.channels + 3);
    expect(px(0, 0)).toEqual([255, 0, 0]);
    expect(px(1, 1)).toEqual([255, 0, 0]);
    expect(px(2, 0)).toEqual([0, 0, 255]);
    expect(px(3, 1)).toEqual([0, 0, 255]);
  });

  it('converts GIFs to PNG', async () => {
    const prepared = await prepareImage('a.gif', await twoPixels('gif'), { pixelArt: false, alreadyDoubled: false });
    expect(prepared.format).toBe('png');
    expect((await pixels(prepared.bytes)).width).toBe(4);
  });

  it('leaves bitmaps from .sb3 files alone', async () => {
    const png = await twoPixels();
    const prepared = await prepareImage('a.png', png, { pixelArt: false, alreadyDoubled: true });
    expect(prepared).toMatchObject({ format: 'png', bitmapResolution: 2, scale: 1 });
    expect(prepared.bytes).toBe(png);
  });
});

describe('imageSize', () => {
  it('reads bitmap sizes and refuses non-images', async () => {
    expect(await imageSize(await twoPixels())).toEqual({ width: 2, height: 1 });
    await expect(imageSize(new TextEncoder().encode('not an image'))).rejects.toThrow();
  });
});
