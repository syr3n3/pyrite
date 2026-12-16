import { sectorsOf } from '@shared/levels/build';
import { columnsOf, thingCenter } from '@shared/levels/edit';
import { EXIT, PLAYER, ROCK, type Level, type Material, type Thing } from '@shared/levels/format';
import type { Cell } from '@shared/levels/validate';

// Draws a level from above.

export interface View {
  // Pixels across a cell.
  zoom: number;
  rooms: boolean;
  selected: number | null;
  // Cells to point out: ones with a problem, and the ones a tool is about to change.
  marked: readonly Cell[];
  pending: readonly Cell[];
}

// Below this, symbols and letters would be too small to read.
const TEXT_ZOOM = 14;

const KIND_SIGNS: Record<Material['kind'], string> = { none: '', spikes: '▲', crusher: '▼', secret: '?', exit: 'E' };

type Colors = (name: string) => string;

function drawDoor(ctx: CanvasRenderingContext2D, m: Material, x: number, y: number, zoom: number, color: Colors) {
  const inset = zoom * 0.12;
  ctx.strokeStyle = color('--color-map-mark-edge');
  ctx.lineWidth = Math.max(1, zoom * 0.06);
  ctx.fillStyle = color(m.door === 'key' || m.door === 'boss' ? '--color-accent' : '--color-map-thing');
  // A secret door looks like part of the wall, so it's only outlined.
  if (m.door !== 'secret') ctx.fillRect(x + inset, y + inset, zoom - inset * 2, zoom - inset * 2);
  ctx.strokeRect(x + inset, y + inset, zoom - inset * 2, zoom - inset * 2);
}

function sign(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: Colors) {
  ctx.font = `600 ${size}px ${color('--font-ui')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size * 0.22);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color('--color-map-mark-edge');
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color('--color-map-mark');
  ctx.fillText(text, x, y);
}

function drawThing(ctx: CanvasRenderingContext2D, t: Thing, selected: boolean, zoom: number, color: Colors) {
  const [x, y] = thingCenter(t).map((v) => v * zoom) as [number, number];
  const radius = zoom * 0.26;
  const fill = t.kind === PLAYER ? '--color-map-player' : t.kind === EXIT ? '--color-map-exit' : '--color-map-thing';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color(fill);
  ctx.fill();
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = color(selected ? '--color-accent' : '--color-map-mark');
  ctx.stroke();
  if (t.kind === PLAYER) {
    const turn = (t.angle * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(turn) * zoom * 0.48, y - Math.sin(turn) * zoom * 0.48);
    ctx.stroke();
  }
  if (zoom >= TEXT_ZOOM) sign(ctx, t.kind.slice(0, 1).toUpperCase(), x, y + 1, zoom * 0.3, color);
}

export function drawLevel(canvas: HTMLCanvasElement, level: Level, view: View): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const styles = getComputedStyle(canvas);
  const color: Colors = (name) => styles.getPropertyValue(name).trim();
  const { zoom } = view;
  const [columns, rows] = [columnsOf(level), level.rows.length];
  const ratio = window.devicePixelRatio;
  canvas.width = columns * zoom * ratio;
  canvas.height = rows * zoom * ratio;
  ctx.scale(ratio, ratio);

  const materials = new Map(level.materials.map((m) => [m.symbol, m]));
  level.rows.forEach((line, r) =>
    [...line].forEach((symbol, c) => {
      const m = materials.get(symbol);
      ctx.fillStyle = m ? m.floorColor : color(symbol === ROCK ? '--color-map-rock' : '--color-danger');
      ctx.fillRect(c * zoom, r * zoom, zoom, zoom);
      if (m && m.door !== 'none') drawDoor(ctx, m, c * zoom, r * zoom, zoom, color);
      const text = m ? KIND_SIGNS[m.kind] : symbol === ROCK ? '' : symbol;
      if (text && zoom >= TEXT_ZOOM) sign(ctx, text, (c + 0.5) * zoom, (r + 0.5) * zoom, zoom * 0.4, color);
    }),
  );

  ctx.strokeStyle = color('--color-map-grid');
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < columns; c++) {
    ctx.moveTo(c * zoom + 0.5, 0);
    ctx.lineTo(c * zoom + 0.5, rows * zoom);
  }
  for (let r = 1; r < rows; r++) {
    ctx.moveTo(0, r * zoom + 0.5);
    ctx.lineTo(columns * zoom, r * zoom + 0.5);
  }
  ctx.stroke();

  if (view.rooms) {
    ctx.strokeStyle = color('--color-accent');
    ctx.lineWidth = 2;
    for (const s of sectorsOf(level))
      ctx.strokeRect(s.column * zoom + 1, s.row * zoom + 1, s.width * zoom - 2, s.height * zoom - 2);
  }
  level.things.forEach((t, i) => drawThing(ctx, t, i === view.selected, zoom, color));

  const outline = (cells: readonly Cell[], name: string) => {
    ctx.strokeStyle = color(name);
    ctx.lineWidth = 2;
    for (const [c, r] of cells) ctx.strokeRect(c * zoom + 1, r * zoom + 1, zoom - 2, zoom - 2);
  };
  outline(view.pending, '--color-map-mark');
  outline(view.marked, '--color-danger');
}
