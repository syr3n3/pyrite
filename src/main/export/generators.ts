import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GeneratorResult } from '@shared/ipc';
import { listFiles } from '../project/project-io';

const TIMEOUT_MS = 5 * 60 * 1000;

const hashes = (root: string): Map<string, string> =>
  new Map(
    listFiles(root).map((f) => [
      f.path,
      createHash('sha1')
        .update(readFileSync(join(root, f.path)))
        .digest('hex'),
    ]),
  );

function runScript(python: string, root: string, script: string, log: (line: string) => void, timeout: number) {
  return new Promise<string | null>((done) => {
    const child = spawn(python, ['-u', script], {
      cwd: root,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' },
      windowsHide: true,
    });
    let rest = '';
    const onData = (chunk: string) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop() ?? '';
      lines.forEach(log);
    };
    child.stdout.setEncoding('utf8').on('data', onData);
    child.stderr.setEncoding('utf8').on('data', onData);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeout);
    const finish = (failure: string | null) => {
      clearTimeout(timer);
      if (rest) log(rest);
      rest = '';
      done(failure);
    };
    child.on('error', (err: NodeJS.ErrnoException) =>
      finish(
        err.code === 'ENOENT'
          ? `"${python}" wasn't found. Check the Python interpreter in Settings.`
          : `Python couldn't be started: ${err.message}`,
      ),
    );
    child.on('close', (code) => {
      if (timedOut) finish(`${script} was stopped after ${Math.round(timeout / 1000)} seconds.`);
      else finish(code === 0 ? null : `${script} failed with exit code ${code}.`);
    });
  });
}

// Runs every generators/*.py in name order, from the project folder, and says what changed.
// Files starting with an underscore are helpers the others import, not generators.
export async function runGenerators(
  root: string,
  python: string,
  log: (line: string) => void,
  timeout = TIMEOUT_MS,
): Promise<GeneratorResult> {
  const before = hashes(root);
  const scripts = [...before.keys()].filter((p) => /^generators\/[^_/][^/]*\.py$/.test(p)).sort();
  let failure: string | null = null;
  for (const script of scripts) {
    log(`Running ${script}`);
    failure = await runScript(python, root, script, log, timeout);
    if (failure) break;
  }
  const after = hashes(root);
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p));
  return { changed: changed.sort(), failure };
}
