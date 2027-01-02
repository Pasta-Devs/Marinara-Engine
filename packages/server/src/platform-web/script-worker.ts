// The worker a custom tool's script runs in on a phone (#11602). The core's own files are one bundle, which does not know
// where the app serves it, so the app hands over what starts the worker (custom-tool-script.worker.ts, which
// scripts/build-web-core.mjs builds as a file of its own beside the bundle, with the interpreter's WebAssembly file):
//
//   provideScriptWorker(() => new Worker(new URL("./web-core/custom-tool-script-worker.js", ...), { type: "module" }));
//   const core = await startCore();         both from core-entry.ts

/** A worker of the web view, as far as the core uses it. The browser's own Worker fits. */
export interface ScriptWorker {
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string; preventDefault(): void }) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

let handedOver: (() => ScriptWorker) | undefined;

/** Hands the core what starts a script's worker, a new one at each call. Call it once; a second call throws. */
export function provideScriptWorker(start: () => ScriptWorker): void {
  if (handedOver) throw new Error("What starts a script's worker was already handed over");
  if (typeof start !== "function") throw new TypeError("What starts a script's worker must be a function");
  handedOver = start;
}

export function startScriptWorker(): ScriptWorker {
  if (!handedOver) {
    throw new Error("The phone host handed over no worker for scripts: call provideScriptWorker() before startCore()");
  }
  return handedOver();
}
