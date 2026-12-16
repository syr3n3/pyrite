import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '../components/ui/Button';
import { useAppStore } from '../state/app-store';
import { HelpView } from './HelpView';
import styles from './HelpView.module.css';

// The guides on top of whatever is open.
export function HelpDialog({ page }: { page: string }) {
  const setHelp = useAppStore((s) => s.setHelp);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Help"
      className={styles['dialog']}
      onCancel={(e) => {
        e.preventDefault();
        setHelp(null);
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setHelp(null);
      }}
    >
      <div className={styles['frame']}>
        <header className={styles['header']}>
          <h2>Help</h2>
          <IconButton label="Close" icon={<X size={16} />} onClick={() => setHelp(null)} />
        </header>
        <HelpView page={page} onPage={setHelp} />
      </div>
    </dialog>
  );
}
