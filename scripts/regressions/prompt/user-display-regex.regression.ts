// Only Display and Both regex scripts on User Input run as the user's message is drawn, as in SillyTavern, so the
// saved message keeps the text as typed. Only "Change the saved message" scripts run as it is sent. A message sent
// before this change already holds its display scripts' rewrite: it carries no displayRegexAtRender flag and is
// drawn as saved, so the scripts are not applied twice. SillyTavern chats are imported as typed and take them.
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.DISABLE_REQUEST_LOGGING = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const { applyScripts, parseScript, parseScripts, userMessageTakesDisplayRegex } =
  await import("../../../packages/client/src/hooks/use-apply-regex.js");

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
