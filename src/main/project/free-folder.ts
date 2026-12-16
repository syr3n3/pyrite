import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function freeFolder(location: string, name: string): { root: string; name: string } {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name} ${n}`;
    const root = join(location, candidate);
    if (!existsSync(root)) return { root, name: candidate };
  }
}
