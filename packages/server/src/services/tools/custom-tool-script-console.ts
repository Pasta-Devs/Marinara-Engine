// The console of a custom tool's script (#12108): its limits, and the JavaScript that keeps what the script writes. That
// is for the person who wrote the tool: the tool executor puts it in the server's log and beside the tool's failure, and
// never in what the model reads.
//
// It stays inside the interpreter, which gets nothing of the host's to call, and is read when the script has ended, also
// by an error or its time limit (custom-tool-script-sandbox.ts). The host holds it to the limits once more
// (custom-tool-script-deadline.ts).

export const SCRIPT_CONSOLE_ENTRIES = 20;
export const SCRIPT_CONSOLE_ENTRY_LENGTH = 512;

/** The level in the server's log: `warn` for console.warn and console.error, `debug` for the others. */
export type ScriptConsoleLevel = "debug" | "warn";

export type ScriptConsole = {
  entries: Array<{ level: ScriptConsoleLevel; text: string }>;
  /** How many entries came after the last one that was kept. */
  leftOut: Record<ScriptConsoleLevel, number>;
};

/**
 * Runs before the script and declares its `console`, which keeps the entries in the object the global `written` holds. A
 * script can replace every built-in function, and give Object.prototype setters and a toJSON(). So this takes the
 * functions it calls beforehand, and what it keeps is text, numbers and objects without a prototype. An entry may be a
 * little too long here: the host cuts it, and sees by that where to put the "…".
 */
export const SCRIPT_CONSOLE = `"use strict";
const console = ((written) => {
  delete globalThis.written;
  const { Error, Object } = globalThis;
  const { stringify } = JSON;
  const slice = Function.prototype.call.bind(String.prototype.slice);
  const textOf = (value) => {
    // JSON has no word for undefined, NaN or a BigInt.
    if (Object(value) !== value && typeof value !== "symbol") return "" + value;
    try {
      // The JSON of an error is empty.
      return value instanceof Error ? "" + value : (stringify(value) ?? typeof value);
    } catch {
      return "(an object that cannot be shown as JSON)";
    }
  };
  written.entries = "";
  written.debug = written.warn = 0;
  let count = 0;
  const isFull = () => count >= ${SCRIPT_CONSOLE_ENTRIES};
  const write = (level) => (...values) => {
    let text = "";
    for (let i = 0; !isFull() && i < values.length && text.length <= ${SCRIPT_CONSOLE_ENTRY_LENGTH}; i += 1)
      text += (i ? " " : "") + slice(textOf(values[i]), 0, ${SCRIPT_CONSOLE_ENTRY_LENGTH + 1});
    // Asked again: a getter of a value can write to the console too.
    if (isFull()) written[level] += 1;
    else written.entries += (count++ ? "," : "") + stringify({ __proto__: null, level, text });
  };
  const [debug, warn] = [write("debug"), write("warn")];
  return Object.freeze({ log: debug, info: debug, debug, warn, error: warn });
})(globalThis.written);`;
