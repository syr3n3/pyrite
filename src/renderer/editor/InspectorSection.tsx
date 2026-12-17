import type { ReactNode } from 'react';
import styles from './Inspector.module.css';

interface SectionProps {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}

// One titled part of the Inspector, with buttons for it on the right of the title.
export function Section({ title, actions, children }: SectionProps) {
  return (
    <section className={styles['section']} aria-label={title}>
      <header className={styles['heading']}>
        <h3>{title}</h3>
        {actions}
      </header>
      {children}
    </section>
  );
}
