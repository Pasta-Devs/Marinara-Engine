import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rememberBoundedSetValue } from "../../../packages/client/src/lib/bounded-set.js";
import { makeTempStore } from "../fixtures/temp-store.js";
import playwrightConfig from "../../../playwright.config.js";

const boundedValues = new Set(["first", "second"]);
rememberBoundedSetValue(boundedValues, "third", 2);
assert.deepEqual([...boundedValues], ["second", "third"]);

rememberBoundedSetValue(boundedValues, "second", 2);
assert.deepEqual([...boundedValues], ["third", "second"]);

const playwrightWebServer = Array.isArray(playwrightConfig.webServer)
  ? playwrightConfig.webServer[0]
  : playwrightConfig.webServer;
assert.deepEqual(playwrightWebServer?.gracefulShutdown, { signal: "SIGTERM", timeout: 10_000 });

const generateRouteSource = readFileSync(
  new URL("../../../packages/server/src/routes/generate.routes.ts", import.meta.url),
  "utf8",
);

const reasoningRecoveryIndex = generateRouteSource.indexOf("const pastReasoning = collectPastReasoningMetadata(");
// The branch is keyed on the responder's attached tools, not enableChatTools: Game Mode attaches the dice tool
// without the chat's tool toggle being on.
const toolBranchIndex =
  /if \(\s*responderToolsAttached &&[^{}]*provider\.chatComplete/u.exec(generateRouteSource)?.index ?? -1;
assert.ok(reasoningRecoveryIndex >= 0 && reasoningRecoveryIndex < toolBranchIndex);
assert.match(
  generateRouteSource.slice(reasoningRecoveryIndex, toolBranchIndex),
  /collectPastReasoningMetadata\(\s*chatMessages,[\s\S]*scopedMessages[\s\S]*extra\.commandOnly === true/u,
);

// The reroll still saves the encrypted reasoning on the hidden anchor. In a room the
// anchor uses the transaction's store, while a solo reroll uses the chat store directly.
assert.match(
  generateRouteSource,
  /const persistAnchor = [^=]+=>\s*saveHiddenCommandAnchor\(store, \{[^}]*?encryptedReasoningItems,\s*\}\);\s*const anchoredMsg = await saveRerollSwipe\(\s*async \(\) => \{[^}]*?return persistAnchor\(chats\);/u,
);
const hiddenAnchorSource = readFileSync(
  new URL("../../../packages/server/src/routes/generate/hidden-command-anchor.ts", import.meta.url),
  "utf8",
);
assert.match(hiddenAnchorSource, /updateMessageExtra\(savedMsg\.id/u);
assert.match(hiddenAnchorSource, /commandOnly: true/u);
assert.match(hiddenAnchorSource, /encryptedReasoning: anchor\.encryptedReasoningItems\?\.length/u);

// Exercise the command-only anchor directly as well as the generation route
// covered by command-only-regenerate. Each swipe owns its encrypted reasoning.
const store = makeTempStore("hidden-anchor");
try {
  const { getDB } = await import("../../../packages/server/src/db/connection.js");
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { saveHiddenCommandAnchor } =
    await import("../../../packages/server/src/routes/generate/hidden-command-anchor.js");
  const chats = createChatsStorage(await getDB());
  const chat = await chats.create({ name: "Commands", mode: "game", characterIds: [] });
  assert.ok(chat);
  const input = { chatId: chat.id, targetCharId: null, sceneRequest: null, conversationCommandContent: null };
  const reasoning = [{ type: "reasoning", id: "rs_turn", encrypted_content: "opaque", summary: [] }];
  const first = await saveHiddenCommandAnchor(chats, { ...input, encryptedReasoningItems: reasoning });
  assert.ok(first);
  const second = await saveHiddenCommandAnchor(chats, {
    ...input,
    regenerateMessageId: first.id,
    encryptedReasoningItems: [],
  });
  assert.equal(second?.id, first.id);
  const swipes = await chats.getSwipes(first.id);
  assert.equal(swipes.length, 2);
  for (const [index, raw] of [swipes[0]!, swipes[1]!, (await chats.getMessage(first.id))!].entries()) {
    const extra = JSON.parse(raw.extra);
    assert.equal(extra.commandOnly, true);
    assert.equal(extra.hiddenFromUser, true);
    assert.equal(extra.hiddenFromAI, true);
    assert.deepEqual(extra.encryptedReasoning, index === 0 ? reasoning : null);
  }
} finally {
  await store.remove();
}
