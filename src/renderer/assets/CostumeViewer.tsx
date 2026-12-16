import { useMemo, useRef, useState } from 'react';
import { Crosshair, Grid3x3, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Select } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { formatBytes } from '../format';
import { costumesOf, patchCostume, usesOf } from '../state/model-actions';
import { useProjectStore } from '../state/project-store';
import { useAsset } from './use-asset';
import styles from './Viewer.module.css';

interface Size {
  width: number;
  height: number;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 32;
// Below this the grid lines would cover the picture.
const GRID_ZOOM = 6;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

// Shows an image with the rotation centre of a costume that uses it. Clicking the image
// moves the centre.
export function CostumeViewer({ path }: { path: string }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const { url, size, error } = useAsset(path);
  const [natural, setNatural] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(true);
  const [useIndex, setUseIndex] = useState(0);
  const canvas = useRef<HTMLDivElement>(null);
  const vector = /\.svg$/i.test(path);

  const uses = useMemo(() => (snapshot ? usesOf(snapshot, path) : []), [snapshot, path]);

  const fit = (image: Size) => {
    const box = canvas.current;
    if (!box) return;
    const scale = Math.min((box.clientWidth - 64) / image.width, (box.clientHeight - 64) / image.height);
    // Whole-number zooms keep bitmap pixels even.
    setZoom(clampZoom(scale > 1 ? Math.floor(scale) : scale));
  };

  if (error) return <EmptyState message={`This image couldn't be opened: ${error}`} />;
  if (!snapshot) return null;

  const use = uses[Math.min(useIndex, uses.length - 1)];
  const costume = use && costumesOf(snapshot, use.target)[use.index];
  const setCentre = (x: number, y: number) => {
    if (use) patchCostume(use.target, use.index, { rotationCenterX: x, rotationCenterY: y });
  };

  return (
    <div className={styles['viewer']} data-testid="costume-viewer">
      <div className={styles['toolbar']}>
        <IconButton label="Zoom out" icon={<ZoomOut size={15} />} onClick={() => setZoom((z) => clampZoom(z / 1.5))} />
        <span className={`${styles['zoom']} tabular`}>{Math.round(zoom * 100)}%</span>
        <IconButton label="Zoom in" icon={<ZoomIn size={15} />} onClick={() => setZoom((z) => clampZoom(z * 1.5))} />
        <IconButton
          label="Fit to window"
          icon={<Maximize2 size={14} />}
          disabled={!natural}
          onClick={() => natural && fit(natural)}
        />
        <IconButton label="Pixel grid" icon={<Grid3x3 size={15} />} active={grid} onClick={() => setGrid(!grid)} />
        {costume && (
          <>
            <span className={styles['divider']} />
            {uses.length > 1 && (
              <Select aria-label="Costume" value={useIndex} onChange={(e) => setUseIndex(Number(e.target.value))}>
                {uses.map((u, i) => (
                  <option key={i} value={i}>
                    {u.target.kind === 'stage' ? 'Stage' : u.target.name}: {u.name}
                  </option>
                ))}
              </Select>
            )}
            <span className={styles['caption']}>Centre</span>
            <NumberInput
              aria-label="Centre X"
              className={styles['number']}
              value={costume.rotationCenterX}
              onChange={(x) => setCentre(x, costume.rotationCenterY)}
            />
            <NumberInput
              aria-label="Centre Y"
              className={styles['number']}
              value={costume.rotationCenterY}
              onChange={(y) => setCentre(costume.rotationCenterX, y)}
            />
            <IconButton
              label="Put the centre in the middle"
              icon={<Crosshair size={15} />}
              disabled={!natural}
              onClick={() => natural && setCentre(natural.width / 2, natural.height / 2)}
            />
            {!vector && costume.bitmapResolution !== 2 && (
              <label className={styles['check']} title="Keeps hard pixel edges when the image is scaled up for Scratch">
                <input
                  type="checkbox"
                  checked={!!costume.pixelArt}
                  onChange={(e) => patchCostume(use.target, use.index, { pixelArt: e.target.checked })}
                />
                Pixel art
              </label>
            )}
          </>
        )}
        <span className={`${styles['info']} tabular`}>
          {natural && `${Math.round(natural.width)} x ${Math.round(natural.height)}, `}
          {formatBytes(size)}
        </span>
      </div>
      <div
        ref={canvas}
        className={styles['canvas']}
        onWheel={(e) => {
          if (e.ctrlKey) setZoom((z) => clampZoom(e.deltaY < 0 ? z * 1.2 : z / 1.2));
        }}
      >
        {url && (
          <div
            className={`${styles['image']} ${costume ? styles['pickable'] : ''}`}
            data-testid="costume-image"
            style={natural ? { width: natural.width * zoom, height: natural.height * zoom } : { visibility: 'hidden' }}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              // Half pixels, so the centre can sit in the middle of a pixel or between two.
              const at = (v: number) => Math.round((v / zoom) * 2) / 2;
              setCentre(at(e.clientX - box.left), at(e.clientY - box.top));
            }}
          >
            <img
              src={url}
              alt={path}
              draggable={false}
              style={{ imageRendering: !vector && zoom >= 2 ? 'pixelated' : 'auto' }}
              onLoad={(e) => {
                const image = { width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight };
                if (!natural) fit(image);
                setNatural(image);
              }}
            />
            {grid && zoom >= GRID_ZOOM && (
              <div className={styles['grid']} style={{ backgroundSize: `${zoom}px ${zoom}px` }} />
            )}
            {costume && (
              <div
                className={styles['centre']}
                style={{ left: costume.rotationCenterX * zoom, top: costume.rotationCenterY * zoom }}
              />
            )}
          </div>
        )}
      </div>
      {!costume && <p className={styles['note']}>Not used yet. Drag it from Assets onto a sprite to make a costume.</p>}
    </div>
  );
}
