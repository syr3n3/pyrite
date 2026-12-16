import { useEffect } from 'react';
import { Editor } from './editor/Editor';
import { Hub } from './hub/Hub';
import { SettingsDialog } from './settings/SettingsDialog';
import { useAppStore } from './state/app-store';
import { useApplyTheme } from './theme/use-theme';

export function App() {
  const view = useAppStore((s) => s.view);
  const settings = useAppStore((s) => s.settings);
  const settingsOpen = useAppStore((s) => s.settingsOpen);
  const load = useAppStore((s) => s.load);
  const theme = useApplyTheme(settings?.theme ?? 'system');

  useEffect(() => {
    void load();
  }, [load]);

  if (!settings) return null;

  return (
    <>
      {view.kind === 'hub' ? <Hub /> : <Editor projectName={view.projectPath} theme={theme} />}
      {settingsOpen && <SettingsDialog />}
    </>
  );
}
