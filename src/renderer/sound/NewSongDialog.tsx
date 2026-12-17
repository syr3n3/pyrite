import { useState } from 'react';
import { LOOP_LIBRARY } from '@shared/audio/loops';
import { newSong } from '@shared/audio/song';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { errorText } from '../state/errors';
import { newSongFile } from './sound-files';
import styles from './SoundMaker.module.css';

// Asks for a new song's name and what it starts from: nothing, or one of the library's loops.
export function NewSongDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('theme');
  const [start, setStart] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const problem = name.trim() ? null : 'The song needs a name.';

  const submit = async () => {
    if (problem || busy) return;
    setBusy(true);
    const loop = LOOP_LIBRARY.find((l) => l.name === start);
    try {
      await newSongFile(name, loop ? loop.song : newSong());
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="New music"
      onClose={onClose}
      testId="new-song-dialog"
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
        <Field
          label="Name"
          error={error ?? problem}
          hint="Saved as music/name.pysong, and as a sound file each time you save."
        >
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
        <Field label="Start from">
          {(id) => (
            <Select id={id} value={start} onChange={(e) => setStart(e.target.value)}>
              <option value="">An empty song</option>
              {LOOP_LIBRARY.map((l) => (
                <option key={l.name} value={l.name}>
                  The {l.name} loop
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Dialog>
  );
}
