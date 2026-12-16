import { Fragment } from 'react';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { useProjectStore } from '../state/project-store';
import styles from './ImportDialog.module.css';

// What changed on the way from Scratch, shown once after an import that wasn't exact.
export function ImportDialog() {
  const notes = useProjectStore((s) => s.importNotes);
  const dismiss = useProjectStore((s) => s.dismissImport);
  if (!notes.length) return null;
  const places = [...new Set(notes.map((n) => n.where))];
  return (
    <Dialog
      title="Project imported"
      onClose={dismiss}
      testId="import-dialog"
      footer={
        <Button variant="primary" onClick={dismiss}>
          Done
        </Button>
      }
    >
      <p className={styles['intro']}>The project is ready. These things changed on the way:</p>
      <dl className={styles['groups']}>
        {places.map((where) => (
          <Fragment key={where}>
            <dt>{where}</dt>
            {notes
              .filter((n) => n.where === where)
              .map((n) => (
                <dd key={n.message}>{n.message}</dd>
              ))}
          </Fragment>
        ))}
      </dl>
    </Dialog>
  );
}
