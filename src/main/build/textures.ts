import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { PLAIN_TEXTURE, STRIPS_PER_TEXTURE, STRIP_WIDTHS, TEXELS, parseStripFile, type TextureTables } from '@shared/libraries/sector3d';
import { LIGHT_BANDS } from '@shared/levels/format';
import { shaded } from '@shared/levels/build';

// Cuts wall textures into the costumes and colour tables the sector3d library draws with.

// Red, green and blue for each texel, row by row from the top.
type Texels = Uint8Array;

const STRIP_WIDTH = 96;
const STRIP_HEIGHT = 512;

async function readTexture(bytes: Uint8Array): Promise<Texels> {
  const pixels = await sharp(bytes, { pages: 1 })
    .resize(TEXELS, TEXELS, { fit: 'fill', kernel: 'nearest' })
    .flatten()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
  return new Uint8Array(pixels);
}

// Grey blocks with darker joints.
function plainTexture(): Texels {
  const texels = new Uint8Array(TEXELS * TEXELS * 3);
  for (let i = 0; i < TEXELS * TEXELS; i++) {
    const joint = i % 16 === 15 || Math.floor(i / TEXELS) % 16 === 15;
    texels.fill(joint ? 70 : 130, i * 3, i * 3 + 3);
  }
  return texels;
}

const texel = (texels: Texels, column: number, row: number): [number, number, number] => {
  const at = (row * TEXELS + column) * 3;
  return [texels[at] as number, texels[at + 1] as number, texels[at + 2] as number];
};

// The colour of every texel in every light band, and the average of every column.
export function textureTables(textures: Texels[]): TextureTables {
  const colors: number[] = [];
  const averages: number[] = [];
  for (const texels of textures) {
    for (let band = 0; band < LIGHT_BANDS; band++) {
      for (let column = 0; column < TEXELS; column++) {
        const sum = [0, 0, 0];
        for (let row = 0; row < TEXELS; row++) {
          const color = shaded(...texel(texels, column, row), band);
          colors.push(color);
          [color >> 16, (color >> 8) & 255, color & 255].forEach((v, i) => (sum[i] = (sum[i] as number) + v));
        }
        const [r, g, b] = sum.map((v) => Math.floor(v / TEXELS)) as [number, number, number];
        averages.push(r * 65536 + g * 256 + b);
      }
    }
  }
  return { colors, averages };
}

// One texel column, stretched to a strip of the given width in the middle of a clear image.
async function stripImage(texels: Texels, column: number, width: number): Promise<Uint8Array> {
  const across = STRIP_WIDTHS[width] as number;
  const pixels = Buffer.alloc(STRIP_WIDTH * STRIP_HEIGHT * 4);
  const left = (STRIP_WIDTH - across) / 2;
  for (let y = 0; y < STRIP_HEIGHT; y++) {
    const color = [...texel(texels, column, Math.floor((y * TEXELS) / STRIP_HEIGHT)), 255];
    for (let x = left; x < left + across; x++) pixels.set(color, (y * STRIP_WIDTH + x) * 4);
  }
  const png = await sharp(pixels, { raw: { width: STRIP_WIDTH, height: STRIP_HEIGHT, channels: 4 } })
    .png({ compressionLevel: 9, palette: true })
    .toBuffer();
  return new Uint8Array(png);
}

interface Cut {
  texels: Texels;
  strips: Uint8Array[];
}

async function cut(texels: Texels): Promise<Cut> {
  const strips = Array.from({ length: STRIPS_PER_TEXTURE }, (_, i) =>
    stripImage(texels, Math.floor(i / STRIP_WIDTHS.length), i % STRIP_WIDTHS.length),
  );
  return { texels, strips: await Promise.all(strips) };
}

// Textures that were cut before, by the hash of their file, so pressing Play again is quick.
const KEEP = 64;
const cuts = new Map<string, Promise<Cut>>();

// The textures of one build, by file.
export class TextureSet {
  constructor(private readonly read: (file: string) => Uint8Array) {}

  private cut(file: string): Promise<Cut> {
    const plain = file === PLAIN_TEXTURE;
    const bytes = plain ? new Uint8Array() : this.read(file);
    const key = createHash('md5').update(bytes).digest('hex');
    const known = cuts.get(key);
    if (known) return known;
    const cutting = plain ? cut(plainTexture()) : readTexture(bytes).then(cut);
    cuts.set(key, cutting);
    // One that can't be read may be fixed by the next build.
    cutting.catch(() => cuts.delete(key));
    for (const old of cuts.keys()) {
      if (cuts.size <= KEEP) break;
      cuts.delete(old);
    }
    return cutting;
  }

  async texels(file: string): Promise<Texels> {
    return (await this.cut(file)).texels;
  }

  // The image of a strip costume, or null for other files.
  async strip(file: string): Promise<Uint8Array | null> {
    const strip = parseStripFile(file);
    if (!strip) return null;
    const { strips } = await this.cut(strip.texture);
    return strips[strip.column * STRIP_WIDTHS.length + strip.width] ?? null;
  }
}
