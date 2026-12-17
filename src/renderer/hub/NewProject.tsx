import { useState } from 'react';
import { Box, Footprints, Map as MapIcon, Puzzle, Square } from 'lucide-react';
import { templateId as extensionTemplateId } from '@shared/extensions';
import { checkName, type FrameRate } from '@shared/project';
import { TEMPLATES, resolveChoices, type OptionValue, type TemplateInfo } from '@shared/templates';
import { Button } from '../components/ui/Button';
import { Field, Select, TextInput } from '../components/ui/Field';
import { useExtensions } from '../extensions/extensions-store';
import { useAppStore } from '../state/app-store';
import { createProject } from '../state/open-project';
import styles from './NewProject.module.css';
import { TemplateOptions } from './TemplateOptions';

const TEMPLATE_ICONS: Record<string, typeof Square> = {
  'blank-2d': Square,
  '2d-top-down': MapIcon,
  '2d-platformer': Footprints,
  '3d-sector': Box,
};

const STAGE_SIZES = [
  { value: '480x360', label: '480 × 360 (Scratch)' },
  { value: '640x480', label: '640 × 480 (TurboWarp only)' },
  { value: '960x540', label: '960 × 540 (TurboWarp only)' },
];

// "MyGame" and "my_game" read better to players as "My Game" and "my game".
const titleFrom = (name: string): string => name.replace(/_/g, ' ').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');

export function NewProject() {
  const settings = useAppStore((s) => s.settings);
  const extensions = useExtensions((s) => s.list);
  // Templates from extensions that are on come after Pyrite's own.
  const templates: TemplateInfo[] = [
    ...TEMPLATES,
    ...extensions
      .filter((e) => e.enabled)
      .flatMap((e) =>
        e.manifest.templates.map((t) => ({
          id: extensionTemplateId(e.manifest.id, t.id),
          name: t.name,
          description: t.description || `From ${e.manifest.name}.`,
          kind: t.kind,
        })),
      ),
  ];
  const [templateId, setTemplateId] = useState('blank-2d');
  const [name, setName] = useState('MyGame');
  // Follows the project name until it's edited.
  const [ownTitle, setTitle] = useState<string | null>(null);
  const title = ownTitle ?? titleFrom(name);
  const [location, setLocation] = useState(settings?.defaultProjectFolder ?? '');
  const [stageSize, setStageSize] = useState('480x360');
  const [fps, setFps] = useState<FrameRate>(30);
  const [busy, setBusy] = useState(false);
  // Templates with options get a second page to choose them on.
  const [onOptions, setOnOptions] = useState(false);
  const [given, setGiven] = useState<Record<string, OptionValue>>({});
  const [error, setError] = useState<string | null>(null);

  const template = templates.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const hasOptions = !!template?.options?.length;
  const choices = template ? resolveChoices(template, given) : {};
  // The other templates are whole games, laid out for Scratch's stage.
  const resizable = templateId === 'blank-2d';
  const nameError = checkName(name, 'project');
  const sep = location.includes('/') && !location.includes('\\') ? '/' : '\\';
  const target = location ? `${location.replace(/[\\/]+$/, '')}${sep}${name.trim()}` : '';

  const browse = async () => {
    const picked = await window.pyrite.invoke('dialog:pickFolder', location);
    if (picked) setLocation(picked);
  };

  const create = async () => {
    const [w, h] = (resizable ? stageSize : '480x360').split('x').map(Number) as [number, number];
    setBusy(true);
    setError(null);
    const problem = await createProject({
      templateId,
      name: name.trim(),
      title: title.trim(),
      location,
      stageWidth: w,
      stageHeight: h,
      fps,
      choices,
    });
    setBusy(false);
    setError(problem);
  };

  return (
    <form
      className={styles['form']}
      onSubmit={(e) => {
        e.preventDefault();
        if (nameError || !location || busy) return;
        if (hasOptions && !onOptions) setOnOptions(true);
        else void create();
      }}
    >
      {onOptions && template ? (
        <>
          <h2 className={styles['step']}>Set up {template.name}</h2>
          <TemplateOptions
            template={template}
            choices={choices}
            onChange={(id, value) => setGiven((g) => ({ ...g, [id]: value }))}
          />
        </>
      ) : (
        <>
          <div className={styles['templates']} role="radiogroup" aria-label="Template">
            {templates.map((t) => {
              const Icon = TEMPLATE_ICONS[t.id] ?? (t.id.startsWith('ext:') ? Puzzle : Square);
              const selected = t.id === templateId;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`${styles['card']} ${selected ? styles['selected'] : ''}`}
                  onClick={() => setTemplateId(t.id)}
                >
                  <Icon size={20} strokeWidth={1.75} className={styles['cardIcon']} />
                  <span className={styles['cardName']}>
                    {t.name}
                    <span className={styles['badge']}>{t.kind.toUpperCase()}</span>
                  </span>
                  <span className={styles['cardText']}>{t.description}</span>
                </button>
              );
            })}
          </div>

          <div className={styles['fields']}>
            <Field label="Project name" error={nameError} hint="Also the name of the project folder.">
              {(id, describedBy) => (
                <TextInput
                  id={id}
                  value={name}
                  aria-invalid={!!nameError}
                  aria-describedby={describedBy}
                  onChange={(e) => setName(e.target.value)}
                />
              )}
            </Field>
            <Field label="Game title" hint="Shown to players, for example in the exported page's title.">
              {(id, describedBy) => (
                <TextInput
                  id={id}
                  value={title}
                  aria-describedby={describedBy}
                  onChange={(e) => setTitle(e.target.value)}
                />
              )}
            </Field>
            <Field label="Location" hint={target ? `Creates ${target}` : 'Choose where the project folder goes.'}>
              {(id, describedBy) => (
                <div className={styles['pathRow']}>
                  <TextInput
                    id={id}
                    value={location}
                    aria-describedby={describedBy}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                  <Button onClick={() => void browse()}>Browse...</Button>
                </div>
              )}
            </Field>
            <div className={styles['row']}>
              <Field
                label="Stage size"
                hint={
                  !resizable ? (
                    'This template is made for 480 × 360.'
                  ) : stageSize === '480x360' ? (
                    '480 × 360 is the only size scratch.mit.edu supports.'
                  ) : (
                    <span className={styles['warn']}>Custom sizes only run on TurboWarp.</span>
                  )
                }
              >
                {(id, describedBy) => (
                  <Select
                    id={id}
                    value={resizable ? stageSize : '480x360'}
                    disabled={!resizable}
                    aria-describedby={describedBy}
                    onChange={(e) => setStageSize(e.target.value)}
                  >
                    {STAGE_SIZES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field
                label="Frame rate"
                hint={
                  fps === 60 ? (
                    <span className={styles['warn']}>60 fps runs on TurboWarp only.</span>
                  ) : (
                    'Scratch runs at 30 fps.'
                  )
                }
              >
                {(id, describedBy) => (
                  <Select
                    id={id}
                    value={fps}
                    aria-describedby={describedBy}
                    onChange={(e) => setFps(Number(e.target.value) as FrameRate)}
                  >
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps (TurboWarp only)</option>
                  </Select>
                )}
              </Field>
            </div>
          </div>
        </>
      )}

      {error && (
        <p className={styles['error']} role="alert">
          {error}
        </p>
      )}
      <div className={styles['actions']}>
        {onOptions && <Button onClick={() => setOnOptions(false)}>Back</Button>}
        <Button type="submit" variant="primary" disabled={!!nameError || !location || busy}>
          {busy ? 'Creating...' : hasOptions && !onOptions ? 'Next' : 'Create project'}
        </Button>
      </div>
    </form>
  );
}
