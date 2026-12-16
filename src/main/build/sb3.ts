import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { compileProject, type CompileOptions, type Diagnostic } from '@pyrite/compiler';
import { compileInput, type AssetRef } from '@shared/compile-input';
import type { BuildResult } from '@shared/ipc';
import { STAGE_FILE, spriteFile, type ProjectSnapshot } from '@shared/project';
import { projectPath } from '../project/project-io';
import { wavInfo } from './wav';


// Formats Scratch can store as they are. Anything else is converted when it's imported.
const SCRATCH_FORMATS: Record<string, string> = { svg: 'svg', png: 'png', jpg: 'jpg', jpeg: 'jpg', wav: 'wav', mp3: 'mp3' };

interface Asset extends AssetRef {
  bytes: Uint8Array;
}

function problem(file: string, code: string, message: string, hint?: string): Diagnostic {
  const d: Diagnostic = { file, line: 1, col: 1, endLine: 1, endCol: 1, severity: 'error', code, message };
  if (hint) d.hint = hint;
  return d;
}

// Reads every costume, backdrop and sound, hashing each one as Scratch names assets by MD5.
function loadAssets(snapshot: ProjectSnapshot): { assets: Map<string, Asset>; problems: Diagnostic[] } {
  const assets = new Map<string, Asset>();
  const problems: Diagnostic[] = [];
  const owners: [string, string[]][] = [
    [STAGE_FILE, [...snapshot.stage.backdrops, ...snapshot.stage.sounds].map((a) => a.file)],
    ...snapshot.sprites.map((s): [string, string[]] => [
      spriteFile(s.name),
      [...s.data.costumes, ...s.data.sounds].map((a) => a.file),
    ]),
  ];
  for (const [owner, files] of owners) {
    for (const file of files) {
      if (assets.has(file)) continue;
      const ext = file.slice(file.lastIndexOf('.') + 1).toLowerCase();
      const format = SCRATCH_FORMATS[ext];
      if (!format) {
        problems.push(
          problem(owner, 'asset-format', `${file} is a .${ext} file, which Scratch can't use.`, 'Import it again to convert it.'),
        );
        continue;
      }
      let bytes: Uint8Array;
      try {
        bytes = readFileSync(projectPath(snapshot.root, file));
      } catch {
        problems.push(problem(owner, 'missing-asset', `${file} is missing.`, 'Put the file back, or remove it from the list.'));
        continue;
      }
      const md5 = createHash('md5').update(bytes).digest('hex');
      const asset: Asset = { assetId: md5, md5ext: `${md5}.${format}`, dataFormat: format, bytes };
      if (format === 'wav') {
        const info = wavInfo(bytes);
        if (!info) {
          problems.push(problem(owner, 'bad-wav', `${file} isn't a WAV file Scratch can read.`, 'Import it again to convert it.'));
          continue;
        }
        Object.assign(asset, info);
      }
      assets.set(file, asset);
    }
  }
  return { assets, problems };
}

// Compiles the project and packs it with its assets into an .sb3, all in memory.
// `texts` holds unsaved script edits; every other script is read from disk.
export async function buildSb3(
  snapshot: ProjectSnapshot,
  texts: Record<string, string>,
  options: CompileOptions,
): Promise<BuildResult> {
  const sources: Record<string, string> = {};
  for (const f of snapshot.files) {
    if (f.kind !== 'script') continue;
    sources[f.path] = texts[f.path] ?? readFileSync(projectPath(snapshot.root, f.path), 'utf8');
  }
  const { assets, problems } = loadAssets(snapshot);
  const missing: AssetRef = { assetId: '', md5ext: '', dataFormat: '' };
  const input = compileInput(snapshot, sources, (file) => assets.get(file) ?? missing);
  const result = compileProject({ ...input, options });
  const diagnostics = [...problems, ...result.diagnostics];
  if (diagnostics.some((d) => d.severity === 'error')) return { ok: false, diagnostics };

  const zip = new JSZip();
  zip.file('project.json', JSON.stringify(result.project));
  for (const a of assets.values()) zip.file(a.md5ext, a.bytes);
  const sb3 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 1 } });
  return { ok: true, sb3, diagnostics, sourceMap: result.sourceMap };
}
