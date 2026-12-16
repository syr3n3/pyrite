import { CircleCheck, ShieldCheck, HardDrive } from 'lucide-react';
import styles from './StatusBar.module.css';

export function StatusBar() {
  return (
    <footer className={styles['bar']} data-testid="status-bar">
      <span className={styles['item']}>
        <CircleCheck size={13} className={styles['ok']} />
        No problems
      </span>
      <span className={styles['item']}>
        <ShieldCheck size={13} className={styles['ok']} />
        Scratch-compatible
      </span>
      <span className={`${styles['item']} ${styles['right']} tabular`}>
        <HardDrive size={13} />0 KB of 5 MB
      </span>
    </footer>
  );
}
