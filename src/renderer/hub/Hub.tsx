import { useState } from 'react';
import { Gamepad2, GraduationCap, House, Puzzle, Settings as SettingsIcon, Sparkles } from 'lucide-react';
import { APP_NAME } from '@shared/app';
import { TitleBar } from '../components/TitleBar/TitleBar';
import { UpdateStatus } from '../components/UpdateStatus';
import { HelpView } from '../help/HelpView';
import { useExtensions } from '../extensions/extensions-store';
import { useAppStore } from '../state/app-store';
import { Examples } from './Examples';
import { HomePage } from './HomePage';
import { WhatsNew } from './WhatsNew';
import styles from './Hub.module.css';

type Page = 'home' | 'examples' | 'learn' | 'news';

const PAGES: { id: Page; label: string; icon: typeof House }[] = [
  { id: 'home', label: 'Projects', icon: House },
  { id: 'examples', label: 'Examples', icon: Gamepad2 },
  { id: 'learn', label: 'Learn', icon: GraduationCap },
  { id: 'news', label: "What's new", icon: Sparkles },
];

// The main page: projects, examples, guides and news about Pyrite itself.
export function Hub() {
  const info = useAppStore((s) => s.info);
  const updated = useAppStore((s) => s.updated);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const [page, setPage] = useState<Page>('home');
  const [guide, setGuide] = useState('tutorial');

  const open = (next: Page) => {
    setPage(next);
    if (next === 'news') useAppStore.setState({ updated: false });
  };

  return (
    <div className={styles['hub']}>
      <TitleBar title={APP_NAME} />
      <div className={styles['body']}>
        <nav className={styles['nav']} aria-label="Main page">
          {PAGES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? 'page' : undefined}
              className={`${styles['navItem']} ${page === id ? styles['chosen'] : ''}`}
              onClick={() => open(id)}
            >
              <Icon size={16} strokeWidth={1.75} />
              {label}
              {id === 'news' && updated && <span className={styles['dot']} role="img" aria-label="updated" />}
            </button>
          ))}
          <div className={styles['navEnd']}>
            <UpdateStatus />
            <button type="button" className={styles['navItem']} onClick={() => useExtensions.getState().setOpen(true)}>
              <Puzzle size={16} strokeWidth={1.75} />
              Extensions
            </button>
            <button type="button" className={styles['navItem']} onClick={() => setSettingsOpen(true)}>
              <SettingsIcon size={16} strokeWidth={1.75} />
              Settings
            </button>
            <span className={`${styles['version']} tabular`} data-testid="version">
              {APP_NAME} {info?.version}
            </span>
          </div>
        </nav>
        {page === 'home' && <HomePage onLearn={() => open('learn')} />}
        {page === 'examples' && <Examples />}
        {page === 'learn' && <HelpView page={guide} onPage={setGuide} />}
        {page === 'news' && <WhatsNew />}
      </div>
    </div>
  );
}
