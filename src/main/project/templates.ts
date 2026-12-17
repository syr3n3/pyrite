import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  PROJECT_FORMAT,
  STAGE_FILE,
  defaultBuild,
  defaultSettings,
  defaultSprite,
  spriteFile,
  toJsonText,
  type NewProjectOptions,
  type ProjectManifest,
  type SpriteData,
  type StageData,
} from '@shared/project';
import { TEMPLATES, resolveChoices, type OptionValue, type ProjectKind, type TemplateInfo } from '@shared/templates';
import { resourcePath } from '../resources';
import { toRel } from './paths';

// A template is the full set of files of a new project, keyed by path.
export type TemplateFiles = Record<string, string | Uint8Array>;

// Every template but the blank one is a project folder that is copied. Its manifest has this
// name until the new project gives it another.
const TEMPLATE_FOLDERS = resourcePath('templates');
const TEMPLATE_MANIFEST = 'template.pyrite';
const SETTINGS = 'scripts/settings.py';
const OUTLINE_ART = 'art-outline/';

const BACKDROP = (w: number, h: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="#ffffff"/>
</svg>
`;

// Pyro, the default sprite: a pyrite crystal with a face, 96 by 104 pixels.
const PYRO = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="104" viewBox="0 0 96 104">
  <polygon points="48,4 92,28 48,52 4,28" fill="#f4d27a"/>
  <polygon points="4,28 48,52 48,100 4,76" fill="#e0b341"/>
  <polygon points="92,28 48,52 48,100 92,76" fill="#a47e1b"/>
  <polygon points="48,16 70,28 48,40 26,28" fill="#fbe7ae"/>
  <ellipse cx="24" cy="58" rx="5" ry="7" fill="#1c1a16"/>
  <ellipse cx="40" cy="66" rx="5" ry="7" fill="#1c1a16"/>
  <circle cx="26" cy="55" r="2" fill="#ffffff"/>
  <circle cx="42" cy="63" r="2" fill="#ffffff"/>
  <path d="M22 74 Q31 84 42 80" stroke="#1c1a16" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>
`;

const STARTER_SCRIPT = `# pyrite: sprite=Pyro

@when_flag_clicked
def start():
    go_to_xy(0, 0)
    say_for_secs("Hello from Pyrite!", 2)

@when_key_pressed("right arrow")
def walk_right():
    point_in_direction(90)
    move(10)

@when_key_pressed("left arrow")
def walk_left():
    point_in_direction(-90)
    move(10)
`;

export const GITIGNORE = `# Build output and caches. Everything else in this folder is the project.
build/
`;

function manifest(o: NewProjectOptions, kind: ProjectKind, spriteOrder: string[]): ProjectManifest {
  return {
    format: PROJECT_FORMAT,
    name: o.name,
    title: o.title || o.name,
    kind,
    stage: { width: o.stageWidth, height: o.stageHeight },
    settings: { ...defaultSettings(), fps: o.fps },
    build: defaultBuild({ width: o.stageWidth, height: o.stageHeight }),
    spriteOrder,
  };
}

function blank2d(o: NewProjectOptions): TemplateFiles {
  const stage: StageData = {
    backdrops: [
      {
        name: 'backdrop1',
        file: 'stage/backdrops/backdrop1.svg',
        rotationCenterX: o.stageWidth / 2,
        rotationCenterY: o.stageHeight / 2,
      },
    ],
    sounds: [],
    currentBackdrop: 0,
    volume: 100,
    monitors: [],
  };
  const costume = { name: 'pyro', file: 'sprites/Pyro/costumes/pyro.svg', rotationCenterX: 48, rotationCenterY: 56 };
  // Otherwise walking left would turn Pyro upside down.
  const pyro: SpriteData = { ...defaultSprite([costume]), rotationStyle: 'left-right' };
  return {
    [`${o.name}.pyrite`]: toJsonText(manifest(o, '2d', ['Pyro'])),
    [STAGE_FILE]: toJsonText(stage),
    'stage/backdrops/backdrop1.svg': BACKDROP(o.stageWidth, o.stageHeight),
    [spriteFile('Pyro')]: toJsonText(pyro),
    'sprites/Pyro/costumes/pyro.svg': PYRO,
    'scripts/pyro.py': STARTER_SCRIPT,
    '.gitignore': GITIGNORE,
  };
}

// Everything in a folder, by path.
export function readFolder(root: string, folder = root): TemplateFiles {
  const files: TemplateFiles = {};
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const full = join(folder, entry.name);
    if (entry.isDirectory()) Object.assign(files, readFolder(root, full));
    else files[toRel(root, full)] = readFileSync(full);
  }
  return files;
}

const pythonValue = (value: OptionValue): string =>
  typeof value === 'boolean'
    ? value
      ? 'True'
      : 'False'
    : typeof value === 'number'
      ? String(value)
      : JSON.stringify(value);

// Puts each choice in settings.py, keeping the comments that say what it does.
export function applyChoices(settings: string, choices: Record<string, OptionValue>): string {
  let text = settings;
  for (const [id, value] of Object.entries(choices)) {
    text = text.replace(new RegExp('^' + id + ' = .*$', 'm'), () => id + ' = ' + pythonValue(value));
  }
  return text;
}

function fromFolder(o: NewProjectOptions, template: TemplateInfo): TemplateFiles {
  const root = join(TEMPLATE_FOLDERS, o.templateId);
  const choices = resolveChoices(template, o.choices);
  const files: TemplateFiles = { '.gitignore': GITIGNORE };
  const outlines: TemplateFiles = {};
  for (const [path, bytes] of Object.entries(readFolder(root))) {
    if (path.startsWith(OUTLINE_ART)) outlines[path.slice(OUTLINE_ART.length)] = bytes;
    else if (path !== TEMPLATE_MANIFEST) files[path] = bytes;
  }
  if (choices['ART'] === 'outline') Object.assign(files, outlines);
  const settings = files[SETTINGS];
  if (settings !== undefined) files[SETTINGS] = applyChoices(Buffer.from(settings).toString('utf8'), choices);
  const { spriteOrder } = JSON.parse(readFileSync(join(root, TEMPLATE_MANIFEST), 'utf8')) as ProjectManifest;
  files[o.name + '.pyrite'] = toJsonText(manifest(o, template.kind, spriteOrder));
  return files;
}

// A template from an extension: its folder's files, and a manifest with the new project's name.
export function extensionTemplateFiles(o: NewProjectOptions, folder: Record<string, Uint8Array>): TemplateFiles {
  const files: TemplateFiles = { '.gitignore': GITIGNORE };
  for (const [path, bytes] of Object.entries(folder)) if (path !== TEMPLATE_MANIFEST) files[path] = bytes;
  const raw = folder[TEMPLATE_MANIFEST];
  const given = JSON.parse(raw ? Buffer.from(raw).toString('utf8') : '{}') as Partial<ProjectManifest>;
  const kind: ProjectKind = given.kind === '3d' ? '3d' : '2d';
  files[o.name + '.pyrite'] = toJsonText(manifest(o, kind, Array.isArray(given.spriteOrder) ? given.spriteOrder : []));
  return files;
}

export function templateFiles(o: NewProjectOptions): TemplateFiles {
  const template = TEMPLATES.find((t) => t.id === o.templateId);
  if (!template) throw new Error(`Unknown template "${o.templateId}".`);
  if (template.id === 'blank-2d') return blank2d(o);
  // The games in these were made for Scratch's own stage size.
  return fromFolder({ ...o, stageWidth: 480, stageHeight: 360 }, template);
}
