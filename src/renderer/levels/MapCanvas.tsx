import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  addThing,
  cellsBetween,
  cellsInside,
  columnsOf,
  connected,
  isOnMap,
  paint,
  patchThing,
  placeAt,
  thingCenter,
} from '@shared/levels/edit';
import { ROCK, type Level } from '@shared/levels/format';
import type { Cell } from '@shared/levels/validate';
import { useAppStore } from '../state/app-store';
import { drawLevel } from './draw';
import styles from './MapEditor.module.css';

export type Tool = 'paint' | 'box' | 'fill' | 'erase' | 'things' | 'play';

interface MapCanvasProps {
  level: Level;
  tool: Tool;
  symbol: string;
  thingKind: string;
  zoom: number;
  onZoom: (zoom: number) => void;
  rooms: boolean;
  marked: readonly Cell[];
  selected: number | null;
  onSelect: (index: number | null) => void;
  onChange: (level: Level, key?: string) => void;
  onPick: (symbol: string) => void;
  onPlayFrom: (cell: Cell) => void;
}

// What the pointer is doing while its button is held.
type Drag =
  | { kind: 'stroke'; id: string; symbol: string; last: Cell }
  | { kind: 'box'; from: Cell; to: Cell }
  | { kind: 'thing'; id: string; index: number; moved: boolean }
  | { kind: 'pan'; x: number; y: number };

export const MIN_ZOOM = 8;
export const MAX_ZOOM = 72;

let strokes = 0;

export function MapCanvas(props: MapCanvasProps) {
  const { level, tool, symbol, thingKind, zoom, onZoom, rooms, marked, selected, onSelect, onChange } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  // Where to keep the map under the pointer after a zoom, in cells and pixels.
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  // Colours come from the theme, so a theme change means drawing again.
  const theme = useAppStore((s) => s.settings?.theme);

  const pending = drag?.kind === 'box' ? cellsInside(drag.from, drag.to) : hover && !drag ? [hover] : [];
  const pendingKey = pending.join(';');

  useEffect(() => {
    if (canvas.current) drawLevel(canvas.current, level, { zoom, rooms, selected, marked, pending });
    // `pending` is a new array on every render; its key says when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, zoom, rooms, selected, marked, pendingKey, theme]);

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
      const map = canvas.current.getBoundingClientRect();
      const view = box.getBoundingClientRect();
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2))));
      anchor.current = {
        x: (e.clientX - map.left) / zoom,
        y: (e.clientY - map.top) / zoom,
        left: e.clientX - view.left,
        top: e.clientY - view.top,
      };
      onZoom(next);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, [zoom, onZoom]);

  const placeOf = (e: PointerEvent): [x: number, y: number] => {
    const box = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    return [(e.clientX - box.left) / zoom, (e.clientY - box.top) / zoom];
  };
  const cellAt = (e: PointerEvent): Cell => {
    const [x, y] = placeOf(e);
    return [Math.floor(x), Math.floor(y)];
  };
  const thingAt = ([x, y]: [number, number]): number =>
    level.things.findLastIndex((t) => {
      const [tx, ty] = thingCenter(t);
      return Math.hypot(tx - x, ty - y) < 0.32;
    });

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const cell = cellAt(e);
    if (e.button === 1) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: 'pan', x: e.clientX, y: e.clientY });
      return;
    }
    if (!isOnMap(level, cell)) return;
    // Right click picks up the material under the pointer, as in most paint programs.
    if (e.button === 2) {
      props.onPick(level.rows[cell[1]]?.[cell[0]] ?? ROCK);
      return;
    }
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = `drag-${++strokes}`;
    if (tool === 'play') props.onPlayFrom(cell);
    else if (tool === 'fill') onChange(paint(level, connected(level, cell), symbol));
    else if (tool === 'box') setDrag({ kind: 'box', from: cell, to: cell });
    else if (tool === 'things') {
      const index = thingAt(placeOf(e));
      if (index >= 0) {
        onSelect(index);
        setDrag({ kind: 'thing', id, index, moved: false });
      } else if (thingKind) {
        const [column, row] = cell;
        const next = addThing(level, { kind: thingKind, column, row, offsetX: 0, offsetY: 0, angle: 0 });
        onChange(next);
        onSelect(next.things.length - 1);
      }
    } else {
      const brush = tool === 'erase' ? ROCK : symbol;
      onChange(paint(level, [cell], brush), id);
      setDrag({ kind: 'stroke', id, symbol: brush, last: cell });
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const cell = cellAt(e);
    setHover(isOnMap(level, cell) ? cell : null);
    if (!drag) return;
    if (drag.kind === 'pan') {
      scroller.current?.scrollBy(drag.x - e.clientX, drag.y - e.clientY);
      setDrag({ ...drag, x: e.clientX, y: e.clientY });
    } else if (drag.kind === 'stroke') {
      if (cell.join() === drag.last.join()) return;
      onChange(paint(level, cellsBetween(drag.last, cell), drag.symbol), drag.id);
      setDrag({ ...drag, last: cell });
    } else if (drag.kind === 'box') {
      const to: Cell = [
        Math.min(columnsOf(level) - 1, Math.max(0, cell[0])),
        Math.min(level.rows.length - 1, Math.max(0, cell[1])),
      ];
      if (to.join() !== drag.to.join()) setDrag({ ...drag, to });
    } else if (isOnMap(level, cell)) {
      // A click to select mustn't nudge the thing, so it only moves once the pointer really has.
      const [x, y] = placeOf(e);
      const thing = level.things[drag.index];
      if (!thing) return;
      const [tx, ty] = thingCenter(thing);
      if (!drag.moved && Math.hypot(tx - x, ty - y) < 0.35) return;
      if (!drag.moved) setDrag({ ...drag, moved: true });
      onChange(patchThing(level, drag.index, placeAt(x, y)), drag.id);
    }
  };

  const onPointerUp = () => {
    if (drag?.kind === 'box') onChange(paint(level, cellsInside(drag.from, drag.to), symbol));
    setDrag(null);
  };

  // With the keyboard, the arrow keys move a cell cursor and Enter uses the tool there.
  const onKeyDown = (e: KeyboardEvent) => {
    const moves: Record<string, Cell> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      const next: Cell = hover ? [hover[0] + move[0], hover[1] + move[1]] : [0, 0];
      if (isOnMap(level, next)) setHover(next);
    } else if ((e.key === 'Enter' || e.key === ' ') && hover) {
      e.preventDefault();
      const [column, row] = hover;
      if (tool === 'play') props.onPlayFrom(hover);
      else if (tool === 'fill') onChange(paint(level, connected(level, hover), symbol));
      else if (tool === 'things') {
        if (thingKind) onChange(addThing(level, { kind: thingKind, column, row, offsetX: 0, offsetY: 0, angle: 0 }));
      } else onChange(paint(level, [hover], tool === 'erase' ? ROCK : symbol));
    }
  };

  return (
    <div ref={scroller} className={styles['scroller']} data-testid="map-scroller">
      <canvas
        ref={canvas}
        role="application"
        aria-label="Map. Use the arrow keys to move and Enter to use the tool."
        data-testid="map-canvas"
        tabIndex={0}
        className={styles['canvas']}
        style={{ width: columnsOf(level) * zoom, height: level.rows.length * zoom }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
