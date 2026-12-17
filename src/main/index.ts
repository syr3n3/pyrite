import { app, BrowserWindow, Menu } from 'electron';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { APP_NAME, PROJECT_EXTENSION } from '@shared/app';
import { Backpack } from './backpack';
import { ExtensionStore } from './extensions';
import { handle, send } from './ipc';
import { registerProjectIpc } from './project/ipc';
import { SettingsStore } from './settings-store';
import { Updates } from './updates';
import { createMainWindow, setTitleBar, setUiScale } from './window';
import { finishClosing } from './window-close';

app.setName(APP_NAME);
app.setAppUserModelId(`com.syr3n3.${APP_NAME.toLowerCase()}`);

// Tests point userData at a throwaway folder so they never touch real preferences.
const userDataOverride = process.env['PYRITE_USER_DATA'];
if (userDataOverride) app.setPath('userData', userDataOverride);

function windowOf(event: Electron.IpcMainInvokeEvent): BrowserWindow {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) throw new Error('IPC call from a webContents with no window');
  return win;
}

// The project file Windows passes along when one is double-clicked.
function projectIn(args: string[], folder: string): string | null {
  const path = args.slice(1).find((a) => a.toLowerCase().endsWith(PROJECT_EXTENSION));
  const full = path && resolve(folder, path);
  return full && existsSync(full) ? full : null;
}

let startupProject = projectIn(process.argv, process.cwd());

function registerIpc(settings: SettingsStore, updates: Updates): void {
  handle('app:info', () => ({ name: APP_NAME, version: app.getVersion(), platform: process.platform }));
  handle('app:startupProject', () => {
    // Only the first load opens it. Reloading the page stays where it was.
    const path = startupProject;
    startupProject = null;
    return path;
  });
  handle('window:toggleFullScreen', (e) => {
    const win = windowOf(e);
    win.setFullScreen(!win.isFullScreen());
  });
  handle('window:finishClosing', (e, unsaved) => finishClosing(windowOf(e), unsaved));
  handle('window:setTitleBarColors', (e, colors) => setTitleBar(windowOf(e), colors));
  handle('settings:get', () => settings.get());
  handle('settings:update', (e, patch) => {
    const updated = settings.update(patch);
    if (patch.uiScale !== undefined) setUiScale(windowOf(e), updated.uiScale);
    return updated;
  });
  const backpack = new Backpack();
  handle('backpack:list', () => backpack.list());
  handle('backpack:add', (_e, item) => backpack.add(item));
  handle('backpack:files', (_e, id) => backpack.files(id));
  handle('backpack:rename', (_e, id, name) => backpack.rename(id, name));
  handle('backpack:remove', (_e, id) => backpack.remove(id));
  handle('updates:state', () => updates.current());
  handle('updates:check', () => updates.check());
  handle('updates:install', () => updates.install());
}

// A second copy would fight over the same settings and projects, so it hands its project to the
// first one and leaves.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, args, folder) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const path = projectIn(args, folder);
    if (path) send(win, 'app:openProject', path);
  });

  void app.whenReady().then(() => {
    // The default menu is out of sight but its shortcuts work: Ctrl+W would close the window and
    // Ctrl+R would reload the page under the project.
    if (app.isPackaged || process.env['NODE_ENV'] === 'production') Menu.setApplicationMenu(null);
    const settings = new SettingsStore();
    const updates = new Updates(
      (state) => BrowserWindow.getAllWindows().forEach((win) => send(win, 'updates:changed', state)),
      () => settings.get().autoUpdate,
    );
    registerIpc(settings, updates);
    registerProjectIpc(settings, new ExtensionStore(join(app.getPath('userData'), 'extensions')));
    createMainWindow(settings.get().uiScale);
    updates.start();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow(settings.get().uiScale);
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
