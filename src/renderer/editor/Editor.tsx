import { Play, Square, Hammer, Moon, Sun, Command, ChevronDown } from 'lucide-react';
import { APP_NAME } from '@shared/app';
import { TitleBar } from '../components/TitleBar/TitleBar';
import { Button, IconButton } from '../components/ui/Button';
import { useAppStore } from '../state/app-store';
import { Workbench } from './Workbench';
import styles from './Editor.module.css';

interface EditorProps {
  projectName: string;
  theme: 'dark' | 'light';
}

export function Editor({ projectName, theme }: EditorProps) {
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <div className={styles['editor']}>
      <TitleBar
        title={APP_NAME}
        subtitle={projectName}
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
              label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              icon={theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              onClick={() => void updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
            />
            <IconButton label="Command palette (Ctrl+Shift+P)" icon={<Command size={15} />} />
          </>
        }
      />
      <Workbench />
    </div>
  );
}
