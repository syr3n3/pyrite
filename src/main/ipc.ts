import { ipcMain, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import type { EventChannel, InvokeChannel, IpcEvents, IpcInvoke } from '@shared/ipc';

type Handler<K extends InvokeChannel> = (
  event: IpcMainInvokeEvent,
  ...args: Parameters<IpcInvoke[K]>
) => ReturnType<IpcInvoke[K]> | Promise<Awaited<ReturnType<IpcInvoke[K]>>>;

export function handle<K extends InvokeChannel>(channel: K, handler: Handler<K>): void {
  ipcMain.handle(channel, (event, ...args) => handler(event, ...(args as Parameters<IpcInvoke[K]>)));
}

export function send<K extends EventChannel>(win: BrowserWindow, channel: K, payload: IpcEvents[K]): void {
  if (!win.isDestroyed()) win.webContents.send(channel, payload);
}
