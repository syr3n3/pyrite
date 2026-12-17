import { MAX_ANIMATION_FPS, type AnimationEntry, type CostumeEntry, type SpriteData } from '../project';
import { originOf, type ArtDocument } from './document';

// What saving a .pyart file makes: one picture per frame in assets/art, and, when the art
// belongs to a sprite, costumes of that name and an animation for more than one frame.

export const PIXEL_SCALES = [1, 2, 3, 4] as const;
export type PixelScale = (typeof PIXEL_SCALES)[number];
export const DEFAULT_PIXEL_SCALE: PixelScale = 2;

export interface ArtOutput {
  name: string;
  file: string;
  frame: number;
}

export const artName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.pyart$/i, '');

export function artOutputs(path: string, doc: ArtDocument): ArtOutput[] {
  const base = artName(path);
  if (doc.frames.length === 1) return [{ name: base, file: `assets/art/${base}.png`, frame: 0 }];
  return doc.frames.map((_f, i) => ({ name: `${base}-${i + 1}`, file: `assets/art/${base}-${i + 1}.png`, frame: i }));
}

// The file's own scale, or else the project's.
export const scaleOf = (doc: ArtDocument, projectScale: number): number => doc.scale ?? projectScale;

export function artCostumes(path: string, doc: ArtDocument, projectScale: number): CostumeEntry[] {
  const scale = scaleOf(doc, projectScale);
  const [ox, oy] = originOf(doc);
  return artOutputs(path, doc).map((o) => ({
    name: o.name,
    file: o.file,
    rotationCenterX: ox * scale,
    rotationCenterY: oy * scale,
    pixelArt: true,
  }));
}

// Animations play every frame for the same time, so a longer frame is shown more than once.
export function artAnimation(path: string, doc: ArtDocument, mode: AnimationEntry['mode'] = 'loop'): AnimationEntry {
  const names = artOutputs(path, doc).map((o) => o.name);
  const step = Math.max(1000 / MAX_ANIMATION_FPS, Math.min(...doc.frames.map((f) => f.duration)));
  const frames = doc.frames.flatMap((f, i) =>
    Array.from({ length: Math.max(1, Math.round(f.duration / step)) }, () => names[i] as string),
  );
  return { name: artName(path), frames, fps: Math.round((1000 / step) * 100) / 100, mode };
}

// The sprite with this art's costumes and animation in it. Costumes it already has keep
// their place; an animation it already has keeps how it plays.
export function withArt(sprite: SpriteData, path: string, doc: ArtDocument, scale: number): SpriteData {
  const costumes = [...sprite.costumes];
  for (const c of artCostumes(path, doc, scale)) {
    const at = costumes.findIndex((e) => e.name === c.name);
    if (at >= 0) costumes[at] = c;
    else costumes.push(c);
  }
  const next: SpriteData = { ...sprite, costumes };
  if (doc.frames.length > 1) {
    const list = sprite.animations ?? [];
    const old = list.find((a) => a.name === artName(path));
    const animation = artAnimation(path, doc, old?.mode);
    next.animations = old ? list.map((a) => (a === old ? animation : a)) : [...list, animation];
  }
  return next;
}
