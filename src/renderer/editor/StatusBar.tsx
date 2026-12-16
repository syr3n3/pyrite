import { CircleCheck, CircleX, FileJson, Layers, ShieldCheck, TriangleAlert, Zap } from 'lucide-react';
import { turboWarpOnly } from '@shared/project';
import { UpdateStatus } from '../components/UpdateStatus';
import { formatBytes } from '../format';
import { useCodeStore } from '../state/code-store';
import { useLayoutStore } from '../state/layout-store';
import { usePanelStore } from '../state/panel-store';
import { useProjectStore } from '../state/project-store';
import styles from './StatusBar.module.css';

// Scratch refuses to load a project.json over 5 MB.
const PROJECT_JSON_LIMIT = 5 * 1024 * 1024;

function showProblems(): void {
  useLayoutStore.getState().setClosed('bottom', false);
  usePanelStore.getState().show('problems');
}

export function StatusBar() {
  const diagnostics = useCodeStore((s) => s.diagnostics);
  const projectBytes = useCodeStore((s) => s.projectBytes);
  const walls = useCodeStore((s) => s.wallCostumes);
  const manifest = useProjectStore((s) => s.snapshot?.manifest);
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  const turboWarp = manifest ? turboWarpOnly(manifest) : [];

  return (
    <footer className={styles['bar']} data-testid="status-bar">
      <button
        type="button"
        className={`${styles['item']} ${styles['problems']} tabular`}
        title="Show problems"
        onClick={showProblems}
      >
        {errors === 0 && warnings === 0 ? (
          <>
            <CircleCheck size={13} className={styles['ok']} />
            No problems
          </>
        ) : (
          <>
            <CircleX size={13} className={errors ? styles['error'] : undefined} />
            {errors} {errors === 1 ? 'error' : 'errors'}
            <TriangleAlert size={13} className={warnings ? styles['warning'] : undefined} />
            {warnings} {warnings === 1 ? 'warning' : 'warnings'}
          </>
        )}
      </button>
      {turboWarp.length ? (
        <span className={styles['item']} title={`Needs TurboWarp: ${turboWarp.join(', ')}`}>
          <Zap size={13} className={styles['warning']} />
          TurboWarp only
        </span>
      ) : (
        <span className={styles['item']}>
          <ShieldCheck size={13} className={styles['ok']} />
          Scratch-compatible
        </span>
      )}
      <UpdateStatus />
      {walls && (
        <span
          className={`${styles['item']} ${styles['right']} tabular`}
          title={`Made from assets/textures so walls can be drawn. They use ${formatBytes(walls.bytes)} of project.json. Fewer textures means fewer costumes.`}
        >
          <Layers size={13} />
          {walls.count} wall costumes, {formatBytes(walls.bytes)}
        </span>
      )}
      <span
        className={`${styles['item']} ${walls ? '' : styles['right']} tabular`}
        title="Size of the compiled project.json. Scratch loads projects up to 5 MB."
      >
        <FileJson size={13} className={projectBytes > PROJECT_JSON_LIMIT ? styles['error'] : undefined} />
        {formatBytes(projectBytes)} of 5 MB
      </span>
    </footer>
  );
}
