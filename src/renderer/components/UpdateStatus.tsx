import { ArrowUpCircle, Download } from 'lucide-react';
import { APP_NAME, GITHUB_REPO } from '@shared/app';
import { useAppStore } from '../state/app-store';
import { installUpdate } from '../state/updates';
import styles from './UpdateStatus.module.css';

// Shown in the status bar and on the main page, and only when there is a new version.
export function UpdateStatus() {
  const { status, version, percent } = useAppStore((s) => s.updates);
  if (status === 'ready')
    return (
      <button type="button" className={styles['button']} onClick={() => void installUpdate()}>
        <ArrowUpCircle size={13} />
        Restart to update to {version}
      </button>
    );
  if (status === 'downloading')
    return (
      <span className={`${styles['text']} tabular`}>
        <Download size={13} />
        Getting {version}: {percent}%
      </span>
    );
  if (status === 'available')
    return (
      <a
        className={styles['button']}
        href={`https://github.com/${GITHUB_REPO}/releases/latest`}
        target="_blank"
        rel="noreferrer"
      >
        <ArrowUpCircle size={13} />
        {APP_NAME} {version} is out
      </a>
    );
  return null;
}
