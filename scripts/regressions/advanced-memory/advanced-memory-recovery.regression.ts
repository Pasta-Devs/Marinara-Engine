import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const directory = mkdtempSync(join(tmpdir(), "marinara-memory-recovery-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.MARINARA_LITE = "true";
const summaryRequests: string[] = [];
/** Every chat model call, scene detection included. */
let modelCalls = 0;
let helperAudience: string[] | "all" = [" Maukie "];
let helperFinishReason = "stop";
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  response.setHeader("content-type", "application/json");
  if (request.url?.endsWith("/embeddings")) {
    response.end(
      JSON.stringify({ data: body.input.map((_: string, index: number) => ({ index, embedding: [1, 0] })) }),
    );
    return;
  }
  modelCalls++;
  if (body.messages[0].content.startsWith("Identify scene transitions")) {
    // A message that opens with SCENE_START begins a new scene.
    const starts = JSON.parse(body.messages[1].content)
      .filter((message: { content: string }) => message.content.startsWith("SCENE_START"))
      .map((message: { messageId: string }) => ({ messageId: message.messageId }));
    response.end(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify({ starts }) }, finish_reason: "stop" }] }),
    );
    return;
  }
  assert.match(body.messages[0].content, /Characters \(IDs and names\):/);
  assert.match(body.messages[0].content, /maukie/);
  assert.match(body.messages[0].content, /pantalone/);
  summaryRequests.push(body.messages[1].content);
  response.end(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary: "The compass scene began with a promise and ended with its fulfillment.",
              audience: helperAudience,
            }),
          },
          finish_reason: helperFinishReason,
        },
      ],
    }),
  );
});
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createAdvancedMemoryService } = await import("../../../packages/server/src/services/advanced-memory.js");
const { advancedMemoryRecords } = await import("../../../packages/server/src/db/schema/advanced-memory.js");
const { characters } = await import("../../../packages/server/src/db/schema/characters.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { importRoutes } = await import("../../../packages/server/src/routes/import.routes.js");
const { applyFeatureSettingsValue } =
  await import("../../../packages/server/src/services/features/feature-settings.js");
const require = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const db = await createFileNativeDB();
const chats = createChatsStorage(db);
const memory = createAdvancedMemoryService(db);
// The chat menu's export and the chat list's and Branches' imports, as the app serves them.
const app = require("fastify")();
app.decorate("db", db);
await app.register(require("@fastify/multipart"));
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(importRoutes, { prefix: "/api/import" });
try {
  for (const [id, name] of [
    ["maukie", "Maukie"],
    ["pantalone", "Pantalone"],
    ["narrator", "Powers That Be"],
  ])
    await db
      .insert(characters)
      .values({ id, data: JSON.stringify({ name }), createdAt: "2026-01-01", updatedAt: "2026-01-01" });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Recovery fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    maxContext: 65000,
    embeddingModel: "fixture",
  });
  const fixture = async () => {
    const chat = await chats.create({
      name: "Recovery",
      mode: "roleplay",
      connectionId: connection.id,
      characterIds: ["maukie", "pantalone", "narrator"],
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      groupChatMode: "individual",
      advancedMemory: {
        enabled: true,
        narratorCharacterId: "narrator",
        knowledgeStarts: { maukie: null, pantalone: null },
      },
    });
    await chats.createMessagesBatch(chat.id, [
      { role: "user", content: "COMPASS_SCENE_BEGIN Maukie makes a compass promise. Pantalone is elsewhere." },
      { role: "assistant", characterId: "maukie", content: "The compass promise is fulfilled." },
      { role: "user", content: "COMPASS_NEXT_SCENE Recall the compass promise.", extra: { isConversationStart: true } },
    ]);
    const messages = await chats.listMessages(chat.id);
    const sceneId = `scene-${messages[0]!.id}`;
    const timestamp = "2026-01-01T00:00:00.000Z";
    const row = {
      id: sceneId,
      sceneId,
      chatId: chat.id,
      kind: "scene",
      status: "closed",
      startMessageId: messages[0]!.id,
      endMessageId: messages[1]!.id,
      messageIds: JSON.stringify(messages.slice(0, 2).map((message) => message.id)),
      audienceCharacterIds: "[]",
      content: "",
      title: "Scene",
      timeline: null,
      enabled: 1,
      manualOverride: 0,
      sourceFingerprint: "legacy",
      dependencies: "[]",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await db.insert(advancedMemoryRecords).values(row);
    return { chat, messages, row, sceneId };
  };
  await test("targeted preparation completes a suffix-only recap instead of returning false ready", async () => {
    const { chat, messages, row, sceneId } = await fixture();
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id: `${sceneId}-deleted-copy`,
      audienceCharacterIds: '["maukie"]',
      enabled: 0,
      manualOverride: 1,
    });
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id: `${sceneId}-partial`,
      messageIds: JSON.stringify([messages[1]!.id]),
      content: "Only the end of the compass scene.",
      audienceCharacterIds: '["maukie"]',
      dependencies: '[{"id":"scene-audience","revision":"participants-v1"}]',
    });
    assert.deepEqual(
      (await memory.status(chat.id)).unpreparedScenes?.map((scene) => [scene.startIndex, scene.endIndex]),
      [[1, 2]],
    );
    const before = summaryRequests.length;
    await memory.initialize(chat.id, { sceneId });
    const status = await memory.status(chat.id);
    assert.deepEqual(status.unpreparedScenes, [], "successful preparation clears the original missing-scene warning");
    const saved = status.records.filter((record) => record.kind === "scene" && record.content);
    assert.equal(saved.length, 1);
    assert.deepEqual(
      saved[0]!.messageIds,
      messages.slice(0, 2).map((message) => message.id),
    );
    assert.deepEqual(saved[0]!.audienceCharacterIds, ["maukie"], "full-scene processing saves its actual participants");
    assert.equal(summaryRequests.length, before + 1, "only the incomplete scene is summarized");
    assert.match(summaryRequests.at(-1)!, /COMPASS_SCENE_BEGIN/);
    assert.doesNotMatch(summaryRequests.at(-1)!, /COMPASS_NEXT_SCENE/);
    await memory.initialize(chat.id, { sceneId });
    await memory.reindex(chat.id);
    assert.equal(summaryRequests.length, before + 1, "repair retries and reindex do not repeat model work");
  });
  await test("a deleted scene can be regenerated alone without changing other corrections", async () => {
    const { chat, messages, row, sceneId } = await fixture();
    const deletedId = `${sceneId}-deleted`;
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id: deletedId,
      content: "The original recap.",
      audienceCharacterIds: '["maukie"]',
      manualOverride: 1,
    });
    const laterId = `scene-${messages[2]!.id}`;
    const preserved = {
      ...row,
      id: `${laterId}-corrected`,
      sceneId: laterId,
      startMessageId: messages[2]!.id,
      endMessageId: messages[2]!.id,
      messageIds: JSON.stringify([messages[2]!.id]),
      status: "open",
      content: "A different corrected scene stays intact.",
      manualOverride: 1,
    };
    await db.insert(advancedMemoryRecords).values(preserved);
    await memory.deleteRecord(chat.id, deletedId);
    const before = summaryRequests.length;
    await memory.maintain(chat.id);
    assert.equal(summaryRequests.length, before, "routine maintenance respects the deletion");
    const deleted = (await memory.status(chat.id)).unpreparedScenes?.find((scene) => scene.sceneId === sceneId);
    assert.equal(deleted?.deleted, true, "the deleted range remains available for explicit recovery");
    helperFinishReason = "length";
    try {
      await assert.rejects(memory.initialize(chat.id, { sceneId }), /truncat|limit|length/i);
    } finally {
      helperFinishReason = "stop";
    }
    assert.equal(
      (await memory.status(chat.id)).unpreparedScenes?.find((scene) => scene.sceneId === sceneId)?.deleted,
      true,
    );
    const afterFailure = summaryRequests.length;
    const controller = new AbortController();
    await assert.rejects(
      memory.initialize(chat.id, {
        sceneId,
        signal: controller.signal,
        onProgress: (job) => {
          if (job.stage === "summarizing" && job.part?.completed === 1)
            controller.abort(new Error("Recovery interrupted after saving paid work"));
        },
      }),
      /Recovery interrupted/,
    );
    assert.equal(summaryRequests.length, afterFailure + 1);
    await memory.initialize(chat.id, { sceneId });
    const recovered = await memory.status(chat.id);
    assert.deepEqual(recovered.unpreparedScenes, []);
    const recap = recovered.records.find(
      (record) => record.kind === "scene" && record.sceneId === sceneId && record.content,
    )!;
    assert(recap.enabled);
    assert.equal(recap.manualOverride, false);
    assert.deepEqual(
      recap.messageIds,
      messages.slice(0, 2).map((message) => message.id),
    );
    assert.equal(summaryRequests.length, afterFailure + 1, "retry reuses the selected scene's saved paid work");
    assert.doesNotMatch(summaryRequests.at(-1)!, /COMPASS_NEXT_SCENE/);
    const untouched = (
      await db.select().from(advancedMemoryRecords).where(eq(advancedMemoryRecords.id, preserved.id))
    )[0];
    assert.deepEqual(untouched, {
      ...preserved,
      embedding: null,
      embeddingSpaceId: null,
      summaryWork: null,
      structuredMemory: null,
    });
    await memory.initialize(chat.id, { sceneId });
    assert.equal(summaryRequests.length, afterFailure + 1, "a repeated recovery is free");
    await memory.deleteRecord(chat.id, recap.id);
    await memory.initialize(chat.id, { sceneId });
    assert.equal(summaryRequests.length, afterFailure + 2, "a later deletion starts a fresh recovery");
    assert(
      (await memory.status(chat.id)).records.some(
        (record) => record.kind === "scene" && record.sceneId === sceneId && record.content && record.enabled,
      ),
    );
  });
  await test("partial visibility review is saveable and clears its error without rewriting the recap", async () => {
    const { chat, messages, row, sceneId } = await fixture();
    await chats.updateMessageExtra(messages[1]!.id, { hiddenFromAICharacterIds: ["maukie"] });
    const id = `${sceneId}-partial-reader`;
    const content = '{{#if char == "Maukie"}}The public promise.{{/if}}';
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id,
      content,
      manualOverride: 1,
      audienceCharacterIds: '["maukie","pantalone"]',
      dependencies: '[{"id":"scene-audience","revision":"participants-v1"}]',
    });
    await assert.rejects(memory.initialize(chat.id, { sceneId }), /manually corrected memory/);
    const failed = await memory.status(chat.id);
    assert.equal(failed.job.reviewRecordId, id);
    assert.equal(failed.records.find((record) => record.id === id)?.embeddingStatus, "stale");
    const paid = summaryRequests.length;
    const reviewed = await memory.updateRecord(chat.id, id, { content });
    assert.equal(reviewed.job.error, null);
    assert.equal(reviewed.job.reviewRecordId, null);
    assert.equal(reviewed.job.status, "cancelled", "saving allows resume without claiming unfinished work completed");
    assert.notEqual(reviewed.records.find((record) => record.id === id)?.embeddingStatus, "stale");
    await memory.maintain(chat.id);
    assert.equal((await memory.status(chat.id)).job.status, "ready");
    assert.equal(summaryRequests.length, paid, "review requires no model call");
    assert.equal((await memory.status(chat.id)).records.find((record) => record.id === id)?.content, content);
  });
  await test("legacy corrections stay authoritative through inspection, export, preparation and reindex", async () => {
    const { chat, messages, row, sceneId } = await fixture();
    const corrected = {
      ...row,
      id: `${sceneId}-corrected`,
      content: "A manually corrected compass promise.",
      audienceCharacterIds: '["maukie"]',
      manualOverride: 1,
    };
    await db.insert(advancedMemoryRecords).values(corrected);
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id: `${sceneId}-automatic`,
      content: "An older automatic copy.",
      audienceCharacterIds: '["pantalone"]',
      dependencies: '[{"id":"scene-audience","revision":"participants-v1"}]',
    });
    // Deleting an obsolete copy must not revoke the remaining explicit correction.
    await db
      .insert(advancedMemoryRecords)
      .values({ ...row, id: `${sceneId}-deleted`, audienceCharacterIds: '["maukie"]', enabled: 0, manualOverride: 1 });
    const before = summaryRequests.length;
    for (const action of [
      () => memory.status(chat.id),
      () => memory.reindex(chat.id),
      () => memory.initialize(chat.id, { detectScenes: false }),
    ]) {
      await action();
      const saved = (await memory.status(chat.id)).records.filter(
        (record) => record.kind === "scene" && record.content,
      );
      assert.equal(saved.length, 1);
      assert.equal(saved[0]!.content, corrected.content, "manual text wins over generated copies");
      assert.deepEqual(
        saved[0]!.audienceCharacterIds,
        ["maukie"],
        "manual access wins over generated and deleted copies",
      );
    }
    assert.equal(
      summaryRequests.length,
      before,
      "saved corrections need neither generation nor participant reclassification",
    );
    const recall = (audienceCharacterIds: string[]) =>
      memory.prepare({ chatId: chat.id, messages, audienceCharacterIds, budgetTokens: 12000, readOnly: true });
    assert((await recall(["maukie"])).receipt.recalledSceneIds.includes(sceneId));
    assert(!(await recall(["pantalone"])).receipt.recalledSceneIds.includes(sceneId));
    const exported = (await memory.exportTransferRecords(chat.id)).find((item) => item.record.id === corrected.id)!;
    assert.deepEqual(exported.record.audienceCharacterIds, ["maukie"]);
    await memory.updateRecord(chat.id, corrected.id, { audienceCharacterIds: ["pantalone"] });
    await memory.reindex(chat.id);
    assert.deepEqual(
      (await memory.status(chat.id)).records.find((record) => record.id === corrected.id)!.audienceCharacterIds,
      ["pantalone"],
    );
    assert.equal(summaryRequests.length, before);
  });
  await test("backups preserve raw legacy access without granting unreviewed automatic access", async () => {
    const { chat, row } = await fixture();
    const id = `${row.sceneId}-unreviewed`;
    await db
      .insert(advancedMemoryRecords)
      .values({ ...row, id, content: "An unreviewed compass recap.", audienceCharacterIds: '["maukie"]' });
    assert.deepEqual(
      (await memory.status(chat.id)).records.find((record) => record.id === id)!.audienceCharacterIds,
      [],
    );
    const exported = (await memory.exportTransferRecords(chat.id)).find((item) => item.record.id === id)!;
    assert.deepEqual(
      exported.record.audienceCharacterIds,
      ["maukie"],
      "export must not erase stored assignments with a display projection",
    );
  });
  await test("a failed range repair preserves paid text and manual access, then resumes only that scene", async () => {
    const { chat, messages, row, sceneId } = await fixture();
    const id = `${sceneId}-partial-correction`;
    const content = "CORRECTED_COMPASS: a saved correction to the end of the scene.";
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id,
      manualOverride: 1,
      messageIds: JSON.stringify([messages[1]!.id]),
      content,
      audienceCharacterIds: '["pantalone"]',
    });
    helperFinishReason = "length";
    await assert.rejects(memory.initialize(chat.id, { sceneId }), /output limit/);
    const failed = await memory.status(chat.id);
    assert.equal(failed.job.status, "error");
    assert.equal(failed.records.find((record) => record.id === id)!.content, content);
    assert.deepEqual(failed.records.find((record) => record.id === id)!.audienceCharacterIds, ["pantalone"]);
    assert.equal(failed.unpreparedScenes!.length, 1);
    helperFinishReason = "stop";
    await memory.initialize(chat.id, { sceneId });
    const repaired = await memory.status(chat.id);
    assert.deepEqual(repaired.unpreparedScenes, []);
    assert.deepEqual(
      repaired.records.find((record) => record.id === id)!.audienceCharacterIds,
      ["pantalone"],
      "manual access overrides a differing helper decision",
    );
    assert.match(summaryRequests.at(-1)!, /CORRECTED_COMPASS/);
  });
  await test("backup round trips keep confirmed shared access without overwriting local corrections", async () => {
    const { chat, row, sceneId } = await fixture();
    for (const participant of ["maukie", "pantalone"])
      await db.insert(advancedMemoryRecords).values({
        ...row,
        id: `${sceneId}-${participant}`,
        content: "A confirmed shared compass scene.",
        audienceCharacterIds: JSON.stringify([participant]),
        dependencies: '[{"id":"scene-audience","revision":"participants-v1"}]',
      });
    const backup = await memory.exportMemory(chat.id);
    const target = await fixture();
    const imported = await memory.importMemory(target.chat.id, backup);
    const saved = imported.records.filter((record) => record.kind === "scene" && record.content);
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0]!.audienceCharacterIds, ["maukie", "pantalone"]);
    await memory.updateRecord(target.chat.id, saved[0]!.id, { audienceCharacterIds: ["maukie"] });
    await memory.importMemory(target.chat.id, backup);
    assert.deepEqual(
      (await memory.status(target.chat.id)).records.find((record) => record.id === saved[0]!.id)!.audienceCharacterIds,
      ["maukie"],
    );
    await db
      .update(advancedMemoryRecords)
      .set({ enabled: 0 })
      .where(eq(advancedMemoryRecords.id, `${sceneId}-pantalone`));
    const disabledTarget = await fixture();
    const disabled = await memory.importMemory(disabledTarget.chat.id, await memory.exportMemory(chat.id));
    assert.equal(disabled.records.find((record) => record.kind === "scene" && record.content)!.enabled, false);
  });
  await test("a correction with legacy globally hidden gaps can be reviewed and saved without losing its text", async () => {
    for (const edit of ["text", "audience"] as const) {
      const { chat, messages, row, sceneId } = await fixture();
      await chats.updateMessageExtra(messages[1]!.id, { hiddenFromAI: true });
      const sourceIds = messages.map((message) => message.id);
      await db
        .update(advancedMemoryRecords)
        .set({
          endMessageId: messages[2]!.id,
          messageIds: JSON.stringify(sourceIds),
        })
        .where(eq(advancedMemoryRecords.id, sceneId));
      const correctionId = `${sceneId}-corrected`;
      await db.insert(advancedMemoryRecords).values({
        ...row,
        id: correctionId,
        endMessageId: messages[2]!.id,
        messageIds: JSON.stringify([messages[0]!.id, messages[2]!.id]),
        audienceCharacterIds: '["maukie"]',
        manualOverride: 1,
        content: "The corrected compass promise stays intact.",
      });
      await assert.rejects(memory.initialize(chat.id, { sceneId }), /manually corrected memory/);
      const before = (await memory.status(chat.id)).records.find((record) => record.id === correctionId)!;
      assert.equal(before.content, "The corrected compass promise stays intact.");
      await memory.updateRecord(
        chat.id,
        correctionId,
        edit === "text" ? { content: before.content } : { audienceCharacterIds: ["maukie"] },
      );
      const reviewed = (await memory.status(chat.id)).records.find((record) => record.id === correctionId)!;
      assert.equal(reviewed.content, before.content);
      assert.deepEqual(
        reviewed.messageIds,
        sourceIds,
        "saving acknowledges the hidden gap in the original source range",
      );
      assert.deepEqual(reviewed.audienceCharacterIds, ["maukie"]);
      const paid = summaryRequests.length;
      await memory.initialize(chat.id, { sceneId });
      assert.equal(summaryRequests.length, paid, "an acknowledged correction needs no new summary");
      await chats.updateMessageExtra(messages[1]!.id, { hiddenFromAICharacterIds: ["maukie"] });
      await memory.updateRecord(chat.id, correctionId, { content: before.content });
      for (const message of messages)
        await chats.updateMessageExtra(message.id, { hiddenFromAICharacterIds: ["maukie"] });
      await assert.rejects(
        memory.updateRecord(chat.id, correctionId, { content: before.content }),
        /no longer available/,
      );
    }
  });
  await test("invalid scaffolds do not suppress valid saved recap boundaries", async () => {
    const { chat, messages, row, sceneId } = await fixture();
    await db.insert(advancedMemoryRecords).values({
      ...row,
      id: `${sceneId}-saved-recap`,
      content: "The original compass scene is already saved.",
      audienceCharacterIds: '["maukie"]',
    });
    await db
      .update(advancedMemoryRecords)
      .set({
        endMessageId: messages[2]!.id,
        messageIds: JSON.stringify([messages[0]!.id, "deleted-message", messages[1]!.id, messages[2]!.id]),
      })
      .where(eq(advancedMemoryRecords.id, sceneId));
    assert.deepEqual((await memory.status(chat.id)).unpreparedScenes, []);
    await db
      .update(advancedMemoryRecords)
      .set({ messageIds: JSON.stringify([messages[0]!.id, "deleted-message", messages[1]!.id]) })
      .where(eq(advancedMemoryRecords.id, `${sceneId}-saved-recap`));
    assert.deepEqual(
      (await memory.status(chat.id)).unpreparedScenes?.map(({ startIndex, endIndex }) => [startIndex, endIndex]),
      [[1, 2]],
      "a stale recap still offers recovery of its own source range",
    );
  });
  await test("a correction spanning a recovered boundary can be excluded without losing its text", async () => {
    for (const boundary of ["shrunk", "expanded", "removed", "reopened"]) {
      const { chat, messages, row, sceneId } = await fixture();
      await chats.updateMessageExtra(messages[1]!.id, { hiddenFromAI: true });
      await chats.createMessagesBatch(chat.id, [
        {
          role: "assistant",
          characterId: "maukie",
          content: "The later compass scene also ends.",
          createdAt: new Date(Date.parse(messages.at(-1)!.createdAt) + 1000).toISOString(),
        },
        {
          role: "user",
          content: "A fresh compass scene begins.",
          extra: { isConversationStart: true },
          createdAt: new Date(Date.parse(messages.at(-1)!.createdAt) + 2000).toISOString(),
        },
      ]);
      const source = await chats.listMessages(chat.id);
      const laterSceneId = `scene-${source[2]!.id}`;
      if (boundary !== "shrunk") {
        await db
          .update(advancedMemoryRecords)
          .set({
            status: boundary === "reopened" ? "open" : "closed",
            endMessageId: source[boundary === "reopened" ? 4 : 3]!.id,
            messageIds: JSON.stringify(source.slice(0, boundary === "reopened" ? 5 : 4).map((message) => message.id)),
          })
          .where(eq(advancedMemoryRecords.id, sceneId));
      } else
        await db.insert(advancedMemoryRecords).values({
          ...row,
          id: laterSceneId,
          sceneId: laterSceneId,
          startMessageId: source[2]!.id,
          endMessageId: source[3]!.id,
          messageIds: JSON.stringify(source.slice(2, 4).map((message) => message.id)),
        });
      const originalStart = boundary === "removed" ? 2 : 0;
      const originalSceneId = `scene-${source[originalStart]!.id}`;
      const correctionId = `${originalSceneId}-spanning-correction`;
      const correction = "The original correction describes its authored compass events.";
      const originalEnd = source[boundary === "expanded" ? 1 : boundary === "reopened" ? 4 : 3]!.id;
      await db.insert(advancedMemoryRecords).values({
        ...row,
        id: correctionId,
        sceneId: originalSceneId,
        startMessageId: source[originalStart]!.id,
        endMessageId: originalEnd,
        messageIds: JSON.stringify(
          source
            .slice(originalStart, boundary === "expanded" ? 2 : boundary === "reopened" ? 5 : 4)
            .filter((message) => message.id !== source[1]!.id)
            .map((message) => message.id),
        ),
        audienceCharacterIds: '["maukie"]',
        manualOverride: 1,
        content: correction,
      });
      const paid = summaryRequests.length;
      await assert.rejects(memory.initialize(chat.id, { detectScenes: false }), /Disable or delete/);
      assert.equal(summaryRequests.length, paid, "changed boundaries never regenerate over a manual correction");
      await assert.rejects(memory.updateRecord(chat.id, correctionId, { content: correction }), /Disable or delete/);
      assert.equal(
        (await memory.status(chat.id)).records.find((record) => record.id === correctionId)!.content,
        correction,
      );
      await memory.updateRecord(chat.id, correctionId, { enabled: false });
      await memory.initialize(chat.id, { detectScenes: false });
      const status = await memory.status(chat.id);
      assert.equal(status.job.status, "ready", "disabling the spanning correction unblocks preparation");
      assert.deepEqual(status.unpreparedScenes, [], "retained corrections do not restore obsolete scene boundaries");
      const preserved = status.records.find((record) => record.id === correctionId)!;
      assert.equal(preserved.content, correction);
      assert.equal(preserved.enabled, false);
      assert.equal(
        preserved.endMessageId,
        originalEnd,
        "the authored source range is never silently shortened or expanded",
      );
      await assert.rejects(memory.updateRecord(chat.id, correctionId, { enabled: true }), /Disable or delete/);
      assert.equal((await memory.status(chat.id)).records.find((record) => record.id === correctionId)!.enabled, false);
      if (boundary === "shrunk")
        assert(status.records.some((record) => record.sceneId === laterSceneId && record.content));
      assert.deepEqual(await chats.listMessages(chat.id), source);
    }
  });
  await test("named participants resolve to separate chat characters and unknown names never grant access", async () => {
    for (const [result, expected] of [
      [["Pantalone"], ["pantalone"]],
      [
        ["Maukie", "Pantalone"],
        ["maukie", "pantalone"],
      ],
      [["maukie"], ["maukie"]],
      [["Absent stranger", "Powers That Be"], []],
      [["Pantalone Bisognosi"], ["pantalone"]],
      [["Powers"], []],
      [[], []],
      ["all", ["maukie", "pantalone"]],
    ] as Array<[string[] | "all", string[]]>) {
      const { chat, sceneId } = await fixture();
      helperAudience = result;
      await memory.initialize(chat.id, { sceneId });
      const saved = (await memory.status(chat.id)).records.find((record) => record.kind === "scene" && record.content)!;
      assert.deepEqual(saved.audienceCharacterIds, expected);
      const requestsBeforeReindex = summaryRequests.length;
      await memory.reindex(chat.id);
      assert.deepEqual(
        (await memory.status(chat.id)).records.find((record) => record.id === saved.id)!.audienceCharacterIds,
        expected,
      );
      assert.equal(summaryRequests.length, requestsBeforeReindex);
    }
  });
  // #10270: deleting messages prunes the memory in place, the way Branch from here treats a branch point.
  const prepared = async () => {
    const chat = await chats.create({
      name: "Rewind",
      mode: "roleplay",
      connectionId: connection.id,
      characterIds: ["maukie", "pantalone", "narrator"],
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      groupChatMode: "individual",
      advancedMemory: {
        enabled: true,
        narratorCharacterId: "narrator",
        knowledgeStarts: { maukie: null, pantalone: null },
      },
    });
    await chats.createMessagesBatch(chat.id, [
      { role: "user", content: "Maukie makes a compass promise at the harbor." },
      { role: "assistant", characterId: "maukie", content: "Maukie pockets the compass." },
      { role: "user", content: "SCENE_START The bridge at dusk." },
      { role: "assistant", characterId: "maukie", content: "Maukie crosses the bridge." },
      { role: "user", content: "The bridge sways in the wind." },
      { role: "user", content: "SCENE_START The tower at night." },
      { role: "assistant", characterId: "maukie", content: "Maukie climbs the tower." },
      { role: "user", content: "The tower bell rings." },
    ]);
    helperAudience = [" Maukie "];
    await memory.initialize(chat.id);
    const messages = await chats.listMessages(chat.id);
    const sceneIds = [0, 2, 5].map((index) => `scene-${messages[index]!.id}`);
    const rows = await memoryRows(chat.id);
    for (const sceneId of sceneIds.slice(0, 2))
      assert(
        rows.some((row) => row.sceneId === sceneId && row.content),
        "both finished scenes are summarized",
      );
    assert.equal(rows.find((row) => row.id === sceneIds[2])?.status, "open");
    return { chat, messages, sceneIds };
  };
  const memoryRows = async (chatId: string) =>
    (await db.select().from(advancedMemoryRecords).where(eq(advancedMemoryRecords.chatId, chatId))).sort((a, b) =>
      a.id.localeCompare(b.id),
    );
  const checkpoints = async (chatId: string) => {
    const job = (await memory.status(chatId)).job as unknown as Record<string, unknown>;
    return ["processedMessageId", "classifiedMessageId", "sceneCheckMessageId"].map((key) => job[key]);
  };
  await test("deleting the end of a chat reopens the cut scene and keeps earlier scenes, with no model call", async () => {
    const { chat, messages, sceneIds } = await prepared();
    const before = await memoryRows(chat.id);
    const calls = modelCalls;
    applyFeatureSettingsValue(JSON.stringify({ messageTrash: true }));
    try {
      const response = await app.inject({
        method: "POST",
        url: `/api/chats/${chat.id}/messages/bulk-delete`,
        payload: { messageIds: messages.slice(4).map((message) => message.id) },
      });
      assert.equal(response.statusCode, 200);
      assert.equal(response.json().trashed, true, "the messages went to the trash");
    } finally {
      applyFeatureSettingsValue(null);
    }
    const after = await memoryRows(chat.id);
    const ofScene = (rows: typeof after, sceneId: string) => rows.filter((row) => row.sceneId === sceneId);
    assert.deepEqual(ofScene(after, sceneIds[0]!), ofScene(before, sceneIds[0]!), "the earlier scene stays as it was");
    assert.deepEqual(ofScene(after, sceneIds[2]!), [], "a scene with no message left keeps no record");
    assert.deepEqual(
      ofScene(after, sceneIds[1]!).map((row) => [row.id, row.status, row.endMessageId, JSON.parse(row.messageIds)]),
      [[sceneIds[1], "open", messages[3]!.id, [messages[2]!.id, messages[3]!.id]]],
      "the cut scene is the ongoing scene again, ending at its last message, without its old summary",
    );
    assert.deepEqual(await checkpoints(chat.id), Array(3).fill(messages[3]!.id), "the checkpoints move to the new end");
    const status = await memory.status(chat.id);
    assert.deepEqual(status.unpreparedScenes, []);
    assert.equal(
      status.records.some((record) => record.embeddingStatus === "stale"),
      false,
    );
    assert.equal(await memory.getSceneCheck(chat.id), null, "the remaining messages are not checked again");
    await memory.initialize(chat.id);
    assert.equal((await memory.status(chat.id)).job.status, "ready");
    assert.equal(modelCalls, calls, "neither the deletion nor preparing again calls a model");
  });
  await test("deleting the end of a chat reopens a cut scene that lost a message earlier", async () => {
    for (const [first, second] of [
      [3, [4, 5, 6, 7]],
      [4, [3, 5, 6, 7]],
    ] as const) {
      const { chat, messages, sceneIds } = await prepared();
      const calls = modelCalls;
      const inside = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${messages[first]!.id}`,
      });
      assert.equal(inside.statusCode, 200);
      assert(
        (await memoryRows(chat.id)).some((row) => row.sceneId === sceneIds[1] && row.content),
        "the scene keeps its records while later messages remain",
      );
      const end = await app.inject({
        method: "POST",
        url: `/api/chats/${chat.id}/messages/bulk-delete`,
        payload: { messageIds: second.map((index) => messages[index]!.id) },
      });
      assert.equal(end.statusCode, 200);
      assert.deepEqual(
        (await memoryRows(chat.id))
          .filter((row) => row.sceneId === sceneIds[1])
          .map((row) => [row.id, row.status, row.endMessageId, JSON.parse(row.messageIds)]),
        [[sceneIds[1], "open", messages[2]!.id, [messages[2]!.id]]],
        "the cut scene is the ongoing scene again, without its old summary",
      );
      assert.equal(modelCalls, calls);
    }
  });
  await test("deleting inside a chat removes only the scenes left with no message", async () => {
    const { chat, messages, sceneIds } = await prepared();
    const before = await memoryRows(chat.id);
    const saved = await checkpoints(chat.id);
    const calls = modelCalls;
    // The first scene loses its last message, but later messages remain: its records stay as they are, for Fix.
    const single = await app.inject({ method: "DELETE", url: `/api/chats/${chat.id}/messages/${messages[1]!.id}` });
    assert.equal(single.statusCode, 200);
    assert.deepEqual(await memoryRows(chat.id), before);
    const bulk = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/messages/bulk-delete`,
      payload: { messageIds: messages.slice(2, 5).map((message) => message.id) },
    });
    assert.equal(bulk.statusCode, 200);
    assert.deepEqual(
      await memoryRows(chat.id),
      before.filter((row) => row.sceneId !== sceneIds[1]),
      "only the scene deleted whole loses its records",
    );
    assert.deepEqual(await checkpoints(chat.id), saved, "checkpoints at a remaining message stay");
    assert.equal(modelCalls, calls);
  });
  await test("deleting messages drops the summary entries a branch at the new end would drop", async () => {
    const metadata = async (chatId: string) => {
      const raw = (await chats.getById(chatId))!.metadata;
      // Summary entries live in their own table (#10629).
      return {
        ...(typeof raw === "string" ? JSON.parse(raw) : raw),
        summaryEntries: await chats.getSummaryEntries(chatId),
      } as Record<string, any>;
    };
    const entryIds = async (chatId: string) =>
      ((await metadata(chatId)).summaryEntries as { id: string }[]).map((entry) => entry.id);
    // A Roleplay chat without Advanced Memory.
    const chat = await chats.create({ name: "Summaries", mode: "roleplay", characterIds: ["maukie"] });
    assert(chat);
    await chats.createMessagesBatch(
      chat.id,
      ["One", "Two", "Three", "Four", "Five", "Six"].map((content) => ({ role: "user" as const, content })),
    );
    const ids = (await chats.listMessages(chat.id)).map((message) => message.id);
    const entry = (id: string, covered: number[], hidden: number[] = []) => ({
      id,
      content: id,
      origin: "manual",
      messageIds: covered.map((index) => ids[index]),
      ...(hidden.length ? { hiddenMessageIds: hidden.map((index) => ids[index]) } : {}),
    });
    await chats.patchMetadata(chat.id, {
      summaryEntries: [
        entry("early", [0, 1]),
        entry("middle", [2]),
        entry("late", [3, 4, 5], [3]),
        { id: "note", content: "note", origin: "manual" },
      ],
      lastAutomaticSummaryMessageId: ids[5],
    });
    await chats.bulkSetHiddenFromAI(chat.id, [ids[3]!], true);
    const inside = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/messages/bulk-delete`,
      payload: { messageIds: [ids[1], ids[2]] },
    });
    assert.equal(inside.statusCode, 200);
    assert.deepEqual(
      await entryIds(chat.id),
      ["early", "late", "note"],
      "only the entry whose messages were all deleted goes",
    );
    const end = await app.inject({ method: "DELETE", url: `/api/chats/${chat.id}/messages/${ids[5]}` });
    assert.equal(end.statusCode, 200);
    const trimmed = await metadata(chat.id);
    assert.deepEqual(
      (trimmed.summaryEntries as { id: string }[]).map((item) => item.id),
      ["early", "note"],
      "the entry reaching past the new end goes; one with a message deleted earlier and a note with none stay",
    );
    assert.equal(trimmed.summary, "early\n\nnote");
    assert.equal(trimmed.lastAutomaticSummaryMessageId, null, "the automatic summary's deleted last message goes");
    const shown = (await chats.listMessages(chat.id)).find((message) => message.id === ids[3])!;
    assert.equal(JSON.parse(shown.extra as string).hiddenFromAI, false, "a message the dropped entry hid is shown");

    // With Advanced Memory, a cut scene's constant summary goes with its scene.
    const { chat: rewound, messages, sceneIds } = await prepared();
    const summaryOf = async (sceneId: string) =>
      (await memoryRows(rewound.id)).find((row) => row.sceneId === sceneId && row.content)!.id;
    const handled = [await summaryOf(sceneIds[0]!), await summaryOf(sceneIds[1]!)];
    const covering = (id: string, from: number, to: number) => ({
      id,
      content: id,
      origin: "automated",
      sourceMode: "range",
      messageIds: messages.slice(from, to).map((message) => message.id),
    });
    await chats.patchMetadata(
      rewound.id,
      (fresh) => ({
        summaryEntries: [covering("first", 0, 2), covering("second", 2, 5)],
        advancedMemoryState: { ...(fresh.advancedMemoryState as object), constantSummarySceneIds: handled },
      }),
      { withSummaryEntries: true },
    );
    const cut = await app.inject({
      method: "POST",
      url: `/api/chats/${rewound.id}/messages/bulk-delete`,
      payload: { messageIds: messages.slice(4).map((message) => message.id) },
    });
    assert.equal(cut.statusCode, 200);
    assert.deepEqual(await entryIds(rewound.id), ["first"]);
    assert.deepEqual((await metadata(rewound.id)).advancedMemoryState.constantSummarySceneIds, [handled[0]]);

    // A Range entry keeps its saved rangeEndIndex after earlier messages go; deleting the tail later still keeps it.
    const rangeChat = await chats.create({ name: "RangeSummaries", mode: "roleplay", characterIds: ["maukie"] });
    assert(rangeChat);
    await chats.createMessagesBatch(
      rangeChat.id,
      ["One", "Two", "Three", "Four", "Five", "Six"].map((content) => ({ role: "user" as const, content })),
    );
    const rangeIds = (await chats.listMessages(rangeChat.id)).map((message) => message.id);
    await chats.patchMetadata(rangeChat.id, {
      summaryEntries: [
        {
          id: "range-4-5",
          content: "range-4-5",
          origin: "manual",
          sourceMode: "range",
          rangeStartIndex: 4,
          rangeEndIndex: 5,
          messageIds: [rangeIds[3], rangeIds[4]],
        },
      ],
    });
    const earlyDelete = await app.inject({
      method: "POST",
      url: `/api/chats/${rangeChat.id}/messages/bulk-delete`,
      payload: { messageIds: [rangeIds[0], rangeIds[1]] },
    });
    assert.equal(earlyDelete.statusCode, 200);
    const tailDelete = await app.inject({
      method: "DELETE",
      url: `/api/chats/${rangeChat.id}/messages/${rangeIds[5]}`,
    });
    assert.equal(tailDelete.statusCode, 200);
    assert.deepEqual(
      await entryIds(rangeChat.id),
      ["range-4-5"],
      "a Range entry whose covered messages remain survives a tail delete after earlier deletions",
    );

    // An automatic-summary anchor is still cleared when deleted even after every summary entry was removed.
    const anchorChat = await chats.create({ name: "AnchorOnly", mode: "roleplay", characterIds: ["maukie"] });
    assert(anchorChat);
    await chats.createMessagesBatch(
      anchorChat.id,
      ["One", "Two", "Three"].map((content) => ({ role: "user" as const, content })),
    );
    const anchorIds = (await chats.listMessages(anchorChat.id)).map((message) => message.id);
    await chats.patchMetadata(anchorChat.id, {
      summaryEntries: [],
      lastAutomaticSummaryMessageId: anchorIds[1],
    });
    const keepAnchor = await app.inject({
      method: "DELETE",
      url: `/api/chats/${anchorChat.id}/messages/${anchorIds[0]}`,
    });
    assert.equal(keepAnchor.statusCode, 200);
    assert.equal((await metadata(anchorChat.id)).lastAutomaticSummaryMessageId, anchorIds[1]);
    const clearAnchor = await app.inject({
      method: "DELETE",
      url: `/api/chats/${anchorChat.id}/messages/${anchorIds[1]}`,
    });
    assert.equal(clearAnchor.statusCode, 200);
    assert.equal((await metadata(anchorChat.id)).lastAutomaticSummaryMessageId, null);
  });
  await test("a native export imported again, here or on another install, recalls its memories from the start", async () => {
    const { chat, messages, sceneId } = await fixture();
    await chats.patchMetadata(chat.id, {
      advancedMemory: {
        enabled: true,
        narratorCharacterId: "narrator",
        knowledgeStarts: { maukie: null, pantalone: messages[0]!.id },
        knowledgeConfirmed: true,
      },
    });
    helperAudience = "all";
    await memory.initialize(chat.id, { sceneId });
    // Pantalone never saw how the promise ended; the player reviewed the recap for that and corrected it.
    await chats.updateMessageExtra(messages[1]!.id, { hiddenFromAICharacterIds: ["pantalone"] });
    const recap = (await memory.status(chat.id)).records.find((record) => record.kind === "scene" && record.content)!;
    const edited = "EDITED_COMPASS Maukie kept the compass promise.";
    await memory.updateRecord(chat.id, recap.id, { content: edited });
    await memory.initialize(chat.id, { detectScenes: false });
    await chats.patchMetadata(chat.id, (metadata) => ({
      advancedMemoryState: {
        ...(metadata.advancedMemoryState as Record<string, unknown>),
        historyClassified: true,
        hiddenHistoryClassified: true,
        contextStarts: [
          {
            messageId: messages[2]!.id,
            sceneStartMessageId: messages[2]!.id,
            manualStartMessageId: messages[2]!.id,
            audienceCharacterIds: [],
          },
          {
            messageId: messages[2]!.id,
            sceneStartMessageId: messages[2]!.id,
            manualStartMessageId: messages[2]!.id,
            audienceCharacterIds: ["maukie"],
          },
        ],
      },
    }));
    assert.equal((await memory.status(chat.id)).job.status, "ready");
    const exported = await app.inject({ method: "GET", url: `/api/chats/${chat.id}/export?format=jsonl` });
    assert.equal(exported.statusCode, 200, exported.body);
    const file: string = exported.body;
    const upload = async (url: string, content: string, fields: Record<string, string> = {}) => {
      const boundary = "marinara-memory-reimport";
      const response = await app.inject({
        method: "POST",
        url,
        headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
        payload: Buffer.concat([
          ...Object.entries(fields).map(([name, value]) =>
            Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`),
          ),
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="Recovery.jsonl"\r\n` +
              "Content-Type: application/jsonl\r\n\r\n",
          ),
          Buffer.from(content),
          Buffer.from(`\r\n--${boundary}--\r\n`),
        ]),
      });
      assert.equal(response.statusCode, 200, response.body);
      const chatId = response.json().chatId as string;
      assert(chatId, response.body);
      return chatId;
    };
    const vectors = async (chatId: string) =>
      (await db.select().from(advancedMemoryRecords).where(eq(advancedMemoryRecords.chatId, chatId))).filter(
        (row) => row.embedding,
      ).length;
    // The import indexes its memories in the background, as Reindex does, and leaves memory ready.
    const indexed = async (chatId: string) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const { job } = await memory.status(chatId);
        if (job.id && job.status !== "running") return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    const expectRestored = async (chatId: string, cast: { maukie: string; pantalone: string; narrator: string }) => {
      await indexed(chatId);
      const copied = await chats.listMessages(chatId);
      assert.deepEqual(JSON.parse((await chats.getById(chatId))!.characterIds), Object.values(cast));
      assert.equal(copied[1]!.characterId, cast.maukie, "messages name this install's characters");
      assert.deepEqual(JSON.parse(copied[1]!.extra).hiddenFromAICharacterIds, [cast.pantalone]);
      const status = await memory.status(chatId);
      assert.equal(status.job.status, "ready", "the import keeps the exported preparation");
      assert.equal(status.settings.knowledgeConfirmed, true);
      assert.equal(status.settings.narratorCharacterId, cast.narrator);
      assert.deepEqual(status.settings.knowledgeStarts, { [cast.maukie]: null, [cast.pantalone]: copied[0]!.id });
      assert.equal(status.job.historyClassified, true);
      assert.equal(status.job.processedMessageId, copied[2]!.id, "the checked prefix is not prepared again");
      assert.equal(status.job.sceneCheckMessageId, copied[2]!.id, "the first reply does not check old scenes again");
      assert.deepEqual(status.job.contextStarts, [
        {
          messageId: copied[2]!.id,
          sceneStartMessageId: copied[2]!.id,
          manualStartMessageId: copied[2]!.id,
          audienceCharacterIds: [],
        },
        {
          messageId: copied[2]!.id,
          sceneStartMessageId: copied[2]!.id,
          manualStartMessageId: copied[2]!.id,
          audienceCharacterIds: [cast.maukie],
        },
      ]);
      const restored = status.records.find((record) => record.kind === "scene" && record.content)!;
      assert.equal(restored.content, edited);
      assert.equal(restored.manualOverride, true);
      assert.equal(restored.enabled, true);
      assert.deepEqual(restored.audienceCharacterIds, [cast.maukie, cast.pantalone].sort());
      for (const reader of [cast.maukie, cast.pantalone]) {
        const recall = await memory.prepare({
          chatId,
          messages: copied,
          audienceCharacterIds: [reader],
          budgetTokens: 12000,
          readOnly: true,
        });
        assert.deepEqual(recall.receipt.recalledSceneIds, [`scene-${copied[0]!.id}`], `${reader} recalls the scene`);
        assert(!recall.receipt.reasons.includes("preparation-needed"));
        assert.match(recall.recalledScenes ?? "", /EDITED_COMPASS/u);
      }
    };
    const original = { maukie: "maukie", pantalone: "pantalone", narrator: "narrator" };
    // The chat list's Import chat sends only the file; Branches imports into the open chat.
    await expectRestored(await upload("/api/import/st-chat", file), original);
    const [header, ...lines] = file.split("\n");
    const legacyHeader = JSON.parse(header!);
    delete legacyHeader.chat_metadata.marinara_metadata.characters;
    const legacyFile = [JSON.stringify(legacyHeader), ...lines].join("\n");
    await expectRestored(await upload("/api/import/st-chat-into-group", legacyFile, { chatId: chat.id }), original);

    // Another install: the same cast made again, under new ids.
    for (const id of Object.values(original)) await db.delete(characters).where(eq(characters.id, id));
    const remade = { maukie: "maukie-remade", pantalone: "pantalone-remade", narrator: "narrator-remade" };
    for (const [key, name] of [
      ["maukie", "Maukie"],
      ["pantalone", "Pantalone"],
      ["narrator", "Powers That Be"],
    ] as const)
      await db.insert(characters).values({
        id: remade[key],
        data: JSON.stringify({ name }),
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
      });
    await expectRestored(await upload("/api/import/st-chat", file), remade);
    const host = await chats.create({
      name: "Recovery",
      mode: "roleplay",
      connectionId: chat.connectionId,
      characterIds: Object.values(remade),
    });
    assert(host);
    const branch = await upload("/api/import/st-chat-into-group", file, { chatId: host.id });
    await expectRestored(branch, remade);
    assert((await vectors(branch)) > 0, "this install's embedder makes the vectors the file leaves out");

    // A message changed in the file still disables the memory made from it, and the prompt keeps the messages that
    // memory covered: the saved start that left them out does not come back.
    const tampered = [
      header,
      ...lines.map((line) => {
        const message = JSON.parse(line);
        if (message.marinara_message_id !== messages[1]!.id) return line;
        return JSON.stringify({ ...message, mes: "The compass promise is broken.", swipes: [] });
      }),
    ].join("\n");
    const changed = await upload("/api/import/st-chat", tampered);
    await indexed(changed);
    const changedStatus = await memory.status(changed);
    assert.equal(changedStatus.records.find((record) => record.content === edited)?.enabled, false);
    assert.equal(changedStatus.job.status, "ready");
    assert.deepEqual(changedStatus.job.contextStarts, [], "no start leaves out messages no enabled memory covers");
    for (const id of Object.values(remade)) await db.delete(characters).where(eq(characters.id, id));
    for (const [id, name] of [
      ["maukie", "Maukie"],
      ["pantalone", "Pantalone"],
      ["narrator", "Powers That Be"],
    ])
      await db
        .insert(characters)
        .values({ id, data: JSON.stringify({ name }), createdAt: "2026-01-01", updatedAt: "2026-01-01" });
  });
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await db._fileStore.close();
  rmSync(directory, { recursive: true, force: true });
}
