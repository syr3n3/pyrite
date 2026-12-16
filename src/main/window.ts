import { app, BrowserWindow, screen, shell } from 'electron';
import { join } from 'node:path';
import { readJson, writeJsonAtomic } from './json-file';
import { send } from './ipc';

interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized: boolean;
}

export const TITLE_BAR_HEIGHT = 36;
const statePath = () => join(app.getPath('userData'), 'window-state.json');

function visibleOnSomeDisplay(state: WindowState): boolean {
  if (state.x === undefined || state.y === undefined) return false;
  const { x, y, width } = state;
  return screen.getAllDisplays().some(({ workArea: a }) => {
    // Require the title bar strip to be reachable, otherwise the window can't be dragged back.
    return x + width > a.x + 40 && x < a.x + a.width - 40 && y >= a.y && y < a.y + a.height - 40;
  });
}

export function createMainWindow(): BrowserWindow {
  const saved = readJson<WindowState>(statePath(), { width: 1280, height: 800, maximized: false });
  const placed = visibleOnSomeDisplay(saved);

  const win = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    ...(placed ? { x: saved.x, y: saved.y } : {}),
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#141416',
    // A hidden title bar with the native overlay keeps Windows Snap Layouts on the
    // maximise button, which hand-drawn caption buttons cannot offer.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#1a1a1d', symbolColor: '#e6e6e8', height: TITLE_BAR_HEIGHT },
    icon: join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      // Games play sounds on the green flag, which Play starts from a different frame than
      // the click, so the browser would otherwise treat it as autoplay and stay silent.
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  if (saved.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());

  const persist = () => {
    if (win.isDestroyed()) return;
    const bounds = win.getNormalBounds();
    writeJsonAtomic(statePath(), { ...bounds, maximized: win.isMaximized() } satisfies WindowState);
  };
  win.on('close', persist);
  win.on('maximize', () => send(win, 'window:maximizedChanged', true));
  win.on('unmaximize', () => send(win, 'window:maximizedChanged', false));

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) void win.loadURL(devUrl);
  else void win.loadFile(join(__dirname, '../renderer/index.html'));

  return win;
}
