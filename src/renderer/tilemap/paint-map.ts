import type { Cell } from '@shared/tilemap/edit';
import { tagsOf, type MarkerKind, type Tilemap, type Tileset } from '@shared/tilemap/format';
import { tagColour, type Picture } from './use-picture';

// Draws a tilemap for the editor: its tile layers, the collision layer, markers and the grid.

export const MARKER_LETTERS: Record<MarkerKind, string> = { player: 'P', enemy: 'E', item: 'I', other: 'O' };
export const MARKER_COLOURS: Record<MarkerKind, string> = {
  player: '#3fb68b',
  enemy: '#e5534b',
  item: '#e8b93a',
  other: '#9b7bd4',
};

export interface MapView {
  zoom: number;
  hidden: Set<number>;
  collision: boolean;
  markers: boolean;
  grid: boolean;
  pending: Cell[];
  selectedMarker: number | null;
}

export function drawTile(
  ctx: CanvasRenderingContext2D,
  picture: Picture,
  set: Tileset,
  tile: number,
  x: number,
  y: number,
  size: number,
) {
  const columns = Math.floor(picture.width / set.tileSize);
  if (columns < 1) return;
  const sx = (tile % columns) * set.tileSize;
  const sy = Math.floor(tile / columns) * set.tileSize;
  ctx.drawImage(picture.bitmap, sx, sy, set.tileSize, set.tileSize, x, y, size, size);
}

export function paintMap(
  canvas: HTMLCanvasElement,
  map: Tilemap,
  set: Tileset | null,
  picture: Picture | null,
  view: MapView,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = view.zoom;
  canvas.width = map.columns * size;
  canvas.height = map.rows * size;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (set && picture) {
    map.layers.forEach((layer, l) => {
      if (view.hidden.has(l)) return;
      layer.cells.forEach((cell, i) => {
        if (cell > 0)
          drawTile(ctx, picture, set, cell - 1, (i % map.columns) * size, Math.floor(i / map.columns) * size, size);
      });
    });
  }

  if (view.collision && set) {
    const tags = tagsOf(set);
    map.collision.forEach((tag, i) => {
      if (tag === 0) return;
      const x = (i % map.columns) * size;
      const y = Math.floor(i / map.columns) * size;
      const colour = tagColour(tags[tag - 1] ?? '', set.customTags);
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, size, size);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
    });
  }

  if (view.grid && size >= 12) {
    ctx.strokeStyle =
      getComputedStyle(canvas).getPropertyValue('--color-pixel-grid').trim() || 'rgb(128 128 128 / 30%)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < map.columns; c++) {
      ctx.moveTo(c * size + 0.5, 0);
      ctx.lineTo(c * size + 0.5, canvas.height);
    }
    for (let r = 1; r < map.rows; r++) {
      ctx.moveTo(0, r * size + 0.5);
      ctx.lineTo(canvas.width, r * size + 0.5);
    }
    ctx.stroke();
  }

  if (view.markers) {
    ctx.font = `700 ${Math.max(9, Math.round(size * 0.45))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    map.markers.forEach((m, i) => {
      const cx = (m.column + 0.5) * size;
      const cy = (m.row + 0.5) * size;
      const r = size * 0.36;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = MARKER_COLOURS[m.kind];
      ctx.fill();
      ctx.lineWidth = i === view.selectedMarker ? 3 : 1.5;
      ctx.strokeStyle = i === view.selectedMarker ? '#ffffff' : 'rgb(0 0 0 / 60%)';
      ctx.stroke();
      ctx.fillStyle = '#141418';
      ctx.fillText(MARKER_LETTERS[m.kind], cx, cy + 1);
    });
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  for (const c of view.pending) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(c.column * size + 0.5, c.row * size + 0.5, size - 1, size - 1);
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(c.column * size + 1.5, c.row * size + 1.5, size - 3, size - 3);
  }
}
