// Bumped whenever a change to the language would make older projects compile differently.
export const LANGUAGE_VERSION = 1;

export { compileProject, LOG_LIST } from './compile/project';
export type { CompileResult, SbProject, SbTarget } from './compile/project';
export type {
  CompileOptions,
  CostumeInput,
  PrintMode,
  ProjectInput,
  SoundInput,
  SourceFile,
  SpriteInput,
  TargetInput,
} from './compile/input';
export type { Declaration } from './compile/program';
export { ownerHeader, readOwner, setOwner } from './compile/owner';
export type { Owner } from './compile/owner';
export type { Diagnostic, Severity, Span } from './diagnostics';
export type { SourceMap } from './emit';
export { parse } from './syntax/parser';
export { formatSource } from './syntax/format';
export { LanguageService } from './service/service';
export type {
  CodeAction,
  CompletionItem,
  CompletionKind,
  Completions,
  HoverInfo,
  Location,
  RenameResult,
  ServiceInput,
  SignatureInfo,
  TextEdit,
} from './service/service';
export { CATEGORY_COLORS } from './service/block-svg';
export { API_BY_NAME, HAT_BY_NAME } from './api/table';
export { BUILTINS } from './api/builtins';
export type { ApiEntry, BuiltinDoc } from './api/types';
