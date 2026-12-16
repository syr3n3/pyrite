import { APP_NAME } from '@shared/app';
import { UI_SCALES } from '@shared/settings';
import { installUpdate } from '../state/updates';
import { useAppStore } from '../state/app-store';
import { generatorsOf, useExportStore } from '../state/export-store';
import { useLayoutStore } from '../state/layout-store';
import { openProject } from '../state/open-project';
import { usePanelStore } from '../state/panel-store';
import { usePreviewStore } from '../state/preview-store';
import { useProjectStore } from '../state/project-store';

// Everything the app can do, for the command palette and the keyboard.

export interface Command {
  title: string;
  keys?: string;
  // Commands without this work only while a project is open.
  anywhere?: boolean;
  // Left out of the palette while this is false.
  when?: () => boolean;
  run: () => unknown;
}

const app = () => useAppStore.getState();
const layout = () => useLayoutStore.getState();
const panels = () => usePanelStore.getState();
const preview = () => usePreviewStore.getState();
const project = () => useProjectStore.getState();

function zoom(step: 1 | -1): void {
  const now = app().settings?.uiScale ?? 1;
  const next = step > 0 ? UI_SCALES.find((s) => s > now) : UI_SCALES.findLast((s) => s < now);
  if (next) void app().updateSettings({ uiScale: next });
}

function moveTab(step: 1 | -1): void {
  const { tabs, activeTab, setActive } = project();
  const next = tabs[(tabs.indexOf(activeTab ?? '') + step + tabs.length) % tabs.length];
  if (next) setActive(next);
}

export async function browseForProject(): Promise<void> {
  const path = await window.pyrite.invoke('dialog:pickProject');
  if (path) useAppStore.setState({ openError: await openProject(path) });
}

const add = (what: 'sprite' | 'script' | 'level') => () => {
  layout().setClosed('left', false);
  panels().add(what);
};
const is3d = () => project().snapshot?.manifest.kind === '3d';
const inScript = () => !!project().activeTab?.endsWith('.py');

export const COMMANDS: readonly Command[] = [
  { title: 'Play or restart the game', keys: 'F5', run: () => preview().play() },
  { title: 'Stop the game', keys: 'Shift+F5', run: () => preview().stop() },
  {
    title: 'Save',
    keys: 'Ctrl+S',
    run: () => {
      const { activeTab, save } = project();
      if (activeTab) void save(activeTab);
    },
  },
  { title: 'Save everything', keys: 'Ctrl+Shift+S', run: () => project().saveAll() },
  { title: 'Go to file', keys: 'Ctrl+P', run: () => panels().setPalette('files') },
  { title: 'Show all commands', keys: 'Ctrl+Shift+P', run: () => panels().setPalette('commands') },
  { title: 'Add sprite', run: add('sprite') },
  { title: 'Add script', run: add('script') },
  { title: 'Add level', when: is3d, run: add('level') },
  { title: 'Export for Scratch (.sb3)', run: () => useExportStore.getState().start('sb3') },
  { title: 'Export web page (.html)', run: () => useExportStore.getState().start('html') },
  { title: 'Export Windows game (.exe)', run: () => useExportStore.getState().start('exe') },
  { title: 'Build settings', run: () => useExportStore.getState().setSettingsOpen(true) },
  {
    title: 'Run generator scripts',
    when: () =>
      !!app().settings?.pythonPath && generatorsOf(project().snapshot?.files.map((f) => f.path) ?? []).length > 0,
    run: () => useExportStore.getState().runGenerators(),
  },
  { title: 'Show or hide the project panel', keys: 'Ctrl+B', run: () => layout().toggle('left') },
  { title: 'Show or hide the bottom panel', keys: 'Ctrl+J', run: () => layout().toggle('bottom') },
  { title: 'Show or hide the preview and Inspector', keys: 'Ctrl+Alt+B', run: () => layout().toggle('right') },
  { title: 'Put all panels back to normal', run: () => layout().reset() },
  {
    title: 'Show problems',
    keys: 'Ctrl+Shift+M',
    run: () => {
      layout().setClosed('bottom', false);
      panels().show('problems');
    },
  },
  { title: 'View script as blocks', when: inScript, run: () => layout().setScriptView('blocks') },
  { title: 'View script as Python', when: inScript, run: () => layout().setScriptView('python') },
  { title: 'View script as blocks and Python', when: inScript, run: () => layout().setScriptView('split') },
  {
    title: 'Close tab',
    keys: 'Ctrl+W',
    run: () => {
      const { activeTab, closeTab } = project();
      if (activeTab) closeTab(activeTab);
    },
  },
  { title: 'Next tab', keys: 'Ctrl+Tab', run: () => moveTab(1) },
  { title: 'Previous tab', keys: 'Ctrl+Shift+Tab', run: () => moveTab(-1) },
  { title: 'Open another project', keys: 'Ctrl+O', anywhere: true, run: browseForProject },
  { title: 'Close the project and go to the main page', run: () => project().close() },
  { title: 'Help', keys: 'F1', anywhere: true, run: () => app().setHelp('tutorial') },
  { title: "What's new", anywhere: true, run: () => app().setHelp('whats-new') },
  { title: 'Settings', keys: 'Ctrl+,', anywhere: true, run: () => app().setSettingsOpen(true) },
  {
    title: 'Switch between dark and light',
    anywhere: true,
    run: () => app().updateSettings({ theme: document.documentElement.dataset['theme'] === 'dark' ? 'light' : 'dark' }),
  },
  { title: 'Make everything larger', keys: 'Ctrl+=', anywhere: true, run: () => zoom(1) },
  { title: 'Make everything smaller', keys: 'Ctrl+-', anywhere: true, run: () => zoom(-1) },
  {
    title: 'Back to the normal size',
    keys: 'Ctrl+0',
    anywhere: true,
    run: () => app().updateSettings({ uiScale: 1 }),
  },
  {
    title: 'Full screen',
    keys: 'F11',
    anywhere: true,
    run: () => window.pyrite.invoke('window:toggleFullScreen'),
  },
  {
    title: 'Check for updates',
    anywhere: true,
    when: () => !['unsupported', 'ready'].includes(app().updates.status),
    run: () => window.pyrite.invoke('updates:check'),
  },
  {
    title: `Restart to update ${APP_NAME}`,
    anywhere: true,
    when: () => app().updates.status === 'ready',
    run: installUpdate,
  },
];

export const isAvailable = (c: Command): boolean => (c.anywhere || !!project().snapshot) && (c.when?.() ?? true);
