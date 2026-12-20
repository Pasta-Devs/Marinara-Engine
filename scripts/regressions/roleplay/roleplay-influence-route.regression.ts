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
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { appSettingsRoutes } = await import("../../../packages/server/src/routes/app-settings.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { handleConversationSideEffectCommand } =
  await import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js");
const { characterDataSchema } = await import("../../../packages/shared/src/schemas/character.schema.js");

const prompts: string[] = [];
let fail = false;
let content = "*Raven pushes off the wall.*";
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
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(appSettingsRoutes, { prefix: "/api/app-settings" });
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

  // --- #10870 lifecycle tests ---
  const storyCards = async () =>
    (await chats.listMessages(roleplay.id)).filter((message) => Boolean(extraOf(message).roleplayStoryInfluence));

  // 1. Enable Message Trash so the bypass is actually exercised: an ordinary Roleplay message goes to trash,
  //    while deleting an already-consumed story card bypasses trash, strips connectedInfluences across all swipes
  //    of the reply that used it, and removes the sister "Passed to" entry on the Conversation message.
  const enableTrash = await app.inject({
    method: "PUT",
    url: "/api/app-settings/features",
    payload: { messageTrash: true },
  });
  assert.equal(enableTrash.statusCode, 200, enableTrash.body);
  const ordinaryMsg = await chats.createMessage({
    chatId: roleplay.id,
    role: "user",
    content: "ordinary control message",
  });
  assert.ok(ordinaryMsg);
  const deleteOrdinary = await app.inject({
    method: "DELETE",
    url: `/api/chats/${roleplay.id}/messages/${ordinaryMsg.id}`,
  });
  assert.equal(deleteOrdinary.statusCode, 200, deleteOrdinary.body);
  assert.deepEqual(JSON.parse(deleteOrdinary.body), { trashed: true, trashedCount: 1 });

  const deleteConsumed = await app.inject({
    method: "DELETE",
    url: `/api/chats/${roleplay.id}/messages/${storyRow.id}`,
  });
  assert.equal(deleteConsumed.statusCode, 200, deleteConsumed.body);
  const deleteConsumedBody = JSON.parse(deleteConsumed.body) as { trashed: boolean; affectedChatIds: string[] };
  assert.equal(deleteConsumedBody.trashed, false, "story-influence cards bypass Message Trash");
  assert.ok(deleteConsumedBody.affectedChatIds.includes(conversation.id), deleteConsumed.body);
  assert.deepEqual(extraOf(await chats.getMessage(anchor.id)).sentInfluences, []);
  assert.deepEqual(extraOf(await chats.getMessage(saved.id)).connectedInfluences, []);
  for (const swipe of await chats.getSwipes(saved.id)) {
    assert.deepEqual(extraOf(swipe).connectedInfluences, [], "every swipe drops the deleted influence");
  }
  await app.inject({
    method: "PUT",
    url: "/api/app-settings/features",
    payload: { messageTrash: false },
  });

  // 2. Deleting a pending Roleplay story card cancels the queued influence and removes the sister "Passed to" card.
  const anchor2 = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: raven.id,
    content: "on my way now",
  });
  assert.ok(anchor2);
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Pending steer one." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: anchor2.id,
    chars: createCharactersStorage(db),
    chats,
  });
  assert.deepEqual(await pending(), ["Pending steer one."]);
  const pendingCard1 = (await storyCards()).find((m) => m.content === "Pending steer one.");
  assert.ok(pendingCard1);
  const delPendingCard = await app.inject({
    method: "DELETE",
    url: `/api/chats/${roleplay.id}/messages/${pendingCard1.id}`,
  });
  assert.equal(delPendingCard.statusCode, 200, delPendingCard.body);
  assert.deepEqual(await pending(), []);
  assert.deepEqual(extraOf(await chats.getMessage(anchor2.id)).sentInfluences, []);

  // 3. Deleting via the Conversation "Passed to" route cleans up the queue, Roleplay card, and commandOnly visibility;
  //    an unrelated chat gets 404.
  const cmdOnlyAnchor = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: raven.id,
    content: "",
    extra: { commandOnly: true, hiddenFromUser: true },
  });
  assert.ok(cmdOnlyAnchor);
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Steer from command-only reply." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: cmdOnlyAnchor.id,
    chars: createCharactersStorage(db),
    chats,
  });
  assert.equal(extraOf(await chats.getMessage(cmdOnlyAnchor.id)).hiddenFromUser, false);
  const cmdOnlyInfluenceId = (extraOf(await chats.getMessage(cmdOnlyAnchor.id)).sentInfluences as any[])[0].influenceId;
  const strangerChat = await chats.create({
    name: "Unrelated",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(strangerChat);
  const forbidden = await app.inject({
    method: "DELETE",
    url: `/api/chats/${strangerChat.id}/influences/${cmdOnlyInfluenceId}`,
  });
  assert.equal(forbidden.statusCode, 404);
  const delPassedTo = await app.inject({
    method: "DELETE",
    url: `/api/chats/${conversation.id}/influences/${cmdOnlyInfluenceId}?sourceMessageId=${cmdOnlyAnchor.id}`,
  });
  assert.equal(delPassedTo.statusCode, 200, delPassedTo.body);
  assert.deepEqual(await pending(), []);
  assert.equal((await storyCards()).length, 0);
  const afterCmdOnly = extraOf(await chats.getMessage(cmdOnlyAnchor.id));
  assert.deepEqual(afterCmdOnly.sentInfluences, []);
  assert.equal(afterCmdOnly.hiddenFromUser, true, "command-only anchor re-hides once its last Passed-to card is gone");

  // 4. Clearing all pending influences clears the queue and sister cards in both chats.
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Batch steer A." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: anchor2.id,
    chars: createCharactersStorage(db),
    chats,
  });
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Batch steer B." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: anchor2.id,
    chars: createCharactersStorage(db),
    chats,
  });
  assert.equal((await pending()).length, 2);
  const clearRes = await app.inject({ method: "DELETE", url: `/api/chats/${roleplay.id}/influences` });
  assert.equal(clearRes.statusCode, 200, clearRes.body);
  assert.deepEqual(await pending(), []);
  assert.equal((await storyCards()).length, 0);
  assert.deepEqual(extraOf(await chats.getMessage(anchor2.id)).sentInfluences, []);

  // 5. Deleting a Conversation message cancels its still-pending influences and sister Roleplay cards.
  const anchorToDelete = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: raven.id,
    content: "wait for me",
  });
  assert.ok(anchorToDelete);
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "From deleted convo message." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: anchorToDelete.id,
    chars: createCharactersStorage(db),
    chats,
  });
  assert.deepEqual(await pending(), ["From deleted convo message."]);
  const delConvoMsg = await app.inject({
    method: "DELETE",
    url: `/api/chats/${conversation.id}/messages/${anchorToDelete.id}`,
  });
  assert.equal(delConvoMsg.statusCode, 200, delConvoMsg.body);
  assert.deepEqual(await pending(), []);
  assert.equal((await storyCards()).length, 0);

  // 6. Regenerating a Conversation reply cancels its previous pending influence so it never duplicates ([V-S5014-9]).
  const regenConvAnchor = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: raven.id,
    content: "first take",
  });
  assert.ok(regenConvAnchor);
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "First take steer." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: regenConvAnchor.id,
    chars: createCharactersStorage(db),
    chats,
  });
  assert.deepEqual(await pending(), ["First take steer."]);
  content = "second take <influence>Second take steer.</influence>";
  const regenConv1 = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: conversation.id, regenerateMessageId: regenConvAnchor.id },
  });
  assert.equal(regenConv1.statusCode, 200, regenConv1.body);
  assert.deepEqual(await pending(), ["Second take steer."], "old pending influence replaced, not stacked");
  assert.deepEqual(
    (await storyCards()).map((card) => card.content),
    ["Second take steer."],
  );
  // Regenerating again with no <influence> cancels the pending one cleanly.
  content = "third take, nothing to pass on";
  const regenConv2 = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: conversation.id, regenerateMessageId: regenConvAnchor.id },
  });
  assert.equal(regenConv2.statusCode, 200, regenConv2.body);
  assert.deepEqual(await pending(), []);
  assert.equal((await storyCards()).length, 0);

  // 7. Deleting copied influence cards in branched chats must never mutate the original linked chats.
  const origAnchor = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: raven.id,
    content: "original branch source",
  });
  assert.ok(origAnchor);
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Original live steer." } as any,
    characterId: raven.id,
    chatId: conversation.id,
    messageId: origAnchor.id,
    chars: createCharactersStorage(db),
    chats,
  });
  const origInfluenceId = (extraOf(await chats.getMessage(origAnchor.id)).sentInfluences as any[])[0].influenceId;
  const branchedRoleplay = await chats.create({
    name: "Night Market (branch)",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  const branchedConv = await chats.create({
    name: "Texts with Raven (branch)",
    mode: "conversation",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(branchedRoleplay && branchedConv);
  const clonedStoryCard = await chats.createMessage({
    chatId: branchedRoleplay.id,
    role: "system",
    content: "Original live steer.",
    extra: {
      hiddenFromAI: true,
      roleplayStoryInfluence: {
        influenceId: origInfluenceId,
        sourceChatId: conversation.id,
        sourceChatName: "Texts with Raven",
        sourceMessageId: origAnchor.id,
        characterId: raven.id,
        characterName: "Raven",
      },
    },
  });
  const clonedPassedTo = await chats.createMessage({
    chatId: branchedConv.id,
    role: "assistant",
    characterId: raven.id,
    content: "cloned branch source",
    extra: {
      sentInfluences: [
        {
          influenceId: origInfluenceId,
          targetChatId: roleplay.id,
          targetChatName: "Night Market",
          content: "Original live steer.",
        },
      ],
    },
  });
  assert.ok(clonedStoryCard && clonedPassedTo);

  const delBranchStory = await app.inject({
    method: "DELETE",
    url: `/api/chats/${branchedRoleplay.id}/messages/${clonedStoryCard.id}`,
  });
  assert.equal(delBranchStory.statusCode, 200, delBranchStory.body);
  assert.deepEqual(await pending(), ["Original live steer."], "branch story-card delete keeps original queue");
  assert.equal(
    (extraOf(await chats.getMessage(origAnchor.id)).sentInfluences as any[]).length,
    1,
    "branch story-card delete keeps original Passed-to card",
  );

  const delBranchPassed = await app.inject({
    method: "DELETE",
    url: `/api/chats/${branchedConv.id}/influences/${origInfluenceId}?sourceMessageId=${clonedPassedTo.id}`,
  });
  assert.equal(delBranchPassed.statusCode, 200, delBranchPassed.body);
  assert.deepEqual(extraOf(await chats.getMessage(clonedPassedTo.id)).sentInfluences, []);
  assert.deepEqual(await pending(), ["Original live steer."], "branch Passed-to delete keeps original queue");
  assert.equal((await storyCards()).length, 1, "branch Passed-to delete keeps original Roleplay story card");
} finally {
  provider.closeAllConnections();
  if (provider.listening) await new Promise<void>((done) => provider.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("roleplay-influence-route: ok");
