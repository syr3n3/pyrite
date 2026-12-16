import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field, TextInput } from '../components/ui/Field';
import { errorText } from '../state/errors';
import styles from './NewScriptDialog.module.css';

interface NameDialogProps {
  title: string;
  action: string;
  initial: string;
  hint?: string;
  // Returns what's wrong with a name, or null.
  check: (name: string) => string | null;
  onSubmit: (name: string) => Promise<void> | void;
  onClose: () => void;
}

// Asks for one name: a new sprite's, or a new name for something.
export function NameDialog({ title, action, initial, hint, check, onSubmit, onClose }: NameDialogProps) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const trimmed = name.trim();
  const problem = check(trimmed);

  const submit = async () => {
    if (problem || busy) return;
    setBusy(true);
    try {
      await onSubmit(trimmed);
      onClose();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={title}
      onClose={onClose}
      testId="name-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!!problem || busy} onClick={() => void submit()}>
            {action}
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
        <Field label="Name" error={error ?? (trimmed ? problem : null)} hint={hint}>
          {(id, describedBy) => (
            <TextInput
              id={id}
              data-autofocus
              value={name}
              aria-describedby={describedBy}
              aria-invalid={!!trimmed && !!problem}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
