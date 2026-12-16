import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import type { SbSourceTarget } from '../src';

// The three reference games, as the .sb3 files they were released as. They sit next to the
// repository and aren't part of it, so tests that use them are skipped without them.
const GAMES = join(__dirname, '../../../../kit/reference/games');

export const goldenGames = existsSync(GAMES) ? readdirSync(GAMES) : [];

export async function goldenProject(game: string): Promise<{ targets: SbSourceTarget[] }> {
  const folder = join(GAMES, game);
  const file = readdirSync(folder).find((f) => f.endsWith('.sb3')) as string;
  const zip = await JSZip.loadAsync(readFileSync(join(folder, file)));
  return JSON.parse(await (zip.file('project.json') as JSZip.JSZipObject).async('string'));
}
