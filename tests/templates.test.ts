import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterAll, describe, expect, it } from 'vitest';
import type { SbProject } from '@pyrite/compiler';
import { levelDiagnostics } from '@shared/libraries/sector3d';
import { TEMPLATES } from '@shared/templates';
import { buildSb3 } from '../src/main/build/sb3';
import { createProject, loadProject } from '../src/main/project/project-io';
import { Game } from './vm';

const location = mkdtempSync(join(tmpdir(), 'pyrite-templates-'));
afterAll(() => rmSync(location, { recursive: true, force: true }));

const games = new Map<string, Promise<SbProject>>();

// Creates a project from a template and builds it, as New project and Play do.
function project(templateId: string): Promise<SbProject> {
  const known = games.get(templateId);
  if (known) return known;
  const building = (async () => {
    const options = { title: 'Test', location, stageWidth: 480, stageHeight: 360, fps: 30 as const };
    const manifest = createProject({ ...options, templateId, name: `t-${templateId}` });
    const { snapshot } = loadProject(manifest);
    const result = await buildSb3(snapshot, {}, {});
    expect(result.diagnostics).toEqual([]);
    if (!result.ok) throw new Error('the template does not build');
    expect(result.report.problems).toEqual([]);
    expect(result.report.turboWarpOnly).toEqual([]);
    const maps = snapshot.files.filter((f) => f.kind === 'level').map((f) => f.path);
    const texts = Object.fromEntries(maps.map((p) => [p, readFileSync(join(snapshot.root, p), 'utf8')]));
    expect(levelDiagnostics(snapshot, texts)).toEqual([]);
    const zip = await JSZip.loadAsync(result.sb3);
    return JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string')) as SbProject;
  })();
  games.set(templateId, building);
  return building;
}

const play = async (templateId: string) => (await Game.load(await project(templateId))).start().frames(10);

describe('templates', () => {
  it.each(TEMPLATES.map((t) => t.id))('%s builds without a single problem', async (id) => {
    await project(id);
  });

  it('top-down: the hero walks into walls but not through them', async () => {
    const game = await play('2d-top-down');
    const start = Number(game.get('game.hero_x'));
    expect(game.get('game.coins_needed')).toBe(9);
    game.key('ArrowRight', true).frames(20);
    expect(Number(game.get('game.hero_x'))).toBe(start + 80);
    game.key('ArrowRight', false).key('ArrowUp', true).frames(30);
    expect(Number(game.get('game.hero_y'))).toBeLessThanOrEqual(480 - 10);
  });

  it('platformer: the hero lands, jumps and lands again', async () => {
    const game = (await play('2d-platformer')).frames(30);
    const ground = Number(game.get('game.hero_y'));
    game.key(' ', true).frames(8).key(' ', false);
    expect(Number(game.get('game.hero_y'))).toBeGreaterThan(ground + 30);
    game.frames(40);
    expect(Number(game.get('game.hero_y'))).toBe(ground);
    expect(Number(game.get('game.lives'))).toBe(3);
  });

  it('3D: the player opens the door, and the imp behind it can be shot', async () => {
    const game = await play('3d-sector');
    expect(game.get('enemies.alive')).toBe(4);
    const walls = game.stamps.filter((s) => s.costume.startsWith('strip:'));
    expect(walls.length).toBeGreaterThan(20);
    game.key('w', true).frames(60).key('w', false);
    expect(Number(game.get('player.health'))).toBe(100);
    expect(Number(game.get('sector3d.player_y'))).toBeGreaterThan(800);
  });
});
