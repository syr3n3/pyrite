import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { TextInput } from '../components/ui/Field';
import { HELP_PAGES, HELP_SECTIONS, htmlOf, searchHelp, slugOf } from './pages';
import styles from './HelpView.module.css';

interface HelpViewProps {
  page: string;
  onPage: (page: string) => void;
}

// The guides, with a list of pages and a search. Links between them stay in here.
export function HelpView({ page, onPage }: HelpViewProps) {
  const [query, setQuery] = useState('');
  const [anchor, setAnchor] = useState<string | null>(null);
  const article = useRef<HTMLElement>(null);
  const current = HELP_PAGES.find((p) => p.id === page) ?? HELP_PAGES[0];
  const html = useMemo(() => (current ? htmlOf(current.text) : ''), [current]);
  const matches = useMemo(() => searchHelp(query), [query]);

  useEffect(() => {
    const el = article.current;
    if (!el) return;
    const target = anchor && el.querySelector(`#${CSS.escape(anchor)}`);
    if (target) target.scrollIntoView();
    else el.scrollTop = 0;
  }, [html, anchor, query]);

  const go = (id: string, heading: string | null = null) => {
    setQuery('');
    setAnchor(heading);
    onPage(id);
  };

  const onClick = (e: MouseEvent) => {
    const href = (e.target as Element).closest('a')?.getAttribute('href');
    if (!href) return;
    e.preventDefault();
    const local = /^(?:([\w-]+)\.md)?(?:#(.+))?$/.exec(href);
    if (local) go(local[1] ?? current?.id ?? '', local[2] ?? null);
    else if (href.startsWith('https://')) window.open(href);
  };

  return (
    <div className={styles['help']} data-testid="help">
      <nav className={styles['pages']} aria-label="Help pages">
        <TextInput
          aria-label="Search the help"
          placeholder="Search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {[...HELP_SECTIONS.map((s) => s.name), ''].map((section) => (
          <div key={section} role="group" aria-label={section || 'More'}>
            {section && <h2 className={styles['section']}>{section}</h2>}
            <ul>
              {HELP_PAGES.filter((p) => p.section === section).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={p.id === current?.id ? 'page' : undefined}
                    className={p.id === current?.id && !query ? styles['chosen'] : ''}
                    onClick={() => go(p.id)}
                  >
                    {p.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {query.trim() ? (
        <section className={styles['article']} aria-label="Search results">
          {matches.length === 0 && <p>Nothing matches “{query}”.</p>}
          <ul className={styles['results']}>
            {matches.map((m, i) => (
              <li key={i}>
                <button type="button" onClick={() => go(m.page.id, slugOf(m.heading))}>
                  <b>
                    {m.page.title}
                    {m.heading && m.heading !== m.page.title && `: ${m.heading.replace(/`/g, '')}`}
                  </b>
                  <span>{m.line}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <article
          ref={article}
          tabIndex={0}
          aria-label={current?.title}
          className={styles['article']}
          onClick={onClick}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
    </div>
  );
}
