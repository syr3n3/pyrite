import type { SbProject } from '@pyrite/compiler';
import type { ExportReport } from '@shared/ipc';
import { turboWarpOnly, type ProjectManifest } from '@shared/project';

export const PROJECT_JSON_LIMIT = 5 * 1024 * 1024;
const LIST_LIMIT = 200_000;
const ASSET_LIMIT = 10 * 1024 * 1024;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export interface PackedFile {
  name: string;
  bytes: number;
}

// Checks a compiled project against the limits of scratch.mit.edu. Names a person would
// recognise are used where there are any, not the MD5 names inside the file.
export function scratchReport(
  project: SbProject,
  jsonBytes: number,
  assets: PackedFile[],
  manifest: ProjectManifest,
): ExportReport {
  const problems: string[] = [];
  if (jsonBytes > PROJECT_JSON_LIMIT)
    problems.push(`The code and lists come to ${mb(jsonBytes)}. Scratch accepts up to 5 MB.`);
  for (const a of assets) {
    if (a.bytes > ASSET_LIMIT) problems.push(`${a.name} is ${mb(a.bytes)}. Scratch accepts files up to 10 MB.`);
  }
  for (const t of project.targets) {
    for (const [name, items] of Object.values(t.lists)) {
      if (items.length > LIST_LIMIT)
        problems.push(
          `The list "${name}" starts with ${items.length.toLocaleString('en')} items. Scratch keeps the first 200,000.`,
        );
    }
  }
  return {
    jsonBytes,
    assetCount: assets.length,
    assetBytes: assets.reduce((sum, a) => sum + a.bytes, 0),
    blocks: project.targets.reduce((sum, t) => sum + Object.keys(t.blocks).length, 0),
    turboWarpOnly: turboWarpOnly(manifest),
    problems,
  };
}
