import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { APP_NAME } from '@shared/app';
import type { UpdateState } from '@shared/ipc';

// Updates come from the project's GitHub Releases. electron-builder writes the address into the
// installed app from the "publish" setting in package.json.

const FIRST_CHECK_MS = 8_000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

// Only a copy put there by the installer can be replaced by it. The portable one is told that
// there is something newer and where to find it.
const isInstalled = () => existsSync(join(dirname(app.getPath('exe')), `Uninstall ${APP_NAME}.exe`));

export class Updates {
  private state: UpdateState = { status: app.isPackaged ? 'idle' : 'unsupported' };

  constructor(
    private readonly onChange: (state: UpdateState) => void,
    private readonly allowed: () => boolean,
  ) {
    if (!app.isPackaged) return;
    const installed = isInstalled();
    autoUpdater.autoDownload = installed;
    autoUpdater.autoInstallOnAppQuit = installed;
    autoUpdater.on('checking-for-update', () => this.set({ status: 'checking' }));
    autoUpdater.on('update-not-available', () => this.set({ status: 'current', checkedAt: Date.now() }));
    autoUpdater.on('update-available', ({ version }) =>
      this.set(installed ? { status: 'downloading', version, percent: 0 } : { status: 'available', version }),
    );
    autoUpdater.on('download-progress', ({ percent }) => {
      if (this.state.status === 'downloading') this.set({ ...this.state, percent: Math.round(percent) });
    });
    autoUpdater.on('update-downloaded', ({ version }) => this.set({ status: 'ready', version }));
    autoUpdater.on('error', (err) => this.set({ status: 'error', message: err.message }));
  }

  start(): void {
    if (!app.isPackaged) return;
    const check = () => {
      if (this.allowed()) void this.check();
    };
    setTimeout(check, FIRST_CHECK_MS);
    setInterval(check, CHECK_EVERY_MS);
  }

  current(): UpdateState {
    return this.state;
  }

  async check(): Promise<void> {
    if (['unsupported', 'checking', 'downloading', 'ready'].includes(this.state.status)) return;
    // A failure arrives as an 'error' event too, which is where it's shown.
    await autoUpdater.checkForUpdates().catch(() => undefined);
  }

  // The caller has saved everything and let the window close.
  install(): void {
    if (this.state.status === 'ready') autoUpdater.quitAndInstall(true, true);
  }

  private set(state: UpdateState): void {
    this.state = state;
    this.onChange(state);
  }
}
