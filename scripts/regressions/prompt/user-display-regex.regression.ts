// Only Display and Both regex scripts on User Input run as the user's message is drawn, as in SillyTavern, so the
// saved message keeps the text as typed. Only "Change the saved message" scripts run as it is sent. A message sent
// before this change already holds its display scripts' rewrite: it carries no displayRegexAtRender flag and is
// drawn as saved, so the scripts are not applied twice. SillyTavern chats are imported as typed and take them.
// A pattern the safety check turns down runs in a worker, never on the page's own thread, and is stopped there when it
// takes too long (packages/client/src/lib/slow-regex.ts). A stand-in for the browser's Worker shows what it is asked.
import assert from "node:assert/strict";
import { findRegexMatches, isPatternSafe } from "../../../packages/shared/src/index.js";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.DISABLE_REQUEST_LOGGING = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const asked: { source: string; text: string }[] = [];
let workersEnded = 0;
/** Makes the worker that was busy last find its matches after all. */
let endLast = () => {};
/** Answers like workers/regex-matches.worker.ts. A run of a's keeps it busy for good. */
class StandInWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor() {
    queueMicrotask(() => this.onmessage?.({ data: "ready" }));
  }
  postMessage({ source, flags, text }: { source: string; flags: string; text: string }) {
    asked.push({ source, text });
    if (text.includes("aaaaaa")) return void (endLast = () => this.onmessage?.({ data: [] }));
    const data = structuredClone(findRegexMatches(text, new RegExp(source, flags)));
    queueMicrotask(() => this.onmessage?.({ data }));
  }
  terminate() {
    workersEnded += 1;
  }
}
(globalThis as { Worker?: unknown }).Worker = StandInWorker;
// Ten times as fast a clock, so a stop takes a tenth of a second.
const realNow = performance.now.bind(performance);
performance.now = () => realNow() * 10;
const { setInterval: realInterval, setTimeout: realTimeout } = globalThis;
globalThis.setInterval = ((run: () => void, ms = 0) => realInterval(run, ms / 10)) as typeof setInterval;
globalThis.setTimeout = ((run: () => void, ms = 0) => realTimeout(run, ms / 10)) as typeof setTimeout;

const { applyScripts, parseScript, parseScripts, regexReplacementSteps, userMessageTakesDisplayRegex } =
  await import("../../../packages/client/src/hooks/use-apply-regex.js");
const { RegexDrawings } = await import("../../../packages/client/src/lib/slow-regex.js");

const row = (applyMode: string, findRegex: string, replaceString: string) => ({
  id: `script-${applyMode}`,
  name: applyMode,
  enabled: "true",
  findRegex,
  replaceString,
  trimStrings: "[]",
  placement: '["user_input"]',
  flags: "g",
  promptOnly: "false",
  applyMode,
  targetCharacterIds: "[]",
  targetPromptPresetIds: "[]",
  order: 0,
  minDepth: null,
  maxDepth: null,
  createdAt: "",
  updatedAt: "",
});
const scripts = [row("display", "frown", "smile"), row("both", "grr", "hmm"), row("message", "teh", "the")].map(
  parseScript,
);

// Sending: only the saved-message script rewrites the text that is stored.
assert.equal(applyScripts("teh frown grr", scripts, "user_input", { sending: true }), "the frown grr");
// Drawing: Only Display and Both apply, the saved-message script does not run again.
assert.equal(applyScripts("teh frown grr", scripts, "user_input"), "teh smile hmm");
// Prompt: Both reaches the model, Only Display does not.
assert.equal(applyScripts("teh frown grr", scripts, "user_input", { promptOnly: true }), "teh frown hmm");

// Every message row reads the same fetched list, which is parsed once; the next fetch is parsed again.
const fetched = [row("display", "frown", "smile")];
const parsedOnce = parseScripts(fetched);
assert.equal(parseScripts(fetched), parsedOnce, "a second row gets the scripts already parsed");
assert.notEqual(parseScripts([...fetched]), parsedOnce, "a new fetch is parsed again");
assert.equal(applyScripts("frown", parsedOnce, "user_input"), "smile");

assert.equal(userMessageTakesDisplayRegex({ displayRegexAtRender: true }), true);
assert.equal(userMessageTakesDisplayRegex('{"displayRegexAtRender":true}'), true);
assert.equal(userMessageTakesDisplayRegex({}), false, "a message sent before the change is drawn as saved");
assert.equal(userMessageTakesDisplayRegex(null), false);

// ── Patterns the safety check turns down ──

/** One message on the page: what it shows each time it is drawn, until it has nothing left to wait for. */
async function drawn(
  text: string,
  script: ReturnType<typeof parseScript>,
  options: { live?: boolean; trial?: boolean; chatId?: string } = {},
) {
  let redraws = 0;
  const message = new RegexDrawings(() => void (redraws += 1));
  const show = () =>
    message.show({ place: "text", text, order: 0, inputs: [script], ...options }, () =>
      regexReplacementSteps(text, script),
    );
  const shown = [show()];
  for (let waits = 0; message.isWaiting("text") || redraws > 0; waits += 1) {
    assert.ok(waits < 1_000, "the message is drawn in the end");
    await new Promise((resolve) => realTimeout(resolve, 5));
    if (redraws === 0) continue;
    redraws = 0;
    shown.push(show());
  }
  return shown;
}
const LONG_RUN = "a".repeat(40);
const slow = parseScript(row("display", "(a+)+b", "<$1>"));
assert.equal(isPatternSafe(slow.findRegex), false);

assert.deepEqual(await drawn("frown", scripts[0]!), ["smile"], "a pattern the check accepts is drawn at once");
assert.equal(applyScripts("a cab", [slow], "user_input"), "a cab", "nothing waits where a text is made in one go");
assert.equal(applyScripts(`${LONG_RUN}!`, [slow], "user_input"), `${LONG_RUN}!`, "the page does not run it itself");
assert.equal(asked.length, 0, "and the worker is not asked");

assert.deepEqual(await drawn("a cab", slow), ["", "a c<a>"], "it is held back, then drawn with what the worker found");
assert.deepEqual(asked, [{ source: "(a+)+b", text: "a cab" }]);
assert.deepEqual(await drawn("a cab", slow), ["a c<a>"], "a chat that is opened again does not wait");
assert.equal(asked.length, 1);

// A slow text while the reply is written: left out until it is finished, when it gets another try.
const live = await drawn(`${LONG_RUN}1`, slow, { live: true });
assert.equal(live.at(-1), `${LONG_RUN}1`, "the reply shows without the script");
assert.equal(workersEnded, 1, "the worker that was too slow is ended");
assert.equal(asked.length, 2);
assert.equal((await drawn(`${LONG_RUN}1`, slow)).at(-1), `${LONG_RUN}1`);
assert.equal(asked.length, 3, "the finished reply asks once more");
// The editor's Live test does not count: the script was stopped twice there, and once in a chat.
await drawn(`${LONG_RUN}4`, slow, { trial: true });
await drawn(`${LONG_RUN}5`, slow, { trial: true });
workersEnded -= 2;
// Three finished texts that took too long, and the script is off. Changing it is another script.
await drawn(`${LONG_RUN}2`, slow);
assert.deepEqual(await drawn("another cab", slow), ["", "another c<a>"], "two stops leave it on");
await drawn(`${LONG_RUN}3`, slow);
assert.equal(workersEnded, 4);
asked.length = 0;
assert.deepEqual(await drawn("a third cab", slow), ["a third cab"], "three stops turn it off");
assert.equal(asked.length, 0);
const changed = parseScript(row("display", "(a+)+b+", "<$1>"));
assert.deepEqual(await drawn("a third cab", changed), ["", "a third c<a>"]);

// A saved reply starts with what was drawn while it was written. Another chat's reply with the same opening does not.
const opening = "Status: calm. ".repeat(20);
await drawn(`${opening}One cab`, changed, { live: true, chatId: "one" });
assert.deepEqual(await drawn(`${opening}Two cab`, changed, { chatId: "two" }), ["", `${opening}Two c<a>`]);
assert.deepEqual(await drawn(`${opening}One cab.`, changed, { chatId: "one" }), [
  `${opening}One c<a>`,
  `${opening}One c<a>.`,
]);

// Another name for the speaker draws the message again. A macro with a new value every time does not do so for ever.
asked.length = 0;
let speaker = () => "Mira";
let redraws = 0;
const named = parseScript(row("display", "(?:a+)+b", "{{char}}"));
const message = new RegexDrawings(() => void (redraws += 1));
const show = () =>
  message.show(
    { place: "text", text: "a cab", order: 0, inputs: [named], resolveMacros: () => speaker() },
    (resolveMacros) => regexReplacementSteps("a cab", named, resolveMacros),
  );
async function redrawnUntilDone() {
  show();
  for (let waits = 0; waits < 20; waits += 1) {
    await new Promise((resolve) => realTimeout(resolve, 2));
    if (redraws === 0) continue;
    redraws = 0;
    show();
  }
  return show();
}
assert.equal(await redrawnUntilDone(), "a cMira");
assert.equal(asked.length, 1);
speaker = () => "Juno";
assert.equal(await redrawnUntilDone(), "a cJuno");
assert.equal(asked.length, 2);
let roll = 0;
speaker = () => String((roll += 1));
await redrawnUntilDone();
assert.ok(asked.length <= 6, `asked ${asked.length} times`);

// WebKit can't end a busy worker, so its script waits. The texts it missed meanwhile are drawn again after that.
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)",
  },
});
const webkit = (await import(
  new URL("../../../packages/client/src/lib/slow-regex.ts?webkit", import.meta.url).href
)) as typeof import("../../../packages/client/src/lib/slow-regex.js");
assert.notEqual(webkit.RegexDrawings, RegexDrawings, "a page of its own");
workersEnded = 0;
let chatRedraws = 0;
const chat = new webkit.RegexDrawings(() => void (chatRedraws += 1));
chat.open();
const showInChat = (text: string, order: number) =>
  chat.show({ place: text, text, order, inputs: [slow] }, () => regexReplacementSteps(text, slow));
const showChat = () => [showInChat(LONG_RUN, 0), showInChat("one more cab", 1)];
showChat();
const settledChat = async () => {
  for (let waits = 0; chat.isWaiting(LONG_RUN) || chat.isWaiting("one more cab"); waits += 1) {
    assert.ok(waits < 200, "the chat is drawn in the end");
    await new Promise((resolve) => realTimeout(resolve, 5));
    showChat();
  }
  return showChat();
};
assert.deepEqual(await settledChat(), [LONG_RUN, "one more cab"], "the second message goes without the busy script");
assert.equal(workersEnded, 0);
chatRedraws = 0;
endLast();
assert.equal(workersEnded, 1);
assert.equal(chatRedraws, 1, "the chat is asked to draw again");
showChat();
assert.deepEqual(await settledChat(), [LONG_RUN, "one more c<a>"]);

Object.assign(globalThis, { setInterval: realInterval, setTimeout: realTimeout });
performance.now = realNow;

const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { importSTChat } = await import("../../../packages/server/src/services/import/st-chat.importer.js");

try {
  const db = await getDB();
  const chats = createChatsStorage(db);
  const chat = (await chats.create({ name: "Display regex fixture", mode: "roleplay", characterIds: [] }))!;
  const extraOf = (message: { extra: unknown } | null | undefined) =>
    (typeof message?.extra === "string" ? JSON.parse(message.extra) : message?.extra) as Record<string, unknown>;

  const sent = await chats.createMessage({ chatId: chat.id, role: "user", content: "teh frown" });
  assert.equal(extraOf(sent).displayRegexAtRender, true, "a new user message is saved as typed");
  const swipes = await chats.getSwipes(sent!.id);
  assert.equal(extraOf(swipes[0]).displayRegexAtRender, true, "its first swipe carries the flag too");
  const reply = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "frown" });
  assert.equal("displayRegexAtRender" in extraOf(reply), false, "AI replies are drawn through AI Output scripts");
  const copied = await chats.createMessage({
    chatId: chat.id,
    role: "user",
    content: "smile",
    extra: { displayRegexAtRender: false },
  });
  assert.equal(extraOf(copied).displayRegexAtRender, false, "an explicit flag is kept");

  const header = JSON.stringify({ user_name: "You", character_name: "Mari", create_date: "2026-01-01" });
  const sillyTavern = [
    header,
    JSON.stringify({ name: "You", is_user: true, mes: "teh frown", send_date: "2026-01-01T00:00:00.000Z" }),
  ].join("\n");
  const imported = (await importSTChat(sillyTavern, db, {})) as { chatId?: string };
  assert.ok(imported.chatId);
  const [importedUser] = await chats.listMessages(imported.chatId);
  assert.equal(extraOf(importedUser).displayRegexAtRender, true, "a SillyTavern message was saved as typed");

  const legacyExport = [
    header,
    JSON.stringify({
      name: "You",
      is_user: true,
      mes: "smile",
      send_date: "2026-01-01T00:00:00.000Z",
      extra: { marinara_role: "user" },
    }),
  ].join("\n");
  const reimported = (await importSTChat(legacyExport, db, {})) as { chatId?: string };
  assert.ok(reimported.chatId);
  const [legacyUser] = await chats.listMessages(reimported.chatId);
  assert.equal(
    "displayRegexAtRender" in extraOf(legacyUser),
    false,
    "an older Marinara message already holds its display rewrite",
  );
} finally {
  closeDB();
}

console.log("User display regex regression passed.");
