// An influence from the linked Conversation through the real generate route (#10825): a reply that fails leaves it
// queued, a saved reply keeps it and only then marks it used, a regenerate replays it and leaves a newer one queued,
// a continue keeps what the reply saved, and the next turn remembers it.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-roleplay-influence-route-"));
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
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { handleConversationSideEffectCommand } =
  await import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js");
const { characterDataSchema } = await import("../../../packages/shared/src/schemas/character.schema.js");

const prompts: string[] = [];
let fail = false;
const content = "*Raven pushes off the wall.*";
const provider = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  prompts.push(JSON.stringify(body.messages));
  if (fail) {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "fixture failure" } }));
    return;
  }
  const delta = (text: string) =>
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: null }] })}\n\n`;
  if (body.stream) {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(delta(content));
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
  }
});

const extraOf = (message: { extra?: unknown } | null | undefined) =>
  (typeof message?.extra === "string" ? JSON.parse(message.extra) : (message?.extra ?? {})) as Record<string, any>;

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.setErrorHandler((await import("../../../packages/server/src/middleware/error-handler.js")).errorHandler);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Local fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
    maxContextSource: "server",
  });
  assert.ok(connection);
  const raven = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Raven" }));
  assert.ok(raven);
  const roleplay = await chats.create({
    name: "Night Market",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  const conversation = await chats.create({
    name: "Texts with Raven",
    mode: "conversation",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(roleplay && conversation);
  await chats.connectChats(roleplay.id, conversation.id);

  // Raven's text that passed the influence on.
  const anchor = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: raven.id,
    content: "hurry up, I'm outside",
  });
  assert.ok(anchor);
  // Raven's reply passes it on: the influence is queued and its card stands in the Roleplay story at once (#10825).
  assert.ok(
    await handleConversationSideEffectCommand({
      command: { type: "influence", content: "Raven is waiting outside." } as any,
      characterId: raven.id,
      chatId: conversation.id,
      messageId: anchor.id,
      chars: createCharactersStorage(db),
      chats,
    }),
  );
  const storyRow = (await chats.listMessages(roleplay.id)).find((message) => {
    const extra = typeof message.extra === "string" ? JSON.parse(message.extra) : message.extra;
    return extra?.roleplayStoryInfluence?.characterName === "Raven";
  });
  assert.ok(storyRow, "the story card row");
  assert.equal(storyRow.role, "system");
  const generate = (payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: roleplay.id, ...payload } });
  const pending = async () => (await chats.listPendingInfluences(roleplay.id)).map((row) => row.content);

  // A reply that fails gets the influence in its prompt and leaves it queued.
  fail = true;
  const failed = await generate({ userMessage: "*I step outside.*" });
  assert.ok(failed.body.includes('"type":"error"'), failed.body);
  assert.ok(prompts.at(-1)!.includes("- Raven is waiting outside."), prompts.at(-1));
  assert.deepEqual(await pending(), ["Raven is waiting outside."]);

  // A saved reply keeps it, with who sent it, and only then is it used. That turn sees the text that led to it.
  fail = false;
  const before = prompts.length;
  const turn = await generate({ userMessage: "*I look around.*" });
  assert.equal(turn.statusCode, 200, turn.body);
  assert.ok(!turn.body.includes('"type":"error"'), turn.body);
  const turnPrompt = prompts.slice(before).find((prompt) => prompt.includes("I look around"))!;
  assert.ok(turnPrompt.includes("- Raven is waiting outside."), turnPrompt);
  assert.equal(
    turnPrompt.split("Raven is waiting outside.").length,
    2,
    "the hidden story card stays out of the prompt",
  );
  assert.ok(turnPrompt.includes("[Raven]: hurry up, I'm outside"), turnPrompt);
  const saved = (await chats.listMessages(roleplay.id)).filter((message) => message.role === "assistant").at(-1)!;
  assert.equal(saved.content, content);
  assert.deepEqual(
    (extraOf(saved).connectedInfluences as Array<Record<string, unknown>>).map(
      ({ content: text, sourceChatId, sourceChatName, anchorMessageId, characterName }) => ({
        text,
        sourceChatId,
        sourceChatName,
        anchorMessageId,
        characterName,
      }),
    ),
    [
      {
        text: "Raven is waiting outside.",
        sourceChatId: conversation.id,
        sourceChatName: "Texts with Raven",
        anchorMessageId: anchor.id,
        characterName: "Raven",
      },
    ],
  );
  assert.deepEqual(await pending(), []);

  // A regenerate replays what that reply used and leaves one that arrived since queued.
  await chats.createInfluence(conversation.id, roleplay.id, "Arrived after the reply.", anchor.id);
  const beforeRegen = prompts.length;
  const regen = await generate({ regenerateMessageId: saved.id });
  assert.equal(regen.statusCode, 200, regen.body);
  const regenPrompt = prompts.slice(beforeRegen).at(-1)!;
  assert.ok(regenPrompt.includes("- Raven is waiting outside."), regenPrompt);
  assert.ok(!regenPrompt.includes("Arrived after the reply."), regenPrompt);
  const swiped = (await chats.getMessage(saved.id))!;
  assert.equal(swiped.activeSwipeIndex, 1);
  assert.deepEqual(
    (extraOf(swiped).connectedInfluences as Array<{ content: string }>).map((item) => item.content),
    ["Raven is waiting outside."],
  );
  assert.deepEqual(await pending(), ["Arrived after the reply."]);

  // A continue keeps what the reply saved and takes nothing from the queue.
  const cont = await generate({ continueMessageId: saved.id });
  assert.equal(cont.statusCode, 200, cont.body);
  assert.deepEqual(
    (extraOf(await chats.getMessage(saved.id)).connectedInfluences as Array<{ content: string }>).map(
      (item) => item.content,
    ),
    ["Raven is waiting outside."],
  );
  assert.deepEqual(await pending(), ["Arrived after the reply."]);

  // The next turn remembers the one it used and gets the new one.
  const beforeNext = prompts.length;
  const next = await generate({ userMessage: "*I wave.*" });
  assert.equal(next.statusCode, 200, next.body);
  const nextPrompt = prompts.slice(beforeNext).find((prompt) => prompt.includes("I wave"))!;
  assert.ok(
    nextPrompt.includes('Out-of-character note from \\"Texts with Raven\\": Raven is waiting outside.'),
    nextPrompt,
  );
  assert.ok(nextPrompt.includes("- Arrived after the reply."), nextPrompt);
  assert.deepEqual(await pending(), []);
} finally {
  provider.closeAllConnections();
  if (provider.listening) await new Promise<void>((done) => provider.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("roleplay-influence-route: ok");
