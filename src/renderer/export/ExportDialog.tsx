import { CircleX, FolderOpen, ShieldCheck, TriangleAlert, Zap } from 'lucide-react';
import type { ExportProgress, ExportResult } from '@shared/ipc';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { formatBytes } from '../format';
import { useExportStore } from '../state/export-store';
import { usePanelStore } from '../state/panel-store';
import styles from './ExportDialog.module.css';

const STEPS: Record<ExportProgress['step'], string> = {
  compile: 'Compiling the game',
  download: 'Downloading the Windows player. This happens once',
  package: 'Packaging the game',
  write: 'Writing the files',
};

const shownErrors = 5;

function Report({ result }: { result: Extract<ExportResult, { status: 'done' }> }) {
  const { report } = result;
  const compatible = !report.problems.length && !report.turboWarpOnly.length;
  return (
    <>
      <p className={styles['path']}>{result.path}</p>
      <dl className={`${styles['facts']} tabular`}>
        <dt>Size</dt>
        <dd>{formatBytes(result.bytes)}</dd>
        <dt>Blocks</dt>
        <dd>{report.blocks.toLocaleString('en')}</dd>
        <dt>Code and lists</dt>
        <dd>{formatBytes(report.jsonBytes)} of 5 MB</dd>
        <dt>Costumes and sounds</dt>
        <dd>
          {report.assetCount} {report.assetCount === 1 ? 'file' : 'files'}, {formatBytes(report.assetBytes)}
        </dd>
      </dl>
      {compatible ? (
        <p className={styles['status']}>
          <ShieldCheck size={15} className={styles['ok']} />
          Scratch-compatible
        </p>
      ) : (
        <ul className={styles['list']}>
          {report.problems.map((p) => (
            <li key={p} className={styles['status']}>
              <TriangleAlert size={15} className={styles['warning']} />
              {p}
            </li>
          ))}
          {report.turboWarpOnly.length > 0 && (
            <li className={styles['status']}>
              <Zap size={15} className={styles['warning']} />
              Only in TurboWarp and exported games: {report.turboWarpOnly.join(', ')}
            </li>
          )}
        </ul>
      )}
    </>
  );
}

function Failure({ result }: { result: Extract<ExportResult, { status: 'failed' }> }) {
  const errors = result.diagnostics.filter((d) => d.severity === 'error');
  return (
    <>
      <p className={styles['status']}>
        <CircleX size={15} className={styles['error']} />
        {result.message}
      </p>
      {errors.length > 0 && (
        <ul className={styles['list']}>
          {errors.slice(0, shownErrors).map((d, i) => (
            <li key={i}>
              {d.file}:{d.line} {d.message}
            </li>
          ))}
          {errors.length > shownErrors && <li>And {errors.length - shownErrors} more.</li>}
        </ul>
      )}
    </>
  );
}

export function ExportDialog() {
  const job = useExportStore((s) => s.job);
  const { cancel, dismiss } = useExportStore.getState();
  // Nothing to show until a file has been chosen and the work begins.
  if (!job || (!job.progress && !job.result)) return null;
  const { progress, result } = job;

  if (!result) {
    const fraction = progress?.fraction;
    return (
      <Dialog
        title="Exporting"
        onClose={cancel}
        testId="export-dialog"
        footer={<Button onClick={cancel}>Cancel</Button>}
      >
        <p className={styles['step']}>
          {progress ? STEPS[progress.step] : ''}
          {fraction !== undefined && <span className="tabular"> {Math.round(fraction * 100)}%</span>}
        </p>
        <progress className={styles['progress']} aria-label="Export progress" max={1} value={fraction} />
      </Dialog>
    );
  }

  if (result.status === 'done') {
    return (
      <Dialog
        title="Export finished"
        onClose={dismiss}
        testId="export-dialog"
        footer={
          <>
            <Button
              icon={<FolderOpen size={14} />}
              onClick={() => void window.pyrite.invoke('shell:showInFolder', result.path)}
            >
              Show in folder
            </Button>
            <Button variant="primary" onClick={dismiss}>
              Done
            </Button>
          </>
        }
      >
        <Report result={result} />
      </Dialog>
    );
  }

  if (result.status !== 'failed') return null;
  const showProblems = () => {
    dismiss();
    usePanelStore.getState().show('problems');
  };
  return (
    <Dialog
      title="Export failed"
      onClose={dismiss}
      testId="export-dialog"
      footer={
        <>
          {result.diagnostics.length > 0 && <Button onClick={showProblems}>Show problems</Button>}
          <Button variant="primary" onClick={dismiss}>
            Close
          </Button>
        </>
      }
    >
      <Failure result={result} />
    </Dialog>
  );
}
