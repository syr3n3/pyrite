import {
  ArrowDown,
  ArrowUp,
  Eraser,
  Eye,
  EyeOff,
  Grid3x3,
  MapPin,
  PaintBucket,
  Paintbrush,
  Pipette,
  Plus,
  RectangleHorizontal,
  Redo2,
  Shield,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  cellsBetween,
  cellsInside,
  connectedCells,
  isOnMap,
  markerAt,
  moveMarker,
  paintCells,
  placeMarker,
  removeMarker,
  type Brush,
  type Cell,
  type Target,
} from '@shared/tilemap/edit';
import {
  MARKER_KINDS,
  MAX_MAP_SIZE,
  formatTilemap,
  parseTilemap,
  parseTileset,
  resizeTilemap,
  tagsOf,
  type MarkerKind,
  type Tilemap,
  type Tileset,
} from '@shared/tilemap/format';
import { groupOfTile } from '@shared/tilemap/autotile';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { useProjectStore } from '../state/project-store';
import { useDocument } from '../state/use-document';
import { MARKER_COLOURS, drawTile, paintMap } from './paint-map';
import { tagColour, usePicture, type Picture } from './use-picture';
import styles from './Tilemap.module.css';

type Tool = 'paint' | 'box' | 'fill' | 'erase' | 'pick';
type Layer = number | 'collision' | 'markers';

const TOOLS: { id: Tool; label: string; key: string; icon: typeof Paintbrush }[] = [
  { id: 'paint', label: 'Paint', key: 'B', icon: Paintbrush },
  { id: 'box', label: 'Box', key: 'R', icon: RectangleHorizontal },
  { id: 'fill', label: 'Fill', key: 'G', icon: PaintBucket },
  { id: 'erase', label: 'Erase', key: 'E', icon: Eraser },
  { id: 'pick', label: 'Pick up', key: 'I', icon: Pipette },
];

const ZOOMS = [12, 16, 24, 32, 40, 48, 64];
const FIT = { width: 480, height: 400 };
// The space around the map inside its scrolling area, on both sides together.
const PADDING = 48;
const PALETTE_WIDTH = 216;

const MARKER_NAMES: Record<MarkerKind, string> = {
  player: 'Player start',
  enemy: 'Enemy',
  item: 'Item',
  other: 'Other',
};

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLInputElement ||
  e.target instanceof HTMLSelectElement ||
  e.target instanceof HTMLTextAreaElement;

type Drag = { kind: 'stroke'; last: Cell } | { kind: 'box'; from: Cell; to: Cell } | { kind: 'marker'; index: number };

function TilePalette({
  set,
  picture,
  brush,
  onBrush,
}: {
  set: Tileset;
  picture: Picture;
  brush: Brush;
  onBrush: (brush: Brush) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const columns = Math.floor(picture.width / set.tileSize);
  const rows = Math.floor(picture.height / set.tileSize);
  const size = Math.max(8, Math.min(32, Math.floor(PALETTE_WIDTH / Math.max(1, columns))));
  const chosen = brush.kind === 'tile' ? brush.tile : null;

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    c.width = columns * size;
    c.height = rows * size;
    ctx.imageSmoothingEnabled = false;
    for (let t = 0; t < columns * rows; t++)
      drawTile(ctx, picture, set, t, (t % columns) * size, Math.floor(t / columns) * size, size);
    if (chosen !== null) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = getComputedStyle(c).getPropertyValue('--color-accent').trim() || '#e8a23a';
      ctx.strokeRect((chosen % columns) * size + 1, Math.floor(chosen / columns) * size + 1, size - 2, size - 2);
    }
  }, [set, picture, columns, rows, size, chosen]);

  return (
    <canvas
      ref={canvas}
      className={styles['palette']}
      data-testid="tile-palette"
      aria-label={chosen === null ? 'Tiles' : `Tiles. Tile ${chosen + 1} is chosen.`}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const c = Math.floor((e.clientX - rect.left) / size);
        const r = Math.floor((e.clientY - rect.top) / size);
        if (c >= 0 && r >= 0 && c < columns && r < rows) onBrush({ kind: 'tile', tile: r * columns + c });
      }}
    />
  );
}

export function TilemapEditor({ path, text }: { path: string; text: string }) {
  const {
    doc: map,
    error,
    change,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useDocument(path, text, parseTilemap, formatTilemap);
  const buffers = useProjectStore((s) => s.buffers);
  const disk = useProjectStore((s) => s.snapshot?.files);
  const openFile = useProjectStore((s) => s.openFile);
  const [setText, setSetText] = useState<{ path: string; text: string } | null>(null);
  const setPath = map?.tileset;
  const liveSetText = setPath ? (buffers[setPath]?.current ?? (setText?.path === setPath ? setText.text : null)) : null;

  useEffect(() => {
    if (!setPath || buffers[setPath]) return;
    let live = true;
    window.pyrite.invoke('project:readText', setPath).then(
      (t) => live && setSetText({ path: setPath, text: t }),
      () => live && setSetText({ path: setPath, text: '' }),
    );
    return () => {
      live = false;
    };
  }, [setPath, buffers, disk]);

  const { set, setError } = useMemo(() => {
    if (liveSetText === null) return { set: null, setError: null };
    try {
      return { set: parseTileset(liveSetText), setError: null };
    } catch (err) {
      return { set: null, setError: `${setPath}: ${(err as Error).message}` };
    }
  }, [liveSetText, setPath]);
  const { picture } = usePicture(set?.image);
  const setColumns = set && picture ? Math.floor(picture.width / set.tileSize) : 1;

  const [tool, setTool] = useState<Tool>('paint');
  const [layer, setLayer] = useState<Layer>(1);
  const [brush, setBrush] = useState<Brush>({ kind: 'tile', tile: 0 });
  const [tag, setTag] = useState(1);
  const [markerKind, setMarkerKind] = useState<MarkerKind>('player');
  const [markerName, setMarkerName] = useState('');
  const [selectedMarker, setSelectedMarker] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [showCollision, setShowCollision] = useState(true);
  const [grid, setGrid] = useState(true);
  // Until a zoom is chosen, the biggest that shows the whole map, and 100% at most.
  const [chosenZoom, setZoom] = useState<number | null>(null);
  const [room, setRoom] = useState(FIT);
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box) setRoom({ width: box.clientWidth - PADDING, height: box.clientHeight - PADDING });
  }, []);
  const zoom =
    chosenZoom ??
    (map
      ? ([...ZOOMS].reverse().find((z) => z <= 32 && map.columns * z <= room.width && map.rows * z <= room.height) ??
        (ZOOMS[0] as number))
      : 32);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [draft, setDraft] = useState<Tilemap | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const shown = draft ?? map;
  const target: Target | null = layer === 'markers' ? null : layer;
  const pending = drag?.kind === 'box' ? cellsInside(drag.from, drag.to) : hover && !drag ? [hover] : [];

  useEffect(() => {
    if (!canvas.current || !shown) return;
    paintMap(canvas.current, shown, set, picture, {
      zoom,
      hidden,
      collision: showCollision || layer === 'collision',
      markers: true,
      grid,
      pending,
      selectedMarker: layer === 'markers' ? selectedMarker : null,
    });
  });

  if (!map) return <EmptyState message={`This tilemap can't be opened. ${error ?? ''}`} />;

  const layerIndex = typeof layer === 'number' ? Math.min(layer, map.layers.length - 1) : layer;
  const strokeBrush = (erase: boolean): Brush =>
    erase || tool === 'erase' ? { kind: 'erase' } : layer === 'collision' ? { kind: 'tag', tag } : brush;

  const cellAt = (e: PointerEvent<HTMLCanvasElement>): Cell => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { column: Math.floor((e.clientX - rect.left) / zoom), row: Math.floor((e.clientY - rect.top) / zoom) };
  };

  const paint = (base: Tilemap, cells: Cell[], erase: boolean) =>
    set && target !== null ? paintCells(base, target, cells, strokeBrush(erase), set, setColumns) : base;

  const pick = (c: Cell) => {
    if (target === null) return;
    const i = c.row * map.columns + c.column;
    if (target === 'collision') {
      const value = map.collision[i] ?? 0;
      if (value > 0) setTag(value);
      return;
    }
    const cell = map.layers[target]?.cells[i] ?? 0;
    if (cell === 0 || !set) return;
    const group = groupOfTile(set, setColumns, cell - 1);
    setBrush(group >= 0 ? { kind: 'group', group } : { kind: 'tile', tile: cell - 1 });
    setTool('paint');
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = cellAt(e);
    if (!isOnMap(map, c)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const erase = e.button === 2;
    if (layer === 'markers') {
      const at = markerAt(map, c);
      if (erase) {
        if (at >= 0) change(removeMarker(map, at));
        setSelectedMarker(null);
      } else if (at >= 0) {
        setSelectedMarker(at);
        setDrag({ kind: 'marker', index: at });
      } else {
        const next = placeMarker(map, {
          kind: markerKind,
          ...c,
          name: markerKind === 'player' ? '' : markerName.trim(),
        });
        change(next);
        setSelectedMarker(next.markers.length - 1);
      }
      return;
    }
    if (tool === 'pick') return pick(c);
    if (tool === 'fill') return change(paint(map, connectedCells(map, target as Target, c), erase));
    if (tool === 'box') return setDrag({ kind: 'box', from: c, to: c });
    setDraft(paint(map, [c], erase));
    setDrag({ kind: 'stroke', last: c });
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = cellAt(e);
    setHover(isOnMap(map, c) ? c : null);
    if (!drag) return;
    if (drag.kind === 'box') setDrag({ ...drag, to: c });
    else if (drag.kind === 'stroke' && (c.column !== drag.last.column || c.row !== drag.last.row)) {
      setDraft(paint(draft ?? map, cellsBetween(drag.last, c), (e.buttons & 2) !== 0));
      setDrag({ kind: 'stroke', last: c });
    } else if (drag.kind === 'marker' && isOnMap(map, c)) {
      const m = map.markers[drag.index];
      if (m && (m.column !== c.column || m.row !== c.row)) setDraft(moveMarker(map, drag.index, c));
    }
  };

  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag?.kind === 'box') change(paint(map, cellsInside(drag.from, drag.to), e.button === 2));
    else if (draft) {
      change(draft);
      if (drag?.kind === 'marker') setSelectedMarker(draft.markers.length - 1);
    }
    setDraft(null);
    setDrag(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey && key === 'z') return (e.preventDefault(), e.shiftKey ? redo() : undo());
    if (e.ctrlKey && key === 'y') return (e.preventDefault(), redo());
    if (e.ctrlKey || e.altKey) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && layer === 'markers' && selectedMarker !== null) {
      change(removeMarker(map, selectedMarker));
      setSelectedMarker(null);
      return;
    }
    const found = TOOLS.find((t) => t.key.toLowerCase() === key);
    if (found) setTool(found.id);
  };

  const setLayers = (layers: Tilemap['layers']) => change({ ...map, layers });
  const moveLayer = (from: number, to: number) => {
    const layers = [...map.layers];
    const [moved] = layers.splice(from, 1);
    if (!moved) return;
    layers.splice(to, 0, moved);
    setLayers(layers);
    setLayer(to);
  };

  const tags = set ? tagsOf(set) : [];
  const marker = selectedMarker !== null ? map.markers[selectedMarker] : undefined;
  const help =
    layer === 'markers'
      ? 'Click to place a marker, or on one to select it. Drag to move. Right click or Delete removes it.'
      : tool === 'pick'
        ? 'Click a cell to paint with what is in it.'
        : tool === 'fill'
          ? 'Click to fill joined cells that hold the same thing.'
          : tool === 'box'
            ? 'Drag from corner to corner.'
            : 'Drag to paint. Right click erases.';

  return (
    <div className={styles['editor']} data-testid="tilemap-editor" onKeyDown={onKeyDown} tabIndex={-1}>
      <div className={styles['toolbar']} role="toolbar" aria-label="Tilemap tools">
        {TOOLS.map((t) => (
          <IconButton
            key={t.id}
            label={`${t.label} (${t.key})`}
            icon={<t.icon size={15} />}
            active={tool === t.id}
            disabled={layer === 'markers'}
            onClick={() => setTool(t.id)}
          />
        ))}
        <span className={styles['divider']} />
        <IconButton label="Undo (Ctrl+Z)" icon={<Undo2 size={15} />} disabled={!canUndo} onClick={undo} />
        <IconButton label="Redo (Ctrl+Y)" icon={<Redo2 size={15} />} disabled={!canRedo} onClick={redo} />
        <span className={styles['divider']} />
        <IconButton
          label="Zoom out"
          icon={<ZoomOut size={15} />}
          disabled={zoom <= (ZOOMS[0] as number)}
          onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) - 1] ?? zoom)}
        />
        <span className={`${styles['zoom']} tabular`}>{Math.round((zoom / 32) * 100)}%</span>
        <IconButton
          label="Zoom in"
          icon={<ZoomIn size={15} />}
          disabled={zoom >= (ZOOMS.at(-1) as number)}
          onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) + 1] ?? zoom)}
        />
        <IconButton label="Grid" icon={<Grid3x3 size={15} />} active={grid} onClick={() => setGrid(!grid)} />
        <IconButton
          label="Show the collision layer"
          icon={<Shield size={15} />}
          active={showCollision}
          onClick={() => setShowCollision(!showCollision)}
        />
        <span className={styles['divider']} />
        <span className={styles['caption']}>Size</span>
        <NumberInput
          aria-label="Columns"
          className={styles['number']}
          min={1}
          max={MAX_MAP_SIZE}
          value={map.columns}
          onChange={(v) => change(resizeTilemap(map, Math.round(v), map.rows))}
        />
        <span className={styles['caption']}>×</span>
        <NumberInput
          aria-label="Rows"
          className={styles['number']}
          min={1}
          max={MAX_MAP_SIZE}
          value={map.rows}
          onChange={(v) => change(resizeTilemap(map, map.columns, Math.round(v)))}
        />
        <span className={styles['spacer']} />
        <Button size="sm" onClick={() => void openFile(map.tileset)}>
          Tileset
        </Button>
      </div>

      <div className={styles['columns']}>
        <div ref={scroller} className={styles['scroller']} role="region" aria-label="Map" tabIndex={0}>
          <canvas
            ref={canvas}
            className={styles['canvas']}
            data-testid="tilemap-canvas"
            data-layer={String(layer)}
            aria-label={`The map, ${map.columns} by ${map.rows} cells.`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={() => setHover(null)}
            onContextMenu={(e) => e.preventDefault()}
          />
        </div>

        <aside className={styles['side']}>
          <section className={styles['section']}>
            <div className={styles['row']}>
              <h3 className={styles['heading']}>Layers</h3>
              <IconButton
                label="Add a layer"
                icon={<Plus size={14} />}
                onClick={() => {
                  setLayers([
                    ...map.layers,
                    { name: `layer ${map.layers.length + 1}`, cells: Array(map.columns * map.rows).fill(0) },
                  ]);
                  setLayer(map.layers.length);
                }}
              />
              <IconButton
                label="Move the layer up"
                icon={<ArrowUp size={14} />}
                disabled={typeof layerIndex !== 'number' || layerIndex >= map.layers.length - 1}
                onClick={() => typeof layerIndex === 'number' && moveLayer(layerIndex, layerIndex + 1)}
              />
              <IconButton
                label="Move the layer down"
                icon={<ArrowDown size={14} />}
                disabled={typeof layerIndex !== 'number' || layerIndex === 0}
                onClick={() => typeof layerIndex === 'number' && moveLayer(layerIndex, layerIndex - 1)}
              />
              <IconButton
                label="Delete the layer"
                icon={<Trash2 size={14} />}
                disabled={typeof layerIndex !== 'number' || map.layers.length < 2}
                onClick={() => {
                  if (typeof layerIndex !== 'number') return;
                  setLayers(map.layers.filter((_l, i) => i !== layerIndex));
                  setLayer(Math.max(0, layerIndex - 1));
                }}
              />
            </div>
            <ul className={styles['layers']} aria-label="Layers">
              {[
                { key: 'markers' as const, name: 'Markers', note: `${map.markers.length}` },
                { key: 'collision' as const, name: 'Collision', note: 'not drawn in the game' },
                ...map.layers.map((l, i) => ({ key: i, name: l.name, note: '' })).reverse(),
              ].map((row) => (
                <li key={String(row.key)} className={layerIndex === row.key ? styles['active'] : ''}>
                  {typeof row.key === 'number' ? (
                    <IconButton
                      label={hidden.has(row.key) ? `Show ${row.name}` : `Hide ${row.name}`}
                      icon={hidden.has(row.key) ? <EyeOff size={13} /> : <Eye size={13} />}
                      onClick={() => {
                        const next = new Set(hidden);
                        if (!next.delete(row.key as number)) next.add(row.key as number);
                        setHidden(next);
                      }}
                    />
                  ) : (
                    <span className={styles['layerIcon']}>
                      {row.key === 'markers' ? <MapPin size={13} /> : <Shield size={13} />}
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles['layerName']}
                    aria-pressed={layerIndex === row.key}
                    onClick={() => setLayer(row.key)}
                  >
                    {row.name}
                    {row.note && <span className={styles['muted']}> {row.note}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {typeof layerIndex === 'number' && (
              <label className={styles['field']}>
                <span>Layer name</span>
                <TextInput
                  value={map.layers[layerIndex]?.name ?? ''}
                  onChange={(e) =>
                    setLayers(map.layers.map((l, i) => (i === layerIndex ? { ...l, name: e.target.value } : l)))
                  }
                />
              </label>
            )}
          </section>

          {typeof layerIndex === 'number' && set && (
            <section className={styles['section']}>
              <h3 className={styles['heading']}>Tiles</h3>
              {set.autotiles.length > 0 && (
                <div className={styles['brushes']} role="radiogroup" aria-label="Autotile groups">
                  {set.autotiles.map((g, i) => (
                    <button
                      key={`${g.name}-${i}`}
                      type="button"
                      role="radio"
                      aria-checked={brush.kind === 'group' && brush.group === i}
                      className={styles['brush']}
                      onClick={() => {
                        setBrush({ kind: 'group', group: i });
                        if (tool === 'erase' || tool === 'pick') setTool('paint');
                      }}
                    >
                      {g.name}
                    </button>
                  ))}
                </div>
              )}
              {picture ? (
                <TilePalette
                  set={set}
                  picture={picture}
                  brush={brush}
                  onBrush={(b) => {
                    setBrush(b);
                    if (tool === 'erase' || tool === 'pick') setTool('paint');
                  }}
                />
              ) : (
                <p className={styles['muted']}>Loading the tileset picture...</p>
              )}
            </section>
          )}

          {layer === 'collision' && set && (
            <section className={styles['section']}>
              <h3 className={styles['heading']}>Collision</h3>
              <div className={styles['brushes']} role="radiogroup" aria-label="Tags">
                {tags.map((t, i) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={tag === i + 1}
                    className={styles['brush']}
                    onClick={() => {
                      setTag(i + 1);
                      if (tool === 'erase' || tool === 'pick') setTool('paint');
                    }}
                  >
                    <span className={styles['swatch']} style={{ background: tagColour(t, set.customTags) }} />
                    {t}
                  </button>
                ))}
              </div>
              <p className={styles['muted']}>
                Collision cells work like tagged tiles, and win over them. Add tags of your own in the tileset.
              </p>
            </section>
          )}

          {layer === 'markers' && (
            <section className={styles['section']}>
              <h3 className={styles['heading']}>Markers</h3>
              <div className={styles['brushes']} role="radiogroup" aria-label="Marker kinds">
                {MARKER_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={markerKind === k}
                    className={styles['brush']}
                    onClick={() => setMarkerKind(k)}
                  >
                    <span className={styles['swatch']} style={{ background: MARKER_COLOURS[k] }} />
                    {MARKER_NAMES[k]}
                  </button>
                ))}
              </div>
              {markerKind !== 'player' && (
                <label className={styles['field']}>
                  <span>Name for new markers</span>
                  <TextInput placeholder="slime" value={markerName} onChange={(e) => setMarkerName(e.target.value)} />
                </label>
              )}
              {marker && selectedMarker !== null && (
                <div className={styles['selected']}>
                  <span>
                    {MARKER_NAMES[marker.kind]} at column {marker.column + 1}, row {marker.row + 1}
                  </span>
                  {marker.kind !== 'player' && (
                    <label className={styles['field']}>
                      <span>Name</span>
                      <TextInput
                        value={marker.name}
                        onChange={(e) =>
                          change({
                            ...map,
                            markers: map.markers.map((m, i) =>
                              i === selectedMarker ? { ...m, name: e.target.value } : m,
                            ),
                          })
                        }
                      />
                    </label>
                  )}
                  <Select
                    aria-label="Marker kind"
                    value={marker.kind}
                    onChange={(e) =>
                      change({
                        ...map,
                        markers: map.markers.map((m, i) =>
                          i === selectedMarker ? { ...m, kind: e.target.value as MarkerKind } : m,
                        ),
                      })
                    }
                  >
                    {MARKER_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {MARKER_NAMES[k]}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <p className={styles['muted']}>
                Games find markers with <code>tilemap.marker_x(&quot;enemy&quot;, 0)</code> and the like.
              </p>
            </section>
          )}

          {(setError || !set) && <p className={styles['error']}>{setError ?? `Loading ${map.tileset}...`}</p>}
        </aside>
      </div>
      <p className={styles['help']}>{help}</p>
    </div>
  );
}
