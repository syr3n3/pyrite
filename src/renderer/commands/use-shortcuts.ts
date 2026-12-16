import { useEffect } from 'react';
import { COMMANDS, isAvailable } from './commands';
import { shortcutOf } from './shortcuts';

// Runs commands from the keyboard, everywhere in the app. It listens in the capture phase,
// because the code and block editors stop the keys they handle.
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const pressed = shortcutOf(e);
      const command = COMMANDS.find((c) => c.keys === pressed);
      if (!command || !isAvailable(command)) return;
      e.preventDefault();
      e.stopPropagation();
      // Behind an open dialog nothing should change.
      if (document.querySelector('dialog[open]') && !command.anywhere) return;
      if (!e.repeat) command.run();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
