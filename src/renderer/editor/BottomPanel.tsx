import { Trash2 } from 'lucide-react';
import { IconButton } from '../components/ui/Button';
import { BackpackView } from '../backpack/BackpackView';
import { OutputView } from '../preview/OutputView';
import { PerformanceView } from '../preview/PerformanceView';
import { VariablesView } from '../preview/VariablesView';
import { useCodeStore } from '../state/code-store';
import { usePanelStore, type BottomTab } from '../state/panel-store';
import { usePreviewStore } from '../state/preview-store';
import { useProjectStore } from '../state/project-store';
import { ProblemsList } from './ProblemsList';
import styles from './BottomPanel.module.css';

const TABS: { id: BottomTab; label: string }[] = [
  { id: 'problems', label: 'Problems' },
  { id: 'output', label: 'Output' },
  { id: 'variables', label: 'Variables' },
  { id: 'performance', label: 'Performance' },
  { id: 'backpack', label: 'Backpack' },
];

export function BottomPanel() {
  const active = usePanelStore((s) => s.bottomTab);
  const show = usePanelStore((s) => s.show);
  const problemCount = useCodeStore((s) => s.diagnostics.filter((d) => d.severity !== 'info').length);
  const outputCount = usePreviewStore((s) => s.output.length);
  const clearOutput = usePreviewStore((s) => s.clearOutput);
  const fps = useProjectStore((s) => s.snapshot?.manifest.settings.fps ?? 30);

  return (
    <section className={styles['panel']} data-testid="bottom-panel">
      <div className={styles['tabs']}>
        <div className={styles['list']} role="tablist" aria-label="Bottom panel">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === active}
              className={`${styles['tab']} ${t.id === active ? styles['active'] : ''}`}
              onClick={() => show(t.id)}
            >
              {t.label}
              {t.id === 'problems' && problemCount > 0 && <span className={styles['badge']}>{problemCount}</span>}
            </button>
          ))}
        </div>
        {active === 'output' && outputCount > 0 && (
          <IconButton
            label="Clear output"
            icon={<Trash2 size={13} />}
            className={styles['tool']}
            onClick={clearOutput}
          />
        )}
      </div>
      <div className={styles['body']} role="tabpanel">
        {active === 'problems' && <ProblemsList />}
        {active === 'output' && <OutputView />}
        {active === 'variables' && <VariablesView />}
        {active === 'performance' && <PerformanceView fps={fps} />}
        {active === 'backpack' && <BackpackView />}
      </div>
    </section>
  );
}
