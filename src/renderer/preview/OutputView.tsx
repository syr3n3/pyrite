import { useEffect, useRef } from 'react';
import { ChevronRight, CircleX, Info, TriangleAlert } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { useCodeStore } from '../state/code-store';
import { usePreviewStore, type OutputLine } from '../state/preview-store';
import styles from './PreviewViews.module.css';

const ICONS: Record<OutputLine['kind'], typeof Info> = {
  log: ChevronRight,
  info: Info,
  warning: TriangleAlert,
  error: CircleX,
};

export function OutputView() {
  const output = usePreviewStore((s) => s.output);
  const revealAt = useCodeStore((s) => s.revealAt);
  const listRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  // Follows new output unless the user has scrolled up to read something.
  useEffect(() => {
    const el = listRef.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [output]);

  if (!output.length) return <EmptyState message="Press Play to run the game. print() output shows up here." />;

  return (
    <div
      ref={listRef}
      className={styles['output']}
      data-testid="output"
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
      }}
    >
      {output.map((l) => {
        const Icon = ICONS[l.kind];
        const where = l.file !== undefined && l.line !== undefined;
        return (
          <div key={l.id} className={`${styles['line']} ${styles[l.kind]}`}>
            <Icon size={12} className={styles['icon']} aria-label={l.kind} />
            <span className={styles['text']}>{l.text}</span>
            {where && (
              <button
                type="button"
                className={styles['where']}
                onClick={() => void revealAt(l.file as string, l.line as number, l.col ?? 1)}
              >
                {l.file}:{l.line}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
