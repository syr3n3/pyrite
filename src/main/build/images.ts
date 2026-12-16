import sharp from 'sharp';

// Turns an image file into what Scratch stores for a costume. Vectors are kept as they
// are. Bitmaps are stored at double resolution, as Scratch does for its own bitmaps, so
// they stay sharp when a sprite is scaled up or the stage runs fullscreen.

export interface PreparedImage {
  bytes: Uint8Array;
  format: 'svg' | 'png' | 'jpg';
  bitmapResolution: 1 | 2;
  // What the costume's rotation centre is multiplied by: 2 for doubled bitmaps.
  scale: 1 | 2;
}

export interface ImageSize {
  width: number;
  height: number;
}

const extensionOf = (file: string) => file.slice(file.lastIndexOf('.') + 1).toLowerCase();

export const isVector = (file: string): boolean => extensionOf(file) === 'svg';

// `alreadyDoubled` is for bitmaps imported from .sb3 files, which are stored that way already.
export async function prepareImage(
  file: string,
  bytes: Uint8Array,
  options: { pixelArt: boolean; alreadyDoubled: boolean },
): Promise<PreparedImage> {
  const ext = extensionOf(file);
  if (ext === 'svg') return { bytes, format: 'svg', bitmapResolution: 1, scale: 1 };
  if (options.alreadyDoubled && (ext === 'png' || ext === 'jpg' || ext === 'jpeg')) {
    return { bytes, format: ext === 'png' ? 'png' : 'jpg', bitmapResolution: 2, scale: 1 };
  }
  // Only the first frame of an animated GIF is read; Scratch costumes don't animate.
  const image = sharp(bytes, { pages: 1 });
  const { width, height } = await image.metadata();
  if (!width || !height) throw new Error(`${file} has no pixels.`);
  const doubled = await image
    .resize(width * 2, height * 2, { kernel: options.pixelArt ? 'nearest' : 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return { bytes: new Uint8Array(doubled), format: 'png', bitmapResolution: 2, scale: 2 };
}

// The size the costume is shown at, used for the default rotation centre.
export async function imageSize(bytes: Uint8Array): Promise<ImageSize> {
  const { width, height } = await sharp(bytes, { pages: 1 }).metadata();
  if (!width || !height) throw new Error('The image has no pixels.');
  return { width, height };
}
