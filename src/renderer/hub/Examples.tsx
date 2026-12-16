import { useState } from 'react';
import { EXAMPLES } from '@shared/templates';
import { Button } from '../components/ui/Button';
import { useAppStore } from '../state/app-store';
import { openExample } from '../state/open-project';
import styles from './Hub.module.css';

const PICTURES = import.meta.glob<string>('../../../examples/*/preview.png', {
  query: '?url',
  import: 'default',
  eager: true,
});

// Finished games to play and take apart. Each opens as a copy, so it can be changed freely.
export function Examples() {
  const folder = useAppStore((s) => s.settings?.defaultProjectFolder);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (id: string) => {
    setBusy(id);
    setError(await openExample(id));
    setBusy(null);
  };

  return (
    <main className={styles['examples']}>
      <h1 className={styles['title']}>Examples</h1>
      <p className={styles['intro']}>Opening one makes a copy in {folder}, so change whatever you like.</p>
      {error && (
        <p className={styles['error']} role="alert">
          {error}
        </p>
      )}
      <ul className={styles['cards']}>
        {EXAMPLES.map((e) => (
          <li key={e.id} className={styles['card']}>
            <img src={PICTURES[`../../../examples/${e.id}/preview.png`]} alt={`${e.name} being played`} />
            <h2>{e.name}</h2>
            <p>{e.description}</p>
            <Button disabled={!!busy} onClick={() => void open(e.id)} aria-label={`Open ${e.name}`}>
              {busy === e.id ? 'Opening...' : 'Open a copy'}
            </Button>
          </li>
        ))}
      </ul>
    </main>
  );
}
