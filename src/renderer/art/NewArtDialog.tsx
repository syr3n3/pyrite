import { useState } from 'react';
import { MAX_ART_SIZE } from '@shared/art/document';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import { Segmented } from '../components/ui/Segmented';
import { errorText } from '../state/errors';
import { useProjectStore } from '../state/project-store';
import { newArtFile } from './art-files';
import styles from './NewArtDialog.module.css';

const SIZES = ['16', '24', '32', '48', '64', 'other'] as const;

// Asks for a new pixel art file's name, size and sprite.
export function NewArtDialog({ sprite, onClose }: { sprite?: string; onClose: () => void }) {
  const list = useProjectStore((s) => s.snapshot?.sprites);
  const sprites = list?.map((sp) => sp.name) ?? [];
  const [name, setName] = useState(sprite ? sprite.toLowerCase() : 'drawing');
  const [size, setSize] = useState<(typeof SIZES)[number]>('32');
  const [width, setWidth] = useState(32);
  const [height, setHeight] = useState(32);
  const [owner, setOwner] = useState(sprite ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problem = name.trim() ? null : 'The drawing needs a name.';

  const submit = async () => {
    if (problem || busy) return;
    setBusy(true);
    const [w, h] = size === 'other' ? [width, height] : [Number(size), Number(size)];
    try {
      await newArtFile(name, w, h, owner || undefined);
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="New pixel art"
      onClose={onClose}
      testId="new-art-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!!problem || busy} onClick={() => void submit()}>
            Create
          </Button>
        </>
      }
    >
      <form
        className={styles['form']}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Name" error={error ?? problem} hint="Saved as art/name.pyart.">
          {(id, describedBy) => (
            <TextInput
              id={id}
              autoFocus
              value={name}
              aria-describedby={describedBy}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          )}
        </Field>
        <div className={styles['row']}>
          <span className={styles['label']}>Size</span>
          <Segmented
            label="Size"
            value={size}
            options={SIZES.map((s) => ({ value: s, label: s === 'other' ? 'Other' : s }))}
            onChange={setSize}
          />
        </div>
        {size === 'other' && (
          <div className={styles['pair']}>
            <Field label="Width">
              {(id) => (
                <NumberInput
                  id={id}
                  min={1}
                  max={MAX_ART_SIZE}
                  value={width}
                  onChange={(v) => setWidth(Math.round(v))}
                />
              )}
            </Field>
            <Field label="Height">
              {(id) => (
                <NumberInput
                  id={id}
                  min={1}
                  max={MAX_ART_SIZE}
                  value={height}
                  onChange={(v) => setHeight(Math.round(v))}
                />
              )}
            </Field>
          </div>
        )}
        <Field label="Costumes for" hint="Saving the drawing makes costumes of this sprite.">
          {(id, describedBy) => (
            <Select id={id} value={owner} aria-describedby={describedBy} onChange={(e) => setOwner(e.target.value)}>
              <option value="">No sprite, just pictures</option>
              {sprites.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Dialog>
  );
}
