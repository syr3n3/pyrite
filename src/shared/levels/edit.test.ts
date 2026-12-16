import { describe, expect, it } from 'vitest';
import {
  addMaterial,
  addThing,
  cellsBetween,
  cellsInside,
  connected,
  newLevel,
  paint,
  patchMaterial,
  placeAt,
  removeMaterial,
  resize,
  thingCenter,
} from './edit';
import { formatLevel, parseLevel } from './format';
import { validateLevel } from './validate';

const level = newLevel('New', 'stone');
const small = { ...level, rows: ['..#', '.#.', '##.'], things: [] };

describe('editing levels', () => {
  it('starts with a level that has nothing wrong with it', () => {
    expect(validateLevel(level, ['stone'])).toEqual([]);
    expect(parseLevel(formatLevel(level))).toEqual({ level, problems: [] });
  });

  it('paints cells, ignoring ones off the map', () => {
    expect(
      paint(
        small,
        [
          [0, 0],
          [9, 9],
        ],
        'D',
      ).rows,
    ).toEqual(['D.#', '.#.', '##.']);
    // Painting what is already there isn't a change, so it makes no undo step.
    expect(paint(small, [[0, 0]], '.')).toBe(small);
  });

  it('finds the cells of strokes, boxes and joined areas', () => {
    expect(cellsBetween([0, 0], [3, 1])).toHaveLength(4);
    expect(cellsInside([2, 1], [0, 0])).toHaveLength(6);
    expect(connected(small, [0, 0])).toHaveLength(3);
    expect(connected(small, [2, 2])).toHaveLength(2);
  });

  it('resizes within limits, dropping things that no longer fit', () => {
    const shrunk = resize(level, 5, 1);
    expect([shrunk.rows.length, shrunk.rows[0]?.length]).toEqual([3, 5]);
    expect(shrunk.things).toEqual([]);
    expect(resize(level, 14, 11).rows.at(-1)).toBe('#'.repeat(14));
  });

  it('keeps a single player start', () => {
    const at = placeAt(4.5, 4.5);
    const moved = addThing(level, { kind: 'player', angle: 0, ...at });
    expect(moved.things.filter((t) => t.kind === 'player')).toEqual([
      { kind: 'player', column: 4, row: 4, offsetX: 0, offsetY: 0, angle: 0 },
    ]);
  });

  it('turns places into cells with offsets and back', () => {
    const at = placeAt(2.75, 1.25);
    expect(at).toEqual({ column: 2, row: 1, offsetX: 16, offsetY: 16 });
    expect(thingCenter({ kind: 'bat', angle: 0, ...at })).toEqual([2.75, 1.25]);
  });

  it('renames a material on the map, but never onto another', () => {
    expect(patchMaterial(small, '.', { symbol: 'x' }).rows).toEqual(['xx#', 'x#x', '##x']);
    for (const symbol of ['D', '#', '', 'ab', ' ']) expect(patchMaterial(small, '.', { symbol })).toBe(small);
  });

  it('adds materials under a free symbol and turns removed ones to rock', () => {
    expect(addMaterial(small).materials.at(-1)?.symbol).toBe(',');
    expect(removeMaterial(small, '.').rows.join('')).toBe('#########');
  });
});
