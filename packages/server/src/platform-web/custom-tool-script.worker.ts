// platform/custom-tool-script.worker.ts for the phone build (#11602), a file of its own beside the core's bundle
// (buildScriptWorker in scripts/build-web-core.mjs). It loads the interpreter's WebAssembly file from beside itself. The
// app serves it with the core page's content security policy, as it does the core's worker.
import { newQuickJSWASMModule, newVariant, RELEASE_SYNC } from "quickjs-emscripten";
import {
  MEMORY_LIMIT_BYTES,
  runScriptInSandbox,
  type ScriptInput,
} from "../services/tools/custom-tool-script-sandbox.js";

/** The web's own, which the server's types leave out. */
declare const WebAssembly: {
  Memory: new (pages: { initial: number; maximum: number }) => { grow(pages: number): number };
};

const PAGE_BYTES = 64 * 1024;
/** What the interpreter starts with. Its own data and stack take the first 5.1 MiB. */
const INITIAL_BYTES = 16 * 1024 * 1024;
const INTERPRETER_BYTES = 6 * 1024 * 1024;

async function run(input: ScriptInput) {
  // A memory that ends where the script's limit does. The interpreter's own would grow to 2 GiB, which could end the web
  // view's process on a phone, and the app's core with it. QuickJS's limit does not stop that: built as WebAssembly, it
  // cannot tell the size of what it holds and counts 8 bytes for each piece.
  const wasmMemory = new WebAssembly.Memory({
    initial: INITIAL_BYTES / PAGE_BYTES,
    maximum: (MEMORY_LIMIT_BYTES + INTERPRETER_BYTES) / PAGE_BYTES,
  });
  /** Whether the last time the interpreter asked for more memory, there was none. */
  let full = false;
  const grow = wasmMemory.grow.bind(wasmMemory);
  wasmMemory.grow = (pages) => {
    full = true;
    const before = grow(pages);
    full = false;
    return before;
  };
  const answer = await runScriptInSandbox(input, () => newQuickJSWASMModule(newVariant(RELEASE_SYNC, { wasmMemory })));
  // With no memory left for the error, QuickJS throws null in its place. A computer has the error, whose text this is.
  return full && !answer.ok && answer.error === "null" ? { ok: false, error: "[object Object]" } : answer;
}

/**
 * Ends the interpreter soon after the deadline from inside. The core ends this worker at the deadline, but WebKit goes on
 * with a worker in the middle of WebAssembly until that is done, and one step of the interpreter's own can take for ever.
 * Its loops ask for the time every so often (scripts/interruptible-wasm.mjs), and get this error for an answer.
 */
function endAfter(timeoutMs: number) {
  const now = Date.now;
  const end = now() + timeoutMs + 1_000;
  Date.now = () => {
    const time = now();
    if (time > end) throw new Error("The script's time is over");
    return time;
  };
}

const scope = globalThis as unknown as {
  onmessage: (event: { data: ScriptInput }) => void;
  postMessage(message: unknown): void;
};

scope.onmessage = ({ data }) => {
  endAfter(data.timeoutMs);
  void run(data).then((answer) => scope.postMessage(answer));
};
