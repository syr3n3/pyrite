import sharp from 'sharp';
import { parseTileFile, type TilesetPicture } from '@shared/libraries/tilemap';

// Cuts tileset pictures into the tile costumes the tilemap library stamps.

interface Decoded {
  width: number;
  height: number;
  pixels: Buffer;
}

export class TileSet {
  private decoded = new Map<string, Promise<Decoded>>();

  constructor(private readonly readFile: (file: string) => Uint8Array) {}

  private decode(image: string): Promise<Decoded> {
    let found = this.decoded.get(image);
    if (!found) {
      found = sharp(this.readFile(image), { pages: 1 })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
        .then(({ data, info }) => ({ width: info.width, height: info.height, pixels: data }));
      this.decoded.set(image, found);
    }
    return found;
  }

  // How many tiles the picture holds, and which have something in them.
  async picture(image: string, tileSize: number): Promise<TilesetPicture> {
    const { width, height, pixels } = await this.decode(image);
    const columns = Math.floor(width / tileSize);
    const rows = Math.floor(height / tileSize);
    const filled = Array.from({ length: columns * rows }, (_v, tile) => {
      const left = (tile % columns) * tileSize;
      const top = Math.floor(tile / columns) * tileSize;
      for (let y = top; y < top + tileSize; y++) {
        for (let x = left; x < left + tileSize; x++) if ((pixels[(y * width + x) * 4 + 3] as number) > 0) return true;
      }
      return false;
    });
    return { columns, rows, filled };
  }

  // The PNG for a tile costume, or null for other files.
  async tile(file: string): Promise<Uint8Array | null> {
    const tile = parseTileFile(file);
    if (!tile) return null;
    const { width, pixels } = await this.decode(tile.image);
    const columns = Math.floor(width / tile.tileSize);
    const left = (tile.tile % columns) * tile.tileSize;
    const top = Math.floor(tile.tile / columns) * tile.tileSize;
    const size = tile.tileSize * tile.scale;
    const out = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const from = ((top + Math.floor(y / tile.scale)) * width + left + Math.floor(x / tile.scale)) * 4;
        pixels.copy(out, (y * size + x) * 4, from, from + 4);
      }
    }
    return new Uint8Array(await sharp(out, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer());
  }
}
