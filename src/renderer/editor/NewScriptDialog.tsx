import { useState } from 'react';
import { ownerHeader, type Owner } from '@pyrite/compiler';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Field, Select, TextInput } from '../components/ui/Field';
import { errorText } from '../state/errors';
import { useProjectStore } from '../state/project-store';
import styles from './NewScriptDialog.module.css';

interface NewScriptDialogProps {
  onClose: () => void;
}

const FILE_NAME = /^[a-z_][a-z0-9_]*$/;

// Script files are also importable module names, so they follow Python's rules.
function checkFileName(name: string, existing: Set<string>): string | null {
  if (!name) return 'The script needs a name.';
  if (!FILE_NAME.test(name)) return 'Use lowercase letters, digits and _, starting with a letter, like enemy_ai.';
  if (existing.has(`scripts/${name}.py`)) return `scripts/${name}.py already exists.`;
  return null;
}

export function NewScriptDialog({ onClose }: NewScriptDialogProps) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const openFile = useProjectStore((s) => s.openFile);
  const refresh = useProjectStore((s) => s.refresh);
  const firstSprite = snapshot?.sprites[snapshot.sprites.length - 1]?.name;
  const [owner, setOwner] = useState(firstSprite ? `sprite:${firstSprite}` : 'stage');
  const [name, setName] = useState(firstSprite ? firstSprite.toLowerCase() : 'stage');
  const [error, setError] = useState<string | null>(null);
  if (!snapshot) return null;

  const existing = new Set(snapshot.files.map((f) => f.path));
  const problem = checkFileName(name, existing);

  const create = async () => {
    const parsed: Owner =
      owner === 'stage'
        ? { kind: 'stage' }
        : owner === 'module'
          ? { kind: 'module' }
          : { kind: 'sprite', name: owner.slice('sprite:'.length) };
    const body = parsed.kind === 'module' ? '' : '\n\n@when_flag_clicked\ndef start():\n    pass\n';
    const path = `scripts/${name}.py`;
    try {
      await window.pyrite.invoke('project:writeText', path, `${ownerHeader(parsed)}\n${body}`);
      await refresh();
      await openFile(path);
      onClose();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Dialog
      title="New script"
      onClose={onClose}
      testId="new-script-dialog"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!!problem} onClick={() => void create()}>
            Create
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!problem) void create();
        }}
        className={styles['form']}
      >
        <Field label="File name" error={error ?? (name ? problem : null)} hint={`Saved as scripts/${name || '...'}.py`}>
          {(id, describedBy) => (
            <TextInput
              id={id}
              data-autofocus
              value={name}
              aria-invalid={!!problem && !!name}
              aria-describedby={describedBy}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field label="Belongs to" hint="A script runs as part of its owner. Modules hold shared code to import.">
          {(id, describedBy) => (
            <Select id={id} value={owner} aria-describedby={describedBy} onChange={(e) => setOwner(e.target.value)}>
              {[...snapshot.sprites].reverse().map((s) => (
                <option key={s.name} value={`sprite:${s.name}`}>
                  {s.name}
                </option>
              ))}
              <option value="stage">Stage</option>
              <option value="module">Shared module (import it)</option>
            </Select>
          )}
        </Field>
      </form>
    </Dialog>
  );
}
