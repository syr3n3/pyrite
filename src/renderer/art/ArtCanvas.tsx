import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { ArtDocument } from '@shared/art/document';
import {
  clipRect,
  drawEllipse,
  drawLine,
  drawRect,
  floodFill,
  getPixel,
  lift,
  place,
  rectBetween,
  type Grid,
  type Mirror,
  type Point,
  type Rect,
} from '@shared/art/draw';
import { useShownTheme } from '../theme/use-theme';
import { paintArt } from './paint';
import styles from './ArtEditor.module.css';

export type ArtTool = 'pencil' | 'eraser' | 'fill' | 'line' | 'rect' | 'ellipse' | 'select' | 'move' | 'picker';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 48;

interface ArtCanvasProps {
  doc: ArtDocument;
  frame: number;
  layer: number;
  tool: ArtTool;
  // Palette indexes for the left and right mouse buttons. 0 is see-through.
  colors: [number, number];
  mirror: Mirror;
  filled: boolean;
  zoom: number;
  onZoom: (zoom: number) => void;
  grid: boolean;
  onion: boolean;
  selection: Rect | null;
  onSelection: (selection: Rect | null) => void;
  onChange: (doc: ArtDocument) => void;
  onPick: (index: number, button: 0 | 1) => void;
}

// What the pointer is doing while a button is held. `base` is the layer as it was before.
type Drag =
  | { kind: 'stroke'; value: number; last: Point }
  | { kind: 'shape'; value: number; from: Point; to: Point; base: Uint8Array }
  | { kind: 'select'; from: Point; to: Point }
  | { kind: 'move'; from: Point; piece: Grid; box: Rect; base: Uint8Array; offset: Point };

function withLayer(doc: ArtDocument, frame: number, layer: number, pixels: Uint8Array): ArtDocument {
  return {
    ...doc,
    frames: doc.frames.map((f, i) =>
      i === frame ? { ...f, pixels: f.pixels.map((p, j) => (j === layer ? pixels : p)) } : f,
    ),
  };
}

export function ArtCanvas(props: ArtCanvasProps) {
  const { doc, frame, layer, tool, colors, mirror, filled, zoom, onZoom, grid, onion, selection } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // The layer being drawn on, shown before the stroke is committed as one undo step.
  const [draft, setDraft] = useState<Uint8Array | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const theme = useShownTheme();

  const shown = useMemo(() => (draft ? withLayer(doc, frame, layer, draft) : doc), [draft, doc, frame, layer]);
  const liveSelection = useMemo(() => {
    if (drag?.kind === 'select') return rectBetween(drag.from, drag.to);
    if (drag?.kind === 'move' && selection) {
      return { ...selection, x: selection.x + drag.offset.x, y: selection.y + drag.offset.y };
    }
    return selection;
  }, [drag, selection]);

  useEffect(() => {
    if (canvas.current) {
      paintArt(canvas.current, shown, {
        zoom,
        frame,
        grid,
        onion,
        selection: liveSelection,
        hover: drag ? null : hover,
      });
    }
  }, [shown, zoom, frame, grid, onion, liveSelection, hover, drag, theme]);

  useLayoutEffect(() => {
    const box = scroller.current;
    const at = anchor.current;
    anchor.current = null;
    if (!box || !at || !canvas.current) return;
    box.scrollLeft = canvas.current.offsetLeft + at.x * zoom - at.left;
    box.scrollTop = canvas.current.offsetTop + at.y * zoom - at.top;
  }, [zoom]);

  // React listens for wheel events passively, which couldn't stop the panel from scrolling.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !canvas.current) return;
      e.preventDefault();
      const next = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, e.deltaY < 0 ? zoom + Math.max(1, zoom / 4) : zoom - Math.max(1, zoom / 5)),
      );
      const rounded = Math.round(next);
      if (rounded === zoom) return;
      const bounds = box.getBoundingClientRect();
      const left = e.clientX - bounds.left;
      const top = e.clientY - bounds.top;
      anchor.current = {
        x: (box.scrollLeft + left - canvas.current.offsetLeft) / zoom,
        y: (box.scrollTop + top - canvas.current.offsetTop) / zoom,
        left,
        top,
      };
      onZoom(rounded);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [zoom, onZoom]);

  const pixels = doc.frames[frame]?.pixels[layer];
  if (!pixels) return null;
  const visible = doc.layers[layer]?.visible !== false;

  const pointAt = (e: PointerEvent): Point => {
    const box = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    return { x: Math.floor((e.clientX - box.left) / zoom), y: Math.floor((e.clientY - box.top) / zoom) };
  };
  const gridOf = (p: Uint8Array): Grid => ({ width: doc.width, height: doc.height, pixels: p });

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 2) return;
    const p = pointAt(e);
    const button = e.button === 2 ? 1 : 0;
    const value = tool === 'eraser' ? 0 : colors[button];
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'picker') {
      props.onPick(getPixel(gridOf(pixels), p.x, p.y), button);
      return;
    }
    if (tool === 'select') {
      setDrag({ kind: 'select', from: p, to: p });
      return;
    }
    if (!visible) return;
    if (tool === 'fill') {
      const next = pixels.slice();
      floodFill(gridOf(next), p, value, mirror);
      props.onChange(withLayer(doc, frame, layer, next));
      return;
    }
    if (tool === 'move') {
      const box = selection ?? { x: 0, y: 0, width: doc.width, height: doc.height };
      const base = pixels.slice();
      const piece = lift(gridOf(base), box);
      setDraft(pixels.slice());
      setDrag({ kind: 'move', from: p, piece, box, base, offset: { x: 0, y: 0 } });
      return;
    }
    const next = pixels.slice();
    if (tool === 'pencil' || tool === 'eraser') {
      drawLine(gridOf(next), p, p, value, mirror);
      setDraft(next);
      setDrag({ kind: 'stroke', value, last: p });
      return;
    }
    setDraft(next);
    setDrag({ kind: 'shape', value, from: p, to: p, base: pixels.slice() });
    drawShape(next, p, p, value);
  };

  const drawShape = (target: Uint8Array, from: Point, to: Point, value: number) => {
    const g = gridOf(target);
    if (tool === 'line') drawLine(g, from, to, value, mirror);
    else if (tool === 'rect') drawRect(g, rectBetween(from, to), value, filled, mirror);
    else if (tool === 'ellipse') drawEllipse(g, rectBetween(from, to), value, filled, mirror);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = pointAt(e);
    setHover(p.x >= 0 && p.y >= 0 && p.x < doc.width && p.y < doc.height ? p : null);
    if (!drag) return;
    if (drag.kind === 'stroke' && draft) {
      if (p.x === drag.last.x && p.y === drag.last.y) return;
      const next = draft.slice();
      drawLine(gridOf(next), drag.last, p, drag.value, mirror);
      setDraft(next);
      setDrag({ ...drag, last: p });
    } else if (drag.kind === 'shape') {
      if (p.x === drag.to.x && p.y === drag.to.y) return;
      const next = drag.base.slice();
      drawShape(next, drag.from, p, drag.value);
      setDraft(next);
      setDrag({ ...drag, to: p });
    } else if (drag.kind === 'select') {
      setDrag({ ...drag, to: p });
    } else if (drag.kind === 'move') {
      const offset = { x: p.x - drag.from.x, y: p.y - drag.from.y };
      if (offset.x === drag.offset.x && offset.y === drag.offset.y) return;
      const next = drag.base.slice();
      place(gridOf(next), drag.piece, { x: drag.box.x + offset.x, y: drag.box.y + offset.y });
      setDraft(next);
      setDrag({ ...drag, offset });
    }
  };

  const finish = () => {
    if (drag?.kind === 'select') {
      const r = clipRect(doc, rectBetween(drag.from, drag.to));
      props.onSelection(r && (r.width > 1 || r.height > 1) ? r : null);
    } else if (drag?.kind === 'move' && selection) {
      props.onSelection(
        clipRect(doc, { ...selection, x: selection.x + drag.offset.x, y: selection.y + drag.offset.y }),
      );
    }
    if (draft && drag && drag.kind !== 'select') props.onChange(withLayer(doc, frame, layer, draft));
    setDraft(null);
    setDrag(null);
  };

  return (
    <div className={styles['scroller']} ref={scroller}>
      <canvas
        ref={canvas}
        className={styles['canvas']}
        data-testid="art-canvas"
        data-tool={tool}
        aria-label={`Frame ${frame + 1}, layer ${doc.layers[layer]?.name ?? ''}`}
        role="img"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}
