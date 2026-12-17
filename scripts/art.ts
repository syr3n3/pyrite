// Makes the 2D templates' pictures from their .pyart files: npm run art
//
// The art of each template is in its art folder, drawn in Pyrite's own art editor, so a new
// project gets it ready to change. This writes what saving it in the editor would: a picture
// per frame in assets/art, at the template's pixel scale, and the costumes and animations of
// the sprite it belongs to. It also makes the plain "outline" style the setup wizard offers,
// in art-outline: the same shapes, light inside, with only the outlines kept.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { artOutputs, scaleOf, withArt } from '../src/shared/art/costumes';
import { cloneArt, formatArt, parseArt, type ArtDocument } from '../src/shared/art/document';
import { costumeImages, type Rgba } from '../src/shared/art/render';
import type { SpriteData } from '../src/shared/project';

const TEMPLATES = join(__dirname, '../resources/templates');
// The palette's outline colour and its white.
const OUTLINE = 1;
const LIGHT = 6;

async function writePng(path: string, image: Rgba): Promise<void> {
  mkdirSync(dirname(path), { recursive: true });
  const raw = { width: image.width, height: image.height, channels: 4 as const };
  writeFileSync(path, await sharp(Buffer.from(image.data), { raw }).png({ compressionLevel: 9 }).toBuffer());
}

// The outline style: every pixel light, but the outline colour's.
function plain(doc: ArtDocument): ArtDocument {
  const copy = cloneArt(doc);
  for (const frame of copy.frames) {
    for (const pixels of frame.pixels) {
      for (let i = 0; i < pixels.length; i++) if (pixels[i] && pixels[i] !== OUTLINE) pixels[i] = LIGHT;
    }
  }
  return copy;
}

async function writePictures(root: string, path: string, doc: ArtDocument, scale: number): Promise<void> {
  const images = costumeImages(doc, scaleOf(doc, scale));
  for (const [i, out] of artOutputs(path, doc).entries()) await writePng(join(root, out.file), images[i] as Rgba);
}

function readSprite(file: string): SpriteData {
  return JSON.parse(readFileSync(file, 'utf8')) as SpriteData;
}

async function template(name: string): Promise<void> {
  const root = join(TEMPLATES, name);
  const artFolder = join(root, 'art');
  if (!existsSync(artFolder)) return;
  const manifest = JSON.parse(readFileSync(join(root, 'template.pyrite'), 'utf8')) as {
    settings?: { pixelScale?: number };
  };
  const scale = manifest.settings?.pixelScale ?? 2;
  const outline = join(root, 'art-outline');
  for (const old of [join(root, 'assets/art'), join(outline, 'assets/art'), join(outline, 'art')]) {
    rmSync(old, { recursive: true, force: true });
  }

  const sprites = new Map<string, SpriteData>();
  const files = readdirSync(artFolder)
    .filter((f) => f.endsWith('.pyart'))
    .sort();
  for (const file of files) {
    const path = `art/${file}`;
    const doc = parseArt(readFileSync(join(root, path), 'utf8'));
    await writePictures(root, path, doc, scale);
    const outlined = plain(doc);
    mkdirSync(join(outline, 'art'), { recursive: true });
    writeFileSync(join(outline, 'art', file), formatArt(outlined));
    await writePictures(outline, path, outlined, scale);
    if (!doc.sprite) continue;
    const spriteFile = join(root, 'sprites', doc.sprite, 'sprite.json');
    const sprite = sprites.get(doc.sprite) ?? readSprite(spriteFile);
    sprites.set(doc.sprite, withArt(sprite, path, doc, scale));
  }
  for (const [sprite, data] of sprites) {
    writeFileSync(join(root, 'sprites', sprite, 'sprite.json'), `${JSON.stringify(data, null, 2)}\n`);
  }
  console.warn(`${name}: ${files.length} pictures`);
}

for (const name of readdirSync(TEMPLATES).sort()) await template(name);
