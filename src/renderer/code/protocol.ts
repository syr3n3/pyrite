import type { Declaration, Diagnostic, LanguageService, ServiceInput } from '@pyrite/compiler';

// Messages between the editor and the language worker. Every LanguageService query is
// available by name; `check` compiles and reports problems plus the project.json size.

export interface CheckResult {
  diagnostics: Diagnostic[];
  projectBytes: number;
  declarations: Declaration[];
}

type Queries = Pick<
  LanguageService,
  'completions' | 'hover' | 'signatureHelp' | 'definition' | 'references' | 'rename' | 'codeActions' | 'format'
>;

export interface WorkerApi extends Queries {
  update(input: ServiceInput): void;
  check(): CheckResult;
}

export type Method = keyof WorkerApi;

export interface Request<M extends Method = Method> {
  id: number;
  method: M;
  args: Parameters<WorkerApi[M]>;
}

export type Response = { id: number; result: unknown } | { id: number; error: string };
