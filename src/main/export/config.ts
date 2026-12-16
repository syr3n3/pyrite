import type { SbProject, SbTarget } from '@pyrite/compiler';
import { turboWarpOnly, type ProjectManifest } from '@shared/project';

// TurboWarp reads a project's frame rate and limits from a comment on the stage that ends in
// this marker. Scratch shows it as an ordinary comment.
const MARKER = '_twconfig_';

export function turboWarpConfig(manifest: ProjectManifest): string | null {
  if (!turboWarpOnly(manifest).length) return null;
  const { settings, stage } = manifest;
  const config: Record<string, unknown> = {};
  if (settings.fps !== 30) config['framerate'] = settings.fps;
  if (settings.highQualityPen) config['hq'] = true;
  if (settings.removeLimits) config['runtimeOptions'] = { maxClones: Infinity, miscLimits: false, fencing: false };
  if (stage.width !== 480) config['width'] = stage.width;
  if (stage.height !== 360) config['height'] = stage.height;
  // TurboWarp parses this with an extended JSON that allows Infinity.
  const json = JSON.stringify(config, (_k, v: unknown) => (v === Infinity ? '@inf' : v)).replace('"@inf"', 'Infinity');
  return `Configuration for https://turbowarp.org/\nYou can move, resize, and minimize this comment, but don't edit it by hand. This comment can be deleted to remove the stored settings.\n${json}${MARKER}`;
}

export function addTurboWarpConfig(project: SbProject, manifest: ProjectManifest): void {
  const text = turboWarpConfig(manifest);
  if (!text) return;
  const stage = project.targets.find((t) => t.isStage) as SbTarget;
  stage.comments['pyrite-twconfig'] = {
    blockId: null,
    x: -400,
    y: 0,
    width: 350,
    height: 170,
    minimized: false,
    text,
  };
}
