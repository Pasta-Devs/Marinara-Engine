// Runs a custom tool's script in custom-tool-script.worker.ts: a worker thread with its own memory limits, ended at the
// deadline. services/tools/tool-executor.ts decides when a script tool runs and what its result tells the model.
import { Worker } from "node:worker_threads";
import { isJsonRecord } from "@marinara-engine/shared";
import type { CustomToolHiddenContext } from "../services/tools/tool-executor.js";

export function executeCustomToolScript(
  scriptBody: string,
  args: Record<string, unknown>,
  hiddenContext: CustomToolHiddenContext | undefined,
  timeoutMs: number,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const workerUrl = new URL(
      import.meta.url.endsWith(".ts") ? "./custom-tool-script.worker.ts" : "./custom-tool-script.worker.js",
      import.meta.url,
    );
    const worker = new Worker(workerUrl, {
      workerData: {
        scriptBody,
        argsJson: JSON.stringify(args ?? {}),
        contextJson: JSON.stringify(hiddenContext ?? null),
        timeoutMs,
      },
      resourceLimits: { maxOldGenerationSizeMb: 32, maxYoungGenerationSizeMb: 8, stackSizeMb: 2 },
    });
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      callback();
    };
    const timer = setTimeout(
      () => finish(() => reject(new Error(`Script exceeded ${timeoutMs}ms timeout`))),
      timeoutMs,
    );
    worker.once("message", (message: unknown) => {
      finish(() => {
        if (isJsonRecord(message) && message.ok === true) resolve(message.value);
        else
          reject(
            new Error(isJsonRecord(message) && typeof message.error === "string" ? message.error : "Script failed"),
          );
      });
    });
    worker.once("error", (error) => finish(() => reject(error)));
    worker.once("exit", (code) => {
      if (code !== 0) finish(() => reject(new Error(`Script worker exited with code ${code}`)));
    });
  });
}
