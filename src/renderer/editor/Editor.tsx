import { useEffect } from 'react';
import { Play, Square, Hammer, Moon, Sun, Command, ChevronDown, House } from 'lucide-react';
import { APP_NAME } from '@shared/app';
import { TitleBar } from '../components/TitleBar/TitleBar';
import { Button, IconButton } from '../components/ui/Button';
import { useAppStore } from '../state/app-store';
import { useProjectStore } from '../state/project-store';
import { ProjectNotices } from './ProjectNotices';
import { Workbench } from './Workbench';
import styles from './Editor.module.css';

interface EditorProps {
  theme: 'dark' | 'light';
}

export function Editor({ theme }: EditorProps) {
  const updateSettings = useAppStore((s) => s.updateSettings);
  const name = useProjectStore((s) => s.snapshot?.manifest.name ?? '');
  const close = useProjectStore((s) => s.close);

  useEffect(
    () => window.pyrite.on('project:externalChange', (paths) => void useProjectStore.getState().externalChange(paths)),
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      const { activeTab, save, saveAll } = useProjectStore.getState();
      if (e.shiftKey) void saveAll();
      else if (activeTab) void save(activeTab);
    };
    // Unsaved buffers are already in the recovery journal; this saves what's possible on the way out.
    const onUnload = () => void useProjectStore.getState().saveAll();
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, []);

  return (
    <div className={styles['editor']}>
      <TitleBar
        title={APP_NAME}
        subtitle={name}
        center={
          <>
            <IconButton label="Play (F5)" icon={<Play size={16} />} />
            <IconButton label="Stop (Shift+F5)" icon={<Square size={14} />} />
            <Button variant="ghost" size="sm" icon={<Hammer size={14} />}>
              Build
              <ChevronDown size={12} />
            </Button>
          </>
        }
        actions={
          <>
            <IconButton
              label="Close project and go to the Hub"
              icon={<House size={15} />}
              onClick={() => void close()}
            />
            <IconButton
              label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              icon={theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              onClick={() => void updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
            />
            <IconButton label="Command palette (Ctrl+Shift+P)" icon={<Command size={15} />} />
          </>
        }
      />
      <ProjectNotices />
      <Workbench />
    </div>
  );
}
