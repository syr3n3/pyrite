import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Boxes,
  CircleCheck,
  CircleX,
  Eraser,
  Ghost,
  Maximize2,
  PaintBucket,
  Paintbrush,
  Play,
  Redo2,
  RectangleHorizontal,
  TriangleAlert,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MAX_SIZE, MIN_SIZE, columnsOf, removeThing, resize } from '@shared/levels/edit';
import { BOSS, EXIT, KEY, PLAYER, type Level } from '@shared/levels/format';
import { validateLevel, type Cell } from '@shared/levels/validate';
import { texturesOf } from '@shared/libraries/sector3d';
import { IconButton } from '../components/ui/Button';
import { TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { usePreviewStore } from '../state/preview-store';
import { useProjectStore } from '../state/project-store';
import { MapCanvas, MAX_ZOOM, MIN_ZOOM, type Tool } from './MapCanvas';
import { MaterialPanel } from './MaterialPanel';
import { ThingPanel } from './ThingPanel';
import { useLevel } from './use-level';
import styles from './MapEditor.module.css';

const TOOLS: { id: Tool; label: string; key: string; icon: typeof Boxes }[] = [
  { id: 'paint', label: 'Paint', key: 'B', icon: Paintbrush },
  { id: 'box', label: 'Draw a box', key: 'R', icon: RectangleHorizontal },
  { id: 'fill', label: 'Fill', key: 'F', icon: PaintBucket },
  { id: 'erase', label: 'Erase to rock', key: 'E', icon: Eraser },
  { id: 'things', label: 'Things', key: 'T', icon: Ghost },
  { id: 'play', label: 'Play from here', key: 'P', icon: Play },
];

const HELP: Record<Tool, string> = {
  paint: 'Drag to paint. Right click picks up a material.',
  box: 'Drag from corner to corner.',
  fill: 'Click to change a whole area of one material.',
  erase: 'Drag to turn cells back into rock.',
  things: 'Click to place or select. Drag to move. Delete removes the selected one.',
  play: 'Click the cell to start the game from.',
};

const NO_CELLS: readonly Cell[] = [];

const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLInputElement ||
  e.target instanceof HTMLSelectElement ||
  e.target instanceof HTMLTextAreaElement;

function Size({ level, onChange }: { level: Level; onChange: (level: Level) => void }) {
  const [columns, rows] = [columnsOf(level), level.rows.length];
  return (
    <span className={styles['size']}>
      <span className={styles['caption']}>Size</span>
      {/* Applied on Enter or blur: typing 18 over 20 mustn't cut the map down to 1 on the way. */}
      <NumberInput
        key={`c${columns}`}
        aria-label="Columns"
        className={styles['number']}
        min={MIN_SIZE}
        max={MAX_SIZE}
        value={columns}
        onCommit={(v) => onChange(resize(level, v, rows))}
      />
      <span className={styles['caption']}>by</span>
      <NumberInput
        key={`r${rows}`}
        aria-label="Rows"
        className={styles['number']}
        min={MIN_SIZE}
        max={MAX_SIZE}
        value={rows}
        onCommit={(v) => onChange(resize(level, columns, v))}
      />
    </span>
  );
}

// Edits a levels/*.map file as a picture seen from above.
export function MapEditor({ path, text }: { path: string; text: string }) {
  const { level, problems: format, change, undo, redo, canUndo, canRedo } = useLevel(path, text);
  const snapshot = useProjectStore((s) => s.snapshot);
  const play = usePreviewStore((s) => s.play);
  const [tool, setTool] = useState<Tool>('paint');
  const [symbol, setSymbol] = useState(() => level.materials[0]?.symbol ?? '#');
  const [thingKind, setThingKind] = useState(PLAYER);
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState(32);
  const [rooms, setRooms] = useState(false);
  const [pointed, setPointed] = useState<number | null>(null);
  const main = useRef<HTMLDivElement>(null);

  const textures = useMemo(() => (snapshot ? texturesOf(snapshot).map((t) => t.name) : []), [snapshot]);
  const problems = useMemo(() => validateLevel(level, textures), [level, textures]);
  const kinds = useMemo(() => {
    const costumes = snapshot?.sprites.flatMap((s) => s.data.costumes.map((c) => c.name)) ?? [];
    // A kind is one word in the map file, so other costumes can't be placed by name.
    const usable = costumes.filter((c) => /^\S+$/.test(c));
    return [...new Set([PLAYER, EXIT, KEY, BOSS, ...level.things.map((t) => t.kind), ...usable])];
  }, [snapshot, level.things]);

  const fit = () => {
    const box = main.current;
    if (!box) return;
    const across = (box.clientWidth - 48) / columnsOf(level);
    const down = (box.clientHeight - 48) / level.rows.length;
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(Math.min(across, down)))));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey && (key === 'y' || (key === 'z' && e.shiftKey))) redo();
    else if (e.ctrlKey && key === 'z') undo();
    else if (e.ctrlKey || e.altKey || e.metaKey) return;
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) {
      change(removeThing(level, selected));
      setSelected(null);
    } else {
      const next = TOOLS.find((t) => t.key.toLowerCase() === key);
      if (!next) return;
      setTool(next.id);
    }
    e.preventDefault();
  };

  const marked = (pointed === null ? undefined : problems[pointed]?.cells) ?? NO_CELLS;
  const errors = problems.some((p) => p.severity === 'error') || format.length > 0;

  return (
    <div className={styles['editor']} data-testid="map-editor" onKeyDown={onKeyDown}>
      <div className={styles['toolbar']} role="toolbar" aria-label="Map tools">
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
        <IconButton label="Undo (Ctrl+Z)" icon={<Undo2 size={15} />} disabled={!canUndo} onClick={undo} />
        <IconButton label="Redo (Ctrl+Y)" icon={<Redo2 size={15} />} disabled={!canRedo} onClick={redo} />
        <span className={styles['divider']} />
        <IconButton
          label="Zoom out"
          icon={<ZoomOut size={15} />}
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Math.round(z / 1.25)))}
        />
        <IconButton
          label="Zoom in"
          icon={<ZoomIn size={15} />}
          onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Math.round(z * 1.25)))}
        />
        <IconButton label="Fit to window" icon={<Maximize2 size={14} />} onClick={fit} />
        <IconButton
          label="Show how the map is cut into rooms"
          icon={<Boxes size={15} />}
          active={rooms}
          onClick={() => setRooms(!rooms)}
        />
        <span className={styles['divider']} />
        <span className={styles['caption']}>Name</span>
        <TextInput
          aria-label="Level name"
          className={styles['levelName']}
          value={level.name}
          onChange={(e) => change({ ...level, name: e.target.value }, 'name')}
        />
        <Size level={level} onChange={change} />
      </div>
      <div className={styles['columns']}>
        <aside className={styles['side']} aria-label={tool === 'things' ? 'Things' : 'Materials'}>
          {tool === 'things' ? (
            <ThingPanel
              level={level}
              kinds={kinds}
              kind={thingKind}
              onKind={setThingKind}
              selected={selected}
              onSelect={setSelected}
              onChange={change}
            />
          ) : (
            <MaterialPanel level={level} textures={textures} symbol={symbol} onSymbol={setSymbol} onChange={change} />
          )}
        </aside>
        <div className={styles['main']} ref={main}>
          <MapCanvas
            level={level}
            tool={tool}
            symbol={symbol}
            thingKind={thingKind}
            zoom={zoom}
            onZoom={setZoom}
            rooms={rooms}
            marked={marked}
            selected={selected}
            onSelect={setSelected}
            onChange={change}
            onPick={(s) => {
              setSymbol(s);
              if (tool === 'erase' || tool === 'things') setTool('paint');
            }}
            onPlayFrom={([column, row]) => void play({ path, column, row })}
          />
        </div>
      </div>
      <section className={styles['checks']} aria-label="Level checks" data-testid="map-checks">
        {problems.length + format.length === 0 ? (
          <p className={styles['check']}>
            <CircleCheck size={14} className={styles['ok']} />
            This level can be finished.
          </p>
        ) : (
          <ul>
            {format.map((p) => (
              <li key={`line-${p.line}`} className={styles['check']}>
                <CircleX size={14} className={styles['error']} />
                Line {p.line}: {p.message} Changing the map here removes that line.
              </li>
            ))}
            {problems.map((p, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={styles['check']}
                  onMouseEnter={() => setPointed(i)}
                  onMouseLeave={() => setPointed(null)}
                  onFocus={() => setPointed(i)}
                  onBlur={() => setPointed(null)}
                >
                  {p.severity === 'error' ? (
                    <CircleX size={14} className={styles['error']} />
                  ) : (
                    <TriangleAlert size={14} className={styles['warning']} />
                  )}
                  {p.message}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className={styles['help']}>
          {HELP[tool]} {errors ? '' : 'Ctrl and the mouse wheel zoom.'}
        </p>
      </section>
    </div>
  );
}
