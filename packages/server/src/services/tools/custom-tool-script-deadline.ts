// The deadline and the answer of the worker a custom tool's script runs in (custom-tool-script-sandbox.ts), the same for a
// computer's worker thread (platform/custom-tool-script.ts) and a phone's web worker (platform-web/custom-tool-script.ts).
import { recordOrEmpty } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { ScriptInput } from "./custom-tool-script-sandbox.js";
import type { CustomToolHiddenContext } from "./tool-executor.js";

/** What the worker says: its answer (ScriptAnswer), or that it ended without one. */
export type ScriptWorkerEvents = { answered(message: unknown): void; failed(error: Error): void };

/** Runs a script in the worker `start` starts, and ends the worker with its answer or at the deadline. */
export function runScriptWorker(
  scriptBody: string,
  args: Record<string, unknown>,
  hiddenContext: CustomToolHiddenContext | undefined,
  timeoutMs: number,
  start: (input: ScriptInput, events: ScriptWorkerEvents) => { terminate(): unknown },
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      callback();
    };
    const worker = start(
      {
        scriptBody,
        argsJson: JSON.stringify(args ?? {}),
        contextJson: JSON.stringify(hiddenContext ?? null),
        timeoutMs,
      },
      {
        answered: (message) =>
          finish(() => {
            const answer = recordOrEmpty(message);
            if (answer.reason) logger.error("The custom tool script interpreter did not load: %s", answer.reason);
            if (answer.ok === true) resolve(answer.value);
            else reject(new Error(typeof answer.error === "string" ? answer.error : "Script failed"));
          }),
        failed: (error) => finish(() => reject(error)),
      },
    );
    const timer = setTimeout(
      () => finish(() => reject(new Error(`Script exceeded ${timeoutMs}ms timeout`))),
      timeoutMs,
    );
  });
}
