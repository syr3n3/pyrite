import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { PyriteBridge } from '@shared/ipc';

const bridge: PyriteBridge = {
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  on: (channel, listener) => {
    // The main process only sends payloads typed by IpcEvents, so the cast is sound.
    const wrapped = (_event: IpcRendererEvent, payload: unknown) => listener(payload as Parameters<typeof listener>[0]);
    ipcRenderer.on(channel, wrapped);
    return () => ipcRenderer.removeListener(channel, wrapped);
  },
};

contextBridge.exposeInMainWorld('pyrite', bridge);
