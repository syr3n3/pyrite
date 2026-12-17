// Extensions: .pyrext files, which are zips of Pyrite Python, pictures, sounds and settings
// described by an extension.json. Nothing in one runs as JavaScript, in Pyrite or in a game.

export const EXTENSION_FORMAT = 1;
export const EXTENSION_FILE = 'extension.json';
export const MAX_EXTENSION_BYTES = 20 * 1024 * 1024;

export interface ExtensionBlock {
  // A function of one of the extension's libraries: "weather.rain".
  function: string;
  // What the block says, and a label for each input.
  label: string;
  inputs: string[];
  // A block that gives a value rather than doing something.
  reporter: boolean;
}

export interface ExtensionTemplate {
  id: string;
  name: string;
  description: string;
  // A project folder in the zip, with a template.pyrite.
  folder: string;
  // Read from the template.pyrite.
  kind: '2d' | '3d';
}

export interface ExtensionManifest {
  format: number;
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  licence: string;
  libraries: string[];
  blocks: ExtensionBlock[];
  templates: ExtensionTemplate[];
  scripts: string[];
  palettes: string[];
  tilesets: string[];
  pictures: string[];
  sounds: string[];
}

// An extension as Pyrite has it: installed, kept in the open project, or both.
export interface ExtensionInfo {
  manifest: ExtensionManifest;
  installed: boolean;
  enabled: boolean;
  // A copy is kept in the open project's extensions folder.
  inProject: boolean;
  // Library sources, by module name.
  libraries: Record<string, string>;
  // Ready-made scripts, by file.
  scripts: Record<string, string>;
}

export class ExtensionError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// Paths inside an extension: plain relative names, with nothing that climbs out of it.
export const isExtensionPath = (path: string): boolean =>
  /^[\w][\w .-]*(\/[\w][\w .-]*)*$/.test(path) && !path.split('/').some((p) => p.startsWith('..'));

export const libraryName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/i, '');

export const templateId = (extension: string, template: string): string => `ext:${extension}/${template}`;

export function parseTemplateId(id: string): { extension: string; template: string } | null {
  const match = /^ext:([a-z][a-z0-9-]*)\/([a-z0-9-]+)$/.exec(id);
  return match ? { extension: match[1] as string, template: match[2] as string } : null;
}

// Whole numbers separated by dots, compared part by part: 1.10.0 is newer than 1.9.2.
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff) return Math.sign(diff);
  }
  return 0;
}

// The names a library's functions take, from its def lines.
export function functionsOf(source: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const match of source.matchAll(/^def ([A-Za-z_]\w*)\(([^)]*)\):/gm)) {
    const params = (match[2] as string)
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    found.set(match[1] as string, params);
  }
  return found;
}

function strings(raw: Record<string, unknown>, key: string): string[] {
  const value = raw[key] ?? [];
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) {
    throw new ExtensionError(`"${key}" in extension.json should be a list of file names.`);
  }
  return value;
}

function text(raw: Record<string, unknown>, key: string, required: boolean): string {
  const value = raw[key];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (required) throw new ExtensionError(`extension.json needs a "${key}".`);
  return '';
}

const KINDS: {
  key: 'libraries' | 'scripts' | 'palettes' | 'tilesets' | 'pictures' | 'sounds';
  pattern: RegExp;
  what: string;
}[] = [
  { key: 'libraries', pattern: /\.py$/i, what: 'Python files' },
  { key: 'scripts', pattern: /\.py$/i, what: 'Python files' },
  { key: 'palettes', pattern: /\.(hex|gpl|txt|png)$/i, what: '.hex, .gpl or .png palettes' },
  { key: 'tilesets', pattern: /\.png$/i, what: 'PNG pictures' },
  { key: 'pictures', pattern: /\.(png|svg|jpe?g|gif|bmp)$/i, what: 'pictures' },
  { key: 'sounds', pattern: /\.(wav|mp3|ogg)$/i, what: 'WAV, MP3 or OGG sounds' },
];

// Reads and checks an extension's description against the files it came with. `files` holds
// every path in the zip, and `textOf` reads a text file from it.
export function parseManifest(
  json: string,
  files: Set<string>,
  textOf: (path: string) => string,
  builtInLibraries: string[] = [],
): ExtensionManifest {
  const script = [...files].find((f) => /\.(m?js|cjs|jsx|ts|tsx|html?|exe|dll|bat|cmd|ps1|sh)$/i.test(f));
  if (script)
    throw new ExtensionError(`Extensions can only hold Python, pictures, sounds and data, and this one has ${script}.`);
  const bad = [...files].find((f) => !isExtensionPath(f));
  if (bad) throw new ExtensionError(`The extension has a file with a name Pyrite won't use: ${bad}.`);
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    throw new ExtensionError(`extension.json isn't valid JSON: ${(err as Error).message}`);
  }
  if (!isObject(raw)) throw new ExtensionError('extension.json should hold a JSON object.');
  if (raw['format'] !== EXTENSION_FORMAT) {
    throw new ExtensionError('This extension was made for a newer Pyrite. Update Pyrite to use it.');
  }
  const id = text(raw, 'id', true);
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(id)) {
    throw new ExtensionError(
      'An extension id is 2 to 40 lowercase letters, digits and dashes, starting with a letter.',
    );
  }
  const version = text(raw, 'version', true);
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)) throw new ExtensionError('The version should look like 1.0.0.');

  const lists = Object.fromEntries(
    KINDS.map(({ key, pattern, what }) => {
      const list = strings(raw as Record<string, unknown>, key);
      for (const path of list) {
        if (!files.has(path)) throw new ExtensionError(`extension.json lists ${path}, which isn't in the extension.`);
        if (!pattern.test(path)) throw new ExtensionError(`${path} is listed under "${key}", which holds ${what}.`);
      }
      return [key, list];
    }),
  ) as Record<(typeof KINDS)[number]['key'], string[]>;

  const functions = new Map<string, Map<string, string[]>>();
  for (const path of lists.libraries) {
    const name = libraryName(path);
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new ExtensionError(`${name} isn't a name Python can import.`);
    if (builtInLibraries.includes(name))
      throw new ExtensionError(`${name} is the name of one of Pyrite's own libraries.`);
    if (functions.has(name)) throw new ExtensionError(`Two libraries are called ${name}.`);
    functions.set(name, functionsOf(textOf(path)));
  }

  const rawBlocks = raw['blocks'] ?? [];
  if (!Array.isArray(rawBlocks)) throw new ExtensionError('"blocks" in extension.json should be a list.');
  const blocks = rawBlocks.map((b, i): ExtensionBlock => {
    if (!isObject(b)) throw new ExtensionError(`Block ${i + 1} in extension.json should be an object.`);
    const fn = text(b, 'function', true);
    const [module, name, ...rest] = fn.split('.');
    const params = module && name && !rest.length ? functions.get(module)?.get(name) : undefined;
    if (!params) throw new ExtensionError(`Block ${i + 1} is for ${fn}, which none of the extension's libraries has.`);
    const inputs = strings(b, 'inputs');
    if (inputs.length !== params.length) {
      throw new ExtensionError(`${fn} takes ${params.length} values, but its block has ${inputs.length} inputs.`);
    }
    return { function: fn, label: text(b, 'label', true), inputs, reporter: b['reporter'] === true };
  });

  const rawTemplates = raw['templates'] ?? [];
  if (!Array.isArray(rawTemplates)) throw new ExtensionError('"templates" in extension.json should be a list.');
  const templates = rawTemplates.map((t, i): ExtensionTemplate => {
    if (!isObject(t)) throw new ExtensionError(`Template ${i + 1} in extension.json should be an object.`);
    const template: ExtensionTemplate = {
      id: text(t, 'id', true),
      name: text(t, 'name', true),
      description: text(t, 'description', false),
      folder: text(t, 'folder', true).replace(/\/+$/, ''),
      kind: '2d',
    };
    if (!/^[a-z0-9-]+$/.test(template.id))
      throw new ExtensionError(`Template ids are lowercase letters, digits and dashes.`);
    const manifestPath = `${template.folder}/template.pyrite`;
    if (!files.has(manifestPath)) {
      throw new ExtensionError(`The template ${template.name} needs a template.pyrite in ${template.folder}.`);
    }
    try {
      template.kind = (JSON.parse(textOf(manifestPath)) as { kind?: string }).kind === '3d' ? '3d' : '2d';
    } catch {
      throw new ExtensionError(`The template.pyrite of ${template.name} isn't valid JSON.`);
    }
    return template;
  });

  return {
    format: EXTENSION_FORMAT,
    id,
    name: text(raw, 'name', true),
    version,
    author: text(raw, 'author', false),
    description: text(raw, 'description', false),
    licence: text(raw, 'licence', false),
    ...lists,
    blocks,
    templates,
  };
}
