import type { ReactNode } from 'react';
import logoUrl from '../../../../resources/icon.svg';
import styles from './TitleBar.module.css';

interface TitleBarProps {
  title: string;
  subtitle?: string;
  center?: ReactNode;
  actions?: ReactNode;
}

export function TitleBar({ title, subtitle, center, actions }: TitleBarProps) {
  return (
    <header className={styles['bar']}>
      <div className={styles['brand']}>
        <img src={logoUrl} alt="" className={styles['logo']} draggable={false} />
        <span className={styles['title']}>{title}</span>
        {subtitle && <span className={styles['subtitle']}>{subtitle}</span>}
      </div>
      <div className={styles['center']}>{center}</div>
      <div className={styles['actions']}>{actions}</div>
    </header>
  );
}
