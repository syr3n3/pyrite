import { Plus } from 'lucide-react';
import { Panel } from '../components/layout/Panel';
import { ResizeHandle } from '../components/layout/ResizeHandle';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { useLayoutStore } from '../state/layout-store';
import { BottomPanel } from './BottomPanel';
import { StatusBar } from './StatusBar';
import styles from './Workbench.module.css';

export function Workbench() {
  const sizes = useLayoutStore((s) => s.sizes);

  return (
    <>
      <div className={styles['workbench']}>
        <div className={styles['side']} style={{ width: sizes.left }}>
          <Panel
            title="Project"
            testId="project-panel"
            actions={<IconButton label="Add sprite" icon={<Plus size={14} />} />}
          >
            <EmptyState message="No sprites yet." action={<Button size="sm">Add sprite</Button>} />
          </Panel>
        </div>
        <ResizeHandle panel="left" orientation="vertical" direction={1} />

        <div className={styles['center']}>
          <div className={styles['tabs']} data-testid="editor-area">
            <EmptyState message="Open a script from the Project panel to start editing." />
          </div>
          <ResizeHandle panel="bottom" orientation="horizontal" direction={-1} />
          <div style={{ height: sizes.bottom }} className={styles['bottom']}>
            <BottomPanel />
          </div>
        </div>

        <ResizeHandle panel="right" orientation="vertical" direction={-1} />
        <div className={styles['side']} style={{ width: sizes.right }}>
          <div style={{ height: sizes.preview }} className={styles['previewSlot']}>
            <Panel title="Preview" testId="preview-panel">
              <div className={styles['stageFrame']}>
                <div className={styles['stage']} />
              </div>
            </Panel>
          </div>
          <ResizeHandle panel="preview" orientation="horizontal" direction={1} />
          <Panel title="Inspector" testId="inspector-panel" className={styles['fill']}>
            <EmptyState message="Select a sprite to see its properties." />
          </Panel>
        </div>
      </div>
      <StatusBar />
    </>
  );
}
