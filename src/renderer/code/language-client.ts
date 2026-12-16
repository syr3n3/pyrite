import type { Method, Request, Response, WorkerApi } from './protocol';
import LanguageWorker from './language.worker?worker';

// A promise-based handle on the language worker. Messages are handled in order, so an
// update sent before a query is always applied before the query runs.

type Pending = { resolve: (value: unknown) => void; reject: (reason: Error) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function start(): Worker {
  const w = new LanguageWorker();
  w.onmessage = (event: MessageEvent<Response>) => {
    const p = pending.get(event.data.id);
    if (!p) return;
    pending.delete(event.data.id);
    if ('error' in event.data) p.reject(new Error(event.data.error));
    else p.resolve(event.data.result);
  };
  return w;
}

export function callWorker<M extends Method>(
  method: M,
  ...args: Parameters<WorkerApi[M]>
): Promise<ReturnType<WorkerApi[M]>> {
  worker ??= start();
  const id = nextId++;
  const request: Request<M> = { id, method, args };
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    (worker as Worker).postMessage(request);
  });
}
