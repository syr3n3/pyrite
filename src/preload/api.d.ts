import type { PyriteBridge } from '@shared/ipc';

declare global {
  interface Window {
    pyrite: PyriteBridge;
  }
}

export {};
