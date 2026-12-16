import { relative, resolve, sep } from 'node:path';

// Resolves a project-relative path, refusing anything that would land outside the project.
export function projectPath(root: string, rel: string): string {
  const full = resolve(root, rel);
  const back = relative(resolve(root), full);
  if (!back || back.startsWith('..') || resolve(back) === back)
    throw new Error(`"${rel}" is outside the project folder.`);
  return full;
}

export const toRel = (root: string, full: string): string => relative(root, full).split(sep).join('/');
