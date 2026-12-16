import { app, BrowserWindow } from 'electron';
import { APP_NAME } from '@shared/app';
import { handle } from './ipc';
import { registerProjectIpc } from './project/ipc';
import { SettingsStore } from './settings-store';
import { createMainWindow, TITLE_BAR_HEIGHT } from './window';

app.setName(APP_NAME);
app.setAppUserModelId(`com.slendercraft.${APP_NAME.toLowerCase()}`);

// Tests point userData at a throwaway folder so they never touch real preferences.
const userDataOverride = process.env['PYRITE_USER_DATA'];
if (userDataOverride) app.setPath('userData', userDataOverride);

function windowOf(event: Electron.IpcMainInvokeEvent): BrowserWindow {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) throw new Error('IPC call from a webContents with no window');
  return win;
}

function registerIpc(settings: SettingsStore): void {
  handle('app:info', () => ({ name: APP_NAME, version: app.getVersion(), platform: process.platform }));
  handle('window:minimize', (e) => windowOf(e).minimize());
  handle('window:toggleMaximize', (e) => {
    const win = windowOf(e);
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  handle('window:close', (e) => windowOf(e).close());
  handle('window:isMaximized', (e) => windowOf(e).isMaximized());
  handle('window:setTitleBarColors', (e, colors) => {
    windowOf(e).setTitleBarOverlay({ ...colors, height: TITLE_BAR_HEIGHT });
  });
  handle('settings:get', () => settings.get());
  handle('settings:update', (_e, patch) => settings.update(patch));
}

void app.whenReady().then(() => {
  const settings = new SettingsStore();
  registerIpc(settings);
  registerProjectIpc(settings);
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
