import { CircleX, Info, TriangleAlert } from 'lucide-react';
import type { Diagnostic, Severity } from '@pyrite/compiler';
import { EmptyState } from '../components/ui/EmptyState';
import { useCodeStore } from '../state/code-store';
import styles from './ProblemsList.module.css';

const ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

const ICONS: Record<Severity, typeof CircleX> = { error: CircleX, warning: TriangleAlert, info: Info };

function byFile(diagnostics: Diagnostic[]): [string, Diagnostic[]][] {
  const groups = new Map<string, Diagnostic[]>();
  for (const d of diagnostics) groups.set(d.file, [...(groups.get(d.file) ?? []), d]);
  for (const list of groups.values()) {
    list.sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || a.line - b.line || a.col - b.col);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function ProblemsList() {
  const diagnostics = useCodeStore((s) => s.diagnostics);
  const revealAt = useCodeStore((s) => s.revealAt);

  if (!diagnostics.length) return <EmptyState message="No problems. Your code compiles cleanly." />;

  return (
    <div className={styles['list']} data-testid="problems">
      {byFile(diagnostics).map(([file, list]) => (
        <section key={file} aria-label={file}>
          <h3 className={styles['file']}>
            {file}
            <span className={styles['count']}>{list.length}</span>
          </h3>
          <ul className={styles['items']}>
            {list.map((d) => {
              const Icon = ICONS[d.severity];
              return (
                <li key={`${d.line}:${d.col}:${d.code}:${d.message}`}>
                  <button type="button" className={styles['item']} onClick={() => void revealAt(d.file, d.line, d.col)}>
                    <Icon size={14} className={styles[d.severity]} aria-label={d.severity} />
                    <span className={styles['text']}>
                      <span className={styles['message']}>{d.message}</span>
                      {d.hint && <span className={styles['hint']}>{d.hint}</span>}
                    </span>
                    <span className={`${styles['where']} tabular`}>
                      Ln {d.line}, Col {d.col}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
