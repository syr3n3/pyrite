import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ThemePreference } from '@shared/settings';

export type ResolvedTheme = 'dark' | 'light';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function useSystemTheme(): ResolvedTheme {
  const [theme, setTheme] = useState<ResolvedTheme>(darkQuery().matches ? 'dark' : 'light');
  useEffect(() => {
    const query = darkQuery();
    const onChange = () => setTheme(query.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return theme;
}

function watchTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

// The theme on the screen, for things that are drawn and have to be drawn again when it changes.
export const useShownTheme = (): string | undefined =>
  useSyncExternalStore(watchTheme, () => document.documentElement.dataset['theme']);

// Applies the theme to <html> and repaints the native caption buttons to match,
// since the overlay sits outside the page and cannot read CSS variables itself.
export function useApplyTheme(preference: ThemePreference): ResolvedTheme {
  const system = useSystemTheme();
  const resolved = preference === 'system' ? system : preference;

  useEffect(() => {
    document.documentElement.dataset['theme'] = resolved;
    const styles = getComputedStyle(document.documentElement);
    void window.pyrite.invoke('window:setTitleBarColors', {
      color: styles.getPropertyValue('--color-bg-panel').trim(),
      symbolColor: styles.getPropertyValue('--color-text').trim(),
    });
  }, [resolved]);

  return resolved;
}
