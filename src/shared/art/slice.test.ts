import { describe, expect, it } from 'vitest';
import { artFromImages, type Rgba } from './render';
import { crop, guessSettings, isEmpty, sliceCells, type SliceSettings } from './slice';

const settings = (s: Partial<SliceSettings>): SliceSettings => ({
  by: 'size',
  cellWidth: 16,
  cellHeight: 16,
  columns: 1,
  rows: 1,
  margin: 0,
  spacing: 0,
  ...s,
});

// A sheet where each pixel's red is its x and green its y, so crops can be checked.
function sheet(width: number, height: number): Rgba {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([x, y, 0, 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

describe('slicing sprite sheets', () => {
  it('cuts by cell size, row by row, leaving out cells that run off the edge', () => {
    const cells = sliceCells(40, 32, settings({ cellWidth: 16, cellHeight: 16 }));
    expect(cells.map((c) => [c.x, c.y, c.row, c.column])).toEqual([
      [0, 0, 0, 0],
      [16, 0, 0, 1],
      [0, 16, 1, 0],
      [16, 16, 1, 1],
    ]);
  });

  it('takes margin and spacing into account', () => {
    const cells = sliceCells(37, 20, settings({ cellWidth: 16, cellHeight: 16, margin: 2, spacing: 1 }));
    expect(cells.map((c) => [c.x, c.y])).toEqual([
      [2, 2],
      [19, 2],
    ]);
  });

  it('cuts by rows and columns', () => {
    const cells = sliceCells(98, 50, settings({ by: 'count', columns: 3, rows: 2, margin: 1, spacing: 2 }));
    expect(cells).toHaveLength(6);
    expect(cells[0]).toMatchObject({ x: 1, y: 1, width: 30, height: 23 });
    expect(cells[5]).toMatchObject({ x: 65, y: 26 });
  });

  it('makes nothing from settings that leave no room', () => {
    expect(sliceCells(10, 10, settings({ cellWidth: 0 }))).toEqual([]);
    expect(sliceCells(10, 10, settings({ by: 'count', columns: 20, spacing: 1 }))).toEqual([]);
  });

  it('crops a cell and spots empty ones', () => {
    const image = sheet(8, 8);
    const part = crop(image, { x: 2, y: 3, width: 2, height: 2 });
    expect([...part.data.slice(0, 4)]).toEqual([2, 3, 0, 255]);
    expect([...part.data.slice(12, 16)]).toEqual([3, 4, 0, 255]);
    const blank: Rgba = { width: 4, height: 4, data: new Uint8ClampedArray(64) };
    expect(isEmpty(blank, { x: 0, y: 0, width: 4, height: 4 })).toBe(true);
    expect(isEmpty(image, { x: 0, y: 0, width: 1, height: 1 })).toBe(false);
  });

  it('guesses the grid from what is drawn', () => {
    // Blobs of 6 by 6 in cells of 8, with a margin of 2 and spacing of 1.
    const drawn = (columns: number, rows: number, cell: number, margin: number, spacing: number, blob: number) => {
      const width = margin * 2 + columns * cell + (columns - 1) * spacing;
      const height = margin * 2 + rows * cell + (rows - 1) * spacing;
      const data = new Uint8ClampedArray(width * height * 4);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < columns; c++) {
          for (let y = 0; y < blob; y++) {
            for (let x = 0; x < blob; x++) {
              data[((margin + r * (cell + spacing) + y) * width + margin + c * (cell + spacing) + x) * 4 + 3] = 255;
            }
          }
        }
      }
      return { width, height, data };
    };
    expect(guessSettings(drawn(4, 2, 8, 2, 1, 6))).toMatchObject({
      cellWidth: 8,
      cellHeight: 8,
      margin: 2,
      spacing: 1,
    });
    // Sprites that fill their cells: the lines between them can't be told apart from inside a
    // sprite, except that pixels touch across them.
    expect(guessSettings(drawn(3, 1, 16, 0, 0, 15))).toMatchObject({ cellWidth: 16, cellHeight: 16 });
    // A single picture stays whole.
    expect(guessSettings(drawn(1, 1, 20, 0, 0, 20))).toMatchObject({ cellWidth: 20, cellHeight: 20 });
  });

  it('turns frames into one art file with a shared palette', () => {
    const red: Rgba = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255]) };
    const blue: Rgba = { width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 255, 255]) };
    const doc = artFromImages([red, blue, red], 'Hero');
    expect(doc.palette).toEqual(['#ff0000', '#0000ff']);
    expect(doc.frames.map((f) => f.pixels[0]?.[0])).toEqual([1, 2, 1]);
    expect(doc.sprite).toBe('Hero');
  });
});
