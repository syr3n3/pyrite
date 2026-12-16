import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import JSZip from 'jszip';
import TurboWarp, { type Packager } from '@turbowarp/packager';
import sharp from 'sharp';
import type { ProjectManifest } from '@shared/project';
import { brandExe } from './exe-identity';

export interface PackageInput {
  sb3: Uint8Array;
  manifest: ProjectManifest;
  // Any image sharp can read.
  icon: Uint8Array;
}

// Characters Windows doesn't allow in file names, and control characters.
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\\/:*?"<>|\u0000-\u001f]/g;

export const fileNameFor = (title: string): string =>
  title
    .replace(UNSAFE, '')
    .replace(/[. ]+$/, '')
    .trim() || 'Game';

async function createPackager(input: PackageInput, icon: Uint8Array): Promise<Packager> {
  const { manifest } = input;
  const { build, settings, stage } = manifest;
  const packager = new TurboWarp.Packager();
  packager.project = await TurboWarp.loadProject(input.sb3, () => undefined);
  const o = packager.options;
  o.autoplay = true;
  o.turbo = build.turbo;
  o.interpolation = build.interpolation;
  o.framerate = settings.fps;
  o.highQualityPen = settings.highQualityPen;
  o.maxClones = settings.removeLimits ? Infinity : 300;
  o.fencing = !settings.removeLimits;
  o.miscLimits = !settings.removeLimits;
  o.stageWidth = stage.width;
  o.stageHeight = stage.height;
  o.appearance.background = build.background;
  o.appearance.foreground = build.foreground;
  o.appearance.accent = build.accent;
  o.loadingScreen.text = manifest.title;
  o.app.windowTitle = manifest.title;
  o.app.packageName = fileNameFor(manifest.title);
  o.app.windowMode = build.windowMode;
  o.app.icon = new TurboWarp.Image('image/png', icon);
  // Scores stay on the player's computer unless the project asks for shared ones.
  o.cloudVariables.mode = build.cloudId ? 'ws' : 'local';
  o.projectId = build.cloudId || `pyrite-${manifest.name}`;
  return packager;
}

const iconPng = async (icon: Uint8Array) =>
  new Uint8Array(
    await sharp(icon, { density: 300 })
      .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer(),
  );

export async function packageHtml(input: PackageInput): Promise<Uint8Array> {
  const packager = await createPackager(input, await iconPng(input.icon));
  packager.options.target = 'html';
  return (await packager.package()).data;
}

// Returns the game as a folder of files, keyed by path.
export async function packageWindows(input: PackageInput, player: Uint8Array): Promise<JSZip> {
  const icon = await iconPng(input.icon);
  const packager = await createPackager(input, icon);
  packager.options.target = 'electron-win64';
  const { width, height } = input.manifest.build;
  packager.computeWindowSize = () => ({ width, height });

  const files = await JSZip.loadAsync(player);
  const exe = await (files.file('electron.exe') as JSZip.JSZipObject).async('uint8array');
  files.file('electron.exe', await brandExe(exe, input.manifest.title, icon));
  const branded = await files.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
  // The packager would otherwise download the player into its own package folder, which is
  // read-only once Pyrite is installed.
  const fetchAsset = packager.fetchLargeAsset.bind(packager);
  packager.fetchLargeAsset = (name, type) =>
    name === 'electron-win64' ? Promise.resolve(branded) : fetchAsset(name, type);
  return JSZip.loadAsync((await packager.package()).data);
}

// Writes the files into `target`, without the folder the packager wraps them in, and returns
// their total size.
export async function writeFolder(files: JSZip, target: string): Promise<number> {
  const root = resolve(target);
  let bytes = 0;
  for (const entry of Object.values(files.files)) {
    if (entry.dir) continue;
    const path = resolve(root, entry.name.slice(entry.name.indexOf('/') + 1));
    if (!path.startsWith(root + sep)) throw new Error(`The package contains an unsafe path: ${entry.name}`);
    const data = await entry.async('uint8array');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    bytes += data.length;
  }
  return bytes;
}
