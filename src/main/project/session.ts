import { existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { CompileOptions } from '@pyrite/compiler';
import type {
  BuildRequest,
  BuildResult,
  ImportedAsset,
  ImportRequest,
  NewSprite,
  OpenedProject,
  ProjectModel,
} from '@shared/ipc';
import type { ProjectSnapshot } from '@shared/project';
import { buildSb3 } from '../build/sb3';
import { createSpriteFiles, importAsset, renameSpriteFiles, scriptsOf } from './assets';
import { listFiles, loadProject, saveModel, writeFileAtomic } from './project-io';
import { projectPath } from './paths';
import type { RecoveryJournal } from './recovery';
import { ProjectWatcher } from './watcher';

// The project open in a window: where it lives, and the watcher reporting outside edits.
export class ProjectSession {
  private readonly watcher: ProjectWatcher;
  // Runs before every build with the project's scripts, for the extensions they use.
  beforeBuild: ((root: string, scripts: string[]) => Promise<void>) | null = null;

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

  async build(request: BuildRequest, options: CompileOptions): Promise<BuildResult> {
    const files = listFiles(this.root);
    if (this.beforeBuild) {
      const scripts = files
        .filter((f) => f.kind === 'script')
        .map((f) => request.texts[f.path] ?? readFileSync(projectPath(this.root, f.path), 'utf8'));
      await this.beforeBuild(this.root, scripts);
    }
    const snapshot: ProjectSnapshot = { root: this.root, manifestPath: this.manifestPath, ...request.model, files };
    return buildSb3(snapshot, request.texts, options, request.playFrom);
  }

  readBytes(rel: string): Uint8Array {
    return readFileSync(projectPath(this.root, rel));
  }

  writeBytes(rel: string, bytes: Uint8Array): void {
    this.watcher.expectWrite(rel, Buffer.from(bytes));
    writeFileAtomic(projectPath(this.root, rel), bytes);
  }

  async trash(rels: string[], trashItem: (path: string) => Promise<void>): Promise<void> {
    for (const rel of rels) {
      const full = projectPath(this.root, rel);
      if (existsSync(full)) await trashItem(full);
    }
  }

  importAsset(request: ImportRequest): Promise<ImportedAsset> {
    return importAsset(this.root, request);
  }

  createSprite(name: string, taken: string[]): NewSprite {
    return createSpriteFiles(this.root, name, taken);
  }

  renameSprite(from: string, to: string): Record<string, string> {
    return renameSpriteFiles(this.root, listFiles(this.root), from, to, (rel, text) => this.writeText(rel, text));
  }

  spriteScripts(name: string): string[] {
    return scriptsOf(this.root, listFiles(this.root), name);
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
