import { useEffect } from 'react';
import { CommandPalette } from './commands/CommandPalette';
import { useShortcuts } from './commands/use-shortcuts';
import { Editor } from './editor/Editor';
import { HelpDialog } from './help/HelpDialog';
import { Hub } from './hub/Hub';
import { SettingsDialog } from './settings/SettingsDialog';
import { ExtensionsDialog } from './extensions/ExtensionsDialog';
import { useExtensions } from './extensions/extensions-store';
import { useAppStore } from './state/app-store';
import { openProject } from './state/open-project';
import { usePanelStore } from './state/panel-store';
import { useProjectStore } from './state/project-store';
import { useApplyTheme } from './theme/use-theme';

const openFromOutside = async (path: string) => useAppStore.setState({ openError: await openProject(path) });

async function start(): Promise<void> {
  await useAppStore.getState().load();
  const path = await window.pyrite.invoke('app:startupProject');
  if (path) await openFromOutside(path);
}

export function App() {
  const view = useAppStore((s) => s.view);
  const settings = useAppStore((s) => s.settings);
  const settingsOpen = useAppStore((s) => s.settingsOpen);
  const help = useAppStore((s) => s.help);
  const palette = usePanelStore((s) => s.palette);
  const extensionsOpen = useExtensions((s) => s.open);
  const projectRoot = useProjectStore((s) => s.snapshot?.root ?? null);
  const theme = useApplyTheme(settings?.theme ?? 'system');
  useShortcuts();

  useEffect(() => {
    void start();
    const offs = [
      window.pyrite.on('app:openProject', (path) => void openFromOutside(path)),
      window.pyrite.on('window:closing', () => {
        const { snapshot, saveAll } = useProjectStore.getState();
        void (snapshot ? saveAll() : Promise.resolve([])).then((unsaved) =>
          window.pyrite.invoke('window:finishClosing', unsaved),
        );
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // The extensions in use change with the project, which may keep its own.
  useEffect(() => {
    void useExtensions.getState().load();
  }, [projectRoot]);

  if (!settings) return null;

  return (
    <>
      {view.kind === 'hub' ? <Hub /> : <Editor theme={theme} />}
      {palette && <CommandPalette key={palette} mode={palette} />}
      {help && <HelpDialog page={help} />}
      {settingsOpen && <SettingsDialog />}
      {extensionsOpen && <ExtensionsDialog />}
    </>
  );
}
