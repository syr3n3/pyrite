import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileProject, type SbProject } from '../src';
import { errors, scripts, validate } from './helpers';

const dir = join(import.meta.dirname, 'fixtures', 'rocket');
const golden = JSON.parse(readFileSync(join(dir, 'golden.json'), 'utf8')) as SbProject;

function compileRocket() {
  const goldenTarget = (name: string) => golden.targets.find((t) => t.name === name)!;
  const sprites = golden.targets
    .filter((t) => !t.isStage)
    .map((t) => ({ name: t.name, costumes: t.costumes as never, sounds: [] }));
  return compileProject({
    stage: { name: 'Stage', costumes: goldenTarget('Stage').costumes as never, sounds: [] },
    sprites,
    scripts: readdirSync(dir)
      .filter((f) => f.endsWith('.py'))
      .map((f) => ({ path: `scripts/${f}`, source: readFileSync(join(dir, f), 'utf8') })),
  });
}

// The reference names every variable globally; Pyrite qualifies locals with their
// function ("fly.speed"). Only the base name matters for comparing structure.
const normalize = (text: string) =>
  text.replace(/\[[\w#]+\.([\w#]+)\]/g, '[$1]').replace(/VARIABLE=[\w#]+\.([\w#]+)/g, 'VARIABLE=$1');

describe('rocket parity', () => {
  const result = compileRocket();

  it('compiles without errors into a well-formed project', () => {
    expect(errors(result)).toEqual([]);
    expect(validate(result.project)).toEqual([]);
  });

  // The reference makes every variable global. Pyrite keeps the game-wide ones on the
  // stage and moves function locals onto their sprite, so compare the full set by base name.
  it('declares the same variables, with only shared ones on the stage', () => {
    const all = (p: SbProject) =>
      p.targets.flatMap((t) => Object.values(t.variables).map((v) => v[0].split('.').pop())).sort();
    expect(all(result.project)).toEqual(all(golden));
    expect(
      Object.values(result.project.targets[0]!.variables)
        .map((v) => v[0])
        .sort(),
    ).toEqual(['rock_speed', 'score']);
  });

  for (const t of golden.targets) {
    it(`matches the reference block structure for ${t.name}`, () => {
      const ours = scripts(result, t.name).map(normalize).sort();
      const theirs = scripts({ project: golden }, t.name).map(normalize).sort();
      expect(ours).toEqual(theirs);
    });
  }
});
