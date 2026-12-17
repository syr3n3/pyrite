// Pixel art documents: the .pyart files the art editor opens. Pixels are palette indexes,
// so loading another palette of the same length recolours the art. Index 0 is see-through.
//
// The file is JSON. Each layer of each frame is run-length encoded as [count, index, ...]
// pairs, row by row from the top left, which keeps big empty areas small.

export const ART_FORMAT = 1;
export const MAX_ART_SIZE = 256;
export const MAX_PALETTE = 255;
export const TRANSPARENT = 0;
export const DEFAULT_DURATION = 125;

export interface ArtLayer {
  name: string;
  visible: boolean;
  // 0 to 100.
  opacity: number;
}

export interface ArtFrame {
  // How long the frame shows, in milliseconds.
  duration: number;
  // One per layer, in the same order: width * height palette indexes.
  pixels: Uint8Array[];
}

export interface ArtDocument {
  width: number;
  height: number;
  // "#rrggbb" colours for indexes 1 and up.
  palette: string[];
  layers: ArtLayer[];
  frames: ArtFrame[];
  // The sprite whose costumes this art makes, if any.
  sprite?: string;
  // The rotation centre, in art pixels. The middle when left out.
  origin?: [number, number];
  // How many screen pixels across each art pixel is, when not the project's pixel scale.
  scale?: number;
}

export class ArtFormatError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const HEX = /^#[0-9a-f]{6}$/i;

export function blankPixels(doc: Pick<ArtDocument, 'width' | 'height'>): Uint8Array {
  return new Uint8Array(doc.width * doc.height);
}

export function newArt(width: number, height: number, palette: string[], sprite?: string): ArtDocument {
  const doc: ArtDocument = {
    width,
    height,
    palette: [...palette],
    layers: [{ name: 'Layer 1', visible: true, opacity: 100 }],
    frames: [],
  };
  doc.frames.push({ duration: DEFAULT_DURATION, pixels: [blankPixels(doc)] });
  if (sprite) doc.sprite = sprite;
  return doc;
}

export function encodeRuns(pixels: Uint8Array): number[] {
  const out: number[] = [];
  let i = 0;
  while (i < pixels.length) {
    const value = pixels[i] as number;
    let n = 1;
    while (i + n < pixels.length && pixels[i + n] === value) n++;
    out.push(n, value);
    i += n;
  }
  return out;
}

export function decodeRuns(runs: unknown, size: number, where: string): Uint8Array {
  if (!Array.isArray(runs) || runs.length % 2) throw new ArtFormatError(`${where} should be pairs of numbers.`);
  const pixels = new Uint8Array(size);
  let at = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const n = runs[i];
    const value = runs[i + 1];
    if (!Number.isInteger(n) || !Number.isInteger(value) || (n as number) < 1 || (value as number) < 0) {
      throw new ArtFormatError(`${where} has a run that isn't two whole numbers.`);
    }
    if (at + (n as number) > size) throw new ArtFormatError(`${where} has more pixels than the picture.`);
    pixels.fill(value as number, at, at + (n as number));
    at += n as number;
  }
  if (at !== size) throw new ArtFormatError(`${where} has ${at} pixels, not ${size}.`);
  return pixels;
}

export function parseArt(text: string): ArtDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ArtFormatError("This isn't a pixel art file: it isn't JSON.");
  }
  if (!isObject(raw)) throw new ArtFormatError("This isn't a pixel art file.");
  const width = raw['width'];
  const height = raw['height'];
  const sizeOk = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_ART_SIZE;
  if (!sizeOk(width) || !sizeOk(height)) {
    throw new ArtFormatError(`The width and height should be whole numbers from 1 to ${MAX_ART_SIZE}.`);
  }
  const palette = raw['palette'];
  if (!Array.isArray(palette) || palette.length > MAX_PALETTE || !palette.every((c) => HEX.test(String(c)))) {
    throw new ArtFormatError(`The palette should be up to ${MAX_PALETTE} colours written like "#ff8800".`);
  }
  const rawLayers = raw['layers'];
  if (!Array.isArray(rawLayers) || !rawLayers.length) throw new ArtFormatError('The picture needs a layer.');
  const layers = rawLayers.map((l, i): ArtLayer => {
    if (!isObject(l)) throw new ArtFormatError(`Layer ${i + 1} should be an object.`);
    const opacity = Number(l['opacity'] ?? 100);
    return {
      name: typeof l['name'] === 'string' ? l['name'] : `Layer ${i + 1}`,
      visible: l['visible'] !== false,
      opacity: Number.isFinite(opacity) ? Math.max(0, Math.min(100, opacity)) : 100,
    };
  });
  const rawFrames = raw['frames'];
  if (!Array.isArray(rawFrames) || !rawFrames.length) throw new ArtFormatError('The picture needs a frame.');
  const size = (width as number) * (height as number);
  const frames = rawFrames.map((f, i): ArtFrame => {
    if (!isObject(f)) throw new ArtFormatError(`Frame ${i + 1} should be an object.`);
    const cells = f['layers'];
    if (!Array.isArray(cells) || cells.length !== layers.length) {
      throw new ArtFormatError(`Frame ${i + 1} should have one entry for each of the ${layers.length} layers.`);
    }
    const duration = Number(f['duration'] ?? DEFAULT_DURATION);
    const pixels = cells.map((c, j) => {
      const decoded = decodeRuns(c, size, `Frame ${i + 1}, layer ${j + 1}`);
      if (decoded.some((p) => p > palette.length)) {
        throw new ArtFormatError(`Frame ${i + 1}, layer ${j + 1} uses a colour the palette doesn't have.`);
      }
      return decoded;
    });
    return { duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : DEFAULT_DURATION, pixels };
  });
  const doc: ArtDocument = {
    width: width as number,
    height: height as number,
    palette: palette.map((c) => String(c).toLowerCase()),
    layers,
    frames,
  };
  if (typeof raw['sprite'] === 'string' && raw['sprite']) doc.sprite = raw['sprite'];
  const scale = raw['scale'];
  if (Number.isInteger(scale) && (scale as number) >= 1 && (scale as number) <= 4) doc.scale = scale as number;
  const origin = raw['origin'];
  if (Array.isArray(origin) && origin.length === 2 && origin.every((n) => Number.isFinite(n))) {
    doc.origin = [Number(origin[0]), Number(origin[1])];
  }
  return doc;
}

// One line per frame layer keeps the file readable and diffs small.
export function formatArt(doc: ArtDocument): string {
  const head: Record<string, unknown> = { format: ART_FORMAT, width: doc.width, height: doc.height };
  if (doc.sprite) head['sprite'] = doc.sprite;
  if (doc.origin) head['origin'] = doc.origin;
  if (doc.scale) head['scale'] = doc.scale;
  const lines = [
    '{',
    ...Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`),
    `  "palette": ${JSON.stringify(doc.palette)},`,
    `  "layers": [`,
    doc.layers.map((l) => `    ${JSON.stringify(l)}`).join(',\n'),
    '  ],',
    '  "frames": [',
    doc.frames
      .map(
        (f) =>
          `    {"duration": ${f.duration}, "layers": [\n${f.pixels
            .map((p) => `      ${JSON.stringify(encodeRuns(p))}`)
            .join(',\n')}\n    ]}`,
      )
      .join(',\n'),
    '  ]',
    '}',
    '',
  ];
  return lines.join('\n');
}

export function cloneArt(doc: ArtDocument): ArtDocument {
  return {
    ...doc,
    palette: [...doc.palette],
    layers: doc.layers.map((l) => ({ ...l })),
    frames: doc.frames.map((f) => ({ duration: f.duration, pixels: f.pixels.map((p) => p.slice()) })),
    ...(doc.origin && { origin: [...doc.origin] as [number, number] }),
  };
}

export function originOf(doc: ArtDocument): [number, number] {
  return doc.origin ?? [doc.width / 2, doc.height / 2];
}
