import type { ArtDocument } from '@shared/art/document';
import type { Rect } from '@shared/art/draw';
import { flatten, type Rgba } from '@shared/art/render';

// Draws the art editor's canvas: the frame, enlarged, with the frame before it faintly
// underneath, the pixel grid, and the selection.

export interface PaintOptions {
  zoom: number;
  frame: number;
  grid: boolean;
  onion: boolean;
  selection: Rect | null;
  // The pixel under the pointer, outlined so you can see where a click lands.
  hover: { x: number; y: number } | null;
}

// Pixel lines get in the way below this zoom.
export const GRID_ZOOM = 6;

function toCanvas(image: Rgba): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  c.getContext('2d')?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return c;
}

const cssColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function paintArt(canvas: HTMLCanvasElement, doc: ArtDocument, o: PaintOptions): void {
  const width = doc.width * o.zoom;
  const height = doc.height * o.zoom;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;

  if (o.onion && o.frame > 0) {
    ctx.globalAlpha = 0.3;
    ctx.drawImage(toCanvas(flatten(doc, o.frame - 1)), 0, 0, width, height);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(toCanvas(flatten(doc, o.frame)), 0, 0, width, height);

  if (o.grid && o.zoom >= GRID_ZOOM) {
    ctx.strokeStyle = cssColor('--color-pixel-grid');
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < doc.width; x++) {
      ctx.moveTo(x * o.zoom + 0.5, 0);
      ctx.lineTo(x * o.zoom + 0.5, height);
    }
    for (let y = 1; y < doc.height; y++) {
      ctx.moveTo(0, y * o.zoom + 0.5);
      ctx.lineTo(width, y * o.zoom + 0.5);
    }
    ctx.stroke();
  }

  // White under black reads on any colour. The selection's black part is dashed.
  const box = (r: Rect, dashed: boolean) => {
    const x = r.x * o.zoom + 0.5;
    const y = r.y * o.zoom + 0.5;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(x, y, r.width * o.zoom - 1, r.height * o.zoom - 1);
    ctx.strokeStyle = '#000000';
    if (dashed) {
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(x, y, r.width * o.zoom - 1, r.height * o.zoom - 1);
      ctx.setLineDash([]);
    } else {
      ctx.strokeRect(x + 1, y + 1, r.width * o.zoom - 3, r.height * o.zoom - 3);
    }
  };
  if (o.hover) box({ ...o.hover, width: 1, height: 1 }, false);
  if (o.selection) box(o.selection, true);
}
