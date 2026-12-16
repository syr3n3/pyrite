import type { Settings, ThemePreference } from '@shared/settings';
import { Dialog } from '../components/ui/Dialog';
import { Field, TextInput } from '../components/ui/Field';
import { Segmented } from '../components/ui/Segmented';
import { useAppStore } from '../state/app-store';
import styles from './SettingsDialog.module.css';

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

function NumberInput({
  id,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  id: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <TextInput
      id={id}
      type="number"
      className="tabular"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
      }}
    />
  );
}

export function SettingsDialog() {
  const settings = useAppStore((s) => s.settings);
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
                onChange={(v) => set({ editorFontSize: v })}
              />
            )}
          </Field>
          <Field label="Tab size">
            {(id) => (
              <NumberInput id={id} value={settings.tabSize} min={2} max={8} onChange={(v) => set({ tabSize: v })} />
            )}
          </Field>
          <Field label="Blocks zoom">
            {(id) => (
              <NumberInput
                id={id}
                value={settings.blocksZoom}
                min={0.3}
                max={2}
                step={0.1}
                onChange={(v) => set({ blocksZoom: v })}
              />
            )}
          </Field>
          <Field label="Autosave (seconds)">
            {(id) => (
              <NumberInput
                id={id}
                value={settings.autosaveSeconds}
                min={1}
                max={300}
                onChange={(v) => set({ autosaveSeconds: v })}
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
        <label className={styles['check']}>
          <input
            type="checkbox"
            checked={settings.checkForUpdates}
            onChange={(e) => set({ checkForUpdates: e.target.checked })}
          />
          Check GitHub for a new version once a day
        </label>
        <p className={styles['note']}>
          Pyrite collects no telemetry. Nothing about you or your projects leaves this computer.
        </p>
      </div>
    </Dialog>
  );
}
