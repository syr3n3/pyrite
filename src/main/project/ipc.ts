import { app, BrowserWindow, dialog, shell, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { APP_NAME, PROJECT_EXTENSION } from '@shared/app';
import type { OpenedProject } from '@shared/ipc';
import { imageSize } from '../build/images';
import { handle, send } from '../ipc';
import { createProject, findManifest } from './project-io';
import { RecentProjects } from './recent';
import { RecoveryJournal } from './recovery';
import { ProjectSession } from './session';

export function registerProjectIpc(): void {
  const recent = new RecentProjects(join(app.getPath('userData'), 'recent.json'));
  const journal = new RecoveryJournal(join(app.getPath('userData'), 'recovery'));
  const sessions = new Map<number, ProjectSession>();

  const windowOf = (e: IpcMainInvokeEvent): BrowserWindow => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) throw new Error('IPC call from a webContents with no window');
    return win;
  };

  const sessionOf = (e: IpcMainInvokeEvent): ProjectSession => {
    const session = sessions.get(e.sender.id);
    if (!session) throw new Error('No project is open.');
    return session;
  };

  const closeSession = (id: number) => {
    sessions.get(id)?.close();
    sessions.delete(id);
  };

  const open = (e: IpcMainInvokeEvent, path: string): OpenedProject => {
    const win = windowOf(e);
    const manifestPath = findManifest(path);
    closeSession(e.sender.id);
    const { session, opened } = ProjectSession.open(manifestPath, journal, (paths) =>
      send(win, 'project:externalChange', paths),
    );
    sessions.set(e.sender.id, session);
    const sender = e.sender;
    sender.once('destroyed', () => closeSession(sender.id));
    recent.touch(manifestPath, opened.snapshot.manifest.name, opened.snapshot.manifest.kind);
    win.setTitle(`${opened.snapshot.manifest.name} - ${APP_NAME}`);
    return opened;
  };

  handle('dialog:pickFolder', async (e, defaultPath) => {
    const result = await dialog.showOpenDialog(windowOf(e), {
      defaultPath,
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  handle('dialog:pickProject', async (e) => {
    const result = await dialog.showOpenDialog(windowOf(e), {
      title: 'Open project',
      filters: [{ name: `${APP_NAME} project`, extensions: [PROJECT_EXTENSION.slice(1)] }],
      properties: ['openFile'],
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  handle('shell:showInFolder', (_e, path) => shell.showItemInFolder(path));

  handle('recent:list', () => recent.list());
  handle('recent:remove', (_e, path) => {
    recent.remove(path);
    return recent.list();
  });

  handle('project:create', (e, options) => open(e, createProject(options)));
  handle('project:open', (e, path) => open(e, path));
  handle('project:close', (e) => {
    closeSession(e.sender.id);
    windowOf(e).setTitle(APP_NAME);
  });
  handle('project:refresh', (e) => sessionOf(e).refresh());
  handle('project:readText', (e, path) => sessionOf(e).readText(path));
  handle('project:writeText', (e, path, content) => sessionOf(e).writeText(path, content));
  handle('project:saveModel', (e, model) => sessionOf(e).saveModel(model));
  handle('recovery:write', (e, path, content) => sessionOf(e).journalWrite(path, content));
  handle('recovery:clear', (e, path) => sessionOf(e).journalClear(path));
  handle('preview:build', (e, request) => sessionOf(e).build(request, { print: 'log' }));
  handle('project:readBytes', (e, path) => sessionOf(e).readBytes(path));
  handle('project:writeBytes', (e, path, bytes) => sessionOf(e).writeBytes(path, bytes));
  handle('project:trash', (e, paths) => sessionOf(e).trash(paths, (p) => shell.trashItem(p)));
  handle('assets:imageSize', (e, path) => imageSize(sessionOf(e).readBytes(path)));
  handle('assets:import', (e, request) => sessionOf(e).importAsset(request));
  handle('sprite:create', (e, name, taken) => sessionOf(e).createSprite(name, taken));
  handle('sprite:rename', (e, from, to) => sessionOf(e).renameSprite(from, to));
  handle('sprite:scripts', (e, name) => sessionOf(e).spriteScripts(name));
}
