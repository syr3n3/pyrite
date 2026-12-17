import { ImageUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { DEFAULT_PIXEL_SCALE, PIXEL_SCALES } from '@shared/art/costumes';
import { formatArt } from '@shared/art/document';
import { artFromImages, enlarge, type Rgba } from '@shared/art/render';
import { crop, guessSettings, isEmpty, sliceCells, type Cell, type SliceSettings } from '@shared/art/slice';
import { ANIMATION_MODES, MAX_ANIMATION_FPS, type AnimationMode, type CostumeEntry } from '@shared/project';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { Segmented } from '../components/ui/Segmented';
import { errorText } from '../state/errors';
import { uniqueName } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import { artPathFor, decodeImage, exportArt, pixelScaleOf, pngBytes } from './art-files';
import styles from './SlicerDialog.module.css';

type Output = 'costumes' | 'animation' | 'art';

const OUTPUTS: { value: Output; label: string }[] = [
  { value: 'costumes', label: 'Costumes' },
  { value: 'animation', label: 'Animation' },
  { value: 'art', label: 'Pixel art' },
];

// The preview is drawn at a whole zoom so the pixels stay square, as big as fits.
const PREVIEW = { width: 600, height: 440 };

interface Sheet {
  name: string;
  image: Rgba;
}

const stemOf = (name: string) =>
  name
    .replace(/\.[^.]*$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-|-$/g, '') || 'sheet';

const project = () => useProjectStore.getState();

// A path under assets/sheets that nothing uses yet, for each frame.
function framePaths(base: string, count: number, taken: Set<string>): string[] {
  for (let n = 1; ; n++) {
    const stem = n === 1 ? base : `${base}${n}`;
    const paths = Array.from({ length: count }, (_v, i) => `assets/sheets/${stem}-${i + 1}.png`);
    if (!paths.some((p) => taken.has(p.toLowerCase()))) return paths;
  }
}

// Cuts a sprite sheet into frames, for costumes, an animation or a pixel art file.
export function SlicerDialog({ sprite, onClose }: { sprite?: string; onClose: () => void }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const sprites = snapshot?.sprites ?? [];
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [settings, setSettings] = useState<SliceSettings>({
    by: 'size',
    cellWidth: 32,
    cellHeight: 32,
    columns: 1,
    rows: 1,
    margin: 0,
    spacing: 0,
  });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [output, setOutput] = useState<Output>('animation');
  const [owner, setOwner] = useState(sprite ?? snapshot?.sprites[0]?.name ?? '');
  const [name, setName] = useState('');
  const [fps, setFps] = useState(8);
  const [mode, setMode] = useState<AnimationMode>('loop');
  const [scale, setScale] = useState(pixelScaleOf(snapshot) ?? DEFAULT_PIXEL_SCALE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  const cells = useMemo(
    () => (sheet ? sliceCells(sheet.image.width, sheet.image.height, settings) : []),
    [sheet, settings],
  );
  const zoom = sheet
    ? Math.max(1, Math.floor(Math.min(PREVIEW.width / sheet.image.width, PREVIEW.height / sheet.image.height)))
    : 1;
  const chosen = cells.filter((_c, i) => picked.has(i));

  // Picks every cell with something in it, whenever the grid changes.
  const pickFilled = (image: Rgba, list: Cell[]) =>
    setPicked(new Set(list.flatMap((c, i) => (isEmpty(image, c) ? [] : [i]))));

  const changeSettings = (patch: Partial<SliceSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    if (sheet) pickFilled(sheet.image, sliceCells(sheet.image.width, sheet.image.height, next));
  };

  const load = async (file: File) => {
    setError(null);
    try {
      const image = await decodeImage(new Uint8Array(await file.arrayBuffer()));
      const guess = guessSettings(image);
      setSheet({ name: file.name, image });
      setSettings(guess);
      setName(stemOf(file.name));
      pickFilled(image, sliceCells(image.width, image.height, guess));
    } catch (err) {
      setError(`That picture couldn't be read: ${errorText(err)}`);
    }
  };

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx || !sheet) return;
    const { image } = sheet;
    c.width = image.width * zoom;
    c.height = image.height * zoom;
    ctx.imageSmoothingEnabled = false;
    const source = new OffscreenCanvas(image.width, image.height);
    source.getContext('2d')?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
    ctx.drawImage(source, 0, 0, c.width, c.height);
    const style = getComputedStyle(c);
    const accent = style.getPropertyValue('--color-accent').trim() || '#e8a23a';
    ctx.font = `600 ${Math.max(10, Math.min(14, zoom * 4))}px system-ui, sans-serif`;
    let order = 0;
    cells.forEach((cell, i) => {
      const x = cell.x * zoom;
      const y = cell.y * zoom;
      const w = cell.width * zoom;
      const h = cell.height * zoom;
      const on = picked.has(i);
      if (!on) {
        ctx.fillStyle = 'rgb(0 0 0 / 45%)';
        ctx.fillRect(x, y, w, h);
      }
      ctx.lineWidth = on ? 2 : 1;
      ctx.strokeStyle = on ? accent : 'rgb(255 255 255 / 50%)';
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      if (on) {
        const label = String(++order);
        const width = ctx.measureText(label).width + 6;
        ctx.fillStyle = accent;
        ctx.fillRect(x + 1, y + 1, width, 16);
        ctx.fillStyle = '#1a1206';
        ctx.fillText(label, x + 4, y + 13);
      }
    });
  }, [sheet, cells, picked, zoom]);

  const toggleAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;
    const index = cells.findIndex((c) => x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height);
    if (index < 0) return;
    const next = new Set(picked);
    if (!next.delete(index)) next.add(index);
    setPicked(next);
  };

  const needsSprite = output !== 'art';
  const problem = !sheet
    ? 'Choose a picture first.'
    : chosen.length === 0
      ? 'Pick at least one frame.'
      : !name.trim()
        ? 'The frames need a name.'
        : needsSprite && !owner
          ? 'Choose a sprite for the costumes.'
          : null;

  const create = async () => {
    if (problem || !sheet || !snapshot || busy) return;
    setBusy(true);
    setError(null);
    try {
      const frames = chosen.map((c) => crop(sheet.image, c));
      const base = stemOf(name);
      if (output === 'art') {
        const doc = artFromImages(frames, owner || undefined);
        const duration = Math.round(1000 / fps);
        for (const f of doc.frames) f.duration = duration;
        if (scale !== pixelScaleOf(snapshot)) doc.scale = scale;
        const path = artPathFor(
          base,
          snapshot.files.map((f) => f.path),
        );
        const text = formatArt(doc);
        await window.pyrite.invoke('project:writeText', path, text);
        await project().refresh();
        if (owner) await exportArt(path, text);
        await project().openFile(path);
      } else {
        const target = sprites.find((s) => s.name === owner);
        if (!target) throw new Error(`there is no sprite called ${owner}.`);
        const taken = new Set(snapshot.files.map((f) => f.path.toLowerCase()));
        const paths = framePaths(base, frames.length, taken);
        const names: string[] = [];
        const costumes: CostumeEntry[] = [...target.data.costumes];
        for (const [i, frame] of frames.entries()) {
          const file = paths[i] as string;
          await window.pyrite.invoke('project:writeBytes', file, await pngBytes(enlarge(frame, scale)));
          const costume = uniqueName(
            `${base}-${i + 1}`,
            costumes.map((c) => c.name),
          );
          names.push(costume);
          costumes.push({
            name: costume,
            file,
            rotationCenterX: (frame.width * scale) / 2,
            rotationCenterY: (frame.height * scale) / 2,
            pixelArt: true,
          });
        }
        await project().refresh();
        const animations = target.data.animations ?? [];
        project().updateSprite(owner, {
          costumes,
          ...(output === 'animation' && {
            animations: [
              ...animations,
              {
                name: uniqueName(
                  base,
                  animations.map((a) => a.name),
                ),
                frames: names,
                fps,
                mode,
              },
            ],
          }),
        });
      }
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Slice a sprite sheet"
      wide
      onClose={onClose}
      testId="slicer-dialog"
      footer={
        <>
          <span className={styles['status']}>{sheet && `${chosen.length} of ${cells.length} frames picked`}</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!!problem || busy} onClick={() => void create()}>
            {output === 'art' ? 'Make the art file' : output === 'animation' ? 'Add the animation' : 'Add the costumes'}
          </Button>
        </>
      }
    >
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".png,.gif,.bmp,.jpg,.jpeg"
        data-testid="sheet-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void load(file);
        }}
      />
      <div className={styles['layout']}>
        <div className={styles['preview']}>
          {sheet ? (
            <canvas
              ref={canvas}
              className={styles['sheet']}
              data-testid="sheet-canvas"
              aria-label={`${sheet.name}, ${sheet.image.width} by ${sheet.image.height} pixels. Click a frame to pick it or leave it out.`}
              onPointerDown={toggleAt}
            />
          ) : (
            <button
              type="button"
              className={styles['choose']}
              data-autofocus
              onClick={() => fileInput.current?.click()}
            >
              <ImageUp size={28} strokeWidth={1.5} />
              <span>Choose a sprite sheet</span>
              <span className={styles['muted']}>A PNG with the frames side by side or in a grid.</span>
            </button>
          )}
          {sheet && (
            <div className={styles['previewBar']}>
              <span className={styles['muted']}>
                {sheet.name} · {sheet.image.width} × {sheet.image.height}
              </span>
              <Button size="sm" onClick={() => setPicked(new Set(cells.map((_c, i) => i)))}>
                Pick all
              </Button>
              <Button size="sm" onClick={() => setPicked(new Set())}>
                Pick none
              </Button>
              <Button size="sm" onClick={() => fileInput.current?.click()}>
                Another picture
              </Button>
            </div>
          )}
        </div>

        <div className={styles['settings']}>
          <h3 className={styles['heading']}>Grid</h3>
          <Segmented
            label="Cut by"
            value={settings.by}
            options={[
              { value: 'size', label: 'Frame size' },
              { value: 'count', label: 'Rows and columns' },
            ]}
            onChange={(by) => changeSettings({ by })}
          />
          <div className={styles['pair']}>
            {settings.by === 'size' ? (
              <>
                <Field label="Frame width">
                  {(id) => (
                    <NumberInput
                      id={id}
                      min={1}
                      max={1024}
                      value={settings.cellWidth}
                      onChange={(v) => changeSettings({ cellWidth: Math.round(v) })}
                    />
                  )}
                </Field>
                <Field label="Frame height">
                  {(id) => (
                    <NumberInput
                      id={id}
                      min={1}
                      max={1024}
                      value={settings.cellHeight}
                      onChange={(v) => changeSettings({ cellHeight: Math.round(v) })}
                    />
                  )}
                </Field>
              </>
            ) : (
              <>
                <Field label="Columns">
                  {(id) => (
                    <NumberInput
                      id={id}
                      min={1}
                      max={64}
                      value={settings.columns}
                      onChange={(v) => changeSettings({ columns: Math.round(v) })}
                    />
                  )}
                </Field>
                <Field label="Rows">
                  {(id) => (
                    <NumberInput
                      id={id}
                      min={1}
                      max={64}
                      value={settings.rows}
                      onChange={(v) => changeSettings({ rows: Math.round(v) })}
                    />
                  )}
                </Field>
              </>
            )}
            <Field label="Margin">
              {(id) => (
                <NumberInput
                  id={id}
                  min={0}
                  max={256}
                  value={settings.margin}
                  onChange={(v) => changeSettings({ margin: Math.round(v) })}
                />
              )}
            </Field>
            <Field label="Spacing">
              {(id) => (
                <NumberInput
                  id={id}
                  min={0}
                  max={256}
                  value={settings.spacing}
                  onChange={(v) => changeSettings({ spacing: Math.round(v) })}
                />
              )}
            </Field>
          </div>

          <h3 className={styles['heading']}>Make</h3>
          <Segmented label="Make" value={output} options={OUTPUTS} onChange={setOutput} />
          <Field
            label="Name"
            hint={output === 'art' ? 'Saved in art/.' : 'Costumes are called name-1, name-2 and so on.'}
          >
            {(id, describedBy) => (
              <TextInput
                id={id}
                value={name}
                aria-describedby={describedBy}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          <Field label={output === 'art' ? 'Costumes for' : 'Sprite'}>
            {(id) => (
              <Select id={id} value={owner} onChange={(e) => setOwner(e.target.value)}>
                {output === 'art' && <option value="">No sprite, just the drawing</option>}
                {sprites.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {output !== 'costumes' && (
            <div className={styles['pair']}>
              <Field label="Frames per second">
                {(id) => (
                  <NumberInput
                    id={id}
                    min={1}
                    max={MAX_ANIMATION_FPS}
                    value={fps}
                    onChange={(v) => setFps(Math.round(v))}
                  />
                )}
              </Field>
              {output === 'animation' && (
                <Field label="Plays">
                  {(id) => (
                    <Select id={id} value={mode} onChange={(e) => setMode(e.target.value as AnimationMode)}>
                      {ANIMATION_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m === 'ping-pong' ? 'Back and forth' : m[0]?.toUpperCase() + m.slice(1)}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
            </div>
          )}
          <Field label="Pixel size on the stage" hint="Frames are drawn bigger without blurring.">
            {(id, describedBy) => (
              <Select
                id={id}
                aria-describedby={describedBy}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              >
                {PIXEL_SCALES.map((s) => (
                  <option key={s} value={s}>
                    {s} × {s}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {(error ?? (sheet && problem)) && <p className={styles['error']}>{error ?? problem}</p>}
        </div>
      </div>
    </Dialog>
  );
}
