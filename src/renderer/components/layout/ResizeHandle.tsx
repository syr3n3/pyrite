import { type KeyboardEvent, type PointerEvent } from 'react';
import { PANEL_LIMITS, useLayoutStore, type PanelId } from '../../state/layout-store';
import styles from './ResizeHandle.module.css';

interface ResizeHandleProps {
  panel: PanelId;
  orientation: 'vertical' | 'horizontal';
  // +1 when dragging right/down grows the panel, -1 when it shrinks it.
  direction: 1 | -1;
}

const KEY_STEP = 16;

const NAMES: Record<PanelId, string> = {
  left: 'project panel',
  right: 'preview and inspector',
  bottom: 'bottom panel',
  preview: 'preview',
};

export function ResizeHandle({ panel, orientation, direction }: ResizeHandleProps) {
  const stored = useLayoutStore((s) => s.sizes[panel]);
  const closed = useLayoutStore((s) => panel !== 'preview' && s.closed[panel]);
  const setSize = useLayoutStore((s) => s.setSize);
  const resetSize = useLayoutStore((s) => s.resetSize);
  const vertical = orientation === 'vertical';

  // In a small window a panel is drawn smaller than the size it would like, so dragging has to
  // start from what is on the screen or the handle would lag behind the pointer.
  const shownSize = (handle: Element): number => {
    if (closed) return 0;
    const box = (direction === 1 ? handle.previousElementSibling : handle.nextElementSibling)?.getBoundingClientRect();
    return box ? (vertical ? box.width : box.height) : stored;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const start = vertical ? e.clientX : e.clientY;
    const startSize = shownSize(handle);
    const onMove = (ev: globalThis.PointerEvent) => {
      const moved = (vertical ? ev.clientX : ev.clientY) - start;
      if (moved) setSize(panel, startSize + moved * direction);
    };
    // Ends on release, and also when the pointer is taken away, as by Alt+Tab or a touch that
    // becomes a scroll. Otherwise the panel would keep following the pointer.
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('lostpointercapture', onEnd);
      document.body.classList.remove(styles['resizing'] ?? '');
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('lostpointercapture', onEnd);
    document.body.classList.add(styles['resizing'] ?? '');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const [more, less] = vertical ? ['ArrowRight', 'ArrowLeft'] : ['ArrowDown', 'ArrowUp'];
    const size = shownSize(e.currentTarget);
    if (e.key === more) setSize(panel, size + KEY_STEP * direction);
    else if (e.key === less) setSize(panel, size - KEY_STEP * direction);
    else if (e.key === 'Enter') resetSize(panel);
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-valuenow={closed ? 0 : stored}
      aria-valuemin={0}
      aria-valuemax={PANEL_LIMITS[panel].max}
      aria-label={`Resize the ${NAMES[panel]}`}
      title="Drag to resize. Double-click for the normal size."
      tabIndex={0}
      className={`${styles['handle']} ${styles[orientation]}`}
      onPointerDown={onPointerDown}
      onDoubleClick={() => resetSize(panel)}
      onKeyDown={onKeyDown}
    />
  );
}
