import { APP_NAME } from '@shared/app';
import { UI_SCALES, type Settings, type ThemePreference } from '@shared/settings';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { Segmented } from '../components/ui/Segmented';
import { useAppStore } from '../state/app-store';
import styles from './SettingsDialog.module.css';

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

export function SettingsDialog() {
  const settings = useAppStore((s) => s.settings);
  const info = useAppStore((s) => s.info);
  const update = useAppStore((s) => s.updateSettings);
  const close = () => useAppStore.getState().setSettingsOpen(false);
  if (!settings) return null;

  const set = (patch: Partial<Settings>) => void update(patch);

  return (
    <Dialog title="Settings" onClose={close} testId="settings-dialog">
      <div className={styles['grid']}>
        <Field label="Theme">
          {() => (
            <Segmented label="Theme" value={settings.theme} options={THEMES} onChange={(theme) => set({ theme })} />
          )}
        </Field>
        <div className={styles['row']}>
          <Field label="Editor font size">
            {(id) => (
              <NumberInput
                id={id}
                value={settings.editorFontSize}
                min={9}
                max={28}
                onCommit={(v) => set({ editorFontSize: v })}
              />
            )}
          </Field>
          <Field label="Tab size">
            {(id) => (
              <NumberInput id={id} value={settings.tabSize} min={2} max={8} onCommit={(v) => set({ tabSize: v })} />
            )}
          </Field>
          <Field label="Blocks zoom">
            {(id) => (
              <NumberInput
                id={id}
                value={settings.blocksZoom}
                min={0.3}
                max={2}
                onCommit={(v) => set({ blocksZoom: v })}
              />
            )}
          </Field>
          <Field label="Autosave, seconds">
            {(id) => (
              <NumberInput
                id={id}
                value={settings.autosaveSeconds}
                min={0}
                max={300}
                onCommit={(v) => set({ autosaveSeconds: v })}
              />
            )}
          </Field>
        </div>
        <Field label="Python interpreter" hint="Used only to run generator scripts. Leave empty to skip them.">
          {(id) => (
            <TextInput
              id={id}
              placeholder="python"
              value={settings.pythonPath}
              onChange={(e) => set({ pythonPath: e.target.value })}
            />
          )}
        </Field>
        <Field label="Default project folder">
          {(id) => (
            <TextInput
              id={id}
              value={settings.defaultProjectFolder}
              onChange={(e) => set({ defaultProjectFolder: e.target.value })}
            />
          )}
        </Field>
        <Field label="Size of everything">
          {(id) => (
            <Select id={id} value={settings.uiScale} onChange={(e) => set({ uiScale: Number(e.target.value) })}>
              {UI_SCALES.map((s) => (
                <option key={s} value={s}>
                  {Math.round(s * 100)}%
                </option>
              ))}
            </Select>
          )}
        </Field>
        <label className={styles['check']}>
          <input
            type="checkbox"
            checked={settings.autoUpdate}
            onChange={(e) => set({ autoUpdate: e.target.checked })}
          />
          Get new versions from GitHub automatically
        </label>
        <p className={styles['note']}>
          {APP_NAME} collects nothing about you or your projects. Checking for updates asks GitHub for the newest
          version and sends nothing else. Autosave 0 saves only when you press Ctrl+S or close the project.
        </p>
        <p className={styles['note']}>
          {APP_NAME} {info?.version}
        </p>
      </div>
    </Dialog>
  );
}
