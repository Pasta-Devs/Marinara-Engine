// The deadline and the answer of the worker a custom tool's script runs in (custom-tool-script-sandbox.ts), the same for a
// computer's worker thread (platform/custom-tool-script.ts) and a phone's web worker (platform-web/custom-tool-script.ts).
import { recordOrEmpty } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { clipText } from "../game/game-setup-blueprint.js";
import {
  SCRIPT_CONSOLE_ENTRIES,
  SCRIPT_CONSOLE_ENTRY_LENGTH,
  type ScriptConsole,
} from "./custom-tool-script-console.js";
import type { ScriptInput } from "./custom-tool-script-sandbox.js";
import type { CustomToolHiddenContext } from "./tool-executor.js";

/**
 * How long after the deadline the worker is ended from outside. The interpreter stops the script at the deadline itself,
 * and what the script wrote to its console comes with that answer.
 */
const ANSWER_GRACE_MS = 500;

/** What the worker says: its answer (ScriptAnswer), or that it ended without one. */
export type ScriptWorkerEvents = { answered(message: unknown): void; failed(error: Error): void };

/** What the script wrote to its console, held to the limits whatever the worker says. */
function boundedConsole(value: unknown): ScriptConsole {
  const { entries, leftOut } = recordOrEmpty(value);
  const { debug, warn } = recordOrEmpty(leftOut);
  const countOf = (count: unknown) => (Number.isSafeInteger(count) ? Math.max(0, count as number) : 0);
  return {
    entries: (Array.isArray(entries) ? entries : []).slice(0, SCRIPT_CONSOLE_ENTRIES).map((entry) => {
      const { level, text } = recordOrEmpty(entry);
      return {
        level: level === "warn" ? "warn" : "debug",
        text: typeof text === "string" ? clipText(text, SCRIPT_CONSOLE_ENTRY_LENGTH) : "",
      };
    }),
    leftOut: { debug: countOf(debug), warn: countOf(warn) },
  };
}

/**
 * Runs a script in the worker `start` starts, and ends the worker with its answer or soon after the deadline. What the
 * script wrote to its console goes to `onConsole` before the promise settles, and is in neither its value nor its error.
 */
export function runScriptWorker(
  scriptBody: string,
  args: Record<string, unknown>,
  hiddenContext: CustomToolHiddenContext | undefined,
  timeoutMs: number,
  onConsole: ((written: ScriptConsole) => void) | undefined,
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
        deadline: Date.now() + timeoutMs,
      },
      {
        answered: (message) =>
          finish(() => {
            const answer = recordOrEmpty(message);
            if (answer.reason) logger.error("The custom tool script interpreter did not load: %s", answer.reason);
            onConsole?.(boundedConsole(answer.console));
            if (answer.ok === true) resolve(answer.value);
            else reject(new Error(typeof answer.error === "string" ? answer.error : "Script failed"));
          }),
        failed: (error) => finish(() => reject(error)),
      },
    );
    const timer = setTimeout(
      () => finish(() => reject(new Error(`Script exceeded ${timeoutMs}ms timeout`))),
      timeoutMs + ANSWER_GRACE_MS,
    );
  });
}
