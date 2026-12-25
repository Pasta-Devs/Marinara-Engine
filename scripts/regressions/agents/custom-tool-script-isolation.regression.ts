import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { assertHeld, HELD_SCRIPT, SCRIPT_ARGS, SCRIPT_CASES } from "../../../mobile/scripts/script-cases.mjs";
import { executeCustomToolScript as onPhone } from "../../../packages/server/src/platform-web/custom-tool-script.js";
import { provideScriptWorker, type ScriptWorker } from "../../../packages/server/src/platform-web/script-worker.js";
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
  assert.deepEqual(await runOnPhone("return { context, args };", 60_000), {
    context: { allowed: "yes" },
    args: SCRIPT_ARGS,
  });
  assert.deepEqual([...asked], [fileOf(SCRIPT_WASM_FILE)], "the worker loads the interpreter's file and nothing else");
  assertHeld(await runOnPhone(HELD_SCRIPT, 60_000));
  // Filled with small pieces, there is no memory left for the error, which then has the same text.
  const pieces = "const all = []; while (true) all.push({ i: all.length });";
  await assert.rejects(runOnPhone(pieces, 60_000), /^Error: \[object Object\]$/u);
  // A script that throws null itself keeps that, however much it holds.
  await assert.rejects(runOnPhone("const held = new Uint8Array(27 * 2 ** 20); throw null;", 60_000), /^Error: null$/u);

  // WebKit's terminate() does not stop a worker inside one long step of the interpreter, which calls nothing outside:
  // without it, the worker still ends by itself.
  const stuck = startThread();
  const byItself = new Promise<unknown>((resolve) => (stuck.onmessage = ({ data }) => resolve(data)));
  const stuckScript = 'return Array(2 ** 32 - 1).join("").length;';
  stuck.postMessage({ scriptBody: stuckScript, argsJson: "{}", contextJson: "null", timeoutMs: 200 });
  assert.match(JSON.stringify(await byItself), /^\{"ok":false,"error":"The script's time is over/u);
  stuck.terminate();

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
