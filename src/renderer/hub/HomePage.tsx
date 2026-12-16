import { useState } from 'react';
import { FileInput, FolderOpen, GraduationCap } from 'lucide-react';
import { browseForProject } from '../commands/commands';
import { Button } from '../components/ui/Button';
import { useAppStore } from '../state/app-store';
import { importProject, openProject } from '../state/open-project';
import { NewProject } from './NewProject';
import { RecentProjects } from './RecentProjects';
import styles from './Hub.module.css';

export function HomePage({ onLearn }: { onLearn: () => void }) {
  const error = useAppStore((s) => s.openError);
  const [importing, setImporting] = useState(false);

  const importSb3 = async () => {
    const path = await window.pyrite.invoke('dialog:pickScratchProject');
    if (!path) return;
    setImporting(true);
    useAppStore.setState({ openError: await importProject(path) });
    setImporting(false);
  };

  return (
    <main className={styles['home']}>
      <section className={styles['recent']} aria-labelledby="recent-heading">
        <div className={styles['recentHead']}>
          <h2 id="recent-heading" className={styles['heading']}>
            Recent projects
          </h2>
          <Button size="sm" icon={<FolderOpen size={14} />} onClick={() => void browseForProject()}>
            Open...
          </Button>
          <Button size="sm" icon={<FileInput size={14} />} disabled={importing} onClick={() => void importSb3()}>
            {importing ? 'Importing...' : 'Import .sb3...'}
          </Button>
        </div>
        {error && (
          <p className={styles['error']} role="alert">
            {error}
          </p>
        )}
        <RecentProjects
          onOpen={(path) => void openProject(path).then((openError) => useAppStore.setState({ openError }))}
        />
        <button type="button" className={styles['learn']} onClick={onLearn}>
          <GraduationCap size={18} strokeWidth={1.75} />
          <span>
            <b>New here?</b> The tutorial shows you round and makes a whole game.
          </span>
        </button>
      </section>
      <section className={styles['create']} aria-labelledby="new-heading">
        <h2 id="new-heading" className={styles['heading']}>
          New project
        </h2>
        <NewProject />
      </section>
    </main>
  );
}
