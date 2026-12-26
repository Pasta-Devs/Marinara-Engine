// @ts-check
// Custom tools that run a script (#11602): one for each way a script ends, with what the computer's Engine answers. The
// Node regression (scripts/regressions/agents/custom-tool-script-isolation.regression.ts) holds the computer's runner and
// the phone's to these answers. The checks of the apps run them on the phone's own core through a chat, whose stand-in
// provider calls the tool (runScriptCases()): emulator-core.mjs on Android, ios-interface.mjs on the iPhone.
import assert from "node:assert/strict";

/** What the model gives each tool. */
export const SCRIPT_ARGS = { x: 2, y: 3 };
/** CUSTOM_TOOL_TIMEOUT_MS's default, which a phone has no way to change. */
const PHONE_DEADLINE_MS = 60_000;
/** Far more than a health check takes, on a slow emulator too, and far less than the script that never ends. */
const HEALTH_DEADLINE_MS = 10_000;

/** What a script may not find: the network, files, the page and the host's timers. */
const OUTSIDE = [
  ...["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "WebAssembly", "Worker", "importScripts", "postMessage"],
  ...["setTimeout", "setInterval", "queueMicrotask", "process", "require", "indexedDB", "caches", "navigator"],
  ...["document", "window", "self", "location"],
];

/** @type {Array<{ name: string, what: string, script: string, success: boolean, answer: (deadlineMs: number) => unknown }>} */
export const SCRIPT_CASES = [
  {
    name: "qc_value",
    what: "a value",
    script: `return { sum: args.x + args.y, found: ${JSON.stringify(OUTSIDE)}.filter((name) => name in globalThis) };`,
    success: true,
    answer: () => ({ sum: 5, found: [] }),
  },
  {
    // The interpreter throws a plain object, which the runner writes as text.
    name: "qc_throws",
    what: "a script that throws",
    script: 'throw new Error("no such city");',
    success: false,
    answer: () => ({ error: "Script error: [object Object]" }),
  },
  {
    name: "qc_memory",
    what: "a script over the memory limit",
    script: 'return "x".repeat(40_000_000).length;',
    success: false,
    answer: () => ({ error: "Script error: [object Object]" }),
  },
  {
    name: "qc_no_json",
    what: "a result that is not JSON",
    script: "return () => 1;",
    success: true,
    answer: () => ({ result: "OK" }),
  },
  {
    name: "qc_endless",
    what: "a script that never ends",
    script: "while (true) {}",
    success: false,
    answer: (deadlineMs) => ({ error: `Script error: Script exceeded ${deadlineMs}ms timeout` }),
  },
];

/** How many arrays of 1 MB a script gets before it is out of memory. */
export const HELD_SCRIPT = `let all = [];
  try { while (true) all.push(new Uint8Array(1e6)); }
  catch (error) { const held = all.length; all = null; return { held, ended: String(error) }; }`;
/**
 * The limit is 32 MiB, and the interpreter has a little over it for itself. A computer's Engine is not held to this: its
 * interpreter counts 8 bytes for an array of any size.
 * @param {any} answer
 */
export function assertHeld({ held, ended }) {
  assert.equal(ended, "InternalError: out of memory");
  assert.ok(held >= 30 && held <= 38, `a script held ${held} MB`);
}

/**
 * The tool that a stand-in provider has to call: the user's last message names it as "[use <tool>]", and its result is
 * not in the request yet.
 * @param {{ messages?: Array<{ role?: string, content?: unknown }> }} body the provider's request
 */
export function toolToCall({ messages = [] }) {
  const last = messages.findLastIndex((message) => message.role === "user");
  if (messages.slice(last).some((message) => message.role === "tool")) return undefined;
  return /.*\[use (\w+)\]/su.exec(JSON.stringify(messages[last]?.content ?? ""))?.[1];
}

/** The provider's streamed answer that calls the tool. @param {string} name */
export const toolCallEvents = (name) =>
  [
    {
      delta: {
        tool_calls: [
          {
            index: 0,
            id: `call_${name}`,
            type: "function",
            function: { name, arguments: JSON.stringify(SCRIPT_ARGS) },
          },
        ],
      },
      finish_reason: null,
    },
    { delta: {}, finish_reason: "tool_calls" },
  ].map((choice) => `data: ${JSON.stringify({ choices: [{ index: 0, ...choice }] })}\n\n`);

/** @typedef {(method: string, path: string, json?: unknown) => Promise<{ status: number, json: any }>} Api */

/** Whether the core runs scripts. @param {Api} api */
export const scriptsOn = async (api) =>
  (await api("GET", "/api/custom-tools/capabilities")).json.scriptExecutionEnabled;

/** Script tools are off on a new phone, and the refusal names the switch in Settings; then turns that on. @param {Api} api */
export async function turnScriptsOn(api) {
  assert.equal(await scriptsOn(api), false, "script tools are off until a person turns them on");
  const { name, what, script } = SCRIPT_CASES[0];
  const tool = { name, description: what, executionType: "script", scriptBody: script };
  const refused = await api("POST", "/api/custom-tools", tool);
  assert.equal(refused.status, 403, JSON.stringify(refused.json));
  assert.match(refused.json.error, /Run custom script tools in Settings, under Advanced/u);
  assert.doesNotMatch(refused.json.error, /\.env/u);
  const saved = await api("PUT", "/api/admin/phone-switches", { customToolScripts: true });
  assert.deepEqual([saved.status, saved.json.customToolScripts], [200, true], JSON.stringify(saved.json));
  assert.equal(await scriptsOn(api), true, "on at once");
}

/**
 * Runs each case on a phone's core, in a chat of its own. Script tools have to be on.
 * @param {object} core
 * @param {Api} core.api
 * @param {(body: object) => Promise<string>} core.generate POST /api/generate, read to its end
 * @param {string} core.connectionId the stand-in provider's
 * @param {string} core.characterId
 * @param {(text: string) => void} core.note
 */
export async function runScriptCases({ api, generate, connectionId, characterId, note }) {
  const cases = [
    ...SCRIPT_CASES,
    { name: "qc_held", what: "how much a script may hold", script: HELD_SCRIPT, success: true, answer: undefined },
    // Once more, with the endless script's worker ended: the next one runs as the first did.
    { ...SCRIPT_CASES[0], name: "qc_value_again" },
  ];
  /** @param {string} method @param {string} path @param {unknown} json */
  const made = async (method, path, json) => {
    const answer = await api(method, path, json);
    assert.equal(answer.status, 200, `${method} ${path}: ${JSON.stringify(answer.json)}`);
    return answer.json;
  };
  const ids = [];
  for (const { name, what, script } of cases) {
    const tool = { name, description: what, executionType: "script", scriptBody: script };
    ids.push((await made("POST", "/api/custom-tools", tool)).id);
  }
  const chat = await made("POST", "/api/chats", {
    name: "Scripts",
    mode: "roleplay",
    characterIds: [characterId],
    connectionId,
  });
  await made("PATCH", `/api/chats/${chat.id}/metadata`, {
    enableTools: true,
    activeToolIds: cases.map(({ name }) => name),
  });

  /** @type {Record<string, { ms: number, answer: unknown, healthChecks: number, healthWorstMs: number }>} */
  const report = {};
  for (const { name, what, success, answer } of cases) {
    const started = Date.now();
    let running = true;
    const reply = generate({ chatId: chat.id, userMessage: `[use ${name}]` }).finally(() => (running = false));
    // The core has to answer everything else meanwhile, a script that never ends included.
    let healthChecks = 0;
    let healthWorstMs = 0;
    while (running) {
      const asked = Date.now();
      const late = new Promise((resolve) => void setTimeout(resolve, HEALTH_DEADLINE_MS).unref());
      const health = await Promise.race([api("GET", "/api/health"), late.then(() => null)]);
      assert.equal(health?.status, 200, `${name}: the core answers a health check in ${HEALTH_DEADLINE_MS} ms`);
      healthChecks += 1;
      healthWorstMs = Math.max(healthWorstMs, Date.now() - asked);
      await Promise.race([reply, new Promise((resolve) => setTimeout(resolve, 500))]);
    }
    const events = (await reply)
      .split("\n\n")
      .filter((block) => block.startsWith("data: {"))
      .map((block) => JSON.parse(block.slice("data: ".length)));
    const ms = Date.now() - started;
    const result = events.find((event) => event.type === "tool_result")?.data;
    assert.ok(result, `${name}: no tool result in ${JSON.stringify(events).slice(0, 2_000)}`);
    const said = JSON.parse(result.result);
    note(`${what}: ${JSON.stringify(said)} after ${ms} ms (${healthChecks} health checks, worst ${healthWorstMs} ms)`);
    assert.equal(result.name, name);
    assert.equal(result.success, success, `${name}: ${result.result}`);
    if (answer) assert.deepEqual(said, answer(PHONE_DEADLINE_MS), name);
    else assertHeld(said);
    report[name] = { ms, answer: said, healthChecks, healthWorstMs };
  }
  assert.ok(report.qc_endless.ms < PHONE_DEADLINE_MS + 10_000, "the endless script ended at its deadline");
  for (const id of ids) assert.equal((await api("DELETE", `/api/custom-tools/${id}`)).status, 204);
  return report;
}
