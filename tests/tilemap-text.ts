import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseTilemap, parseTileset, tagsOf } from '@shared/tilemap/format';

// The bots read levels as rows of letters, one per tile. This writes a template's tilemaps that
// way: each cell is the letter for its tag, from the top layer with one, and then markers.

export interface Letters {
  // A letter for each tag, such as { solid: '#' }, and for an empty cell.
  tags: Record<string, string>;
  empty: string;
  // A letter for each marker, by its name, such as { hero: 'h' }.
  markers: Record<string, string>;
}

export function mapText(templateFolder: string, mapFile: string, letters: Letters): string[] {
  const map = parseTilemap(readFileSync(join(templateFolder, mapFile), 'utf8'));
  const set = parseTileset(readFileSync(join(templateFolder, map.tileset), 'utf8'));
  const tags = tagsOf(set);
  const rows: string[][] = [];
  for (let row = 0; row < map.rows; row++) {
    const line: string[] = [];
    for (let column = 0; column < map.columns; column++) {
      const i = row * map.columns + column;
      let tag = map.collision[i] ? tags[(map.collision[i] as number) - 1] : undefined;
      for (let l = map.layers.length - 1; l >= 0 && !tag; l--) {
        const tile = map.layers[l]?.cells[i] ?? 0;
        if (tile > 0) tag = set.tags[tile - 1];
      }
      line.push((tag && letters.tags[tag]) ?? letters.empty);
    }
    rows.push(line);
  }
  for (const m of map.markers) {
    const letter = letters.markers[m.name];
    if (letter) (rows[m.row] as string[])[m.column] = letter;
  }
  return rows.map((r) => r.join(''));
}

// Every map whose name starts with a prefix, in order: level-1, level-2...
export function mapsOf(templateFolder: string, prefix: string, letters: Letters): string[][] {
  return readdirSync(join(templateFolder, 'levels'))
    .filter((f) => f.startsWith(`${prefix}-`) && f.endsWith('.tilemap.json'))
    .sort((a, b) => parseInt(a.slice(prefix.length + 1)) - parseInt(b.slice(prefix.length + 1)))
    .map((f) => mapText(templateFolder, `levels/${f}`, letters));
}
