import { app, BrowserWindow, dialog, shell, type IpcMainInvokeEvent } from 'electron';
import { join } from 'node:path';
import { APP_NAME, PROJECT_EXTENSION } from '@shared/app';
import type { OpenedProject } from '@shared/ipc';
import { imageSize } from '../build/images';
import { exportProject } from '../export/export-project';
import { runGenerators } from '../export/generators';
import { fileNameFor } from '../export/package';
import { importSb3 } from '../import/import-sb3';
import { handle, send } from '../ipc';
import type { SettingsStore } from '../settings-store';
import { parseTemplateId } from '@shared/extensions';
import { setExtensionLibraries } from '@shared/libraries';
import { librariesOf, type ExtensionStore } from '../extensions';
import { createProject, findManifest } from './project-io';
import { extensionTemplateFiles } from './templates';
import { copyExample } from './examples';
import { RecentProjects } from './recent';
import { RecoveryJournal } from './recovery';
import { ProjectSession } from './session';

const EXPORT_NAMES: Record<string, string> = {
  sb3: 'Scratch project',
  html: 'Web page',
  zip: 'Windows game',
};

export function registerProjectIpc(settings: SettingsStore, extensions: ExtensionStore): void {
  const recent = new RecentProjects(join(app.getPath('userData'), 'recent.json'));
  const journal = new RecoveryJournal(join(app.getPath('userData'), 'recovery'));
  const sessions = new Map<number, ProjectSession>();
  const exports = new Map<number, AbortController>();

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
    // The libraries of the extensions the project can use, and a copy kept of each it does.
    session.beforeBuild = async (root, scripts) => {
      const active = await extensions.active(root);
      setExtensionLibraries(Object.assign({}, ...[...active.values()].map(librariesOf)) as Record<string, string>);
      await extensions.keepUsed(root, scripts);
    };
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
  handle('dialog:pickScratchProject', async (e) => {
    const result = await dialog.showOpenDialog(windowOf(e), {
      title: 'Import Scratch project',
      filters: [{ name: 'Scratch project', extensions: ['sb3'] }],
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

  handle('recent:picture', (e, picture) => recent.setPicture(sessionOf(e).manifestPath, picture));

  handle('project:create', async (e, options) => {
    const fromExtension = parseTemplateId(options.templateId);
    if (!fromExtension) return open(e, createProject(options));
    const { files, ext } = await extensions.templateFiles(fromExtension.extension, fromExtension.template);
    const project = { ...options, name: options.name.trim() };
    const given = extensionTemplateFiles(project, files);
    given[`extensions/${ext.manifest.id}.pyrext`] = ext.bytes;
    return open(e, createProject(project, given));
  });
  const rootOf = (e: IpcMainInvokeEvent) => sessions.get(e.sender.id)?.root ?? null;
  handle('extensions:list', (e) => extensions.list(rootOf(e)));
  handle('extensions:install', async (e) => {
    const result = await dialog.showOpenDialog(windowOf(e), {
      title: 'Install an extension',
      filters: [{ name: `${APP_NAME} extension`, extensions: ['pyrext'] }],
      properties: ['openFile'],
    });
    const path = result.canceled ? undefined : result.filePaths[0];
    return path ? (await extensions.install(path)).name : null;
  });
  handle('extensions:setEnabled', (_e, id, enabled) => extensions.setEnabled(id, enabled));
  handle('extensions:remove', (_e, id) => extensions.remove(id));
  handle('extensions:file', (e, id, path) => extensions.file(rootOf(e), id, path));
  handle('extensions:keep', (e, id) => extensions.keepInProject(sessionOf(e).root, id));
  handle('project:open', (e, path) => open(e, path));
  handle('project:import', async (e, path) => {
    const { manifestPath, notes } = await importSb3(path, settings.get().defaultProjectFolder);
    return { ...open(e, manifestPath), notes };
  });
  handle('project:example', (e, id) => open(e, copyExample(id, settings.get().defaultProjectFolder)));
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
  handle('export:run', async (e, request, format) => {
    const win = windowOf(e);
    const { build, title } = request.model.manifest;
    const folder = format === 'exe' && build.exeOutput === 'folder';
    const extension = format === 'exe' && !folder ? 'zip' : format;
    const name = fileNameFor(title);
    const chosen = await dialog.showSaveDialog(win, {
      title: folder ? 'Choose a name for the game folder' : 'Export',
      defaultPath: join(sessionOf(e).root, 'build', folder ? name : `${name}.${extension}`),
      filters: folder ? [] : [{ name: EXPORT_NAMES[extension] as string, extensions: [extension] }],
    });
    if (chosen.canceled || !chosen.filePath) return { status: 'cancelled' };
    const abort = new AbortController();
    exports.set(e.sender.id, abort);
    try {
      return await exportProject({
        session: sessionOf(e),
        request,
        format,
        target: chosen.filePath,
        playerCache: join(app.getPath('userData'), 'player'),
        onProgress: (progress) => send(win, 'export:progress', progress),
        signal: abort.signal,
      });
    } finally {
      exports.delete(e.sender.id);
    }
  });
  handle('export:cancel', (e) => exports.get(e.sender.id)?.abort());
  handle('generators:run', (e) =>
    runGenerators(sessionOf(e).root, settings.get().pythonPath, (line) => send(windowOf(e), 'generators:output', line)),
  );
  handle('project:readBytes', (e, path) => sessionOf(e).readBytes(path));
  handle('project:writeBytes', (e, path, bytes) => sessionOf(e).writeBytes(path, bytes));
  handle('project:trash', (e, paths) => sessionOf(e).trash(paths, (p) => shell.trashItem(p)));
  handle('assets:imageSize', (e, path) => imageSize(sessionOf(e).readBytes(path)));
  handle('assets:import', (e, request) => sessionOf(e).importAsset(request));
  handle('sprite:create', (e, name, taken) => sessionOf(e).createSprite(name, taken));
  handle('sprite:rename', (e, from, to) => sessionOf(e).renameSprite(from, to));
  handle('sprite:scripts', (e, name) => sessionOf(e).spriteScripts(name));
}
