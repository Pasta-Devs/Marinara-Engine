import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { format } from "node:util";
import { Worker } from "node:worker_threads";
import { assertHeld, HELD_SCRIPT, SCRIPT_ARGS, SCRIPT_CASES } from "../../../mobile/scripts/script-cases.mjs";
import { logger } from "../../../packages/server/src/lib/logger.js";
import { executeCustomToolScript } from "../../../packages/server/src/platform/custom-tool-script.js";
import { executeCustomToolScript as onPhone } from "../../../packages/server/src/platform-web/custom-tool-script.js";
import { provideScriptWorker, type ScriptWorker } from "../../../packages/server/src/platform-web/script-worker.js";
import type { ScriptConsole } from "../../../packages/server/src/services/tools/custom-tool-script-console.js";
import { runScriptWorker } from "../../../packages/server/src/services/tools/custom-tool-script-deadline.js";
import { runScriptInSandbox } from "../../../packages/server/src/services/tools/custom-tool-script-sandbox.js";
import type { CustomToolCall } from "../../../packages/server/src/services/tools/custom-tool-stats.js";
import { executeToolCalls, type CustomToolDef } from "../../../packages/server/src/services/tools/tool-executor.js";
import { buildScriptWorker, SCRIPT_WASM_FILE, SCRIPT_WORKER_FILE } from "../../build-web-core.mjs";

process.env.CUSTOM_TOOL_SCRIPT_ENABLED = "true";
process.env.CUSTOM_TOOL_TIMEOUT_MS = "1000";

function tool(scriptBody: string): CustomToolDef {
  return {
    name: "isolated_script",
    executionType: "script",
    webhookUrl: null,
    staticResult: null,
    scriptBody,
    includeHiddenContext: true,
    validateArguments: () => null,
  };
}

const call = {
  id: "call-1",
  type: "function" as const,
  function: { name: "isolated_script", arguments: JSON.stringify({ value: 7 }) },
};

const [success] = await executeToolCalls([call], {
  customTools: [tool("return { result: args.value, context: context.allowed };")],
  hiddenContext: { allowed: "yes" },
});
assert.equal(success?.success, true);
assert.deepEqual(JSON.parse(success?.result ?? "{}"), { result: 7, context: "yes" });

process.env.CUSTOM_TOOL_TIMEOUT_MS = "100";
const started = Date.now();
const [timedOut] = await executeToolCalls([call], {
  customTools: [tool("while (true) {}")],
});
assert.equal(timedOut?.success, false);
assert.match(timedOut?.result ?? "", /timeout/u);
assert.ok(Date.now() - started < 2_000, "a script loop must be terminated outside the server thread");

process.env.CUSTOM_TOOL_TIMEOUT_MS = "1000";
const [escapeAttempt] = await executeToolCalls([call], {
  customTools: [
    tool(`
      let escaped = false;
      try {
        escaped = globalThis.constructor.constructor("return typeof process !== 'undefined'")();
      } catch {}
      return { escaped, processType: typeof process, requireType: typeof require };
    `),
  ],
});
assert.equal(escapeAttempt?.success, true);
assert.deepEqual(JSON.parse(escapeAttempt?.result ?? "{}"), {
  escaped: false,
  processType: "undefined",
  requireType: "undefined",
});

// Each way a script ends, on the computer's runner and on the phone's (#11602): the same answers.
const DEADLINE_MS = 1000;
for (const { name, script, success, answer } of SCRIPT_CASES) {
  const [ended] = await executeToolCalls(
    [{ ...call, function: { name: "isolated_script", arguments: JSON.stringify(SCRIPT_ARGS) } }],
    { customTools: [tool(script)] },
  );
  assert.equal(ended?.success, success, `${name}: ${ended?.result}`);
  assert.deepEqual(JSON.parse(ended?.result ?? ""), answer(DEADLINE_MS), name);
}

// What a failing script's answer says (#11646): the script's own error with its line in the script as the person wrote it,
// or a sentence. Each is [what fails, the script, what the answer says].
type FailingScript = [name: string, script: string, says: string | RegExp];
/** On the computer's runner and on the phone's. */
const FAILING_SCRIPTS: FailingScript[] = [
  ["an error", 'throw new Error("no such city");', "Error: no such city (line 1)"],
  ["a misspelled name", "const city = args.x;\nreturn nope;", "ReferenceError: 'nope' is not defined (line 2)"],
  ["syntax, first line", "const = 1;\nreturn 2;", "SyntaxError: variable name expected (line 1)"],
  ["syntax, a later line", "const a = 1;\r\n\r\nconst = 2;\r\n", "SyntaxError: variable name expected (line 3)"],
  ["a brace left open", "if (args.x) {\n  return 1;", /^SyntaxError: .+ \(line 2, the end of the script\)$/u],
  ["a thrown text", 'throw "no such city";', "no such city"],
  ["an object without a message", "throw { code: 404 };", 'The script threw {"code":404}'],
  // The interpreter's copy of a promise holds what the promise came to, which JSON may not take.
  ["a promise of a BigInt", "throw (async () => 1n)();", "The script threw an object that is not an error"],
  [
    "a result that is not JSON",
    "const a = {};\na.a = a;\nreturn a;",
    "The script's result cannot be turned into JSON: TypeError: circular reference",
  ],
  ["too much memory", 'const a = 1;\nreturn "x".repeat(40_000_000).length;', "The script ran out of memory (line 2)"],
  // A computer has the error with its place. On a phone there is no memory left for it.
  [
    "too much memory, in small pieces",
    "const all = []; while (true) all.push({ i: all.length });",
    /^The script ran out of memory( \(line 1\))?$/u,
  ],
  [
    "calls without end",
    "const f = () => f();\nreturn f();",
    /^(Maximum call stack size exceeded|InternalError: stack overflow \(line 1\))$/u,
  ],
];
/** In the sandbox alone, which both runners use: what else a script can throw. */
const ODD_ERRORS: FailingScript[] = [
  [
    "a function's own line",
    "const f = () => {\n  return nope;\n};\nreturn f();",
    "ReferenceError: 'nope' is not defined (line 2)",
  ],
  ["an error inside a built-in", '\n\nJSON.parse("{");', "SyntaxError: expecting property name (line 3)"],
  // The interpreter's place for this one is the call before it.
  [
    "a missing value taken apart",
    "const a = Math.max(1, 2);\nconst { b } = args.nope;",
    "TypeError: cannot convert to object (line 1 or later)",
  ],
  ["an empty text", 'throw "";', 'The script threw ""'],
  ["a number", "throw 42;", "The script threw 42"],
  ["null", "throw null;", "The script threw null"],
  ["undefined", "throw undefined;", "The script threw undefined"],
  ["an object without JSON", "const a = {};\na.a = a;\nthrow a;", "The script threw an object that is not an error"],
  [
    "a message of another type",
    'const e = new Error("x");\ne.message = { code: 404 };\nthrow e;',
    'Error: {"code":404} (line 1)',
  ],
  ["a message that is zero", 'const e = new Error("x");\ne.message = 0;\nthrow e;', "Error: 0 (line 1)"],
  ["a message that is null", 'const e = new Error("x");\ne.message = null;\nthrow e;', "Error: null (line 1)"],
  [
    "an object whose message says nothing",
    'throw { message: null, error: "no such city" };',
    'The script threw {"message":null,"error":"no such city"}',
  ],
  ["a message that is a BigInt", 'const e = new Error("x");\ne.message = 1n;\nthrow e;', /^The script threw /u],
  ["an object with a BigInt", "throw { code: 1n };", "The script threw an object that is not an error"],
  [
    "a message that throws",
    'const e = new Error("x");\nObject.defineProperty(e, "message", { get() { throw 1; } });\nthrow e;',
    "Error (line 1)",
  ],
  ["a very long message", 'throw new Error("🎲".repeat(500_000));', `Error: ${"🎲".repeat(993)}… (line 1)`],
  ["a place the script made up", 'const e = new Error("x");\ne.stack = "at f (eval.js:999:1)";\nthrow e;', "Error: x"],
  // The interpreter's own deadline has the words of the one that ends its worker from outside.
  ["too much time", "while (true) {}", "Script exceeded 1000ms timeout"],
];
function assertSays(error: unknown, says: string | RegExp, name: string) {
  if (typeof says === "string") assert.equal(error, says, name);
  else assert.match(String(error), says, name);
}
process.env.CUSTOM_TOOL_TIMEOUT_MS = "60000";
for (const [name, script, says] of FAILING_SCRIPTS) {
  const [failed] = await executeToolCalls([call], { customTools: [tool(script)] });
  assert.equal(failed?.success, false, name);
  const { error } = JSON.parse(failed?.result ?? "");
  assert.match(error, /^Script error: /u, name);
  assertSays(error.slice("Script error: ".length), says, name);
}
const inSandbox = (scriptBody: string, timeoutMs = 1000) => ({
  scriptBody,
  argsJson: "{}",
  contextJson: "null",
  timeoutMs,
  deadline: Date.now() + timeoutMs,
});
for (const [name, scriptBody, says] of ODD_ERRORS) {
  const answer = await runScriptInSandbox(inSandbox(scriptBody));
  assertSays(!answer.ok && answer.error, says, name);
}
// An interpreter that does not load names none of the Engine's files in the answer. The reason is for the log.
const missing = () => Promise.reject(new Error("ENOENT: no such file or directory, open '/srv/engine/quickjs.wasm'"));
const { reason, ...notLoaded } = (await runScriptInSandbox(inSandbox("return 1;"), missing)) as { reason?: string };
assert.deepEqual(notLoaded, { ok: false, error: "The script interpreter did not load" });
assert.match(reason ?? "", /^Error: ENOENT: no such file or directory, open '\/srv\/engine\/quickjs\.wasm'/u);

// What a script writes to its console (#12108): each is [what it writes, the script, the entries, how many were left out].
type ConsoleScript = [name: string, script: string, entries: string[], leftOut?: Partial<ScriptConsole["leftOut"]>];
const FILLED = Array.from({ length: 20 }, (_, index) => `debug: ${index}`);
/** On the computer's runner and on the phone's. */
const CONSOLE_SCRIPTS: ConsoleScript[] = [
  ["nothing", "return 1;", []],
  [
    "each method",
    'console.log("a", { b: [1] }, 2); console.info("i"); console.debug("d"); console.warn("w"); console.error("e");',
    ['debug: a {"b":[1]} 2', "debug: i", "debug: d", "warn: w", "warn: e"],
  ],
  ["something, and throws", 'console.log("a");\nthrow new Error("x");', ["debug: a"]],
  ["something, and calls without end", 'console.log("a"); const f = () => f(); return f();', ["debug: a"]],
  [
    "something, and fills the memory for good",
    'console.log("a"); globalThis.all = []; while (true) all.push({ i: all.length });',
    ["debug: a"],
  ],
  [
    "too many entries",
    "for (let i = 0; i < 25; i += 1) console.log(i); console.error(1);",
    FILLED,
    { debug: 5, warn: 1 },
  ],
  [
    "long entries",
    'console.log("x".repeat(512)); console.log("x".repeat(513)); console.log("x".repeat(9e6)); console.log({ x: "x".repeat(9e6) }, 1);',
    [`debug: ${"x".repeat(512)}`, ...Array(2).fill(`debug: ${"x".repeat(511)}…`), `debug: {"x":"${"x".repeat(505)}…`],
  ],
  [
    "values without JSON",
    `const round = {}; round.round = round;
     console.log(round, 1n, { big: 1n }, { get x() { throw 1; } }, new Proxy({}, { ownKeys() { throw 1; } }));
     console.log(undefined, null, NaN, Symbol("s"), () => 1, new TypeError("bad"));
     console.log(); console.log("a\\0b"); console.log({ toJSON() { console.log("inner"); } });`,
    [
      "debug: (an object that cannot be shown as JSON) 1".concat(" (an object that cannot be shown as JSON)".repeat(3)),
      "debug: undefined null NaN symbol function TypeError: bad",
      ...["debug: ", "debug: a\0b", "debug: inner", "debug: object"],
    ],
  ],
  [
    "something with everything replaced",
    `Array.prototype.push = Array.prototype.join = JSON.stringify = String.prototype.slice = () => "y".repeat(5000);
     Function.prototype.call = Function.prototype.apply = Function.prototype.bind = Reflect.apply = () => "y".repeat(5000);
     Object.prototype.toJSON = String.prototype.toJSON = () => "y".repeat(5000);
     for (const name of ["level", "text", "entries", "debug", "warn", "written"])
       Object.defineProperty(Object.prototype, name, { get: () => "y", set() { throw 1; } });
     try { console.log = 1; } catch {}
     try { console.log.call(); } catch {}
     Array.prototype[Symbol.iterator] = () => { throw 1; };
     Object.freeze = globalThis.Object = globalThis.Error = globalThis.String = null;
     for (let i = 0; i < 25; i += 1) console.log(i);`,
    FILLED,
    { debug: 5 },
  ],
];
const said = ({ entries, leftOut }: ScriptConsole) => ({
  entries: entries.map(({ level, text }) => `${level}: ${text}`),
  leftOut,
});
async function assertWrites([name, script, entries, leftOut]: ConsoleScript, run: typeof onPhone) {
  let written: ScriptConsole | undefined;
  await run(script, {}, undefined, 60_000, (output) => (written = output)).catch(() => undefined);
  assert.deepEqual(said(written!), { entries, leftOut: { debug: 0, warn: 0, ...leftOut } }, name);
}
for (const script of CONSOLE_SCRIPTS) await assertWrites(script, executeCustomToolScript);
// The interpreter's own deadline leaves what the script wrote before it, and the worker is ended after that.
const outOfTime = await runScriptInSandbox(inSandbox('console.log("a"); while (true) {}', 100));
assert.deepEqual(outOfTime, {
  ok: false,
  error: "Script exceeded 100ms timeout",
  console: { entries: [{ level: "debug", text: "a" }], leftOut: { debug: 0, warn: 0 } },
});
let late: ScriptConsole | undefined;
const lateAnswer = runScriptWorker(
  "",
  {},
  undefined,
  100,
  (output) => (late = output),
  ({ deadline }, { answered }) => {
    setTimeout(() => answered(outOfTime), deadline - Date.now() + 50);
    return { terminate() {} };
  },
);
await assert.rejects(lateAnswer, /^Error: Script exceeded 100ms timeout$/u);
assert.deepEqual(late, outOfTime.console);
// Whatever a worker says, the host holds it to the limits.
let bounded: ScriptConsole | undefined;
const flood = [null, { level: "fatal", text: 1 }, ...Array(1_000).fill({ level: "warn", text: "🎲".repeat(9_000) })];
await runScriptWorker(
  "",
  {},
  undefined,
  100,
  (output) => (bounded = output),
  (_, { answered }) => {
    setImmediate(answered, { ok: true, value: 1, console: { entries: flood, leftOut: { debug: -1, warn: "many" } } });
    return { terminate() {} };
  },
);
assert.deepEqual(said(bounded!), {
  entries: ["debug: ", "debug: ", ...Array(18).fill(`warn: ${"🎲".repeat(255)}…`)],
  leftOut: { debug: 0, warn: 0 },
});

// The server's log gets one line for each level, and a failure keeps the entries. The model gets neither.
const consoleLogged: string[] = [];
const recorded: CustomToolCall[] = [];
const { debug: logDebug, warn: logWarn } = logger;
for (const level of ["debug", "warn"] as const)
  logger[level] = ((...line: unknown[]) =>
    void consoleLogged.push(`${level} ${format(...line)}`)) as typeof logger.debug;
const writes = 'console.log("whisper", args);\nconsole.info("two\\nlines");\nconsole.error("whisper too");\n';
try {
  const results = [];
  for (const end of ["return { ok: true };", 'return { error: "refused" };', 'throw new Error("x");'])
    results.push(
      ...(await executeToolCalls([call], {
        customTools: [tool(writes + end)],
        recordCustomToolCall: (one) => recorded.push(one),
      })),
    );
  assert.deepEqual(
    results.map(({ result }) => JSON.parse(result)),
    [{ ok: true }, { error: "refused" }, { error: "Script error: Error: x (line 4)" }],
  );
  assert.doesNotMatch(JSON.stringify(results), /whisper/u);
} finally {
  Object.assign(logger, { debug: logDebug, warn: logWarn });
}
const consoleLines = [
  'debug [custom-tools] Console of isolated_script: whisper {"value":7} | two lines',
  "warn [custom-tools] Console of isolated_script: whisper too",
];
assert.deepEqual(
  consoleLogged.filter((line) => /whisper/u.test(line)),
  [...consoleLines, ...consoleLines, ...consoleLines],
);
assert.deepEqual(
  recorded.map(({ failure }) => failure?.console),
  [undefined, ...Array(2).fill('whisper {"value":7}\ntwo\nlines\nwhisper too')],
);

delete process.env.CUSTOM_TOOL_SCRIPT_ENABLED;
const [switchedOff] = await executeToolCalls([call], { customTools: [tool("return 1;")] });
assert.deepEqual(JSON.parse(switchedOff?.result ?? ""), {
  error:
    "Script custom tools are disabled. Set CUSTOM_TOOL_SCRIPT_ENABLED=true to enable trusted isolated script tools.",
});

/**
 * The phone's web worker as far as Node can be one: the file the app ships, in a thread with a worker's names, which gets
 * the interpreter's file from beside it.
 */
const WORKER_NAMES = `
  const { parentPort } = require("node:worker_threads");
  const { readFileSync } = require("node:fs");
  const { fileURLToPath } = require("node:url");
  globalThis.self = globalThis;
  globalThis.fetch = async (url) => {
    parentPort.postMessage({ asked: String(url) });
    return new Response(readFileSync(fileURLToPath(url)), { headers: { "content-type": "application/wasm" } });
  };
  globalThis.postMessage = (data) => parentPort.postMessage({ data });
  import(process.argv[2]).then(() => parentPort.on("message", (data) => globalThis.onmessage({ data })));
`;
const folder = mkdtempSync(join(realpathSync(tmpdir()), "phone-script-worker-"));
const fileOf = (name: string) => pathToFileURL(join(folder, name)).href;
const threads: Worker[] = [];
const asked = new Set<string>();
function startThread(): ScriptWorker {
  const thread = new Worker(WORKER_NAMES, { eval: true, argv: [fileOf(SCRIPT_WORKER_FILE)] });
  threads.push(thread);
  const worker: ScriptWorker = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => thread.postMessage(message),
    terminate: () => void thread.terminate(),
  };
  thread.on("message", (message: { data?: unknown; asked?: string }) =>
    message.asked ? asked.add(message.asked) : worker.onmessage?.({ data: message.data }),
  );
  thread.on("error", ({ message }: Error) => worker.onerror?.({ message, preventDefault() {} }));
  return worker;
}

try {
  const built = await buildScriptWorker();
  writeFileSync(join(folder, SCRIPT_WORKER_FILE), built.text);
  writeFileSync(join(folder, SCRIPT_WASM_FILE), built.wasm);
  let start = startThread;
  provideScriptWorker(() => start());

  const runOnPhone = (script: string, timeoutMs: number) => onPhone(script, SCRIPT_ARGS, { allowed: "yes" }, timeoutMs);
  for (const { name, script, success, answer } of SCRIPT_CASES) {
    // The first start of a thread takes longer on a busy machine, so only the endless script gets the short deadline.
    const deadlineMs = name === "qc_endless" ? DEADLINE_MS : 60_000;
    const ended = await runOnPhone(script, deadlineMs).then(
      (value) => ({ success: true, value }),
      (error: Error) => ({ success: false, value: { error: `Script error: ${error.message}` } }),
    );
    assert.deepEqual(ended, { success, value: answer(deadlineMs) }, `${name} on a phone`);
  }
  for (const [name, script, says] of FAILING_SCRIPTS) {
    const error = await runOnPhone(script, 60_000).then(
      () => assert.fail(`${name} on a phone: no error`),
      ({ message }: Error) => message,
    );
    assertSays(error, says, `${name} on a phone`);
  }
  for (const script of CONSOLE_SCRIPTS) await assertWrites(script, onPhone);
  assert.deepEqual(await runOnPhone("return { context, args };", 60_000), {
    context: { allowed: "yes" },
    args: SCRIPT_ARGS,
  });
  assert.deepEqual([...asked], [fileOf(SCRIPT_WASM_FILE)], "the worker loads the interpreter's file and nothing else");
  assertHeld(await runOnPhone(HELD_SCRIPT, 60_000));
  // Filled with small pieces, there is no memory left for the error, and the answer says so all the same.
  const pieces = "const all = []; while (true) all.push({ i: all.length });";
  await assert.rejects(runOnPhone(pieces, 60_000), /^Error: The script ran out of memory$/u);
  // A script that throws null itself keeps that, however much it holds.
  const nullThrown = "const held = new Uint8Array(27 * 2 ** 20); throw null;";
  await assert.rejects(runOnPhone(nullThrown, 60_000), /^Error: The script threw null$/u);

  // Nor does one that filled the memory before, caught that and let go of what it held.
  const filled =
    "const fill = () => { const all = []; while (true) all.push({ i: all.length }); };\ntry { fill(); } catch {}\n";
  for (const thrown of ["0", "false", "undefined"])
    await assert.rejects(runOnPhone(`${filled}throw ${thrown};`, 60_000), {
      message: `The script threw ${thrown}`,
    });

  // WebKit's terminate() does not stop a worker inside one long step of the interpreter, which calls nothing outside:
  // without it, the worker still ends by itself.
  const stuck = startThread();
  const byItself = new Promise<unknown>((resolve) => (stuck.onmessage = ({ data }) => resolve(data)));
  const stuckScript = 'return Array(2 ** 32 - 1).join("").length;';
  stuck.postMessage(inSandbox(stuckScript, 200));
  assert.match(JSON.stringify(await byItself), /^\{"ok":false,"error":"The script's time is over/u);
  stuck.terminate();

  // Without the interpreter's file, the answer has no word of it and the server's log has the reason.
  rmSync(join(folder, SCRIPT_WASM_FILE));
  const logged: string[] = [];
  const logError = logger.error;
  logger.error = ((...line: unknown[]) => void logged.push(format(...line))) as typeof logger.error;
  try {
    await assert.rejects(runOnPhone("return 1;", 60_000), /^Error: The script interpreter did not load$/u);
  } finally {
    logger.error = logError;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0]!, /interpreter did not load: RuntimeError: Aborted\(.*wasm failed/u);

  // An error of the worker's own ends the script with its words, and goes no further than the core.
  let kept = 0;
  let ended = 0;
  start = () => {
    const broken: ScriptWorker = { onmessage: null, onerror: null, postMessage() {}, terminate: () => void ended++ };
    setImmediate(() => broken.onerror?.({ message: "no such file", preventDefault: () => void kept++ }));
    return broken;
  };
  await assert.rejects(runOnPhone("return 1;", 60_000), /^Error: no such file$/u);
  assert.deepEqual([kept, ended], [1, 1]);
} finally {
  await Promise.all(threads.map((thread) => thread.terminate()));
  rmSync(folder, { recursive: true, force: true });
}

console.info("Custom tool script isolation regressions passed.");
