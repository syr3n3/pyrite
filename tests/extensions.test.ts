import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ExtensionError, compareVersions, parseManifest } from '@shared/extensions';
import { ExtensionStore, packExtension, readExtension } from '../src/main/extensions';
import { build, errors } from '../packages/compiler/test/helpers';
import { Game } from './vm';

const EXAMPLE = resolve(__dirname, '../examples/extensions/weather');
const temp = (name: string) => mkdtempSync(join(tmpdir(), `pyrite-ext-${name}-`));

function folderFiles(root: string): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files[relative(root, path).replace(/\\/g, '/')] = new Uint8Array(readFileSync(path));
    }
  };
  walk(root);
  return files;
}

// The example, packed, and changed if asked: extension.json edits and extra files.
async function example(change: (json: Record<string, unknown>) => void = () => {}, extra: Record<string, string> = {}) {
  const files: Record<string, Uint8Array | string> = { ...folderFiles(EXAMPLE), ...extra };
  const json = JSON.parse(new TextDecoder().decode(files['extension.json'] as Uint8Array)) as Record<string, unknown>;
  change(json);
  files['extension.json'] = JSON.stringify(json);
  const path = join(temp('file'), 'weather.pyrext');
  writeFileSync(path, await packExtension(files));
  return path;
}

const text = (path: string) => readFileSync(join(EXAMPLE, path), 'utf8');

describe('the example extension', () => {
  it('installs, with everything it adds', async () => {
    const store = new ExtensionStore(temp('installed'));
    const manifest = await store.install(await example());
    expect(manifest).toMatchObject({ id: 'weather', name: 'Weather', version: '1.0.0', licence: 'CC0-1.0' });
    const [weather] = await store.list(null);
    expect(weather).toMatchObject({ installed: true, enabled: true, inProject: false });
    expect(Object.keys(weather?.libraries ?? {})).toEqual(['weather']);
    expect(weather?.manifest.blocks.map((b) => b.label)).toEqual([
      'start rain with',
      'start snow with',
      'clear the sky',
      'draw the weather',
      'raining?',
    ]);
    expect(weather?.manifest.templates).toEqual([expect.objectContaining({ id: 'rainy-day', kind: '2d' })]);
    expect(Object.keys(weather?.scripts ?? {})).toEqual(['scripts/umbrella.py']);
    expect([...(await store.file(null, 'weather', 'sounds/thunder.wav')).slice(0, 4)]).toEqual([82, 73, 70, 70]);
  });

  it('compiles and rains, and its template plays', async () => {
    const weather = text('libraries/weather.py');
    const result = build({
      sprites: {
        Sprite1: `import weather\n\nout = []\n\n@when_flag_clicked\ndef start():\n    weather.start_rain(30)\n    out.append(weather.is_raining())\n    weather.draw()\n    out.append(len(weather.drop_x))\n    weather.start_snow(5)\n    out.append(weather.is_raining())\n    weather.clear_sky()\n    out.append(len(weather.drop_x))\n`,
      },
      modules: { weather },
    });
    expect(errors(result)).toEqual([]);
    const game = (await Game.load(result.project)).start().frames(5);
    expect(game.get('out')).toEqual([true, 30, false, 0]);

    const cloud = text('templates/rainy-day/scripts/cloud.py').replace(/^# pyrite: .*\n/, '');
    const template = build({ sprites: { Cloud: cloud }, modules: { weather } });
    expect(errors(template)).toEqual([]);
    const umbrella = build({ sprites: { Umbrella: text('scripts/umbrella.py').replace(/^# pyrite: .*\n/, '') } });
    expect(errors(umbrella)).toEqual([]);
  });

  it('is kept in a project that imports it, and works from there once removed', async () => {
    const store = new ExtensionStore(temp('installed'));
    await store.install(await example());
    const project = temp('project');
    await store.keepUsed(project, ['import text\n']);
    expect(existsSync(join(project, 'extensions/weather.pyrext'))).toBe(false);
    await store.keepUsed(project, ['import weather\n']);
    expect(existsSync(join(project, 'extensions/weather.pyrext'))).toBe(true);

    store.setEnabled('weather', false);
    expect([...(await store.active(null)).keys()]).toEqual([]);
    expect([...(await store.active(project)).keys()]).toEqual(['weather']);
    store.remove('weather');
    const [kept] = await store.list(project);
    expect(kept).toMatchObject({ installed: false, enabled: false, inProject: true });
    expect(Object.keys(kept?.libraries ?? {})).toEqual(['weather']);
  });

  it('updates to newer versions only', async () => {
    const store = new ExtensionStore(temp('installed'));
    await store.install(await example((j) => (j['version'] = '1.2.0')));
    await expect(store.install(await example((j) => (j['version'] = '1.10.0')))).resolves.toMatchObject({
      version: '1.10.0',
    });
    await expect(store.install(await example((j) => (j['version'] = '1.9.0')))).rejects.toThrow(
      'Weather 1.10.0 is installed, which is newer than 1.9.0.',
    );
    expect(compareVersions('1.10.0', '1.9.2')).toBe(1);
  });
});

describe('extensions that are refused', () => {
  const refused = async (change: (json: Record<string, unknown>) => void, extra: Record<string, string> = {}) => {
    const bytes = new Uint8Array(readFileSync(await example(change, extra)));
    return readExtension(bytes).then(
      () => 'installed',
      (err: unknown) => (err instanceof ExtensionError ? err.message : String(err)),
    );
  };

  it('hold JavaScript or other programs', async () => {
    expect(await refused(() => {}, { 'libraries/sneaky.js': 'alert(1)' })).toBe(
      'Extensions can only hold Python, pictures, sounds and data, and this one has libraries/sneaky.js.',
    );
  });

  it('list files they do not have, or in the wrong place', async () => {
    expect(await refused((j) => (j['pictures'] = ['pictures/moon.png']))).toBe(
      "extension.json lists pictures/moon.png, which isn't in the extension.",
    );
    expect(await refused((j) => (j['sounds'] = ['pictures/sun.png']))).toBe(
      'pictures/sun.png is listed under "sounds", which holds WAV, MP3 or OGG sounds.',
    );
  });

  it('have blocks that do not match their library', async () => {
    expect(await refused((j) => (j['blocks'] = [{ function: 'weather.fly', label: 'fly', inputs: [] }]))).toBe(
      "Block 1 is for weather.fly, which none of the extension's libraries has.",
    );
    expect(await refused((j) => (j['blocks'] = [{ function: 'weather.start_rain', label: 'rain', inputs: [] }]))).toBe(
      'weather.start_rain takes 1 values, but its block has 0 inputs.',
    );
  });

  it('reuse the names of Pyrite libraries, or have bad ids', async () => {
    const files = new Set(['libraries/text.py']);
    const json = JSON.stringify({
      format: 1,
      id: 'words',
      name: 'Words',
      version: '1.0.0',
      libraries: ['libraries/text.py'],
    });
    expect(() => parseManifest(json, files, () => '', ['text'])).toThrow(
      "text is the name of one of Pyrite's own libraries.",
    );
    expect(await refused((j) => (j['id'] = 'Weather!'))).toMatch(/^An extension id is/);
    expect(await refused((j) => (j['format'] = 2))).toBe(
      'This extension was made for a newer Pyrite. Update Pyrite to use it.',
    );
  });

  it('can be a zip of the folder, with everything one folder down', async () => {
    const files = Object.fromEntries(Object.entries(folderFiles(EXAMPLE)).map(([p, b]) => [`weather/${p}`, b]));
    await expect(readExtension(await packExtension(files))).resolves.toMatchObject({ manifest: { id: 'weather' } });
  });

  it('are not zips', async () => {
    await expect(readExtension(new TextEncoder().encode('hello'))).rejects.toThrow("it can't be opened as a zip file");
  });
});
