import { useState } from 'react';
import { EmptyState } from '../components/ui/EmptyState';
import { useCodeStore } from '../state/code-store';
import { ProblemsList } from './ProblemsList';
import styles from './BottomPanel.module.css';

const TABS = [
  { id: 'problems', label: 'Problems', empty: '' },
  { id: 'output', label: 'Output', empty: 'Press Play to run the game. print() output shows up here.' },
  { id: 'variables', label: 'Variables', empty: 'Variable values appear here while the game is running.' },
  { id: 'performance', label: 'Performance', empty: 'Frame timings appear here while the game is running.' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export function BottomPanel() {
  const [active, setActive] = useState<TabId>('problems');
  const problemCount = useCodeStore((s) => s.diagnostics.filter((d) => d.severity !== 'info').length);
  const tab = TABS.find((t) => t.id === active) ?? TABS[0];

  return (
    <section className={styles['panel']} data-testid="bottom-panel">
      <div className={styles['tabs']} role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === active}
            className={`${styles['tab']} ${t.id === active ? styles['active'] : ''}`}
            onClick={() => setActive(t.id)}
          >
            {t.label}
            {t.id === 'problems' && problemCount > 0 && <span className={styles['badge']}>{problemCount}</span>}
          </button>
        ))}
      </div>
      <div className={styles['body']} role="tabpanel">
        {tab.id === 'problems' ? <ProblemsList /> : <EmptyState message={tab.empty} />}
      </div>
    </section>
  );
}
