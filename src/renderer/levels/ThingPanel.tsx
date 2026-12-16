import { useId } from 'react';
import { Trash2 } from 'lucide-react';
import { patchThing, removeThing } from '@shared/levels/edit';
import { PLAYER, type Level, type Thing } from '@shared/levels/format';
import { IconButton } from '../components/ui/Button';
import { Field, TextInput } from '../components/ui/Field';
import { NumberInput } from '../components/ui/NumberInput';
import styles from './MapEditor.module.css';

interface ThingPanelProps {
  level: Level;
  kinds: string[];
  kind: string;
  onKind: (kind: string) => void;
  selected: number | null;
  onSelect: (index: number | null) => void;
  onChange: (level: Level, key?: string) => void;
}

// Kinds are written as one word in the map file.
const oneWord = (text: string) => text.trimStart().replace(/\s+/g, '-');

export function ThingPanel({ level, kinds, kind, onKind, selected, onSelect, onChange }: ThingPanelProps) {
  const listId = useId();
  const thing = selected === null ? undefined : level.things[selected];
  const set = (patch: Partial<Thing>) => {
    if (selected !== null)
      onChange(patchThing(level, selected, patch), `thing-${selected}-${Object.keys(patch).join()}`);
  };
  return (
    <>
      <header className={styles['heading']}>
        <h3>Things</h3>
      </header>
      <div className={styles['fields']}>
        <Field
          label="Place"
          hint="Click the map to place one. A sprite's costume with the same name is how it looks in the game."
        >
          {(id, describedBy) => (
            <TextInput
              id={id}
              list={listId}
              value={kind}
              aria-describedby={describedBy}
              onChange={(e) => onKind(oneWord(e.target.value))}
            />
          )}
        </Field>
        <datalist id={listId}>
          {kinds.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        <div className={styles['chips']}>
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              className={`${styles['chip']} ${k === kind ? styles['chosen'] : ''}`}
              onClick={() => onKind(k)}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      {thing && selected !== null && (
        <>
          <header className={styles['heading']}>
            <h3>Selected: {thing.kind}</h3>
            <IconButton
              label="Delete this thing"
              icon={<Trash2 size={14} />}
              onClick={() => {
                onChange(removeThing(level, selected));
                onSelect(null);
              }}
            />
          </header>
          <div className={styles['fields']}>
            <Field label="Kind">
              {(id) => (
                <TextInput
                  id={id}
                  list={listId}
                  value={thing.kind}
                  onChange={(e) => {
                    // A thing with no name couldn't be read back from the file.
                    const next = oneWord(e.target.value);
                    if (next) set({ kind: next });
                  }}
                />
              )}
            </Field>
            <div className={styles['pair']}>
              <Field label="Offset X">
                {(id) => (
                  <NumberInput id={id} min={-31} max={31} value={thing.offsetX} onChange={(v) => set({ offsetX: v })} />
                )}
              </Field>
              <Field label="Offset Y">
                {(id) => (
                  <NumberInput id={id} min={-31} max={31} value={thing.offsetY} onChange={(v) => set({ offsetY: v })} />
                )}
              </Field>
            </div>
            <Field
              label="Angle"
              hint={
                thing.kind === PLAYER
                  ? '0 is right on the map, and 90 is up.'
                  : 'Your scripts decide what to do with it.'
              }
            >
              {(id, describedBy) => (
                <NumberInput
                  id={id}
                  aria-describedby={describedBy}
                  value={thing.angle}
                  onChange={(v) => set({ angle: ((v % 360) + 360) % 360 })}
                />
              )}
            </Field>
          </div>
        </>
      )}
    </>
  );
}
