import { LanguageService } from '@pyrite/compiler';
import type { Request, Response, WorkerApi } from './protocol';

// Runs the compiler and language service off the UI thread, so a big project never makes
// typing stutter.

const service = new LanguageService();
const encoder = new TextEncoder();

const api: WorkerApi = {
  update: (input) => service.update(input),
  check: () => {
    const result = service.compile();
    return {
      diagnostics: result.diagnostics,
      projectBytes: encoder.encode(JSON.stringify(result.project)).length,
      declarations: result.declarations,
    };
  },
  completions: (...a) => service.completions(...a),
  hover: (...a) => service.hover(...a),
  signatureHelp: (...a) => service.signatureHelp(...a),
  definition: (...a) => service.definition(...a),
  references: (...a) => service.references(...a),
  rename: (...a) => service.rename(...a),
  codeActions: (...a) => service.codeActions(...a),
  format: (...a) => service.format(...a),
};

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, method, args } = event.data;
  let response: Response;
  try {
    const fn = api[method] as (...a: unknown[]) => unknown;
    response = { id, result: fn(...(args as unknown[])) };
  } catch (err) {
    response = { id, error: err instanceof Error ? (err.stack ?? err.message) : String(err) };
  }
  self.postMessage(response);
};
