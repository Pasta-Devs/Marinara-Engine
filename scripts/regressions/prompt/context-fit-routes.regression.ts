// A chat send keeps the newest user message whole, and stops with a clear error when it cannot fit. Two routes
// follow it: the prompt preview shows the same error rather than a cut prompt the send would refuse, and a Game
// turn whose dice rewrite no longer fits keeps the real results instead of ending the turn with an error.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatMessage, ChatOptions, LLMUsage } from "../../../packages/server/src/services/llm/base-provider.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-context-fit-routes-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { ClaudeSubscriptionProvider } =
  await import("../../../packages/server/src/services/llm/providers/claude-subscription.provider.js");

const filler = (approximateTokens: number) => "word ".repeat(approximateTokens);
const calls: ChatMessage[][] = [];
async function* scriptedChat(messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, LLMUsage> {
  calls.push(structuredClone(messages));
  if (messages.at(-1)?.content.includes("The engine has now rolled the requested dice:")) {
    yield "The guard spots you.";
  } else {
    yield 'He does not see you. [skill_check: skill="Stealth" dc="40" rolls="2"] You escape unseen.';
  }
  return { promptTokens: 10, completionTokens: 5, totalTokens: 15, finishReason: "stop" };
}
const originalClaude = ClaudeSubscriptionProvider.prototype.chat;
ClaudeSubscriptionProvider.prototype.chat = scriptedChat;
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Small window fixture",
    provider: "claude_subscription",
    model: "fixture",
    apiKey: "synthetic-fixture",
    maxContext: 3000,
  });

  const newChat = async (mode: "conversation" | "game", message: string, connectionId = connection.id) => {
    const chat = await chats.create({
      name: "Context fit",
      mode,
      characterIds: [],
      connectionId,
      promptPresetId: null,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, gameOneRequestDice: false });
    await chats.createMessage({ chatId: chat.id, role: "user", content: message });
    return chat;
  };
  const send = (chatId: string) =>
    app.inject({ method: "POST", url: "/api/generate/", payload: { chatId, streaming: true } });

  // Preview/send parity: a newest message larger than the window.
  {
    const chat = await newChat("conversation", `NEWEST ${filler(6000)}`);
    const preview = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, returnPrompt: true },
    });
    assert.equal(preview.statusCode, 400, preview.body);
    assert.match(JSON.parse(preview.body).error, /Max context window/, "the preview shows the send's error");

    calls.length = 0;
    const sent = await send(chat.id);
    assert.match(sent.body, /"type":"error"/, sent.body);
    assert.match(sent.body, /Max context window/);
    assert.equal(calls.length, 0, "nothing reaches the model");
  }

  // A Game turn on the smallest window the first request still fits: the dice rewrite (the draft and its
  // instruction) then cannot fit. The fit error keeps the real results, as a failed rewrite does, instead of ending
  // the turn.
  {
    const trySize = async (maxContext: number) => {
      const small = await createConnectionsStorage(db).create({
        name: "Small window fixture",
        provider: "claude_subscription",
        model: "fixture",
        apiKey: "synthetic-fixture",
        maxContext,
      });
      calls.length = 0;
      // The player's own throw, so the saved result does not depend on a random d20.
      const chat = await newChat("game", "Try to sneak past the guard. [dice: d20 = 2]", small.id);
      const response = await send(chat.id);
      return { chat, response, sent: calls.length };
    };
    let low = 100;
    let high = 3000;
    assert.equal((await trySize(low)).sent, 0);
    assert.equal((await trySize(high)).sent, 2);
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if ((await trySize(middle)).sent > 0) high = middle;
      else low = middle;
    }
    const { chat, response, sent } = await trySize(high);
    assert.equal(sent, 1, "the rewrite request does not fit, so it is not sent");
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
    assert.ok(response.body.includes('"type":"game_outcome_narration_failed"'));
    const saved = (await chats.listMessages(chat.id)).at(-1)!;
    assert.equal(saved.role, "assistant", "the turn is saved");
    assert.equal(JSON.parse(saved.extra).gameOutcomeNarrationFailed, true);
    assert.match(saved.content, /\[skill_check:[^\]]*result="failure"/, "the real result is kept");
    assert.doesNotMatch(saved.content, /escape unseen/, "the draft's guessed outcome is not");
  }

  process.stdout.write("Context fit routes regression passed.\n");
} finally {
  ClaudeSubscriptionProvider.prototype.chat = originalClaude;
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
