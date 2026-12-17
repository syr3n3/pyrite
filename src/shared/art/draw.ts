// Drawing on one layer of one frame: palette indexes in a width x height grid.

export interface Grid {
  width: number;
  height: number;
  pixels: Uint8Array;
}

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Drawing that repeats on the other side of the middle, across, down, or both.
export interface Mirror {
  x: boolean;
  y: boolean;
}

export const NO_MIRROR: Mirror = { x: false, y: false };

const inside = (g: Grid, x: number, y: number) => x >= 0 && y >= 0 && x < g.width && y < g.height;

export function getPixel(g: Grid, x: number, y: number): number {
  return inside(g, x, y) ? (g.pixels[y * g.width + x] as number) : 0;
}

export function setPixel(g: Grid, x: number, y: number, value: number, mirror: Mirror = NO_MIRROR): void {
  const points: [number, number][] = [[x, y]];
  if (mirror.x) points.push([g.width - 1 - x, y]);
  if (mirror.y) points.push([x, g.height - 1 - y]);
  if (mirror.x && mirror.y) points.push([g.width - 1 - x, g.height - 1 - y]);
  for (const [px, py] of points) if (inside(g, px, py)) g.pixels[py * g.width + px] = value;
}

// The pixels of a straight line, end points included, with no doubled-up corners.
export function linePoints(a: Point, b: Point): Point[] {
  const points: Point[] = [];
  let { x, y } = a;
  const dx = Math.abs(b.x - x);
  const dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1;
  const sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    points.push({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return points;
}

export function drawLine(g: Grid, a: Point, b: Point, value: number, mirror: Mirror = NO_MIRROR): void {
  for (const p of linePoints(a, b)) setPixel(g, p.x, p.y, value, mirror);
}

export function rectBetween(a: Point, b: Point): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 };
}

export function drawRect(g: Grid, r: Rect, value: number, filled: boolean, mirror: Mirror = NO_MIRROR): void {
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) {
      const edge = x === r.x || y === r.y || x === r.x + r.width - 1 || y === r.y + r.height - 1;
      if (filled || edge) setPixel(g, x, y, value, mirror);
    }
  }
}

// An ellipse that fits the box. The outline is the edge of the filled shape, which keeps it
// one pixel thick and without gaps at any size.
export function drawEllipse(g: Grid, r: Rect, value: number, filled: boolean, mirror: Mirror = NO_MIRROR): void {
  const cx = r.width / 2;
  const cy = r.height / 2;
  const inEllipse = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= r.width || y >= r.height) return false;
    const dx = (x + 0.5 - cx) / cx;
    const dy = (y + 0.5 - cy) / cy;
    return dx * dx + dy * dy <= 1.0001;
  };
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (!inEllipse(x, y)) continue;
      const edge = !inEllipse(x - 1, y) || !inEllipse(x + 1, y) || !inEllipse(x, y - 1) || !inEllipse(x, y + 1);
      if (filled || edge) setPixel(g, r.x + x, r.y + y, value, mirror);
    }
  }
}

// Fills the area of matching colour around a point, through edges but not corners.
export function floodFill(g: Grid, start: Point, value: number, mirror: Mirror = NO_MIRROR): void {
  const fillFrom = (sx: number, sy: number) => {
    if (!inside(g, sx, sy)) return;
    const target = getPixel(g, sx, sy);
    if (target === value) return;
    const stack: number[] = [sy * g.width + sx];
    while (stack.length) {
      const i = stack.pop() as number;
      if (g.pixels[i] !== target) continue;
      g.pixels[i] = value;
      const x = i % g.width;
      const y = (i - x) / g.width;
      if (x > 0) stack.push(i - 1);
      if (x < g.width - 1) stack.push(i + 1);
      if (y > 0) stack.push(i - g.width);
      if (y < g.height - 1) stack.push(i + g.width);
    }
  };
  fillFrom(start.x, start.y);
  if (mirror.x) fillFrom(g.width - 1 - start.x, start.y);
  if (mirror.y) fillFrom(start.x, g.height - 1 - start.y);
  if (mirror.x && mirror.y) fillFrom(g.width - 1 - start.x, g.height - 1 - start.y);
}

export function clipRect(g: Pick<Grid, 'width' | 'height'>, r: Rect): Rect | null {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  const right = Math.min(g.width, r.x + r.width);
  const bottom = Math.min(g.height, r.y + r.height);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
}

// The pixels inside a box, lifted out and left see-through behind, ready to be moved.
export function lift(g: Grid, r: Rect): Grid {
  const out: Grid = { width: r.width, height: r.height, pixels: new Uint8Array(r.width * r.height) };
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      out.pixels[y * r.width + x] = getPixel(g, r.x + x, r.y + y);
      if (inside(g, r.x + x, r.y + y)) g.pixels[(r.y + y) * g.width + r.x + x] = 0;
    }
  }
  return out;
}

// Puts lifted pixels down with their top left corner at a point. See-through pixels
// leave what is underneath.
export function place(g: Grid, piece: Grid, at: Point): void {
  for (let y = 0; y < piece.height; y++) {
    for (let x = 0; x < piece.width; x++) {
      const v = piece.pixels[y * piece.width + x] as number;
      if (v) setPixel(g, at.x + x, at.y + y, v);
    }
  }
}

export function flipGrid(g: Grid, across: boolean): Grid {
  const out = { ...g, pixels: new Uint8Array(g.pixels.length) };
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const from = across ? y * g.width + (g.width - 1 - x) : (g.height - 1 - y) * g.width + x;
      out.pixels[y * g.width + x] = g.pixels[from] as number;
    }
  }
  return out;
}
