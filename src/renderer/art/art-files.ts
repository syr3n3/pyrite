import { artOutputs, DEFAULT_PIXEL_SCALE, scaleOf, withArt } from '@shared/art/costumes';
import { formatArt, MAX_ART_SIZE, newArt, parseArt } from '@shared/art/document';
import { PYRITE_32, paletteFromPixels, parseGpl, parseHex } from '@shared/art/palette';
import { artFromImage, costumeImages, type Rgba } from '@shared/art/render';
import type { CostumeEntry, ProjectSnapshot, TargetRef } from '@shared/project';
import { costumesOf } from '../state/model-actions';
import { onFileSaved, useProjectStore } from '../state/project-store';

// Pixel art files and the pictures they make. Saving an art/*.pyart file writes one PNG per
// frame to assets/art, enlarged by the project's pixel scale, and updates its sprite.

const project = () => useProjectStore.getState();

export const ART_FOLDER = 'art/';
export const isArtPath = (path: string): boolean => /\.pyart$/i.test(path);

export const pixelScaleOf = (snapshot: ProjectSnapshot | null): number =>
  snapshot?.manifest.settings.pixelScale ?? DEFAULT_PIXEL_SCALE;

export async function pngBytes(image: Rgba): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext('2d')?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function decodeImage(bytes: Uint8Array, svg = false): Promise<Rgba> {
  const bitmap = await createImageBitmap(new Blob([bytes.slice()], svg ? { type: 'image/svg+xml' } : {}));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('the picture could not be read.');
  ctx.drawImage(bitmap, 0, 0);
  const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  return { width: bitmap.width, height: bitmap.height, data };
}

export async function readPalette(file: File): Promise<string[]> {
  if (/\.gpl$/i.test(file.name)) return parseGpl(await file.text());
  if (/\.(hex|txt)$/i.test(file.name)) return parseHex(await file.text());
  return paletteFromPixels((await decodeImage(new Uint8Array(await file.arrayBuffer()))).data);
}

export async function exportArt(path: string, text: string): Promise<void> {
  const doc = parseArt(text);
  const scale = pixelScaleOf(project().snapshot);
  const images = costumeImages(doc, scaleOf(doc, scale));
  for (const [i, out] of artOutputs(path, doc).entries()) {
    const image = images[i];
    if (image) await window.pyrite.invoke('project:writeBytes', out.file, await pngBytes(image));
  }
  await project().refresh();
  const sprite = doc.sprite && project().snapshot?.sprites.find((s) => s.name === doc.sprite);
  if (sprite) project().updateSprite(sprite.name, withArt(sprite.data, path, doc, scale));
}

// After the pixel scale changes, every picture is made again at the new size.
export async function exportAllArt(): Promise<void> {
  const snapshot = project().snapshot;
  if (!snapshot) return;
  for (const file of snapshot.files.filter((f) => f.kind === 'art')) {
    const buffer = project().buffers[file.path];
    const text = buffer?.saved ?? (await window.pyrite.invoke('project:readText', file.path));
    if (text) await exportArt(file.path, text);
  }
}

const slug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'art';

export function artPathFor(name: string, existing: string[]): string {
  const base = slug(name);
  const taken = new Set(existing.map((p) => p.toLowerCase()));
  for (let n = 1; ; n++) {
    const path = `${ART_FOLDER}${n === 1 ? base : `${base}-${n}`}.pyart`;
    if (!taken.has(path)) return path;
  }
}

async function createArt(path: string, text: string): Promise<void> {
  await window.pyrite.invoke('project:writeText', path, text);
  await project().refresh();
  await project().openFile(path);
}

export async function newArtFile(name: string, width: number, height: number, sprite?: string): Promise<void> {
  const snapshot = project().snapshot;
  if (!snapshot) return;
  const path = artPathFor(
    name,
    snapshot.files.map((f) => f.path),
  );
  await createArt(path, formatArt(newArt(width, height, [...PYRITE_32], sprite)));
}

// The art file a costume was made from, if it was.
export function artOfCostume(snapshot: ProjectSnapshot, costume: CostumeEntry): string | undefined {
  const m = /^assets\/art\/(.+?)(?:-\d+)?\.png$/.exec(costume.file);
  if (!m) return undefined;
  const path = `${ART_FOLDER}${m[1]}.pyart`;
  return snapshot.files.some((f) => f.path === path) ? path : undefined;
}

// Opens a costume in the art editor: its art file if it came from one, or else a new art
// file made from its picture, which replaces the costume when saved.
export async function editCostumeAsArt(target: TargetRef, index: number): Promise<void> {
  const snapshot = project().snapshot;
  const costume = snapshot && costumesOf(snapshot, target)[index];
  if (!snapshot || !costume) return;
  const existing = artOfCostume(snapshot, costume);
  if (existing) {
    await project().openFile(existing);
    return;
  }
  const bytes = await window.pyrite.invoke('project:readBytes', costume.file);
  const image = await decodeImage(bytes, /\.svg$/i.test(costume.file));
  if (image.width > MAX_ART_SIZE || image.height > MAX_ART_SIZE) {
    throw new Error(
      `pictures up to ${MAX_ART_SIZE} by ${MAX_ART_SIZE} pixels can be drawn on; this one is ${image.width} by ${image.height}.`,
    );
  }
  const doc = artFromImage(image, target.kind === 'sprite' ? target.name : undefined);
  // Drawn at the size the costume was, so it doesn't grow on the stage.
  doc.scale = 1;
  doc.origin = [costume.rotationCenterX, costume.rotationCenterY];
  const path = `${ART_FOLDER}${slug(costume.name)}.pyart`;
  if (snapshot.files.some((f) => f.path === path)) {
    await project().openFile(path);
    return;
  }
  const text = formatArt(doc);
  await createArt(path, text);
  // The costume switches to the art's picture now, so the two are linked from the start.
  await exportArt(path, text);
}

onFileSaved((path, text) => (isArtPath(path) ? exportArt(path, text) : undefined));
