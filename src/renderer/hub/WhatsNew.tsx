import { useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { APP_NAME, GITHUB_REPO } from '@shared/app';
import type { UpdateState } from '@shared/ipc';
import { UpdateStatus } from '../components/UpdateStatus';
import { Button } from '../components/ui/Button';
import { formatAgo } from '../format';
import { htmlOf } from '../help/pages';
import help from '../help/HelpView.module.css';
import { useAppStore } from '../state/app-store';
import changelog from '../../../CHANGELOG.md?raw';
import styles from './Hub.module.css';

function describe({ status, checkedAt }: UpdateState): string {
  switch (status) {
    case 'unsupported':
      return 'This copy runs from its source code, so it is updated with git.';
    case 'checking':
      return 'Checking for updates...';
    case 'current':
      return `You have the newest version. Checked ${checkedAt ? formatAgo(checkedAt) : 'just now'}.`;
    case 'error':
      return "Pyrite couldn't get updates from GitHub. It will try again later.";
    case 'available':
      return 'There is a new version to download.';
    case 'downloading':
      return 'A new version is downloading. You can keep working.';
    case 'ready':
      return 'A new version is ready. It is put in place when you restart, or the next time you close Pyrite.';
    case 'idle':
      return 'Updates come from GitHub.';
  }
}

// The version, whether there is a newer one, and what changed in each.
export function WhatsNew() {
  const info = useAppStore((s) => s.info);
  const updates = useAppStore((s) => s.updates);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  // The page has its own heading.
  const html = useMemo(() => htmlOf(changelog.replace(/^# .+\n/, '')), []);
  const canCheck = !['unsupported', 'checking', 'downloading', 'ready'].includes(updates.status);

  return (
    <main className={styles['news']}>
      <h1 className={styles['title']}>
        {APP_NAME} {info?.version}
      </h1>
      <div className={styles['updateRow']} role="status">
        <span title={updates.message}>{describe(updates)}</span>
        <UpdateStatus />
        {canCheck && (
          <Button size="sm" icon={<RefreshCw size={13} />} onClick={() => void window.pyrite.invoke('updates:check')}>
            Check now
          </Button>
        )}
      </div>
      <label className={styles['check']}>
        <input
          type="checkbox"
          checked={settings?.autoUpdate ?? true}
          onChange={(e) => void updateSettings({ autoUpdate: e.target.checked })}
        />
        Get new versions automatically
      </label>
      <article className={`${help['article']} ${styles['changes']}`} dangerouslySetInnerHTML={{ __html: html }} />
      <a href={`https://github.com/${GITHUB_REPO}/releases`} target="_blank" rel="noreferrer">
        All releases on GitHub
      </a>
    </main>
  );
}
