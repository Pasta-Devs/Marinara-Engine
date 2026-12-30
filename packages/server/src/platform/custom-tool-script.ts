// Runs a custom tool's script in custom-tool-script.worker.ts: a worker thread with its own memory limits, ended soon
// after the deadline. services/tools/tool-executor.ts decides when a script tool runs and what its result tells the model.
import { Worker } from "node:worker_threads";
import { runScriptWorker } from "../services/tools/custom-tool-script-deadline.js";
import type { ScriptConsole } from "../services/tools/custom-tool-script-console.js";
import type { CustomToolHiddenContext } from "../services/tools/tool-executor.js";

export function executeCustomToolScript(
  scriptBody: string,
  args: Record<string, unknown>,
  hiddenContext: CustomToolHiddenContext | undefined,
  timeoutMs: number,
  onConsole?: (written: ScriptConsole) => void,
): Promise<unknown> {
  return runScriptWorker(scriptBody, args, hiddenContext, timeoutMs, onConsole, (input, { answered, failed }) => {
    const workerUrl = new URL(
      import.meta.url.endsWith(".ts") ? "./custom-tool-script.worker.ts" : "./custom-tool-script.worker.js",
      import.meta.url,
    );
    const worker = new Worker(workerUrl, {
      workerData: input,
      resourceLimits: { maxOldGenerationSizeMb: 32, maxYoungGenerationSizeMb: 8, stackSizeMb: 2 },
    });
    worker.once("message", answered);
    worker.once("error", failed);
    worker.once("exit", (code) => {
      if (code !== 0) failed(new Error(`Script worker exited with code ${code}`));
    });
    return worker;
  });
}
