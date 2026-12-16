import { useCallback, type KeyboardEvent, type PointerEvent } from 'react';
import { useLayoutStore, type PanelId } from '../../state/layout-store';
import styles from './ResizeHandle.module.css';

interface ResizeHandleProps {
  panel: PanelId;
  orientation: 'vertical' | 'horizontal';
  // +1 when dragging right/down grows the panel, -1 when it shrinks it.
  direction: 1 | -1;
}

const KEY_STEP = 16;

export function ResizeHandle({ panel, orientation, direction }: ResizeHandleProps) {
  const size = useLayoutStore((s) => s.sizes[panel]);
  const setSize = useLayoutStore((s) => s.setSize);

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      const start = orientation === 'vertical' ? e.clientX : e.clientY;
      const startSize = size;
      const onMove = (ev: globalThis.PointerEvent) => {
        const pos = orientation === 'vertical' ? ev.clientX : ev.clientY;
        setSize(panel, startSize + (pos - start) * direction);
      };
      const onUp = () => {
        target.removeEventListener('pointermove', onMove);
        target.removeEventListener('pointerup', onUp);
        document.body.classList.remove(styles['resizing'] ?? '');
      };
      target.addEventListener('pointermove', onMove);
      target.addEventListener('pointerup', onUp);
      document.body.classList.add(styles['resizing'] ?? '');
    },
    [direction, orientation, panel, setSize, size],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const grow = orientation === 'vertical' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowDown', 'ArrowUp'];
    if (e.key === grow[0]) setSize(panel, size + KEY_STEP * direction);
    else if (e.key === grow[1]) setSize(panel, size - KEY_STEP * direction);
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-valuenow={size}
      aria-label={`Resize ${panel} panel`}
      tabIndex={0}
      className={`${styles['handle']} ${styles[orientation]}`}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    />
  );
}
