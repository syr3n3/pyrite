// Bumped whenever a change to the language would make older projects compile differently.
export const LANGUAGE_VERSION = 1;

export { compileProject, LOG_LIST } from './compile/project';
export type { CompileResult, SbProject, SbTarget } from './compile/project';
export type {
  CompileOptions,
  CostumeInput,
  PrintMode,
  MonitorInput,
  ProjectInput,
  AnimationInput,
  SoundInput,
  SourceFile,
  SpriteInput,
  TargetInput,
} from './compile/input';
export type { Declaration } from './compile/program';
export { ownerHeader, readOwner, setOwner } from './compile/owner';
export { ANIMATION_FOLDER, ANIMATION_FUNCTIONS, ANIMATION_MODES, animationScript } from './compile/animation';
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
export { API, API_BY_NAME, HAT_BY_NAME, HATS, MENU_SPECS } from './api/table';
export type { HatEntry } from './api/table';
export { CHOICES, KEYS } from './api/menus';
export { BUILTINS } from './api/builtins';
export type { ApiEntry, ApiParam, BuiltinDoc, Category } from './api/types';
export { toBlocks } from './blocks/to-blocks';
export { fromBlocks, isProgramStack } from './blocks/from-blocks';
export { isNumeric, menuType, readNotes } from './blocks/types';
export type { BlockInput, BlockJson, BlockNotes, BlockProgram, CallState, IfState } from './blocks/types';
export { decompile } from './decompile/decompile';
export type { Decompiled, DecompiledSprite } from './decompile/decompile';
export type { ImportNote, SbSourceTarget } from './decompile/project';
