import { useEffect } from 'react';
import {
  CircleHelp,
  Command,
  House,
  Moon,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  RotateCcw,
  Puzzle,
  Settings as SettingsIcon,
  Square,
  Sun,
} from 'lucide-react';
import { APP_NAME } from '@shared/app';
import { TitleBar } from '../components/TitleBar/TitleBar';
import { IconButton } from '../components/ui/Button';
import { useExtensions } from '../extensions/extensions-store';
import { BuildMenu } from '../export/BuildMenu';
import { BuildSettingsDialog } from '../export/BuildSettingsDialog';
import { ExportDialog } from '../export/ExportDialog';
import { ImportDialog } from '../import/ImportDialog';
import { useAppStore } from '../state/app-store';
import { listenForExports, useExportStore } from '../state/export-store';
import { useLayoutStore } from '../state/layout-store';
import { usePanelStore } from '../state/panel-store';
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
  const closed = useLayoutStore((s) => s.closed);
  const toggle = useLayoutStore((s) => s.toggle);
  const buildSettingsOpen = useExportStore((s) => s.settingsOpen);

  useEffect(listenForExports, []);

  useEffect(
    () => window.pyrite.on('project:externalChange', (paths) => void useProjectStore.getState().externalChange(paths)),
    [],
  );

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
              label="Project panel (Ctrl+B)"
              icon={<PanelLeft size={15} />}
              active={!closed.left}
              onClick={() => toggle('left')}
            />
            <IconButton
              label="Bottom panel (Ctrl+J)"
              icon={<PanelBottom size={15} />}
              active={!closed.bottom}
              onClick={() => toggle('bottom')}
            />
            <IconButton
              label="Preview and Inspector (Ctrl+Alt+B)"
              icon={<PanelRight size={15} />}
              active={!closed.right}
              onClick={() => toggle('right')}
            />
            <span className={styles['gap']} />
            <IconButton
              label="Close the project and go to the main page"
              icon={<House size={15} />}
              onClick={() => void close()}
            />
            <IconButton
              label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              icon={theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              onClick={() => void updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
            />
            <IconButton
              label="Commands (Ctrl+Shift+P)"
              icon={<Command size={15} />}
              onClick={() => usePanelStore.getState().setPalette('commands')}
            />
            <IconButton
              label="Help (F1)"
              icon={<CircleHelp size={15} />}
              onClick={() => useAppStore.getState().setHelp('tutorial')}
            />
            <IconButton
              label="Extensions"
              icon={<Puzzle size={15} />}
              onClick={() => useExtensions.getState().setOpen(true)}
            />
            <IconButton
              label="Settings (Ctrl+,)"
              icon={<SettingsIcon size={15} />}
              onClick={() => useAppStore.getState().setSettingsOpen(true)}
            />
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
