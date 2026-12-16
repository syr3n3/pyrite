import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { BuildRequest, ExportFormat, ExportProgress, ExportResult } from '@shared/ipc';
import { writeFileAtomic } from '../project/project-io';
import { projectPath } from '../project/paths';
import type { ProjectSession } from '../project/session';
import { packageHtml, packageWindows, writeFolder } from './package';
import { windowsPlayer } from './player-cache';

const DEFAULT_ICON = 'assets/icon.png';

interface ExportJob {
  session: ProjectSession;
  request: BuildRequest;
  format: ExportFormat;
  // The file to write, or the folder for an .exe exported as one.
  target: string;
  playerCache: string;
  onProgress: (progress: ExportProgress) => void;
  signal: AbortSignal;
}

// The chosen icon, else assets/icon.png, else the first sprite's costume or the backdrop.
function iconFile(session: ProjectSession, { manifest, sprites, stage }: BuildRequest['model']): string | undefined {
  if (manifest.build.icon) return manifest.build.icon;
  if (existsSync(projectPath(session.root, DEFAULT_ICON))) return DEFAULT_ICON;
  const sprite = sprites.find((s) => s.data.costumes.length);
  return (sprite?.data.costumes[sprite.data.currentCostume] ?? sprite?.data.costumes[0] ?? stage.backdrops[0])?.file;
}

export async function exportProject(job: ExportJob): Promise<ExportResult> {
  const { session, request, format, target, onProgress, signal } = job;
  const { manifest } = request.model;
  try {
    onProgress({ step: 'compile' });
    const built = await session.build(request, { print: manifest.build.print });
    if (!built.ok) return { status: 'failed', message: 'The project has errors.', diagnostics: built.diagnostics };
    const done = (bytes: number): ExportResult => ({ status: 'done', path: target, bytes, report: built.report });
    signal.throwIfAborted();

    if (format === 'sb3') {
      writeFileAtomic(target, built.sb3);
      return done(built.sb3.length);
    }

    const icon = iconFile(session, request.model);
    if (!icon) throw new Error('The game needs an icon. Add a costume, or an image at assets/icon.png.');
    const input = { sb3: built.sb3, manifest, icon: readFileSync(projectPath(session.root, icon)) };
    if (format === 'html') {
      onProgress({ step: 'package' });
      const html = await packageHtml(input);
      signal.throwIfAborted();
      writeFileAtomic(target, html);
      return done(html.length);
    }

    const player = await windowsPlayer(
      job.playerCache,
      (fraction) => onProgress({ step: 'download', fraction }),
      signal,
    );
    onProgress({ step: 'package' });
    const files = await packageWindows(input, player);
    signal.throwIfAborted();
    onProgress({ step: 'write' });
    if (manifest.build.exeOutput === 'folder') {
      if (existsSync(target) && readdirSync(target).length)
        throw new Error(`${target} already has files in it. Choose a new name, so nothing there is replaced.`);
      return done(await writeFolder(files, target));
    }
    const zip = await files.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }, ({ percent }) =>
      onProgress({ step: 'write', fraction: percent / 100 }),
    );
    signal.throwIfAborted();
    writeFileAtomic(target, zip);
    return done(zip.length);
  } catch (err) {
    if (signal.aborted) return { status: 'cancelled' };
    return { status: 'failed', message: err instanceof Error ? err.message : String(err), diagnostics: [] };
  }
}
