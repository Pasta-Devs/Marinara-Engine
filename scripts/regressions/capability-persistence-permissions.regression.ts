import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  CapabilityPersistenceHost,
  CapabilityPersistenceSession,
} from "../../packages/shared/src/types/capability-runtime.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-permission-proof-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
const serverRequire = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = serverRequire("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { createCapabilityPersistenceHost } =
  await import("../../packages/server/src/services/capability-packages/capability-persistence.service.js");
const { collectRoleplayEventContext } =
  await import("../../packages/server/src/services/capability-packages/capability-roleplay-events.service.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { capabilityModuleRuntime } =
  await import("../../packages/server/src/services/capability-packages/capability-module-runtime.service.js");
const { getCapabilityService } =
  await import("../../packages/server/src/services/capability-packages/capability-service-registry.service.js");
const { advancedMemoryRecords } = await import("../../packages/server/src/db/schema/advanced-memory.js");
const { messages } = await import("../../packages/server/src/db/schema/chats.js");
const { gameStateSnapshots } = await import("../../packages/server/src/db/schema/game-state.js");
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
const timestamp = new Date().toISOString();
const permissions = [[], ["chat-read"], ["chat-write"], ["chat-read", "chat-write"]];
const packages = permissions.map((granted, index) => {
  const id = `permission-proof-${index}`;
  const source = `export function activate(context) { return context.api.registerService("${id}", context.api.runtime.persistence); }`;
  const manifest = {
    schemaVersion: 1,
    id,
    name: id,
    version: "1.0.0",
    description: "Local permission proof",
    engine: { min: "2.3.0", maxExclusive: "3.0.0" },
    kind: ["agent"],
    entrypoints: { server: "server.mjs" },
    permissions: granted,
    restartRequired: false,
    files: [
      {
        path: "server.mjs",
        bytes: Buffer.byteLength(source),
        sha256: createHash("sha256").update(source).digest("hex"),
      },
    ],
  };
  const root = join(dir, "capability-packages", "versions", id, "1.0.0");
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "server.mjs"), source);
  writeFileSync(join(root, "manifest.json"), JSON.stringify(manifest));
  return {
    id,
    version: "1.0.0",
    manifest,
    installedAt: timestamp,
    status: "active",
    readiness: "ready",
    error: null,
    legacy: false,
  };
});
writeFileSync(join(dir, "capability-packages", "installed.json"), JSON.stringify({ schemaVersion: 1, packages }));
try {
  const chat = (await createChatsStorage(db).create({
    name: "Permission proof",
    mode: "roleplay",
    characterIds: [],
    promptPresetId: null,
  }))!;
  const trusted = createCapabilityPersistenceHost(db);
  const metadata = (value: string) => ({ chatId: chat.id, metadata: { proof: value }, updatedAt: timestamp });
  const snapshot = {
    id: "snapshot-proof",
    chatId: chat.id,
    messageId: "",
    swipeIndex: 0,
    currentLocationId: "harbor",
    definitionRevision: 1,
    source: "bootstrap" as const,
    transitionCommandId: null,
    transitionPayloadHash: null,
    createdAt: timestamp,
  };
  const reads: Array<(host: CapabilityPersistenceSession) => Promise<unknown>> = [
    (h) => h.listChats(),
    (h) => h.getChat(chat.id),
    (h) => h.listMessages(chat.id),
    (h) => h.getGameState!(chat.id),
    (h) => h.listGameStates!(chat.id),
    (h) => h.listChatSummaries!(chat.id),
    (h) => h.spatialSnapshots.getById(snapshot.id),
    (h) => h.spatialSnapshots.getByAnchor(chat.id, "", 0),
    (h) => h.spatialSnapshots.getByCommand(chat.id, "command"),
    (h) => h.spatialSnapshots.listByAnchors(chat.id, []),
    (h) => h.spatialSnapshots.listForChat(chat.id),
    (h) => h.spatialSnapshots.hasMessageSnapshots(chat.id),
    (h) => h.spatialSnapshots.getLatest(chat.id),
    (h) => h.spatialSnapshots.getBootstrap(chat.id),
  ];
  const writes: Array<(host: CapabilityPersistenceSession) => Promise<unknown>> = [
    (h) => h.updateChatMetadata(metadata("denied")),
    (h) => h.updateChatActivity({ chatId: chat.id, updatedAt: timestamp, lastMessageAt: timestamp }),
    (h) => h.markGameStateSnapshotCommitted(chat.id, "missing-snapshot"),
    (h) =>
      h.createMessageWithSwipe({
        id: "message",
        swipeId: "swipe",
        chatId: chat.id,
        role: "assistant",
        characterId: null,
        content: "Denied",
        extra: {},
        createdAt: timestamp,
      }),
    (h) =>
      h.appendRoleplayEvent!({
        id: "event",
        chatId: chat.id,
        messageId: "message",
        swipeIndex: 0,
        sourcePackageId: "proof",
        eventType: "note",
        subjectCharacterIds: [],
        audience: "public",
        text: "Denied",
        data: {},
        createdAt: timestamp,
        idempotencyKey: "event",
      }),
    (h) => h.spatialSnapshots.create(snapshot),
    (h) => h.spatialSnapshots.replaceBootstrap(snapshot),
    (h) => h.spatialSnapshots.replaceAtAnchor(snapshot),
  ];
  // listChatSummaries hands back a chat's stored summaries (the permission gate is in `reads` above).
  assert.deepEqual(await trusted.listChatSummaries!(chat.id), {
    day: {},
    week: {},
    rolling: [],
    gameSessions: [],
    advancedMemory: [],
  });
  const rolling = {
    id: "summary-1",
    kind: "rolling",
    origin: "manual",
    title: "Manual summary",
    content: "They met at the harbor.",
    enabled: false,
    sourceMode: "last",
    tokenEstimate: 6,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const session = {
    sessionNumber: 1,
    summary: "The party left town.",
    resumePoint: "At the gate.",
    partyDynamics: "",
    partyState: "",
    keyDiscoveries: ["A map"],
    characterMoments: [],
    littleDetails: [],
    statsSnapshot: {},
    npcUpdates: [],
    timestamp,
  };
  const summarized = (await createChatsStorage(db).create({
    name: "Summaries proof",
    mode: "conversation",
    characterIds: [],
    promptPresetId: null,
  }))!;
  await createChatsStorage(db).patchMetadata(summarized.id, {
    daySummaries: { "01.02.2026": { summary: "A quiet day.", keyDetails: ["Tea"] }, "02.02.2026": "malformed" },
    weekSummaries: { "26.01.2026": { summary: "A week of rain.", keyDetails: [] } },
    summaryEntries: [rolling],
    gamePreviousSessionSummaries: [session],
  });
  // Advanced Memory (1.391): enabled scene recaps with Long-Term Memory's block as stored; nothing else.
  const record = (id: string, values: Record<string, unknown>) => ({
    id,
    chatId: summarized.id,
    sceneId: "scene-m1",
    kind: "scene",
    status: "closed",
    startMessageId: "m1",
    endMessageId: "m2",
    messageIds: '["m1","m2"]',
    audienceCharacterIds: '["maukie"]',
    content: "They crossed the river.",
    title: "River",
    timeline: null,
    sourceFingerprint: "fingerprint",
    createdAt: timestamp,
    updatedAt: timestamp,
    ...values,
  });
  const block = '{"facts":["the compass"]}';
  for (const row of [
    record("scene-2", { content: "Later.", createdAt: "2999-01-01T00:00:00.000Z", structuredMemory: null }),
    record("scene-1", { structuredMemory: block }),
    record("scene-off", { enabled: 0, structuredMemory: block }),
    record("scene-m1", { content: "" }),
    record("scene-work-preparation", { content: "", status: "open" }),
    record("continuity-1", { kind: "continuity", structuredMemory: block }),
  ])
    await db.insert(advancedMemoryRecords).values(row as typeof advancedMemoryRecords.$inferInsert);
  const advancedMemory = [
    {
      id: "scene-1",
      sceneId: "scene-m1",
      kind: "scene",
      title: "River",
      content: "They crossed the river.",
      timeline: null,
      startMessageId: "m1",
      endMessageId: "m2",
      audienceCharacterIds: ["maukie"],
      sourceFingerprint: "fingerprint",
      updatedAt: timestamp,
      memory: block,
    },
    {
      id: "scene-2",
      sceneId: "scene-m1",
      kind: "scene",
      title: "River",
      content: "Later.",
      timeline: null,
      startMessageId: "m1",
      endMessageId: "m2",
      audienceCharacterIds: ["maukie"],
      sourceFingerprint: "fingerprint",
      updatedAt: timestamp,
      memory: null,
    },
  ];
  assert.deepEqual(await trusted.listChatSummaries!(summarized.id), {
    day: { "01.02.2026": { summary: "A quiet day.", keyDetails: ["Tea"] } },
    week: { "26.01.2026": { summary: "A week of rain.", keyDetails: [] } },
    rolling: [rolling],
    gameSessions: [session],
    advancedMemory,
  });
  // A story event's text is saved and read back whole. The limit on an event is for the package's own data only.
  const eventText = `${"Maukie texted about the harbor. ".repeat(400)}EVENT-END`;
  const appendEvent = (id: string, data: unknown) =>
    trusted.appendRoleplayEvent!({
      id,
      chatId: summarized.id,
      messageId: "m1",
      swipeIndex: 0,
      sourcePackageId: "proof",
      eventType: "note",
      subjectCharacterIds: [],
      audience: "public",
      text: eventText,
      data,
      createdAt: timestamp,
      idempotencyKey: id,
    });
  assert.equal((await appendEvent("event-long", {}))?.text, eventText);
  assert.equal(await appendEvent("event-heavy", { blob: "x".repeat(8_000) }), null);
  assert.equal(
    await collectRoleplayEventContext(db, summarized.id, []),
    `[Recent phone activity in this scene]\n- ${eventText}`,
  );
  // On a small window the newest event stays whole and the older one makes room.
  await trusted.appendRoleplayEvent!({
    id: "event-new",
    chatId: summarized.id,
    messageId: "m1",
    swipeIndex: 0,
    sourcePackageId: "proof",
    eventType: "note",
    subjectCharacterIds: [],
    audience: "public",
    text: "Maukie hangs up.",
    data: {},
    createdAt: new Date(Date.parse(timestamp) + 1000).toISOString(),
    idempotencyKey: "event-new",
  });
  assert.equal(
    await collectRoleplayEventContext(db, summarized.id, [], 200),
    "[Recent phone activity in this scene]\n- Maukie hangs up.",
  );
  // listGameStates (1.833): the committed snapshot of each message's active swipe, in message order.
  const stated = (await createChatsStorage(db).create({
    name: "Game states proof",
    mode: "roleplay",
    characterIds: [],
    promptPresetId: null,
  }))!;
  const at = (n: number) => `2026-01-01T00:00:0${n}.000Z`;
  const message = (id: string, n: number, activeSwipeIndex = 0) =>
    ({
      id,
      chatId: stated.id,
      role: "assistant",
      characterId: null,
      content: id,
      activeSwipeIndex,
      createdAt: at(n),
    }) as typeof messages.$inferInsert;
  const snap = (id: string, messageId: string, swipeIndex: number, date: string, committed: number, n: number) =>
    ({
      id,
      chatId: stated.id,
      messageId,
      swipeIndex,
      date,
      time: "noon",
      presentCharacters: '[{"characterId":"c1"}]',
      committed,
      createdAt: at(n),
    }) as typeof gameStateSnapshots.$inferInsert;
  for (const row of [message("m-b", 2), message("m-a", 1), message("m-c", 3), message("m-d", 4, 1), message("m-e", 5)])
    await db.insert(messages).values(row);
  for (const row of [
    snap("s-b", "m-b", 0, "Day 2", 1, 2),
    snap("s-a", "m-a", 0, "Day 1", 1, 1),
    snap("s-c", "m-c", 0, "Day 3", 0, 3),
    snap("s-d0", "m-d", 0, "Day 4 old swipe", 1, 4),
    snap("s-d1", "m-d", 1, "Day 4", 1, 5),
    snap("s-gone", "m-gone", 0, "Deleted", 1, 6),
  ])
    await db.insert(gameStateSnapshots).values(row);
  const listed = await trusted.listGameStates!(stated.id);
  assert.deepEqual(
    listed.map((state) => [state.messageId, state.swipeIndex, state.date, state.snapshotId]),
    [
      ["m-a", 0, "Day 1", "s-a"],
      ["m-b", 0, "Day 2", "s-b"],
      ["m-d", 1, "Day 4", "s-d1"],
    ],
  );
  assert.deepEqual(listed[0]?.presentCharacterIds, ["c1"]);
  assert.deepEqual(await trusted.listGameStates!("no-such-chat"), []);
  // The older single summary reads as a legacy entry dated with the chat's own update time, not the read time.
  await createChatsStorage(db).patchMetadata(summarized.id, { summaryEntries: [], summary: "They met at the harbor." });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const [legacy] = (await trusted.listChatSummaries!(summarized.id)).rolling;
  assert.equal(legacy?.origin, "legacy");
  assert.equal(legacy?.createdAt, (await createChatsStorage(db).getById(summarized.id))?.updatedAt);
  // Stored game sessions can lack fields (older ones hold `revelations`); each one reads back complete and stable.
  await createChatsStorage(db).patchMetadata(summarized.id, {
    gamePreviousSessionSummaries: [
      { sessionNumber: 3, summary: "Partial.", revelations: ["A rumor"] },
      { summary: "Unnumbered.", keyDiscoveries: ["Map"], revelations: ["Map", "Gate"], statsSnapshot: "bad" },
    ],
  });
  const stamp = (await createChatsStorage(db).getById(summarized.id))?.updatedAt;
  const complete = { resumePoint: "", partyDynamics: "", partyState: "", characterMoments: [], littleDetails: [] };
  const sessions = (await trusted.listChatSummaries!(summarized.id)).gameSessions;
  assert.deepEqual(sessions, [
    {
      ...complete,
      sessionNumber: 3,
      summary: "Partial.",
      keyDiscoveries: ["A rumor"],
      statsSnapshot: {},
      npcUpdates: [],
      timestamp: stamp,
    },
    {
      ...complete,
      sessionNumber: 2,
      summary: "Unnumbered.",
      keyDiscoveries: ["Map", "Gate"],
      statsSnapshot: {},
      npcUpdates: [],
      timestamp: stamp,
    },
  ]);
  assert.deepEqual((await trusted.listChatSummaries!(summarized.id)).gameSessions, sessions);
  for (const item of packages) {
    // Actual registry read, digest verification, runtime snapshot, module import,
    // activation and service registration; no runtime or persistence mocks.
    const activated = await capabilityModuleRuntime.activatePackage(app, item.id);
    assert.equal(activated.readiness, "ready");
    const host = getCapabilityService<CapabilityPersistenceHost>(item.id)!;
    assert.ok(host);
    const canRead = item.manifest.permissions.includes("chat-read");
    const canWrite = item.manifest.permissions.includes("chat-write");
    if (!canRead)
      for (const read of reads) {
        await assert.rejects(() => read(host), /requires chat-read permission/);
        await assert.rejects(() => host.transaction(read), /requires chat-read permission/);
      }
    if (!canWrite)
      for (const write of writes) {
        await assert.rejects(() => write(host), /requires chat-write permission/);
        await assert.rejects(() => host.transaction(write), /requires chat-write permission/);
      }
    if (canRead) assert.equal((await host.getChat(chat.id))?.id, chat.id);
    if (canRead) assert.deepEqual((await host.listChatSummaries!(summarized.id)).advancedMemory, advancedMemory);
    if (canWrite) {
      await host.transaction((session) => session.updateChatMetadata(metadata(item.id)));
      assert.equal(JSON.parse((await trusted.getChat(chat.id))!.metadata as string).proof, item.id);
      await host.spatialSnapshots.replaceBootstrap(snapshot);
      assert.equal((await trusted.spatialSnapshots.getBootstrap(chat.id))?.currentLocationId, "harbor");
    }
    if (canRead) assert.ok(Array.isArray(await host.spatialSnapshots.listForChat(chat.id)));
    if (!canRead && !canWrite) {
      let called = false;
      await assert.rejects(
        () =>
          host.withChatLock(chat.id, async () => {
            called = true;
          }),
        /chat-read or chat-write/,
      );
      assert.equal(called, false);
    } else {
      await host.withChatLock(chat.id, async () => {
        if (canRead) assert.equal((await host.getChat(chat.id))?.id, chat.id);
        else await assert.rejects(() => host.getChat(chat.id), /requires chat-read/);
        if (!canWrite) await assert.rejects(() => host.updateChatMetadata(metadata("denied")), /requires chat-write/);
      });
    }
    await capabilityModuleRuntime.deactivatePackage(item.id);
    assert.equal(getCapabilityService(item.id), null);
  }
  const mutable: string[] = [];
  const restricted = createCapabilityPersistenceHost(db, mutable);
  mutable.push("chat-write");
  await assert.rejects(() => restricted.updateChatMetadata(metadata("mutated")), /requires chat-write/);
  assert.deepEqual(await trusted.listMessages(chat.id), [], "denied writes created no messages or swipes");
} finally {
  await capabilityModuleRuntime.stop();
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("Activated package chat permissions gate persistence, spatial snapshots, locks and transaction sessions.");
