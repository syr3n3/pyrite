import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { CompileOptions } from '@pyrite/compiler';
import type { BuildRequest, BuildResult, OpenedProject, ProjectModel } from '@shared/ipc';
import type { ProjectSnapshot } from '@shared/project';
import { buildSb3 } from '../build/sb3';
import { listFiles, loadProject, projectPath, saveModel, writeFileAtomic } from './project-io';
import type { RecoveryJournal } from './recovery';
import { ProjectWatcher } from './watcher';

// The project open in a window: where it lives, and the watcher reporting outside edits.
export class ProjectSession {
  private readonly watcher: ProjectWatcher;

  private constructor(
    readonly root: string,
    readonly manifestPath: string,
    private readonly journal: RecoveryJournal,
    onExternalChange: (paths: string[]) => void,
  ) {
    this.watcher = new ProjectWatcher(root, onExternalChange);
    this.watcher.start();
  }

  static open(
    manifestPath: string,
    journal: RecoveryJournal,
    onExternalChange: (paths: string[]) => void,
  ): { session: ProjectSession; opened: OpenedProject } {
    const loaded = loadProject(manifestPath);
    const session = new ProjectSession(dirname(manifestPath), manifestPath, journal, onExternalChange);
    const opened: OpenedProject = { snapshot: loaded.snapshot, recovered: journal.pending(session.root) };
    if (loaded.migratedFrom !== undefined) opened.migratedFrom = loaded.migratedFrom;
    return { session, opened };
  }

  refresh(): ProjectSnapshot {
    return loadProject(this.manifestPath).snapshot;
  }

  readText(rel: string): string {
    return readFileSync(projectPath(this.root, rel), 'utf8');
  }

  writeText(rel: string, content: string): void {
    this.watcher.expectWrite(rel, content);
    writeFileAtomic(projectPath(this.root, rel), content);
    this.journal.clear(this.root, rel);
  }

  saveModel(model: ProjectModel): ProjectSnapshot {
    const snapshot = { root: this.root, manifestPath: this.manifestPath, ...model };
    saveModel(snapshot, (rel, text) => this.watcher.expectWrite(rel, text));
    return { ...snapshot, files: listFiles(this.root) };
  }

  build(request: BuildRequest, options: CompileOptions): Promise<BuildResult> {
    const snapshot: ProjectSnapshot = {
      root: this.root,
      manifestPath: this.manifestPath,
      ...request.model,
      files: listFiles(this.root),
    };
    return buildSb3(snapshot, request.texts, options);
  }

  journalWrite(rel: string, content: string): void {
    this.journal.write(this.root, rel, content);
  }

  journalClear(rel: string): void {
    this.journal.clear(this.root, rel);
  }

  close(): void {
    this.watcher.stop();
  }
}
