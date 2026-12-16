import { X } from 'lucide-react';
import { Button, IconButton } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { formatAgo } from '../format';
import { useProjectStore } from '../state/project-store';
import styles from './ProjectNotices.module.css';

// Things the user should know about the open project: unsaved work to recover, a format
// upgrade, or a save that failed.
export function ProjectNotices() {
  const recovered = useProjectStore((s) => s.recovered);
  const migratedFrom = useProjectStore((s) => s.migratedFrom);
  const lastError = useProjectStore((s) => s.lastError);
  const applyRecovery = useProjectStore((s) => s.applyRecovery);
  const discardRecovery = useProjectStore((s) => s.discardRecovery);
  const dismissMigration = useProjectStore((s) => s.dismissMigration);
  const clearError = useProjectStore((s) => s.clearError);

  return (
    <>
      {lastError && (
        <div className={`${styles['banner']} ${styles['error']}`} role="alert">
          <span>{lastError}</span>
          <IconButton label="Dismiss" icon={<X size={14} />} onClick={clearError} />
        </div>
      )}
      {migratedFrom !== null && (
        <div className={styles['banner']} role="status">
          <span>
            This project was upgraded from an older Pyrite format. The original files are in{' '}
            {`build/format-${migratedFrom}-backup`}.
          </span>
          <IconButton label="Dismiss" icon={<X size={14} />} onClick={dismissMigration} />
        </div>
      )}
      {recovered.length > 0 && (
        <Dialog
          title="Recover unsaved changes?"
          testId="recovery-dialog"
          onClose={() => void discardRecovery()}
          footer={
            <>
              <Button onClick={() => void discardRecovery()}>Discard</Button>
              <Button variant="primary" onClick={() => void applyRecovery()}>
                Recover
              </Button>
            </>
          }
        >
          <p className={styles['text']}>
            Pyrite closed before these files were saved. Recovering opens them with your changes, unsaved.
          </p>
          <ul className={styles['files']}>
            {recovered.map((r) => (
              <li key={r.path}>
                <span className={styles['path']}>{r.path}</span>
                <span className={styles['when']}>{formatAgo(r.savedAt)}</span>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
