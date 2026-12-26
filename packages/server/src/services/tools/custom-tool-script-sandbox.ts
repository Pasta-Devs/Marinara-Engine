// What a custom tool's script runs in, on a computer and on a phone alike (#11602): QuickJS compiled to WebAssembly, which
// gives the script its arguments, the hidden context and a console that writes nowhere, and no network, file or page.
// Its limits are here too. Each platform runs this off its main thread, in a worker it also ends from outside at the
// deadline (custom-tool-script-deadline.ts): platform/custom-tool-script.worker.ts on a computer,
// platform-web/custom-tool-script.worker.ts on a phone.
import { getQuickJS, shouldInterruptAfterDeadline, type QuickJSWASMModule } from "quickjs-emscripten";

export const MEMORY_LIMIT_BYTES = 32 * 1024 * 1024;
const STACK_LIMIT_BYTES = 2 * 1024 * 1024;

export type ScriptInput = {
  scriptBody: string;
  argsJson: string;
  contextJson: string;
  timeoutMs: number;
};

export type ScriptAnswer = { ok: true; value: unknown } | { ok: false; error: string };

/** `interpreter` loads QuickJS: from the package's own files, or as a phone's worker does it. */
export async function runScriptInSandbox(
  input: ScriptInput,
  interpreter: () => Promise<QuickJSWASMModule> = getQuickJS,
): Promise<ScriptAnswer> {
  try {
    const quickJs = await interpreter();
    const source = [
      `"use strict";`,
      `const args = JSON.parse(${JSON.stringify(input.argsJson)});`,
      `const context = JSON.parse(${JSON.stringify(input.contextJson)});`,
      `const console = Object.freeze({ log() {} });`,
      `JSON.stringify((function() {`,
      input.scriptBody,
      `}).call(undefined));`,
    ].join("\n");
    const serialized = quickJs.evalCode(source, {
      memoryLimitBytes: MEMORY_LIMIT_BYTES,
      maxStackSizeBytes: STACK_LIMIT_BYTES,
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + input.timeoutMs),
    });
    return { ok: true, value: typeof serialized === "string" ? JSON.parse(serialized) : { result: "OK" } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
