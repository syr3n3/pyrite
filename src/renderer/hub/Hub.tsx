import { useState } from 'react';
import { FileInput, FolderOpen, Settings as SettingsIcon } from 'lucide-react';
import { APP_NAME } from '@shared/app';
import { TitleBar } from '../components/TitleBar/TitleBar';
import { Button } from '../components/ui/Button';
import { useAppStore } from '../state/app-store';
import { importProject, openProject } from '../state/open-project';
import { NewProject } from './NewProject';
import { RecentProjects } from './RecentProjects';
import styles from './Hub.module.css';

export function Hub() {
  const info = useAppStore((s) => s.info);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const open = async (path: string) => setError(await openProject(path));

  const browse = async () => {
    const path = await window.pyrite.invoke('dialog:pickProject');
    if (path) await open(path);
  };

  const importSb3 = async () => {
    const path = await window.pyrite.invoke('dialog:pickScratchProject');
    if (!path) return;
    setImporting(true);
    setError(await importProject(path));
    setImporting(false);
  };

  return (
    <div className={styles['hub']}>
      <TitleBar title={APP_NAME} subtitle="Project Hub" />
      <main className={styles['body']}>
        <section className={styles['recent']} aria-labelledby="recent-heading">
          <h2 id="recent-heading" className={styles['heading']}>
            Recent projects
          </h2>
          {error && (
            <p className={styles['error']} role="alert">
              {error}
            </p>
          )}
          <RecentProjects onOpen={(path) => void open(path)} />
        </section>
        <section className={styles['create']} aria-labelledby="new-heading">
          <h2 id="new-heading" className={styles['heading']}>
            New project
          </h2>
          <NewProject />
        </section>
      </main>
      <footer className={styles['footer']}>
        <div className={styles['footerActions']}>
          <Button variant="ghost" icon={<FolderOpen size={15} />} onClick={() => void browse()}>
            Open project...
          </Button>
          <Button variant="ghost" icon={<FileInput size={15} />} disabled={importing} onClick={() => void importSb3()}>
            {importing ? 'Importing...' : 'Import .sb3...'}
          </Button>
          <Button variant="ghost" icon={<SettingsIcon size={15} />} onClick={() => setSettingsOpen(true)}>
            Settings
          </Button>
        </div>
        <span className={`${styles['version']} tabular`}>
          {APP_NAME} {info?.version}
        </span>
      </footer>
    </div>
  );
}
