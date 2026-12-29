// What a custom tool's script runs in, on a computer and on a phone alike (#11602): QuickJS compiled to WebAssembly, which
// gives the script its arguments, the hidden context and a console (custom-tool-script-console.ts), and no network, file
// or page. Its limits are here too. Each platform runs this off its main thread, in a worker it also ends from outside
// soon after the deadline (custom-tool-script-deadline.ts): platform/custom-tool-script.worker.ts on a computer,
// platform-web/custom-tool-script.worker.ts on a phone.
import {
  getQuickJS,
  Scope,
  shouldInterruptAfterDeadline,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSWASMModule,
} from "quickjs-emscripten";
import { SCRIPT_CONSOLE, type ScriptConsole } from "./custom-tool-script-console.js";

export const MEMORY_LIMIT_BYTES = 32 * 1024 * 1024;
const STACK_LIMIT_BYTES = 2 * 1024 * 1024;

export type ScriptInput = {
  scriptBody: string;
  argsJson: string;
  contextJson: string;
  timeoutMs: number;
  /** When that time is over, on the clock of Date.now(). */
  deadline: number;
};

/** `reason` is for the server's log alone: why the interpreter did not load, which names the Engine's own files. */
export type ScriptAnswer = ({ ok: true; value: unknown } | { ok: false; error: string; reason?: string }) & {
  console?: ScriptConsole;
};

const OUT_OF_MEMORY = "The script ran out of memory";
const NO_ERROR = "an object that is not an error";
/** The interpreter notes no place for taking a missing value apart. Its place is the one before, in these errors alone. */
const EARLIER_PLACE = /^TypeError: (cannot convert to object|value is not iterable|.* 'Symbol\.iterator' of )/u;

/** What the script threw, or a part of it, as JSON. The copy of a promise holds its value, which can be a BigInt. */
function jsonOf(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return NO_ERROR;
  }
}

/**
 * What ended the script, for the person who wrote it and the model that called it (#11646). evalCode() throws a copy of
 * what the script threw: of an error, a plain object with its name, message and stack. The script had a hand in all of
 * it, so each part can be of any type and length.
 */
function describeThrown(thrown: unknown, input: ScriptInput, linesBefore: number): string {
  const { name, message, stack } = Object(thrown) as Record<string, unknown>;
  const textOf = (value: unknown) => (typeof value === "string" ? value : jsonOf(value));
  let said = typeof thrown === "string" ? thrown : "";
  // An error, or an object with a message to read. Any other object is shown whole.
  if (stack !== undefined || typeof message === "string")
    said = [name, message]
      .filter((part) => part !== undefined && part !== "")
      .map(textOf)
      .join(": ");

  if (said === "InternalError: interrupted") return `Script exceeded ${input.timeoutMs}ms timeout`;
  if (said === "InternalError: out of memory") said = OUT_OF_MEMORY;
  // What the copy is for an object that is no error and cannot be turned into JSON.
  if (said === "[object Object]") said = `The script threw ${NO_ERROR}`;
  if (!said.trim()) {
    const asJson = typeof thrown === "string" || typeof thrown === "object";
    said = `The script threw ${asJson ? jsonOf(thrown) : String(thrown)}`;
  }
  const start = /^.{0,1000}/su.exec(said)![0];
  if (start !== said) said = `${start}…`;

  // The topmost place in the script itself. Built-in functions, and code the script gave to eval(), come before it.
  const trace = typeof stack === "string" ? stack : "";
  const line = Number(/eval\.js:(\d+):\d+\)?$/mu.exec(trace)?.[1]) - linesBefore;
  const lines = input.scriptBody.split("\n").length;
  // A brace that the script left open is only missed in the sandbox's line after it.
  if (line === lines + 1) return `${said} (line ${lines}, the end of the script)`;
  if (line > 0 && line <= lines) return `${said} (line ${line}${EARLIER_PLACE.test(said) ? " or later" : ""})`;
  return /^ *at stringify \(native\)\n *at <eval> /u.test(trace)
    ? `The script's result cannot be turned into JSON: ${said}`
    : said;
}

/** What the script wrote to its console, from the object that SCRIPT_CONSOLE keeps it in. */
function readConsole(vm: QuickJSContext, written: QuickJSHandle): ScriptConsole | undefined {
  const read = (name: string) => vm.getProp(written, name).consume(vm.dump);
  try {
    return { entries: JSON.parse(`[${read("entries")}]`), leftOut: { debug: read("debug"), warn: read("warn") } };
  } catch {
    // A script that filled the memory can leave no room to read it.
    return undefined;
  }
}

/**
 * `interpreter` loads QuickJS: from the package's own files, or as a phone's worker does it. `isFull` says whether the
 * interpreter has no memory left, not even for the error that says so: it throws null or an empty text in its place.
 */
export async function runScriptInSandbox(
  input: ScriptInput,
  interpreter: () => Promise<QuickJSWASMModule> = getQuickJS,
  isFull = () => false,
): Promise<ScriptAnswer> {
  const before = [
    `"use strict";`,
    `const args = JSON.parse(${JSON.stringify(input.argsJson)});`,
    `const context = JSON.parse(${JSON.stringify(input.contextJson)});`,
    `JSON.stringify((function() {`,
  ];
  let quickJs: QuickJSWASMModule;
  try {
    quickJs = await interpreter();
  } catch (error) {
    const reason = (error instanceof Error && error.stack) || String(error);
    return { ok: false, error: "The script interpreter did not load", reason };
  }
  let console: ScriptConsole | undefined;
  let full = false;
  try {
    const source = [...before, input.scriptBody, `}).call(undefined));`].join("\n");
    const serialized = Scope.withScope((scope) => {
      const vm = scope.manage(quickJs.newContext());
      const written = scope.manage(vm.newObject(vm.null));
      vm.setProp(written, "entries", scope.manage(vm.newString("")));
      for (const level of ["debug", "warn"]) vm.setProp(written, level, scope.manage(vm.newNumber(0)));
      vm.setProp(vm.global, "written", written);
      vm.unwrapResult(vm.evalCode(SCRIPT_CONSOLE, "console.js")).dispose();
      vm.runtime.setInterruptHandler(shouldInterruptAfterDeadline(input.deadline));
      vm.runtime.setMemoryLimit(MEMORY_LIMIT_BYTES);
      vm.runtime.setMaxStackSize(STACK_LIMIT_BYTES);
      try {
        const result = vm.evalCode(source, "eval.js");
        // Without the limit, so that copying what came of it does not go over it.
        vm.runtime.setMemoryLimit(-1);
        if (result.error) throw vm.dump(scope.manage(result.error));
        return vm.dump(scope.manage(result.value));
      } finally {
        full = isFull();
        console = readConsole(vm, written);
      }
    });
    return { ok: true, value: typeof serialized === "string" ? JSON.parse(serialized) : { result: "OK" }, console };
  } catch (error) {
    // The interpreter's own error, such as too many calls inside each other. Its other lines are about its files.
    if (error instanceof Error) return { ok: false, error: error.message.split("\n", 1)[0]!, console };
    const noRoomForError = (error === null || error === "") && full;
    return { ok: false, error: noRoomForError ? OUT_OF_MEMORY : describeThrown(error, input, before.length), console };
  }
}
