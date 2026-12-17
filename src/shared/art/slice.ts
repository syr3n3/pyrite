import type { Rect } from './draw';
import type { Rgba } from './render';

// Cutting a sprite sheet into frames. A sheet is a grid of cells, either of a set size or a set
// number of rows and columns, with an optional margin around the edge and spacing between.

export type SliceBy = 'size' | 'count';

export interface SliceSettings {
  by: SliceBy;
  cellWidth: number;
  cellHeight: number;
  columns: number;
  rows: number;
  margin: number;
  spacing: number;
}

export interface Cell extends Rect {
  row: number;
  column: number;
}

// Cells that fit wholly on the sheet, row by row.
export function sliceCells(width: number, height: number, s: SliceSettings): Cell[] {
  const margin = Math.max(0, Math.floor(s.margin));
  const spacing = Math.max(0, Math.floor(s.spacing));
  const inner = (size: number) => size - margin * 2;
  // With a count, the cell size is what's left after the margins and spacing, shared out.
  const share = (size: number, count: number) => Math.floor((inner(size) - spacing * (count - 1)) / count);
  const cellWidth = s.by === 'size' ? Math.floor(s.cellWidth) : share(width, Math.max(1, Math.floor(s.columns)));
  const cellHeight = s.by === 'size' ? Math.floor(s.cellHeight) : share(height, Math.max(1, Math.floor(s.rows)));
  if (cellWidth < 1 || cellHeight < 1) return [];
  const cells: Cell[] = [];
  for (let row = 0, y = margin; y + cellHeight <= height - margin; row++, y += cellHeight + spacing) {
    for (let column = 0, x = margin; x + cellWidth <= width - margin; column++, x += cellWidth + spacing) {
      cells.push({ x, y, width: cellWidth, height: cellHeight, row, column });
    }
  }
  return cells;
}

export function crop(image: Rgba, r: Rect): Rgba {
  const data = new Uint8ClampedArray(r.width * r.height * 4);
  for (let y = 0; y < r.height; y++) {
    const from = ((r.y + y) * image.width + r.x) * 4;
    data.set(image.data.subarray(from, from + r.width * 4), y * r.width * 4);
  }
  return { width: r.width, height: r.height, data };
}

// A cell with nothing in it, which sheets often have at the end of the last row.
export function isEmpty(image: Rgba, r: Rect): boolean {
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) {
      if ((image.data[(y * image.width + x) * 4 + 3] as number) > 0) return false;
    }
  }
  return true;
}

const MAX_GAP = 4;
const MIN_CELL = 4;

// What the guess needs to know about one direction of the picture: which lines are see-through,
// and for each line between two pixels, how many pixels touch across it.
interface Axis {
  size: number;
  clear: boolean[];
  touching: number[];
}

function axes(image: Rgba): [Axis, Axis] {
  const { width, height, data } = image;
  const solid = (x: number, y: number) => (data[(y * width + x) * 4 + 3] as number) > 0;
  const across: Axis = { size: width, clear: Array(width).fill(true), touching: Array(width + 1).fill(0) };
  const down: Axis = { size: height, clear: Array(height).fill(true), touching: Array(height + 1).fill(0) };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!solid(x, y)) continue;
      across.clear[x] = false;
      down.clear[y] = false;
      if (x > 0 && solid(x - 1, y)) across.touching[x] = (across.touching[x] ?? 0) + 1;
      if (y > 0 && solid(x, y - 1)) down.touching[y] = (down.touching[y] ?? 0) + 1;
    }
  }
  return [across, down];
}

// The smallest cell that fits the picture exactly with this margin and spacing, with nothing in
// the gaps and no sprite cut in two, or null if none does.
function bestCell(axis: Axis, margin: number, spacing: number): { cell: number; count: number } | null {
  const clear = (from: number, to: number) => axis.clear.slice(from, to).every(Boolean);
  if (!clear(0, margin) || !clear(axis.size - margin, axis.size)) return null;
  const inner = axis.size - margin * 2;
  for (let count = Math.floor((inner + spacing) / (MIN_CELL + spacing)); count >= 1; count--) {
    const cell = (inner - spacing * (count - 1)) / count;
    if (!Number.isInteger(cell)) continue;
    let fits = true;
    for (let i = 1; i < count && fits; i++) {
      const edge = margin + i * (cell + spacing);
      fits = spacing > 0 ? clear(edge - spacing, edge) : axis.touching[edge] === 0;
    }
    if (fits) return { cell, count };
  }
  return null;
}

// A first guess at the grid, from what's drawn: the margin and spacing, up to 4 pixels, that
// give the most frames without cutting through anything.
export function guessSettings(image: Rgba): SliceSettings {
  const base: SliceSettings = {
    by: 'size',
    cellWidth: image.width,
    cellHeight: image.height,
    columns: 1,
    rows: 1,
    margin: 0,
    spacing: 0,
  };
  const [across, down] = axes(image);
  let best = { ...base, frames: 1 };
  for (let margin = 0; margin <= MAX_GAP; margin++) {
    for (let spacing = 0; spacing <= MAX_GAP; spacing++) {
      const x = bestCell(across, margin, spacing);
      const y = bestCell(down, margin, spacing);
      if (!x || !y || x.count * y.count <= best.frames) continue;
      best = { ...base, cellWidth: x.cell, cellHeight: y.cell, margin, spacing, frames: x.count * y.count };
    }
  }
  const { frames: _frames, ...settings } = best;
  return settings;
}
