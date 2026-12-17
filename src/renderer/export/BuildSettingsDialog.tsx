import { turboWarpOnly, type BuildSettings, type ProjectSettings } from '@shared/project';
import { PIXEL_SCALES } from '@shared/art/costumes';
import { exportAllArt } from '../art/art-files';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { useAppStore } from '../state/app-store';
import { errorText } from '../state/errors';
import { generatorsOf, useExportStore } from '../state/export-store';
import { useProjectStore } from '../state/project-store';
import styles from './BuildSettingsDialog.module.css';

interface CheckProps {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}

function Check({ label, hint, checked, disabled, onChange }: CheckProps) {
  return (
    <label className={styles['check']}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className={styles['hint']}>{hint}</span>}
      </span>
    </label>
  );
}

export function BuildSettingsDialog() {
  const snapshot = useProjectStore((s) => s.snapshot);
  const updateManifest = useProjectStore((s) => s.updateManifest);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const close = () => useExportStore.getState().setSettingsOpen(false);
  if (!snapshot || !settings) return null;

  const { manifest, manifestPath, files } = snapshot;
  const { build, stage } = manifest;
  const setBuild = (patch: Partial<BuildSettings>) => updateManifest({ build: { ...build, ...patch } });
  const setGame = (patch: Partial<ProjectSettings>) => updateManifest({ settings: { ...manifest.settings, ...patch } });
  const images = files.filter((f) => f.kind === 'image').map((f) => f.path);
  const generators = generatorsOf(files.map((f) => f.path));
  const reasons = turboWarpOnly(manifest);
  const projects = settings.generatorProjects;

  return (
    <Dialog title="Build settings" onClose={close} testId="build-settings">
      <div className={styles['sections']}>
        <section className={styles['section']}>
          <h3 className={styles['heading']}>Game</h3>
          <Field label="Title">
            {(id) => (
              <TextInput id={id} value={manifest.title} onChange={(e) => updateManifest({ title: e.target.value })} />
            )}
          </Field>
          <div className={styles['row']}>
            <Field label="Stage width">
              {(id) => (
                <NumberInput
                  id={id}
                  value={stage.width}
                  min={160}
                  max={1920}
                  onChange={(width) => updateManifest({ stage: { ...stage, width } })}
                />
              )}
            </Field>
            <Field label="Stage height">
              {(id) => (
                <NumberInput
                  id={id}
                  value={stage.height}
                  min={120}
                  max={1080}
                  onChange={(height) => updateManifest({ stage: { ...stage, height } })}
                />
              )}
            </Field>
          </div>
          <Check
            label="60 frames per second"
            checked={manifest.settings.fps === 60}
            onChange={(on) => setGame({ fps: on ? 60 : 30 })}
          />
          <Check
            label="High quality pen"
            checked={manifest.settings.highQualityPen}
            onChange={(highQualityPen) => setGame({ highQualityPen })}
          />
          <Check
            label="Remove Scratch's limits"
            hint="More than 300 clones, lists of any length, and sprites that can leave the stage."
            checked={manifest.settings.removeLimits}
            onChange={(removeLimits) => setGame({ removeLimits })}
          />
          <p className={styles['note']} data-testid="compatibility">
            {reasons.length
              ? `On scratch.mit.edu this game will ignore: ${reasons.join(', ')}. TurboWarp and exported games use them.`
              : 'These settings work the same on scratch.mit.edu.'}
          </p>
          <Field label="print() in exported games">
            {(id) => (
              <Select
                id={id}
                value={build.print}
                onChange={(e) => setBuild({ print: e.target.value as BuildSettings['print'] })}
              >
                <option value="none">Does nothing</option>
                <option value="say">Shows a speech bubble</option>
              </Select>
            )}
          </Field>
          <Field
            label="Pixel art size"
            hint="How many pixels on the stage each pixel of a drawing from the art editor covers. Changing it draws every costume made from pixel art again."
          >
            {(id, describedBy) => (
              <Select
                id={id}
                aria-describedby={describedBy}
                value={manifest.settings.pixelScale}
                onChange={(e) => {
                  setGame({ pixelScale: Number(e.target.value) });
                  exportAllArt().catch((err: unknown) =>
                    useProjectStore.setState({ lastError: `Couldn't redraw the pixel art: ${errorText(err)}` }),
                  );
                }}
              >
                {PIXEL_SCALES.map((s) => (
                  <option key={s} value={s}>
                    {s} × {s}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </section>

        <section className={styles['section']}>
          <h3 className={styles['heading']}>Web page and Windows game</h3>
          <Field label="Icon">
            {(id) => (
              <Select id={id} value={build.icon} onChange={(e) => setBuild({ icon: e.target.value })}>
                <option value="">Automatic</option>
                {images.map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className={styles['row']}>
            <Field label="Background">
              {(id) => (
                <input
                  id={id}
                  type="color"
                  className={styles['colour']}
                  value={build.background}
                  onChange={(e) => setBuild({ background: e.target.value })}
                />
              )}
            </Field>
            <Field label="Text">
              {(id) => (
                <input
                  id={id}
                  type="color"
                  className={styles['colour']}
                  value={build.foreground}
                  onChange={(e) => setBuild({ foreground: e.target.value })}
                />
              )}
            </Field>
            <Field label="Progress bar">
              {(id) => (
                <input
                  id={id}
                  type="color"
                  className={styles['colour']}
                  value={build.accent}
                  onChange={(e) => setBuild({ accent: e.target.value })}
                />
              )}
            </Field>
          </div>
          <Check label="Turbo mode" checked={build.turbo} onChange={(turbo) => setBuild({ turbo })} />
          <Check
            label="Smooth movement between frames"
            checked={build.interpolation}
            onChange={(interpolation) => setBuild({ interpolation })}
          />
          <Check
            label="Share cloud variables between players"
            hint="Sends them to TurboWarp's public server, where anyone can change them. Otherwise they stay on each player's computer."
            checked={!!build.cloudId}
            onChange={(on) => setBuild({ cloudId: on ? `pyrite-${crypto.randomUUID()}` : '' })}
          />
        </section>

        <section className={styles['section']}>
          <h3 className={styles['heading']}>Windows game</h3>
          <div className={styles['row']}>
            <Field label="Opens as">
              {(id) => (
                <Select
                  id={id}
                  value={build.windowMode}
                  onChange={(e) => setBuild({ windowMode: e.target.value as BuildSettings['windowMode'] })}
                >
                  <option value="window">Window</option>
                  <option value="maximize">Maximised window</option>
                  <option value="fullscreen">Full screen</option>
                </Select>
              )}
            </Field>
            <Field label="Window width">
              {(id) => (
                <NumberInput
                  id={id}
                  value={build.width}
                  min={160}
                  max={3840}
                  onChange={(width) => setBuild({ width })}
                />
              )}
            </Field>
            <Field label="Window height">
              {(id) => (
                <NumberInput
                  id={id}
                  value={build.height}
                  min={120}
                  max={2160}
                  onChange={(height) => setBuild({ height })}
                />
              )}
            </Field>
          </div>
          <Field
            label="Save as"
            hint="The first .exe export downloads the 92 MB Windows player from turbowarp.org. It's kept for next time."
          >
            {(id) => (
              <Select
                id={id}
                value={build.exeOutput}
                onChange={(e) => setBuild({ exeOutput: e.target.value as BuildSettings['exeOutput'] })}
              >
                <option value="zip">One .zip file, for sharing</option>
                <option value="folder">A folder, ready to run</option>
              </Select>
            )}
          </Field>
        </section>

        {generators.length > 0 && (
          <section className={styles['section']}>
            <h3 className={styles['heading']}>Generator scripts</h3>
            <Check
              label={`Run ${generators.length === 1 ? generators[0] : `${generators.length} generator scripts`} before every export`}
              hint={
                settings.pythonPath
                  ? 'These are ordinary Python programs with full access to this computer. Only allow them in projects you trust.'
                  : 'Set the Python interpreter in Settings first. Until then, exports use the files already in the project.'
              }
              disabled={!settings.pythonPath}
              checked={projects.includes(manifestPath)}
              onChange={(on) =>
                void updateSettings({
                  generatorProjects: on ? [...projects, manifestPath] : projects.filter((p) => p !== manifestPath),
                })
              }
            />
          </section>
        )}
      </div>
    </Dialog>
  );
}
