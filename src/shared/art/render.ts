import { MAX_PALETTE, newArt, type ArtDocument } from './document';
import { nearestIndex, rgbOf } from './palette';

// Turning art into pictures, and pictures into art. Pictures here are RGBA bytes, four per
// pixel, row by row, so the same code works in the app and in Node.

export interface Rgba {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

// The frame as the game shows it: visible layers stacked bottom first, with their opacity.
export function flatten(doc: ArtDocument, frame: number): Rgba {
  const out = new Uint8ClampedArray(doc.width * doc.height * 4);
  const colors = doc.palette.map(rgbOf);
  const pixels = doc.frames[frame]?.pixels ?? [];
  doc.layers.forEach((layer, l) => {
    const layerPixels = pixels[l];
    if (!layer.visible || !layerPixels || layer.opacity <= 0) return;
    const alpha = layer.opacity / 100;
    for (let i = 0; i < layerPixels.length; i++) {
      const v = layerPixels[i] as number;
      if (!v) continue;
      const [r, g, b] = colors[v - 1] ?? [0, 0, 0];
      const o = i * 4;
      const below = (out[o + 3] as number) / 255;
      const total = alpha + below * (1 - alpha);
      const mix = (top: number, under: number) => (top * alpha + under * below * (1 - alpha)) / total;
      out[o] = mix(r, out[o] as number);
      out[o + 1] = mix(g, out[o + 1] as number);
      out[o + 2] = mix(b, out[o + 2] as number);
      out[o + 3] = total * 255;
    }
  });
  return { width: doc.width, height: doc.height, data: out };
}

// Each pixel becomes a scale x scale block, so the picture stays sharp when Scratch draws it.
export function enlarge(image: Rgba, scale: number): Rgba {
  if (scale === 1) return image;
  const width = image.width * scale;
  const height = image.height * scale;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = Math.floor(y / scale) * image.width;
    for (let x = 0; x < width; x++) {
      const s = (from + Math.floor(x / scale)) * 4;
      const d = (y * width + x) * 4;
      data[d] = image.data[s] as number;
      data[d + 1] = image.data[s + 1] as number;
      data[d + 2] = image.data[s + 2] as number;
      data[d + 3] = image.data[s + 3] as number;
    }
  }
  return { width, height, data };
}

const hex = (data: ArrayLike<number>, o: number) =>
  `#${[data[o], data[o + 1], data[o + 2]].map((v) => (v as number).toString(16).padStart(2, '0')).join('')}`;

// Art from pictures of the same size, one frame each, such as a costume opened in the art
// editor or frames cut from a sprite sheet. Their colours become one palette; past 255
// colours, the rarer ones take the nearest of the common ones.
export function artFromImages(images: Rgba[], sprite?: string): ArtDocument {
  const first = images[0];
  if (!first) throw new Error('There are no pictures to make art from.');
  const counts = new Map<string, number>();
  for (const image of images) {
    for (let o = 0; o < image.data.length; o += 4) {
      if ((image.data[o + 3] as number) < 128) continue;
      const c = hex(image.data, o);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  }
  const palette = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_PALETTE)
    .map(([c]) => c);
  const index = new Map(palette.map((c, i) => [c, i + 1]));
  const doc = newArt(first.width, first.height, palette, sprite);
  const duration = doc.frames[0]?.duration as number;
  doc.frames = images.map((image) => {
    const pixels = new Uint8Array(first.width * first.height);
    for (let i = 0; i < pixels.length; i++) {
      const o = i * 4;
      if ((image.data[o + 3] as number) < 128) continue;
      const c = hex(image.data, o);
      pixels[i] = index.get(c) ?? nearestIndex(palette, c);
    }
    return { duration, pixels: [pixels] };
  });
  return doc;
}

export const artFromImage = (image: Rgba, sprite?: string): ArtDocument => artFromImages([image], sprite);

// The frames as costume pictures for a project, enlarged by its pixel scale.
export function costumeImages(doc: ArtDocument, scale: number): Rgba[] {
  return doc.frames.map((_f, i) => enlarge(flatten(doc, i), scale));
}
