import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { compileProject, type CompileOptions, type Diagnostic } from '@pyrite/compiler';
import { assetKey, compileInput, dataFiles, type AssetRef } from '@shared/compile-input';
import { decodeAll } from '@shared/data-file';
import type { BuildResult } from '@shared/ipc';
import { libraryAsset, projectUses, sprites3d, withLibraryCostumes } from '@shared/libraries';
import { tilemapLists, tilesetsOf, type TilesetPicture } from '@shared/libraries/tilemap';
import { TileSet } from './tiles';
import { sectorLists, texturesOf, type CostumeSize, type PlayFrom } from '@shared/libraries/sector3d';
import { addTurboWarpConfig } from '../export/config';
import { scratchReport } from '../export/report';
import { STAGE_FILE, spriteFile, type CostumeEntry, type ProjectSnapshot, type SoundEntry, type SpriteModel } from '@shared/project';
import { projectPath } from '../project/paths';
import { imageSize, prepareImage, type PreparedImage } from './images';
import { TextureSet, textureTables } from './textures';
import { wavInfo } from './wav';

// scratch.mit.edu refuses to save a project with an asset over 10 MB.
export const ASSET_LIMIT = 10 * 1024 * 1024;

const IMAGE_FORMATS = new Set(['svg', 'png', 'jpg', 'jpeg', 'gif', 'bmp']);
const SOUND_FORMATS = new Set(['wav', 'mp3']);

interface Asset extends AssetRef {
  bytes: Uint8Array;
}

const md5 = (bytes: Uint8Array) => createHash('md5').update(bytes).digest('hex');
const extensionOf = (file: string) => file.slice(file.lastIndexOf('.') + 1).toLowerCase();

// Converted bitmaps, by source hash and options, so pressing Play again doesn't redo them.
// Bounded by size; the oldest entries go first.
const CACHE_BUDGET = 256 * 1024 * 1024;
const imageCache = new Map<string, PreparedImage>();
let cacheBytes = 0;

async function convert(file: string, bytes: Uint8Array, costume: CostumeEntry): Promise<PreparedImage> {
  const options = { pixelArt: !!costume.pixelArt, alreadyDoubled: costume.bitmapResolution === 2 };
  const key = `${md5(bytes)}:${options.pixelArt}:${options.alreadyDoubled}`;
  const cached = imageCache.get(key);
  if (cached) return cached;
  const prepared = await prepareImage(file, bytes, options);
  imageCache.set(key, prepared);
  cacheBytes += prepared.bytes.length;
  for (const [k, v] of imageCache) {
    if (cacheBytes <= CACHE_BUDGET) break;
    imageCache.delete(k);
    cacheBytes -= v.bytes.length;
  }
  return prepared;
}

function problem(file: string, code: string, message: string, hint?: string): Diagnostic {
  const d: Diagnostic = { file, line: 1, col: 1, endLine: 1, endCol: 1, severity: 'error', code, message };
  if (hint) d.hint = hint;
  return d;
}

// Reads and converts every costume, backdrop and sound, naming each by its MD5 as Scratch does.
async function loadAssets(
  snapshot: ProjectSnapshot,
  textures: TextureSet,
  tiles: TileSet,
): Promise<{ assets: Map<string, Asset>; problems: Diagnostic[] }> {
  const assets = new Map<string, Asset>();
  const problems: Diagnostic[] = [];
  const owners: [string, CostumeEntry[], SoundEntry[]][] = [
    [STAGE_FILE, snapshot.stage.backdrops, snapshot.stage.sounds],
    ...snapshot.sprites.map((s): [string, CostumeEntry[], SoundEntry[]] => [
      spriteFile(s.name),
      s.data.costumes,
      s.data.sounds,
    ]),
  ];
  const read = (owner: string, file: string): Uint8Array | null => {
    const bundled = libraryAsset(file);
    if (bundled !== null) return Buffer.from(bundled);
    try {
      return readFileSync(projectPath(snapshot.root, file));
    } catch {
      problems.push(problem(owner, 'missing-asset', `${file} is missing.`, 'Put the file back, or remove it from the list.'));
      return null;
    }
  };
  const add = (owner: string, key: string, asset: Asset) => {
    if (asset.bytes.length > ASSET_LIMIT) {
      problems.push({
        ...problem(owner, 'asset-size', `${key.split('|')[0]} is over Scratch's 10 MB limit for one file.`),
        severity: 'warning',
        hint: 'It will run here and in TurboWarp, but scratch.mit.edu will refuse to save it.',
      });
    }
    assets.set(key, asset);
  };

  for (const [owner, costumes, sounds] of owners) {
    for (const c of costumes) {
      const key = assetKey(c.file, c);
      if (assets.has(key)) continue;
      if (!IMAGE_FORMATS.has(extensionOf(c.file))) {
        problems.push(problem(owner, 'asset-format', `${c.file} isn't an image Pyrite can use.`, 'Use PNG, SVG, JPG or GIF.'));
        continue;
      }
      try {
        const bytes = (await textures.strip(c.file)) ?? (await tiles.tile(c.file)) ?? read(owner, c.file);
        if (!bytes) continue;
        const image = await convert(c.file, bytes, c);
        const id = md5(image.bytes);
        add(owner, key, {
          assetId: id,
          md5ext: `${id}.${image.format}`,
          dataFormat: image.format,
          bitmapResolution: image.bitmapResolution,
          scale: image.scale,
          bytes: image.bytes,
        });
      } catch (err) {
        problems.push(problem(owner, 'bad-image', `${c.file} couldn't be read as an image: ${String(err)}`));
      }
    }
    for (const s of sounds) {
      const key = assetKey(s.file);
      if (assets.has(key)) continue;
      const format = extensionOf(s.file);
      if (!SOUND_FORMATS.has(format)) {
        problems.push(problem(owner, 'asset-format', `${s.file} isn't a WAV or MP3 file.`, 'Import it again to convert it.'));
        continue;
      }
      const bytes = read(owner, s.file);
      if (!bytes) continue;
      const id = md5(bytes);
      const asset: Asset = { assetId: id, md5ext: `${id}.${format}`, dataFormat: format, bytes };
      if (format === 'wav') {
        // Scratch also reads WAVs with unusual headers. Imported ones come with these numbers.
        const recorded = s.rate && s.sampleCount ? { rate: s.rate, sampleCount: s.sampleCount } : null;
        const info = wavInfo(bytes) ?? recorded;
        if (!info) {
          problems.push(problem(owner, 'bad-wav', `${s.file} isn't a WAV file Scratch can read.`, 'Import it again to convert it.'));
          continue;
        }
        Object.assign(asset, info);
      }
      add(owner, key, asset);
    }
  }
  return { assets, problems };
}

// How big each costume looks at 100%, which the sector3d library needs to size its sprites.
async function costumeSizes(snapshot: ProjectSnapshot, sprites: SpriteModel[]): Promise<CostumeSize[]> {
  const costumes = sprites.flatMap((s) => s.data.costumes);
  const sizes = await Promise.all(
    costumes.map(async (c): Promise<CostumeSize[]> => {
      try {
        const { width, height } = await imageSize(readFileSync(projectPath(snapshot.root, c.file)));
        const resolution = c.bitmapResolution ?? 1;
        return [{ name: c.name, width: width / resolution, height: height / resolution }];
      } catch {
        // loadAssets reports files that are missing or broken.
        return [];
      }
    }),
  );
  return sizes.flat();
}

// Zip entries carry a date. A fixed one keeps exports of the same project identical; this is
// the earliest a zip can hold, in the local time zip dates use.
const ZIP_DATE = new Date(1980, 0, 1);

// Compiles the project and packs it with its assets into an .sb3, all in memory.
// `texts` holds unsaved script edits; every other script is read from disk.
export async function buildSb3(
  project: ProjectSnapshot,
  texts: Record<string, string>,
  options: CompileOptions,
  playFrom?: PlayFrom,
): Promise<BuildResult> {
  const sources: Record<string, string> = {};
  for (const f of project.files) {
    if (!['script', 'level', 'tilemap', 'tileset'].includes(f.kind)) continue;
    sources[f.path] = texts[f.path] ?? readFileSync(projectPath(project.root, f.path), 'utf8');
  }
  const tiles = new TileSet((file) => readFileSync(projectPath(project.root, file)));
  const usesTilemap = projectUses(project, sources, 'tilemap');
  const pictures: Record<string, TilesetPicture> = {};
  if (usesTilemap) {
    for (const { path, value: set } of tilesetsOf(project, sources)) {
      try {
        pictures[set.image] = await tiles.picture(set.image, set.tileSize);
      } catch (err) {
        return { ok: false, diagnostics: [problem(path, 'bad-image', `${set.image} couldn't be read as a tileset: ${String(err)}`)] };
      }
    }
  }
  const snapshot = withLibraryCostumes(project, sources, pictures);
  const dataBytes = Object.fromEntries(
    dataFiles(snapshot).map((f) => [f.path, new Uint8Array(readFileSync(projectPath(snapshot.root, f.path)))]),
  );
  const textures = new TextureSet((file) => readFileSync(projectPath(snapshot.root, file)));
  const data = decodeAll(dataBytes);
  const sprites = sprites3d(project, sources);
  if (sprites.length) {
    const unreadable: Diagnostic[] = [];
    const texels = await Promise.all(
      texturesOf(project).map(({ file }) =>
        textures.texels(file).catch((err: unknown) => {
          unreadable.push(problem(file, 'bad-image', `${file} couldn't be read as an image: ${String(err)}`));
          return new Uint8Array();
        }),
      ),
    );
    if (unreadable.length) return { ok: false, diagnostics: unreadable };
    const sizes = await costumeSizes(project, sprites);
    Object.assign(data.data, sectorLists(project, sources, sizes, textureTables(texels), playFrom));
  }
  if (usesTilemap) Object.assign(data.data, tilemapLists(project, sources, pictures));
  const { assets, problems } = await loadAssets(snapshot, textures, tiles);
  const missing: AssetRef = { assetId: '', md5ext: '', dataFormat: '' };
  const input = compileInput(snapshot, sources, data, (file, costume) => assets.get(assetKey(file, costume)) ?? missing);
  const result = compileProject({ ...input, options });
  const diagnostics = [...problems, ...result.diagnostics];
  if (diagnostics.some((d) => d.severity === 'error')) return { ok: false, diagnostics };

  addTurboWarpConfig(result.project, snapshot.manifest);
  const json = JSON.stringify(result.project);
  const zip = new JSZip();
  zip.file('project.json', json, { date: ZIP_DATE });
  // Two costumes can share one converted file; the zip needs it once.
  for (const a of assets.values()) zip.file(a.md5ext, a.bytes, { date: ZIP_DATE });
  const packed = [...assets].map(([key, a]) => ({ name: key.split('|')[0] as string, bytes: a.bytes.length }));
  const report = scratchReport(result.project, Buffer.byteLength(json), packed, snapshot.manifest);
  const sb3 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 1 } });
  return { ok: true, sb3, diagnostics, sourceMap: result.sourceMap, report };
}
