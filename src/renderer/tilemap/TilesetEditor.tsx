import { Plus, Redo2, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { BLOCK_HEIGHT, BLOCK_WIDTH } from '@shared/tilemap/autotile';
import {
  AUTOTILE_LAYOUTS,
  BUILT_IN_TAGS,
  TILE_SIZES,
  formatTileset,
  parseTileset,
  tagsOf,
  type AutotileLayout,
  type Tileset,
} from '@shared/tilemap/format';
import { Button, IconButton } from '../components/ui/Button';
import { Select, TextInput } from '../components/ui/Field';
import { EmptyState } from '../components/ui/EmptyState';
import { useProjectStore } from '../state/project-store';
import { useDocument } from '../state/use-document';
import { tagColour, usePicture, type Picture } from './use-picture';
import styles from './Tilemap.module.css';

const ZOOMS = [1, 2, 3, 4, 6, 8];
const FIT_WIDTH = 420;

const fitZoom = (width: number) => [...ZOOMS].reverse().find((z) => width * z <= FIT_WIDTH) ?? 1;

const LAYOUT_NAMES: Record<AutotileLayout, string> = {
  9: '9 tiles, a 3 by 3 box',
  16: '16 tiles, 4 by 4, one per mix of sides',
  47: '47 tiles, 8 by 6, sides and corners',
};

interface Selection {
  from: number;
  to: number;
}

// The tiles inside the box from one tile to another.
function tilesBetween(s: Selection, columns: number): number[] {
  const [c1, r1] = [s.from % columns, Math.floor(s.from / columns)];
  const [c2, r2] = [s.to % columns, Math.floor(s.to / columns)];
  const tiles: number[] = [];
  for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) tiles.push(r * columns + c);
  }
  return tiles;
}

function drawTileset(
  canvas: HTMLCanvasElement,
  set: Tileset,
  picture: Picture,
  zoom: number,
  selected: number[],
  hover: number | null,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = set.tileSize * zoom;
  const columns = Math.floor(picture.width / set.tileSize);
  const rows = Math.floor(picture.height / set.tileSize);
  canvas.width = columns * size;
  canvas.height = rows * size;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(picture.bitmap, 0, 0, columns * set.tileSize, rows * set.tileSize, 0, 0, canvas.width, canvas.height);

  const grid = getComputedStyle(canvas).getPropertyValue('--color-pixel-grid').trim() || 'rgb(128 128 128 / 35%)';
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < columns; c++) {
    ctx.moveTo(c * size + 0.5, 0);
    ctx.lineTo(c * size + 0.5, canvas.height);
  }
  for (let r = 1; r < rows; r++) {
    ctx.moveTo(0, r * size + 0.5);
    ctx.lineTo(canvas.width, r * size + 0.5);
  }
  ctx.stroke();

  const box = (tile: number) => [(tile % columns) * size, Math.floor(tile / columns) * size] as const;
  for (const [key, tag] of Object.entries(set.tags)) {
    const tile = Number(key);
    if (tile >= columns * rows) continue;
    const [x, y] = box(tile);
    const colour = tagColour(tag, set.customTags);
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, size, size);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
  }

  ctx.font = '600 11px system-ui, sans-serif';
  for (const group of set.autotiles) {
    const [x, y] = box(group.first);
    const w = BLOCK_WIDTH[group.layout] * size;
    const h = BLOCK_HEIGHT[group.layout] * size;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    const label = `${group.name} (${group.layout})`;
    const width = ctx.measureText(label).width + 8;
    ctx.fillStyle = 'rgb(20 20 24 / 85%)';
    ctx.fillRect(x + 1, y + 1, width, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 5, y + 13);
  }

  const outline = (tile: number, colour: string, width: number) => {
    const [x, y] = box(tile);
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.strokeRect(x + width / 2, y + width / 2, size - width, size - width);
  };
  if (hover !== null) outline(hover, 'rgb(255 255 255 / 80%)', 1);
  const accent = getComputedStyle(canvas).getPropertyValue('--color-accent').trim() || '#e8a23a';
  for (const tile of selected) outline(tile, accent, 2);
}

export function TilesetEditor({ path, text }: { path: string; text: string }) {
  const {
    doc: set,
    error,
    change,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useDocument(path, text, parseTileset, formatTileset);
  const files = useProjectStore((s) => s.snapshot?.files);
  const images = files?.filter((f) => f.kind === 'image' && !f.path.endsWith('.svg'));
  const { picture, error: pictureError } = usePicture(set?.image);
  // Until a zoom is chosen, the biggest that shows the whole picture across.
  const [chosenZoom, setZoom] = useState<number | null>(null);
  const zoom = chosenZoom ?? (picture ? fitZoom(picture.width) : 3);
  const [selection, setSelection] = useState<Selection>({ from: 0, to: 0 });
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [newTag, setNewTag] = useState('');
  const [groupName, setGroupName] = useState('ground');
  const [layout, setLayout] = useState<AutotileLayout>(47);
  const canvas = useRef<HTMLCanvasElement>(null);

  const columns = set && picture ? Math.floor(picture.width / set.tileSize) : 0;
  const rows = set && picture ? Math.floor(picture.height / set.tileSize) : 0;
  const selected = columns ? tilesBetween(selection, columns) : [];
  const first = selected[0] ?? 0;

  useEffect(() => {
    if (canvas.current && set && picture) drawTileset(canvas.current, set, picture, zoom, selected, hover);
  });

  if (!set) return <EmptyState message={`This tileset can't be opened. ${error ?? ''}`} />;

  const tileAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left) / (set.tileSize * zoom));
    const r = Math.floor((e.clientY - rect.top) / (set.tileSize * zoom));
    return c >= 0 && r >= 0 && c < columns && r < rows ? r * columns + c : null;
  };

  const tagOfSelection = selected.every((t) => set.tags[t] === set.tags[first]) ? (set.tags[first] ?? '') : 'mixed';

  const setTag = (tag: string) => {
    const chosen = new Set(selected);
    const kept = Object.entries(set.tags).filter(([t]) => !chosen.has(Number(t)));
    const added = tag ? selected.map((t) => [String(t), tag] as const) : [];
    change({ ...set, tags: Object.fromEntries([...kept, ...added]) });
  };

  const addCustomTag = () => {
    const tag = newTag.trim().toLowerCase();
    if (!tag || tagsOf(set).includes(tag)) return;
    change({ ...set, customTags: [...set.customTags, tag] });
    setNewTag('');
  };

  const removeCustomTag = (tag: string) => {
    const tags = Object.fromEntries(Object.entries(set.tags).filter(([, t]) => t !== tag));
    change({ ...set, tags, customTags: set.customTags.filter((t) => t !== tag) });
  };

  const fits = (l: AutotileLayout) =>
    first % columns <= columns - BLOCK_WIDTH[l] && Math.floor(first / columns) <= rows - BLOCK_HEIGHT[l];

  return (
    <div className={styles['editor']} data-testid="tileset-editor">
      <div className={styles['toolbar']} role="toolbar" aria-label="Tileset">
        <IconButton label="Undo (Ctrl+Z)" icon={<Undo2 size={15} />} disabled={!canUndo} onClick={undo} />
        <IconButton label="Redo (Ctrl+Y)" icon={<Redo2 size={15} />} disabled={!canRedo} onClick={redo} />
        <span className={styles['divider']} />
        <span className={styles['caption']}>Picture</span>
        <Select
          aria-label="Picture"
          className={styles['select']}
          value={set.image}
          onChange={(e) => change({ ...set, image: e.target.value })}
        >
          {!images?.some((f) => f.path === set.image) && <option value={set.image}>{set.image}</option>}
          {images?.map((f) => (
            <option key={f.path} value={f.path}>
              {f.path.replace(/^assets\//, '')}
            </option>
          ))}
        </Select>
        <span className={styles['caption']}>Tile size</span>
        <Select
          aria-label="Tile size"
          className={styles['small']}
          value={set.tileSize}
          onChange={(e) => change({ ...set, tileSize: Number(e.target.value) })}
        >
          {TILE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s} × {s}
            </option>
          ))}
        </Select>
        <span className={styles['divider']} />
        <IconButton
          label="Zoom out"
          icon={<ZoomOut size={15} />}
          disabled={zoom <= (ZOOMS[0] as number)}
          onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) - 1] ?? zoom)}
        />
        <span className={`${styles['zoom']} tabular`}>{zoom * 100}%</span>
        <IconButton
          label="Zoom in"
          icon={<ZoomIn size={15} />}
          disabled={zoom >= (ZOOMS.at(-1) as number)}
          onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) + 1] ?? zoom)}
        />
        {columns > 0 && (
          <span className={`${styles['caption']} tabular`}>
            {columns * rows} tiles, {columns} across
          </span>
        )}
      </div>

      <div className={styles['columns']}>
        <div className={styles['scroller']} role="region" aria-label="Tileset picture" tabIndex={0}>
          {picture ? (
            <canvas
              ref={canvas}
              className={styles['canvas']}
              data-testid="tileset-canvas"
              aria-label={`The tileset picture. Tile ${first + 1} is selected.`}
              onPointerDown={(e) => {
                const t = tileAt(e);
                if (t === null) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setSelection(e.shiftKey ? { ...selection, to: t } : { from: t, to: t });
                setDragging(true);
              }}
              onPointerMove={(e) => {
                const t = tileAt(e);
                setHover(t);
                if (dragging && t !== null) setSelection({ ...selection, to: t });
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setHover(null)}
            />
          ) : (
            <p className={styles['muted']}>{pictureError ?? 'Loading the picture...'}</p>
          )}
        </div>

        <aside className={styles['side']}>
          <section className={styles['section']}>
            <h3 className={styles['heading']}>
              {selected.length > 1 ? `${selected.length} tiles` : `Tile ${first + 1}`}
            </h3>
            <label className={styles['field']}>
              <span>Tag</span>
              <Select
                aria-label="Tag"
                value={tagOfSelection}
                onChange={(e) => setTag(e.target.value)}
                disabled={!columns}
              >
                {tagOfSelection === 'mixed' && <option value="mixed">Mixed</option>}
                <option value="">None</option>
                {tagsOf(set).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </label>
            <p className={styles['muted']}>
              Tagged tiles work anywhere they are painted. Drag over the picture to tag several at once.
            </p>
          </section>

          <section className={styles['section']}>
            <h3 className={styles['heading']}>Tags</h3>
            <ul className={styles['tags']}>
              {[...BUILT_IN_TAGS, ...set.customTags].map((t) => (
                <li key={t}>
                  <span className={styles['swatch']} style={{ background: tagColour(t, set.customTags) }} />
                  <span>{t}</span>
                  {set.customTags.includes(t) && (
                    <IconButton
                      label={`Remove the ${t} tag`}
                      icon={<Trash2 size={13} />}
                      onClick={() => removeCustomTag(t)}
                    />
                  )}
                </li>
              ))}
            </ul>
            <form
              className={styles['inline']}
              onSubmit={(e) => {
                e.preventDefault();
                addCustomTag();
              }}
            >
              <TextInput
                aria-label="New tag"
                placeholder="water"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
              />
              <Button size="sm" type="submit" icon={<Plus size={13} />} disabled={!newTag.trim()}>
                Add tag
              </Button>
            </form>
          </section>

          <section className={styles['section']}>
            <h3 className={styles['heading']}>Autotile groups</h3>
            {set.autotiles.length > 0 && (
              <ul className={styles['groups']}>
                {set.autotiles.map((g, i) => (
                  <li key={`${g.name}-${i}`}>
                    <span>
                      {g.name}
                      <span className={styles['muted']}>
                        {' '}
                        {g.layout} tiles from tile {g.first + 1}
                      </span>
                    </span>
                    <IconButton
                      label={`Remove the ${g.name} group`}
                      icon={<Trash2 size={13} />}
                      onClick={() => change({ ...set, autotiles: set.autotiles.filter((_g, j) => j !== i) })}
                    />
                  </li>
                ))}
              </ul>
            )}
            <label className={styles['field']}>
              <span>Name</span>
              <TextInput value={groupName} onChange={(e) => setGroupName(e.target.value)} />
            </label>
            <label className={styles['field']}>
              <span>Layout</span>
              <Select
                aria-label="Layout"
                value={layout}
                onChange={(e) => setLayout(Number(e.target.value) as AutotileLayout)}
              >
                {AUTOTILE_LAYOUTS.map((l) => (
                  <option key={l} value={l}>
                    {LAYOUT_NAMES[l]}
                  </option>
                ))}
              </Select>
            </label>
            <Button
              size="sm"
              icon={<Plus size={13} />}
              disabled={!groupName.trim() || !columns || !fits(layout)}
              onClick={() =>
                change({ ...set, autotiles: [...set.autotiles, { name: groupName.trim(), layout, first }] })
              }
            >
              Add a group from tile {first + 1}
            </Button>
            <p className={styles['muted']}>
              {columns && !fits(layout)
                ? `A ${BLOCK_WIDTH[layout]} by ${BLOCK_HEIGHT[layout]} block from this tile runs off the picture.`
                : 'Select the top left tile of the block first. The tilemap guide shows the order of the pieces.'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
