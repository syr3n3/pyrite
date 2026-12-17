import { describe, expect, it } from 'vitest';
import { BLOB_MASKS, E, N, NE, S, W, autotileTable, groupTiles, placeTile, reduceMask, slotFor } from './autotile';
import {
  TilemapFormatError,
  decodeCells,
  encodeCells,
  formatTilemap,
  formatTileset,
  newTilemap,
  newTileset,
  parseTilemap,
  parseTileset,
  resizeTilemap,
  tagsOf,
  type Tileset,
} from './format';
import { cellsBetween, connectedCells, markerAt, moveMarker, paintCells, placeMarker, removeMarker } from './edit';

describe('tileset and tilemap files', () => {
  it('keeps a tileset through saving and loading', () => {
    const set: Tileset = {
      ...newTileset('assets/tiles/forest.png', 16),
      tags: { 0: 'solid', 5: 'ladder', 9: 'water' },
      customTags: ['water'],
      autotiles: [{ name: 'ground', layout: 47, first: 16 }],
    };
    expect(parseTileset(formatTileset(set))).toEqual(set);
    expect(tagsOf(set)).toEqual(['solid', 'one-way', 'hazard', 'ladder', 'water']);
  });

  it('drops tags and groups it does not understand', () => {
    const text = JSON.stringify({
      format: 1,
      image: 'a.png',
      tileSize: 8,
      tags: { 1: 'lava', 2: 'solid', x: 'solid' },
      autotiles: [{ name: 'g', layout: 12, first: 0 }],
    });
    expect(parseTileset(text)).toMatchObject({ tags: { 2: 'solid' }, autotiles: [] });
  });

  it('says what is wrong with a tileset', () => {
    const bad = (raw: object) => () => parseTileset(JSON.stringify({ format: 1, ...raw }));
    expect(bad({ tileSize: 16 })).toThrow(/needs a picture/);
    expect(bad({ image: 'a.png', tileSize: 20 })).toThrow('The tile size should be one of 8, 16, 24, 32, 48.');
    expect(() => parseTileset('{"format": 2}')).toThrow(/newer Pyrite/);
  });

  it('keeps a map, one line per layer', () => {
    const map = newTilemap('tilesets/forest.tileset.json', 4, 3);
    (map.layers[1] as { cells: number[] }).cells[5] = 7;
    map.collision[11] = 1;
    map.markers.push({ kind: 'player', column: 1, row: 2, name: '' });
    const text = formatTilemap(map);
    expect(parseTilemap(text)).toEqual(map);
    expect(text).toContain('{ "name": "art", "cells": [5,0,1,7,6,0] }');
  });

  it('runs of cells must fill the map', () => {
    expect(encodeCells([0, 0, 3, 3, 3, 0])).toEqual([2, 0, 3, 3, 1, 0]);
    expect(decodeCells([2, 0, 3, 3, 1, 0], 6, 'x')).toEqual([0, 0, 3, 3, 3, 0]);
    expect(() => decodeCells([2, 0], 3, 'The art layer')).toThrow('The art layer has 2 cells, but the map has 3.');
    expect(() => decodeCells([1], 1, 'x')).toThrow(TilemapFormatError);
  });

  it('leaves out markers off the map', () => {
    const map = newTilemap('t', 2, 2);
    const raw = JSON.parse(formatTilemap(map));
    raw.markers = [
      { kind: 'enemy', column: 1, row: 1, name: 'slime' },
      { kind: 'enemy', column: 5, row: 1, name: 'slime' },
      { kind: 'dragon', column: 0, row: 0 },
    ];
    expect(parseTilemap(JSON.stringify(raw)).markers).toEqual([{ kind: 'enemy', column: 1, row: 1, name: 'slime' }]);
  });

  it('resizes from the top left', () => {
    const map = newTilemap('t', 3, 2);
    (map.layers[0] as { cells: number[] }).cells = [1, 2, 3, 4, 5, 6];
    map.markers.push({ kind: 'item', column: 2, row: 0, name: 'coin' });
    const small = resizeTilemap(map, 2, 3);
    expect(small.layers[0]?.cells).toEqual([1, 2, 4, 5, 0, 0]);
    expect(small.markers).toEqual([]);
  });
});

describe('autotiling', () => {
  it('has 47 pieces for the blob layout', () => {
    expect(BLOB_MASKS).toHaveLength(47);
    expect(reduceMask(NE)).toBe(0);
    expect(reduceMask(N | E | NE)).toBe(N | E | NE);
  });

  it('picks pieces for each layout', () => {
    expect(slotFor(16, N | E | S | W)).toBe(15);
    expect(slotFor(16, 0)).toBe(0);
    // The 9-tile box: the top left corner has ground to the right and below.
    expect(slotFor(9, E | S)).toBe(0);
    expect(slotFor(9, N | E | S | W)).toBe(4);
    expect(slotFor(9, N | W)).toBe(8);
    expect(slotFor(47, 0)).toBe(0);
    expect(slotFor(47, 255)).toBe(46);
  });

  it('finds the tiles of a group in the picture', () => {
    // A 3 by 3 group whose top left is tile 2 in a picture 10 tiles across.
    expect(groupTiles({ name: 'g', layout: 9, first: 2 }, 10)).toEqual([2, 3, 4, 12, 13, 14, 22, 23, 24]);
    expect(autotileTable({ name: 'g', layout: 9, first: 2 }, 10)[0]).toBe(14);
  });

  it('fits a cell and its neighbours as it is painted', () => {
    const set = { ...newTileset('a.png', 16), autotiles: [{ name: 'g', layout: 9 as const, first: 0 }] };
    const grid = { columns: 4, rows: 3, cells: Array<number>(12).fill(0) };
    // A row of ground along the bottom, which carries on past the edges.
    for (let c = 0; c < 4; c++) placeTile(grid, set, 3, c, 2, 1);
    // Tiles are numbered from 1 in cells: the top middle piece, tile 1, is 2.
    expect(grid.cells.slice(8)).toEqual([2, 2, 2, 2]);
    // Ground above the second cell makes it the middle, and the new one a top.
    placeTile(grid, set, 3, 1, 1, 1);
    expect(grid.cells[5]).toBe(2);
    expect(grid.cells[9]).toBe(5);
    placeTile(grid, set, 3, 1, 1, 0);
    expect(grid.cells[9]).toBe(2);
  });
});

describe('editing maps', () => {
  const set = { ...newTileset('a.png', 16), autotiles: [{ name: 'g', layout: 9 as const, first: 0 }] };

  it('paints tiles, groups and tags, leaving the old map as it was', () => {
    const map = newTilemap('t', 3, 2);
    const painted = paintCells(
      map,
      1,
      cellsBetween({ column: 0, row: 1 }, { column: 2, row: 1 }),
      { kind: 'group', group: 0 },
      set,
      3,
    );
    expect(painted.layers[1]?.cells).toEqual([0, 0, 0, 2, 2, 2]);
    expect(map.layers[1]?.cells).toEqual([0, 0, 0, 0, 0, 0]);
    const tagged = paintCells(painted, 'collision', [{ column: 1, row: 0 }], { kind: 'tag', tag: 4 }, set, 3);
    expect(tagged.collision).toEqual([0, 4, 0, 0, 0, 0]);
    const tile = paintCells(
      tagged,
      0,
      [
        { column: 9, row: 0 },
        { column: 0, row: 0 },
      ],
      // In a picture 4 tiles across, tile 3 is outside the group's 3 by 3 block.
      { kind: 'tile', tile: 3 },
      set,
      4,
    );
    expect(tile.layers[0]?.cells).toEqual([4, 0, 0, 0, 0, 0]);
    expect(paintCells(tile, 0, [{ column: 0, row: 0 }], { kind: 'erase' }, set, 3).layers[0]?.cells[0]).toBe(0);
  });

  it('fills joined cells of the same kind', () => {
    const map = newTilemap('t', 3, 3);
    map.collision = [1, 1, 0, 0, 1, 0, 1, 0, 0];
    expect(connectedCells(map, 'collision', { column: 2, row: 0 })).toHaveLength(4);
    expect(connectedCells(map, 'collision', { column: 0, row: 2 })).toEqual([{ column: 0, row: 2 }]);
  });

  it('keeps one marker per cell and one player start', () => {
    let map = newTilemap('t', 3, 3);
    map = placeMarker(map, { kind: 'player', column: 0, row: 0, name: '' });
    map = placeMarker(map, { kind: 'enemy', column: 1, row: 0, name: 'slime' });
    map = placeMarker(map, { kind: 'player', column: 2, row: 2, name: '' });
    expect(map.markers.map((m) => m.kind)).toEqual(['enemy', 'player']);
    map = placeMarker(map, { kind: 'item', column: 1, row: 0, name: 'coin' });
    expect(map.markers.map((m) => m.name)).toEqual(['', 'coin']);
    map = moveMarker(map, markerAt(map, { column: 1, row: 0 }), { column: 2, row: 2 });
    expect(map.markers).toEqual([{ kind: 'item', column: 2, row: 2, name: 'coin' }]);
    expect(removeMarker(map, 0).markers).toEqual([]);
  });
});
