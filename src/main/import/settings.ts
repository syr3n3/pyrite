import { defaultBuild, defaultSettings, type BuildSettings, type ProjectSettings } from '@shared/project';
import type { SourceTarget } from './sb3-file';

// Reads the settings TurboWarp keeps in a comment on the stage.

export interface ImportedSettings {
  stage: { width: number; height: number };
  settings: ProjectSettings;
  build: BuildSettings;
  // A frame rate Pyrite doesn't offer.
  oddFrameRate: number | null;
}

interface TurboWarpConfig {
  framerate?: number;
  width?: number;
  height?: number;
  hq?: boolean;
  turbo?: boolean;
  interpolation?: boolean;
  runtimeOptions?: { maxClones?: number; miscLimits?: boolean; fencing?: boolean };
}

function readConfig(stage: SourceTarget): TurboWarpConfig {
  const comment = Object.values(stage.comments ?? {}).find((c) => c.text.includes('_twconfig_'));
  const line = comment?.text.split('\n').find((l) => l.endsWith('_twconfig_'));
  if (!line) return {};
  try {
    const json = line.slice(0, -'_twconfig_'.length).replace(/:\s*Infinity/g, ':1e999');
    return JSON.parse(json) as TurboWarpConfig;
  } catch {
    return {};
  }
}

const size = (value: unknown, fallback: number): number =>
  typeof value === 'number' && value >= 1 && value <= 4096 ? Math.round(value) : fallback;

export function importedSettings(target: SourceTarget): ImportedSettings {
  const config = readConfig(target);
  const stage = { width: size(config.width, 480), height: size(config.height, 360) };
  const options = config.runtimeOptions ?? {};
  const fps = config.framerate ?? 30;
  return {
    stage,
    settings: {
      ...defaultSettings(),
      fps: fps > 30 ? 60 : 30,
      highQualityPen: config.hq === true,
      removeLimits: (options.maxClones ?? 0) > 300 || options.miscLimits === false || options.fencing === false,
    },
    build: {
      ...defaultBuild(stage),
      turbo: config.turbo === true,
      interpolation: config.interpolation === true,
    },
    oddFrameRate: fps === 30 || fps === 60 ? null : fps,
  };
}
