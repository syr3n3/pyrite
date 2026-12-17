import JSZip from 'jszip';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EXTENSION_FILE,
  ExtensionError,
  MAX_EXTENSION_BYTES,
  compareVersions,
  libraryName,
  parseManifest,
  type ExtensionInfo,
  type ExtensionManifest,
} from '@shared/extensions';
import { LIBRARIES, importsOf } from '@shared/libraries';
import { readJson, writeJsonAtomic } from './json-file';

// One extension, read into memory. They're small, and reading them once keeps builds quick.
export interface LoadedExtension {
  manifest: ExtensionManifest;
  bytes: Uint8Array;
  files: Map<string, Uint8Array>;
}

const decoder = new TextDecoder();

export async function readExtension(bytes: Uint8Array): Promise<LoadedExtension> {
  if (bytes.byteLength > MAX_EXTENSION_BYTES) throw new ExtensionError('Extensions can be up to 20 MB.');
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new ExtensionError("This isn't a Pyrite extension: it can't be opened as a zip file.");
  }
  const files = new Map<string, Uint8Array>();
  let total = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const data = await entry.async('uint8array');
    total += data.byteLength;
    if (total > MAX_EXTENSION_BYTES * 2) throw new ExtensionError('This extension unpacks to more than 40 MB.');
    files.set(entry.name, data);
  }
  // A zip of the extension's folder, rather than of what is in it, has everything one folder
  // down. That folder is left out.
  const folder = /^([^/]+)\/extension\.json$/.exec(
    [...files.keys()].find((p) => p.endsWith(`/${EXTENSION_FILE}`)) ?? '',
  )?.[1];
  if (!files.has(EXTENSION_FILE) && folder && [...files.keys()].every((p) => p.startsWith(`${folder}/`))) {
    for (const [path, data] of [...files]) {
      files.delete(path);
      files.set(path.slice(folder.length + 1), data);
    }
  }
  const json = files.get(EXTENSION_FILE);
  if (!json) throw new ExtensionError("This isn't a Pyrite extension: it has no extension.json.");
  const paths = new Set([...files.keys()].filter((p) => p !== EXTENSION_FILE));
  const manifest = parseManifest(
    decoder.decode(json),
    paths,
    (p) => decoder.decode(files.get(p)),
    Object.keys(LIBRARIES),
  );
  return { manifest, bytes, files };
}

// The library sources of an extension, by module name.
export const librariesOf = (ext: LoadedExtension): Record<string, string> =>
  Object.fromEntries(ext.manifest.libraries.map((p) => [libraryName(p), decoder.decode(ext.files.get(p))]));

// Zips a folder of extension files, as made for npm run extension and the tests.
export async function packExtension(files: Record<string, Uint8Array | string>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, data] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    zip.file(path, data, { date: new Date(1980, 0, 1) });
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

const fileName = (id: string) => `${id}.pyrext`;
const PROJECT_FOLDER = 'extensions';

interface State {
  disabled: string[];
}

// Installed extensions are .pyrext files in userData/extensions. A project keeps copies of the
// ones it uses in its own extensions folder, so it opens and builds anywhere.
export class ExtensionStore {
  private installed = new Map<string, LoadedExtension>();
  private projects = new Map<string, Map<string, LoadedExtension>>();
  private loaded = false;

  // root is the folder installed extensions are kept in.
  constructor(private readonly root: string) {}

  private get statePath() {
    return join(this.root, 'state.json');
  }

  private disabled(): Set<string> {
    return new Set(readJson<State>(this.statePath, { disabled: [] }).disabled);
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    if (!existsSync(this.root)) return;
    for (const name of readdirSync(this.root).filter((n) => n.endsWith('.pyrext'))) {
      try {
        const ext = await readExtension(new Uint8Array(readFileSync(join(this.root, name))));
        this.installed.set(ext.manifest.id, ext);
      } catch {
        // A damaged file is left alone; installing it again replaces it.
      }
    }
  }

  private async inProject(projectRoot: string | null): Promise<Map<string, LoadedExtension>> {
    if (!projectRoot) return new Map();
    const folder = join(projectRoot, PROJECT_FOLDER);
    const found = new Map<string, LoadedExtension>();
    if (existsSync(folder)) {
      for (const name of readdirSync(folder).filter((n) => n.endsWith('.pyrext'))) {
        try {
          const ext = await readExtension(new Uint8Array(readFileSync(join(folder, name))));
          found.set(ext.manifest.id, ext);
        } catch {
          // Shown as missing rather than stopping the project from opening.
        }
      }
    }
    this.projects.set(projectRoot, found);
    return found;
  }

  // Everything in use for a project: its own copies, and installed extensions that are on.
  // Where both have one, the newer wins.
  async active(projectRoot: string | null): Promise<Map<string, LoadedExtension>> {
    await this.load();
    const disabled = this.disabled();
    const active = new Map(await this.inProject(projectRoot));
    for (const [id, ext] of this.installed) {
      if (disabled.has(id)) continue;
      const kept = active.get(id);
      if (!kept || compareVersions(ext.manifest.version, kept.manifest.version) > 0) active.set(id, ext);
    }
    return active;
  }

  async list(projectRoot: string | null): Promise<ExtensionInfo[]> {
    const active = await this.active(projectRoot);
    const kept = this.projects.get(projectRoot ?? '') ?? new Map<string, LoadedExtension>();
    const disabled = this.disabled();
    const ids = new Set([...this.installed.keys(), ...kept.keys()]);
    return [...ids]
      .map((id): ExtensionInfo => {
        const ext = (active.get(id) ?? this.installed.get(id) ?? kept.get(id)) as LoadedExtension;
        const text = (paths: string[], name: (p: string) => string) =>
          Object.fromEntries(paths.map((p) => [name(p), decoder.decode(ext.files.get(p))]));
        return {
          manifest: ext.manifest,
          installed: this.installed.has(id),
          enabled: this.installed.has(id) && !disabled.has(id),
          inProject: kept.has(id),
          libraries: active.has(id) ? text(ext.manifest.libraries, libraryName) : {},
          scripts: text(ext.manifest.scripts, (p) => p),
        };
      })
      .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));
  }

  // Installs or updates from a .pyrext file. An older version than the one installed is refused.
  async install(path: string): Promise<ExtensionManifest> {
    await this.load();
    const ext = await readExtension(new Uint8Array(readFileSync(path)));
    const { id, version, libraries } = ext.manifest;
    const current = this.installed.get(id);
    if (current && compareVersions(version, current.manifest.version) < 0) {
      throw new ExtensionError(
        `${ext.manifest.name} ${current.manifest.version} is installed, which is newer than ${version}.`,
      );
    }
    for (const [otherId, other] of this.installed) {
      if (otherId === id) continue;
      const clash = libraries.map(libraryName).find((n) => other.manifest.libraries.map(libraryName).includes(n));
      if (clash) throw new ExtensionError(`${other.manifest.name} already has a library called ${clash}.`);
    }
    mkdirSync(this.root, { recursive: true });
    writeFileSync(join(this.root, fileName(id)), ext.bytes);
    this.installed.set(id, ext);
    this.setEnabled(id, true);
    return ext.manifest;
  }

  setEnabled(id: string, enabled: boolean): void {
    const disabled = this.disabled();
    if (enabled) disabled.delete(id);
    else disabled.add(id);
    writeJsonAtomic(this.statePath, { disabled: [...disabled].sort() });
  }

  remove(id: string): void {
    if (!this.installed.has(id)) throw new ExtensionError('That extension isn’t installed.');
    rmSync(join(this.root, fileName(id)), { force: true });
    this.installed.delete(id);
    this.setEnabled(id, true);
  }

  async file(projectRoot: string | null, id: string, path: string): Promise<Uint8Array> {
    const ext = (await this.active(projectRoot)).get(id) ?? this.installed.get(id);
    const data = ext?.files.get(path);
    if (!data) throw new ExtensionError(`${path} isn't in that extension.`);
    return data;
  }

  // Keeps a copy of an extension in the project, replacing an older one.
  async keepInProject(projectRoot: string, id: string): Promise<void> {
    const ext = (await this.active(projectRoot)).get(id);
    if (!ext) throw new ExtensionError('That extension isn’t installed.');
    const folder = join(projectRoot, PROJECT_FOLDER);
    const target = join(folder, fileName(id));
    const kept = this.projects.get(projectRoot)?.get(id);
    if (kept && compareVersions(kept.manifest.version, ext.manifest.version) >= 0) return;
    mkdirSync(folder, { recursive: true });
    const source = join(this.root, fileName(id));
    if (this.installed.get(id) === ext && existsSync(source)) copyFileSync(source, target);
    else writeFileSync(target, ext.bytes);
    this.projects.get(projectRoot)?.set(id, ext);
  }

  // Keeps every extension whose libraries the project's scripts import.
  async keepUsed(projectRoot: string, sources: string[]): Promise<void> {
    const imported = new Set(sources.flatMap(importsOf));
    for (const [id, ext] of await this.active(projectRoot)) {
      if (ext.manifest.libraries.some((l) => imported.has(libraryName(l)))) await this.keepInProject(projectRoot, id);
    }
  }

  // The files of a template from an extension, relative to the template's folder.
  async templateFiles(
    id: string,
    template: string,
  ): Promise<{ files: Record<string, Uint8Array>; ext: LoadedExtension }> {
    const ext = (await this.active(null)).get(id);
    const info = ext?.manifest.templates.find((t) => t.id === template);
    if (!ext || !info) throw new ExtensionError('That template’s extension isn’t installed and on.');
    const prefix = `${info.folder}/`;
    const files: Record<string, Uint8Array> = {};
    for (const [path, data] of ext.files) if (path.startsWith(prefix)) files[path.slice(prefix.length)] = data;
    return { files, ext };
  }
}
