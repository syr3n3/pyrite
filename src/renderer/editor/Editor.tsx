import { useEffect } from 'react';
import { Play, Square, Moon, Sun, Command, House, RotateCcw } from 'lucide-react';
import { APP_NAME } from '@shared/app';
import { TitleBar } from '../components/TitleBar/TitleBar';
import { IconButton } from '../components/ui/Button';
import { BuildMenu } from '../export/BuildMenu';
import { BuildSettingsDialog } from '../export/BuildSettingsDialog';
import { ExportDialog } from '../export/ExportDialog';
import { ImportDialog } from '../import/ImportDialog';
import { useAppStore } from '../state/app-store';
import { listenForExports, useExportStore } from '../state/export-store';
import { usePreviewStore } from '../state/preview-store';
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
  const status = usePreviewStore((s) => s.status);
  const play = usePreviewStore((s) => s.play);
  const stop = usePreviewStore((s) => s.stop);
  const buildSettingsOpen = useExportStore((s) => s.settingsOpen);

  useEffect(listenForExports, []);

  useEffect(
    () => window.pyrite.on('project:externalChange', (paths) => void useProjectStore.getState().externalChange(paths)),
    [],
  );

  // Capture phase, so F5 works while the code editor has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F5' || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      const preview = usePreviewStore.getState();
      if (e.shiftKey) preview.stop();
      else void preview.play();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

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
            <IconButton
              label={status === 'running' ? 'Restart (F5)' : 'Play (F5)'}
              icon={status === 'running' ? <RotateCcw size={15} /> : <Play size={16} />}
              className={styles['play']}
              disabled={status === 'building'}
              onClick={() => void play()}
            />
            <IconButton
              label="Stop (Shift+F5)"
              icon={<Square size={14} />}
              disabled={status !== 'running'}
              onClick={stop}
            />
            <BuildMenu />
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
      {buildSettingsOpen && <BuildSettingsDialog />}
      <ExportDialog />
      <ImportDialog />
    </div>
  );
}
