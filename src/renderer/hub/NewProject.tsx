import { useState } from 'react';
import { Box, Gamepad2, Grid3x3, Square, FileInput } from 'lucide-react';
import { TEMPLATES } from '@shared/templates';
import { Button } from '../components/ui/Button';
import { Field, Select, TextInput } from '../components/ui/Field';
import { useAppStore } from '../state/app-store';
import styles from './NewProject.module.css';

const TEMPLATE_ICONS: Record<string, typeof Box> = {
  'blank-2d': Square,
  'topdown-2d': Grid3x3,
  'platformer-2d': Gamepad2,
  'sector-3d': Box,
};

export function NewProject() {
  const settings = useAppStore((s) => s.settings);
  const setView = useAppStore((s) => s.setView);
  const [templateId, setTemplateId] = useState('blank-2d');
  const [name, setName] = useState('MyGame');
  const [title, setTitle] = useState('My Game');
  const [fps, setFps] = useState('30');

  return (
    <div className={styles['form']}>
      <div className={styles['templates']} role="radiogroup" aria-label="Template">
        {TEMPLATES.map((t) => {
          const Icon = TEMPLATE_ICONS[t.id] ?? Square;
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
        <button type="button" className={styles['card']}>
          <FileInput size={20} strokeWidth={1.75} className={styles['cardIcon']} />
          <span className={styles['cardName']}>Import .sb3</span>
          <span className={styles['cardText']}>Turn a Scratch project into Python.</span>
        </button>
      </div>

      <div className={styles['fields']}>
        <Field label="Project name">
          {(id) => <TextInput id={id} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Game title">
          {(id) => <TextInput id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label="Location">
          {(id) => (
            <div className={styles['pathRow']}>
              <TextInput id={id} value={settings?.defaultProjectFolder ?? ''} readOnly />
              <Button>Browse...</Button>
            </div>
          )}
        </Field>
        <div className={styles['row']}>
          <Field label="Stage size" hint="480 × 360 is the only size scratch.mit.edu supports.">
            {(id) => (
              <Select id={id} defaultValue="480x360">
                <option value="480x360">480 × 360 (Scratch)</option>
                <option value="640x480">640 × 480 (TurboWarp only)</option>
                <option value="960x540">960 × 540 (TurboWarp only)</option>
              </Select>
            )}
          </Field>
          <Field
            label="Frame rate"
            hint={
              fps === '60' ? (
                <span className={styles['warn']}>60 fps runs on TurboWarp only.</span>
              ) : (
                'Scratch runs at 30 fps.'
              )
            }
          >
            {(id) => (
              <Select id={id} value={fps} onChange={(e) => setFps(e.target.value)}>
                <option value="30">30 fps</option>
                <option value="60">60 fps (TurboWarp only)</option>
              </Select>
            )}
          </Field>
        </div>
      </div>

      <div className={styles['actions']}>
        <Button variant="primary" onClick={() => setView({ kind: 'editor', projectPath: name })}>
          Create project
        </Button>
      </div>
    </div>
  );
}
