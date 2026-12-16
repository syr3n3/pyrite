import { dialog, type BrowserWindow } from 'electron';
import { APP_NAME } from '@shared/app';
import { send } from './ipc';

// Closing waits for the page to save what is open. A page that doesn't answer can't keep the
// window open: its changes are in the recovery journal.
const ANSWER_WITHIN_MS = 8_000;

const closing = new WeakMap<BrowserWindow, NodeJS.Timeout>();

export function saveBeforeClosing(win: BrowserWindow, beforeClose: () => void): void {
  win.on('close', (e) => {
    beforeClose();
    if (win.webContents.isCrashed()) return;
    e.preventDefault();
    if (closing.has(win)) return;
    closing.set(
      win,
      setTimeout(() => win.destroy(), ANSWER_WITHIN_MS),
    );
    send(win, 'window:closing', null);
  });
}

// The page has saved what it could. `unsaved` lists the files it couldn't.
export async function finishClosing(win: BrowserWindow, unsaved: string[]): Promise<void> {
  clearTimeout(closing.get(win));
  if (unsaved.length) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: APP_NAME,
      message: "Some changes couldn't be saved.",
      detail: `${unsaved.join('\n')}\n\nIf you close now, they will be offered for recovery the next time you open the project.`,
      buttons: ['Keep open', 'Close anyway'],
      defaultId: 0,
      cancelId: 0,
    });
    if (response === 0) {
      closing.delete(win);
      return;
    }
  }
  win.destroy();
}
