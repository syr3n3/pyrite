import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Ghost,
  Grid3x3,
  Maximize2,
  Minus,
  Move,
  PaintBucket,
  Pause,
  Pencil,
  Pipette,
  Play,
  Plus,
  Redo2,
  Repeat,
  Square,
  SquareDashed,
  SquareDot,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { artName, artOutputs, PIXEL_SCALES, scaleOf } from '@shared/art/costumes';
import { blankPixels, MAX_PALETTE, type ArtDocument } from '@shared/art/document';
import type { Mirror, Rect } from '@shared/art/draw';
import { PYRITE_32, swapPalette } from '@shared/art/palette';
import { flatten } from '@shared/art/render';
import { IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { usable, useExtensions } from '../extensions/extensions-store';
import { Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { errorText } from '../state/errors';
import { useProjectStore } from '../state/project-store';
import { pixelScaleOf, readPalette } from './art-files';
import { ArtCanvas, MAX_ZOOM, MIN_ZOOM, type ArtTool } from './ArtCanvas';
import { useArt } from './use-art';
import styles from './ArtEditor.module.css';

const TOOLS: { id: ArtTool; label: string; key: string; icon: typeof Pencil }[] = [
  { id: 'pencil', label: 'Pencil', key: 'B', icon: Pencil },
  { id: 'eraser', label: 'Eraser', key: 'E', icon: Eraser },
  { id: 'fill', label: 'Fill', key: 'G', icon: PaintBucket },
  { id: 'line', label: 'Line', key: 'L', icon: Minus },
  { id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
  { id: 'ellipse', label: 'Ellipse', key: 'O', icon: Circle },
  { id: 'select', label: 'Select', key: 'M', icon: SquareDashed },
  { id: 'move', label: 'Move', key: 'V', icon: Move },
  { id: 'picker', label: 'Pick a colour', key: 'I', icon: Pipette },
];

const HELP: Record<ArtTool, string> = {
  pencil: 'Left click draws with the first colour, right click with the second.',
  eraser: 'Drag to rub out.',
  fill: 'Click to fill an area of one colour.',
  line: 'Drag from one end to the other.',
  rect: 'Drag from corner to corner.',
  ellipse: 'Drag across the box the ellipse fits in.',
  select: 'Drag to select. Delete clears it, Escape lets go.',
  move: 'Drag to move the selection, or the whole layer when nothing is selected.',
  picker: 'Click a pixel to use its colour.',
};

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLInputElement ||
  e.target instanceof HTMLSelectElement ||
  e.target instanceof HTMLTextAreaElement;

const thumbnail = (doc: ArtDocument, frame: number): string => {
  const image = flatten(doc, frame);
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  c.getContext('2d')?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return c.toDataURL();
};

function Side({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles['section']} aria-label={title}>
      <header className={styles['heading']}>
        <h3>{title}</h3>
        {actions}
      </header>
      {children}
    </section>
  );
}

interface PaletteProps {
  doc: ArtDocument;
  colors: [number, number];
  onColors: (colors: [number, number]) => void;
  onChange: (doc: ArtDocument) => void;
}

function PalettePanel({ doc, colors, onColors, onChange }: PaletteProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const swatch = (index: number) => (index === 0 ? 'transparent' : (doc.palette[index - 1] ?? 'transparent'));
  const pick = (index: number, button: 0 | 1) => onColors(button === 0 ? [index, colors[1]] : [colors[0], index]);
  const primary = colors[0];
  const extensions = useExtensions((s) => s.list);
  const palettes = usable(extensions).flatMap((e) =>
    e.manifest.palettes.map((path) => ({
      id: e.manifest.id,
      path,
      label: `${e.manifest.name}: ${path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '')}`,
    })),
  );

  const load = async (file: File) => {
    try {
      onChange(swapPalette(doc, await readPalette(file)));
      setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Side
      title="Colours"
      actions={
        <>
          <IconButton
            label="Add a colour"
            icon={<Plus size={13} />}
            disabled={doc.palette.length >= MAX_PALETTE}
            onClick={() => {
              onChange({ ...doc, palette: [...doc.palette, doc.palette[primary - 1] ?? '#ffffff'] });
              onColors([doc.palette.length + 1, colors[1]]);
            }}
          />
          <IconButton
            label="Load a palette (.gpl, .hex or an image)"
            icon={<Upload size={13} />}
            onClick={() => input.current?.click()}
          />
          <input
            ref={input}
            type="file"
            accept=".gpl,.hex,.txt,.png"
            hidden
            data-testid="palette-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load(file);
              e.target.value = '';
            }}
          />
        </>
      }
    >
      <div className={styles['current']}>
        <span
          className={`${styles['big']} ${styles['checker']}`}
          title="First colour, for the left mouse button"
          data-testid="first-colour"
        >
          <span style={{ background: swatch(colors[0]) }} />
        </span>
        <span
          className={`${styles['big']} ${styles['second']} ${styles['checker']}`}
          title="Second colour, for the right mouse button"
        >
          <span style={{ background: swatch(colors[1]) }} />
        </span>
        <IconButton
          label="Swap the two colours (X)"
          icon={<Repeat size={13} />}
          onClick={() => onColors([colors[1], colors[0]])}
        />
        {primary > 0 && (
          <label className={styles['edit']}>
            <input
              type="color"
              aria-label="Change this colour"
              value={doc.palette[primary - 1]}
              onChange={(e) =>
                onChange({ ...doc, palette: doc.palette.map((c, i) => (i === primary - 1 ? e.target.value : c)) })
              }
            />
            Change
          </label>
        )}
      </div>
      {palettes.length > 0 && (
        <Select
          aria-label="Use a palette from an extension"
          className={styles['extensionPalette']}
          value=""
          onChange={(e) => {
            const chosen = palettes.find((p) => `${p.id}/${p.path}` === e.target.value);
            if (!chosen) return;
            void window.pyrite
              .invoke('extensions:file', chosen.id, chosen.path)
              .then((bytes) => load(new File([bytes.slice()], chosen.path)));
          }}
        >
          <option value="">A palette from an extension...</option>
          {palettes.map((p) => (
            <option key={`${p.id}/${p.path}`} value={`${p.id}/${p.path}`}>
              {p.label}
            </option>
          ))}
        </Select>
      )}
      <div className={styles['swatches']} role="listbox" aria-label="Palette">
        {[0, ...doc.palette.map((_c, i) => i + 1)].map((index) => (
          <button
            key={index}
            type="button"
            role="option"
            aria-selected={index === colors[0]}
            aria-label={index === 0 ? 'See-through' : doc.palette[index - 1]}
            title={index === 0 ? 'See-through' : doc.palette[index - 1]}
            className={`${styles['swatch']} ${index === 0 ? styles['checker'] : ''} ${index === colors[0] ? styles['first'] : ''} ${index === colors[1] ? styles['secondMark'] : ''}`}
            style={index ? { background: swatch(index) } : undefined}
            onClick={() => pick(index, 0)}
            onContextMenu={(e) => {
              e.preventDefault();
              pick(index, 1);
            }}
          />
        ))}
      </div>
      {error && <p className={styles['error']}>{error}</p>}
      <button type="button" className={styles['link']} onClick={() => onChange(swapPalette(doc, [...PYRITE_32]))}>
        Use the Pyrite 32 palette
      </button>
    </Side>
  );
}

interface LayersProps {
  doc: ArtDocument;
  layer: number;
  onLayer: (layer: number) => void;
  onChange: (doc: ArtDocument) => void;
}

function LayersPanel({ doc, layer, onLayer, onChange }: LayersProps) {
  const current = doc.layers[layer];
  const setLayer = (i: number, patch: Partial<ArtDocument['layers'][number]>) =>
    onChange({ ...doc, layers: doc.layers.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const reorder = (from: number, to: number) => {
    const move = <T,>(list: T[]) => {
      const next = [...list];
      const [item] = next.splice(from, 1);
      if (item !== undefined) next.splice(to, 0, item);
      return next;
    };
    onChange({ ...doc, layers: move(doc.layers), frames: doc.frames.map((f) => ({ ...f, pixels: move(f.pixels) })) });
    onLayer(to);
  };
  const add = () => {
    const name = `Layer ${doc.layers.length + 1}`;
    onChange({
      ...doc,
      layers: [...doc.layers, { name, visible: true, opacity: 100 }],
      frames: doc.frames.map((f) => ({ ...f, pixels: [...f.pixels, blankPixels(doc)] })),
    });
    onLayer(doc.layers.length);
  };
  const remove = () => {
    onChange({
      ...doc,
      layers: doc.layers.filter((_l, i) => i !== layer),
      frames: doc.frames.map((f) => ({ ...f, pixels: f.pixels.filter((_p, i) => i !== layer) })),
    });
    onLayer(Math.max(0, layer - 1));
  };

  return (
    <Side
      title="Layers"
      actions={
        <>
          <IconButton label="Add a layer" icon={<Plus size={13} />} onClick={add} />
          <IconButton
            label="Move the layer up"
            icon={<ArrowUp size={13} />}
            disabled={layer >= doc.layers.length - 1}
            onClick={() => reorder(layer, layer + 1)}
          />
          <IconButton
            label="Move the layer down"
            icon={<ArrowDown size={13} />}
            disabled={layer <= 0}
            onClick={() => reorder(layer, layer - 1)}
          />
          <IconButton
            label="Delete the layer"
            icon={<Trash2 size={13} />}
            disabled={doc.layers.length < 2}
            onClick={remove}
          />
        </>
      }
    >
      {/* Top layer first, as it is drawn over the others. */}
      <ul className={styles['layers']} aria-label="Layers">
        {doc.layers
          .map((l, i) => ({ l, i }))
          .reverse()
          .map(({ l, i }) => (
            <li key={i} className={i === layer ? styles['active'] : undefined}>
              <IconButton
                label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
                icon={l.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                onClick={() => setLayer(i, { visible: !l.visible })}
              />
              <button
                type="button"
                className={styles['layerName']}
                aria-pressed={i === layer}
                onClick={() => onLayer(i)}
              >
                {l.name}
              </button>
              {l.opacity < 100 && <span className={`${styles['muted']} tabular`}>{l.opacity}%</span>}
            </li>
          ))}
      </ul>
      {current && (
        <div className={styles['layerFields']}>
          <TextInput
            aria-label="Layer name"
            value={current.name}
            onChange={(e) => setLayer(layer, { name: e.target.value })}
          />
          <NumberInput
            aria-label="Layer opacity"
            className={styles['opacity']}
            min={0}
            max={100}
            value={current.opacity}
            onChange={(opacity) => setLayer(layer, { opacity })}
          />
        </div>
      )}
    </Side>
  );
}

interface TimelineProps {
  doc: ArtDocument;
  frame: number;
  onFrame: (frame: number) => void;
  onChange: (doc: ArtDocument) => void;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
}

function Timeline({ doc, frame, onFrame, onChange, playing, onPlaying }: TimelineProps) {
  const thumbs = useMemo(() => doc.frames.map((_f, i) => thumbnail(doc, i)), [doc]);
  const current = doc.frames[frame];
  const insert = (at: number, pixels: Uint8Array[]) => {
    const frames = [...doc.frames];
    frames.splice(at, 0, { duration: current?.duration ?? 125, pixels });
    onChange({ ...doc, frames });
    onFrame(at);
  };
  const moveFrame = (to: number) => {
    const frames = [...doc.frames];
    const [f] = frames.splice(frame, 1);
    if (f) frames.splice(to, 0, f);
    onChange({ ...doc, frames });
    onFrame(to);
  };

  return (
    <section className={styles['timeline']} aria-label="Frames">
      <div className={styles['timelineTools']}>
        <IconButton
          label={playing ? 'Stop (Space)' : 'Play (Space)'}
          icon={playing ? <Pause size={14} /> : <Play size={14} />}
          active={playing}
          disabled={doc.frames.length < 2}
          onClick={() => onPlaying(!playing)}
        />
        <IconButton
          label="Add a frame"
          icon={<Plus size={14} />}
          onClick={() =>
            insert(
              frame + 1,
              doc.layers.map(() => blankPixels(doc)),
            )
          }
        />
        <IconButton
          label="Copy this frame"
          icon={<Copy size={14} />}
          onClick={() => insert(frame + 1, current?.pixels.map((p) => p.slice()) ?? [])}
        />
        <IconButton
          label="Move the frame earlier"
          icon={<ChevronLeft size={14} />}
          disabled={frame === 0}
          onClick={() => moveFrame(frame - 1)}
        />
        <IconButton
          label="Move the frame later"
          icon={<ChevronRight size={14} />}
          disabled={frame >= doc.frames.length - 1}
          onClick={() => moveFrame(frame + 1)}
        />
        <IconButton
          label="Delete the frame"
          icon={<Trash2 size={14} />}
          disabled={doc.frames.length < 2}
          onClick={() => {
            onChange({ ...doc, frames: doc.frames.filter((_f, i) => i !== frame) });
            onFrame(Math.max(0, frame - 1));
          }}
        />
        <label className={styles['duration']}>
          <span>Shows for</span>
          <NumberInput
            aria-label="Frame duration in milliseconds"
            className={styles['ms']}
            min={10}
            max={10000}
            value={current?.duration ?? 125}
            onChange={(duration) =>
              onChange({ ...doc, frames: doc.frames.map((f, i) => (i === frame ? { ...f, duration } : f)) })
            }
          />
          <span>ms</span>
        </label>
      </div>
      <ol className={styles['frames']}>
        {thumbs.map((src, i) => (
          <li key={i}>
            <button
              type="button"
              className={`${styles['frame']} ${styles['checker']}`}
              aria-label={`Frame ${i + 1}`}
              aria-current={i === frame}
              onClick={() => onFrame(i)}
            >
              <img src={src} alt="" draggable={false} />
              <span className="tabular">{i + 1}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

// Edits an art/*.pyart file. Saving it also writes its pictures, and the costumes and
// animation of its sprite.
export function ArtEditor({ path, text }: { path: string; text: string }) {
  const { doc, error, change, undo, redo, canUndo, canRedo } = useArt(path, text);
  const snapshot = useProjectStore((s) => s.snapshot);
  const [tool, setTool] = useState<ArtTool>('pencil');
  const [colors, setColors] = useState<[number, number]>([1, 0]);
  const [mirror, setMirror] = useState<Mirror>({ x: false, y: false });
  const [filled, setFilled] = useState(false);
  const [zoom, setZoom] = useState(12);
  const [grid, setGrid] = useState(true);
  const [onion, setOnion] = useState(false);
  const [frame, setFrame] = useState(0);
  const [layer, setLayer] = useState(0);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [playing, setPlaying] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);

  const frameCount = doc?.frames.length ?? 1;
  const shownFrame = Math.min(frame, frameCount - 1);
  const shownLayer = Math.min(layer, (doc?.layers.length ?? 1) - 1);

  useEffect(() => {
    if (!playing || !doc) return;
    const timer = setTimeout(() => setFrame((f) => (f + 1) % frameCount), doc.frames[shownFrame]?.duration ?? 125);
    return () => clearTimeout(timer);
  }, [playing, doc, shownFrame, frameCount]);

  const fit = () => {
    const box = main.current;
    if (!box || !doc) return;
    const scale = Math.min((box.clientWidth - 48) / doc.width, (box.clientHeight - 48) / doc.height);
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(scale))));
  };
  // Opens fitted to the window, once it has a size.
  useEffect(() => {
    if (fitted.current || !doc || !main.current?.clientWidth) return;
    fitted.current = true;
    fit();
  });

  if (!doc) return <EmptyState message={`This pixel art file couldn't be opened: ${error ?? ''}`} />;

  const clearSelection = () => {
    if (!selection) return;
    const pixels = doc.frames[shownFrame]?.pixels[shownLayer]?.slice();
    if (!pixels) return;
    for (let y = selection.y; y < selection.y + selection.height; y++) {
      pixels.fill(0, y * doc.width + selection.x, y * doc.width + selection.x + selection.width);
    }
    change({
      ...doc,
      frames: doc.frames.map((f, i) =>
        i === shownFrame ? { ...f, pixels: f.pixels.map((p, j) => (j === shownLayer ? pixels : p)) } : f,
      ),
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey && (key === 'y' || (key === 'z' && e.shiftKey))) redo();
    else if (e.ctrlKey && key === 'z') undo();
    else if (e.ctrlKey && key === 'a') setSelection({ x: 0, y: 0, width: doc.width, height: doc.height });
    else if (e.ctrlKey || e.altKey || e.metaKey) return;
    else if (e.key === 'Delete' || e.key === 'Backspace') clearSelection();
    else if (e.key === 'Escape') setSelection(null);
    else if (key === 'x') setColors([colors[1], colors[0]]);
    else if (key === ',') setFrame((shownFrame - 1 + frameCount) % frameCount);
    else if (key === '.') setFrame((shownFrame + 1) % frameCount);
    else if (e.key === ' ' && frameCount > 1) setPlaying(!playing);
    else {
      const next = TOOLS.find((t) => t.key.toLowerCase() === key);
      if (!next) return;
      setTool(next.id);
    }
    e.preventDefault();
  };

  const projectScale = pixelScaleOf(snapshot);
  const scale = projectScale;
  const names = artOutputs(path, doc).map((o) => o.name);
  const sprites = snapshot?.sprites.map((s) => s.name) ?? [];

  return (
    <div className={styles['editor']} data-testid="art-editor" onKeyDown={onKeyDown}>
      <div className={styles['toolbar']} role="toolbar" aria-label="Drawing tools">
        {TOOLS.map((t) => (
          <IconButton
            key={t.id}
            label={`${t.label} (${t.key})`}
            icon={<t.icon size={15} />}
            active={tool === t.id}
            onClick={() => setTool(t.id)}
          />
        ))}
        <span className={styles['divider']} />
        <IconButton
          label="Filled rectangles and ellipses"
          icon={<SquareDot size={15} />}
          active={filled}
          onClick={() => setFilled(!filled)}
        />
        <IconButton
          label="Mirror across"
          icon={<FlipHorizontal2 size={15} />}
          active={mirror.x}
          onClick={() => setMirror({ ...mirror, x: !mirror.x })}
        />
        <IconButton
          label="Mirror down"
          icon={<FlipVertical2 size={15} />}
          active={mirror.y}
          onClick={() => setMirror({ ...mirror, y: !mirror.y })}
        />
        <span className={styles['divider']} />
        <IconButton label="Undo (Ctrl+Z)" icon={<Undo2 size={15} />} disabled={!canUndo} onClick={undo} />
        <IconButton label="Redo (Ctrl+Y)" icon={<Redo2 size={15} />} disabled={!canRedo} onClick={redo} />
        <span className={styles['divider']} />
        <IconButton
          label="Zoom out"
          icon={<ZoomOut size={15} />}
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Math.round(z / 1.25)))}
        />
        <span className={`${styles['zoom']} tabular`}>{zoom * 100}%</span>
        <IconButton
          label="Zoom in"
          icon={<ZoomIn size={15} />}
          onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Math.max(z + 1, Math.round(z * 1.25))))}
        />
        <IconButton label="Fit to window" icon={<Maximize2 size={14} />} onClick={fit} />
        <IconButton label="Pixel grid" icon={<Grid3x3 size={15} />} active={grid} onClick={() => setGrid(!grid)} />
        <IconButton
          label="Show the frame before, faintly"
          icon={<Ghost size={15} />}
          active={onion}
          onClick={() => setOnion(!onion)}
        />
        <span className={styles['divider']} />
        <span className={styles['caption']}>Sprite</span>
        <Select
          aria-label="The sprite these costumes are for"
          className={styles['sprite']}
          value={doc.sprite ?? ''}
          onChange={(e) => {
            const { sprite: _old, ...rest } = doc;
            change(e.target.value ? { ...rest, sprite: e.target.value } : rest);
          }}
        >
          <option value="">None</option>
          {sprites.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <span className={styles['caption']}>Drawn at</span>
        <Select
          aria-label="How big each pixel is on the stage"
          className={styles['scale']}
          value={doc.scale ?? 0}
          onChange={(e) => {
            const { scale: _old, ...rest } = doc;
            const next = Number(e.target.value);
            change(next ? { ...rest, scale: next } : rest);
          }}
        >
          <option value={0}>Project size ({scale}×)</option>
          {PIXEL_SCALES.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </Select>
        <span className={`${styles['caption']} tabular`}>
          {doc.width} × {doc.height}
        </span>
      </div>
      <div className={styles['columns']}>
        <div className={styles['main']} ref={main}>
          <ArtCanvas
            doc={doc}
            frame={shownFrame}
            layer={shownLayer}
            tool={tool}
            colors={colors}
            mirror={mirror}
            filled={filled}
            zoom={zoom}
            onZoom={setZoom}
            grid={grid}
            onion={onion}
            selection={selection}
            onSelection={setSelection}
            onChange={change}
            onPick={(index, button) => {
              setColors(button === 0 ? [index, colors[1]] : [colors[0], index]);
              setTool('pencil');
            }}
          />
        </div>
        <aside className={styles['side']} aria-label="Colours and layers">
          <PalettePanel doc={doc} colors={colors} onColors={setColors} onChange={change} />
          <LayersPanel doc={doc} layer={shownLayer} onLayer={setLayer} onChange={change} />
        </aside>
      </div>
      <Timeline
        doc={doc}
        frame={shownFrame}
        onFrame={(f) => {
          setPlaying(false);
          setFrame(f);
        }}
        onChange={change}
        playing={playing}
        onPlaying={setPlaying}
      />
      <p className={styles['help']}>
        {HELP[tool]}{' '}
        {doc.sprite
          ? `Saving makes ${names.length === 1 ? 'the costume' : 'the costumes'} ${names.join(', ')} of ${doc.sprite}${names.length > 1 ? `, and an animation called ${artName(path)}` : ''}, drawn at ${scaleOf(doc, projectScale)}×.`
          : `Saving makes the ${names.length === 1 ? 'picture' : 'pictures'} ${names.join(', ')} in assets/art, drawn at ${scaleOf(doc, projectScale)}×. Pick a sprite to make costumes too.`}
      </p>
    </div>
  );
}
