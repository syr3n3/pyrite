import { Component, type ReactNode } from 'react';
import { APP_NAME } from '@shared/app';
import { Button } from './components/ui/Button';
import styles from './ErrorBoundary.module.css';

// What is left when part of the app fails to draw. Without it the window would go blank.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className={styles['page']} role="alert">
        <h1>{APP_NAME} ran into a problem</h1>
        <p>
          Your project is safe. Changes that were not saved yet will be offered for recovery when you open it again.
        </p>
        <pre>{error.stack ?? error.message}</pre>
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </main>
    );
  }
}
