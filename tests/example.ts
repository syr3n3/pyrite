import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { expect } from 'vitest';
import type { SbProject } from '@pyrite/compiler';
import { buildSb3 } from '../src/main/build/sb3';
import { loadProject } from '../src/main/project/project-io';

export const exampleFolder = (id: string): string => join(import.meta.dirname, '../examples', id);

// Builds the project in a folder as Export does, and expects nothing to complain about.
export async function buildFolder(folder: string): Promise<SbProject> {
  const manifest = readdirSync(folder).find((f) => f.endsWith('.pyrite')) as string;
  const result = await buildSb3(loadProject(join(folder, manifest)).snapshot, {}, {});
  expect(result.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
  if (!result.ok) throw new Error(`${folder} does not build`);
  expect(result.report.problems).toEqual([]);
  expect(result.report.turboWarpOnly).toEqual([]);
  const zip = await JSZip.loadAsync(result.sb3);
  return JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string')) as SbProject;
}

// Makes pick_random the same on every run.
export function seededRandom(seed: number): () => number {
  let state = seed + 1;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}
