/**
 * Pasta-Devs/Marinara-Engine#10160: writers that read a card's extensions, change them and write them back must do it
 * on `withCharacterUpdateQueue`, re-reading the card inside, or a queued write of the same card (editor save,
 * `updateCharacterExtensions`, wardrobe `setTags`) that lands in between is silently lost.
 *
 * The store handed to the command runtimes fires a queued `updateExtensions` while the runtime is reading the card,
 * then pauses. Unqueued, that write finishes during the pause and the runtime's stale copy overwrites it; queued, it
 * waits its turn and both changes survive. For the /status route the test itself holds the card's queue the way the
 * editor's save route does (read, pause, write the whole extensions back): an unqueued status sync lands in the pause
 * and the save puts the old status back; queued, it waits and writes on top of the save.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CharacterData } from "../../../packages/shared/src/index.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-extension-write-queue-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage, withCharacterUpdateQueue } =
  await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { conversationRoutes } = await import("../../../packages/server/src/routes/conversation.routes.js");
const { parseCharacterCommands } =
  await import("../../../packages/server/src/services/conversation/character-commands.js");
const { handleConversationScheduleCommand } =
  await import("../../../packages/server/src/services/generation/conversation-schedule-command-runtime.js");
const { handleConversationSideEffectCommand } =
  await import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js");
const { handleProfessorMariCommand } =
  await import("../../../packages/server/src/services/generation/professor-mari-command-runtime.js");

const pause = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(conversationRoutes);
try {
  const storage = createCharactersStorage(db);
  const card = (name: string, extensions: Record<string, unknown> = {}) =>
    ({ name, description: `${name} description`, extensions }) as unknown as CharacterData;
  // Both start with a key the concurrent write changes: a stale copy that still holds the old value puts it back.
  const ada = await storage.create(card("Ada", { characterMemories: [], wardrobeTags: [] }));
  const bo = await storage.create(card("Bo", { wardrobeTags: [] }));
  assert.ok(ada && bo);

  const extensionsOf = async (id: string) =>
    (JSON.parse((await storage.getById(id))!.data as string) as CharacterData).extensions as Record<string, unknown>;

  /**
   * The real storage, except that the first read of `targetId` fires `write` and pauses before returning. The storage's
   * own `update()` reads through it too (`this.getById`), so an unqueued read-then-write is caught either way.
   */
  function storeWithConcurrentWrite(targetId: string, write: () => Promise<unknown>) {
    const pending: Promise<unknown>[] = [];
    let fired = false;
    const fire = async () => {
      if (fired) return;
      fired = true;
      pending.push(write());
      await pause();
    };
    const store = Object.create(storage) as typeof storage;
    store.getById = async (id: string, chatId?: string) => {
      const row = await storage.getById(id, chatId);
      if (id === targetId) await fire();
      return row;
    };
    return { store, settled: () => Promise.all(pending) };
  }

  // 1. The `memory` command appends to Ada's characterMemories while a package writes another key.
  {
    const { store, settled } = storeWithConcurrentWrite(ada.id, () =>
      storage.updateExtensions(ada.id, { wardrobeTags: ["coat"] }),
    );
    const handled = await handleConversationSideEffectCommand({
      command: { type: "memory", target: "Ada", summary: "met Bo at the docks" },
      characterId: bo.id,
      chatId: "chat-1",
      chars: store,
      chats: { getById: async () => null },
    });
    await settled();
    assert.equal(handled, true);
    const extensions = await extensionsOf(ada.id);
    assert.deepEqual(extensions.wardrobeTags, ["coat"], "the concurrent package write survives the memory command");
    assert.deepEqual(
      (extensions.characterMemories as Array<{ summary: string; from: string }>).map(({ summary, from }) => ({
        summary,
        from,
      })),
      [{ summary: "met Bo at the docks", from: "Bo" }],
      "the memory is stored",
    );
  }

  // 2. Professor Mari's update_character rewrites Bo's appearance while a package writes another key.
  {
    const { store, settled } = storeWithConcurrentWrite(bo.id, () =>
      storage.updateExtensions(bo.id, { wardrobeTags: ["hat"] }),
    );
    const actions: Array<Record<string, unknown>> = [];
    await handleProfessorMariCommand({
      command: { type: "update_character", name: "Bo", appearance: "tall, red scarf" },
      characterId: null,
      chatId: "chat-1",
      sourceChatMetadata: {},
      isHomeProfessorMariAssistantChat: true,
      db,
      stores: { chars: store, chats: null, lorebooksStore: null, presets: null },
      sendAssistantAction: (data) => actions.push(data),
    });
    await settled();
    const extensions = await extensionsOf(bo.id);
    assert.deepEqual(extensions.wardrobeTags, ["hat"], "the concurrent package write survives update_character");
    assert.equal(extensions.appearance, "tall, red scarf", "Mari's change is stored");
    assert.deepEqual(
      actions.map((action) => action.action),
      ["character_updated"],
    );
  }

  // 3. GET /status/:chatId syncs Cy's live status while an editor-style save holds the card's queue.
  {
    const cy = await storage.create(
      card("Cy", { conversationStatus: "stale", conversationActivity: "stale", wardrobeTags: [] }),
    );
    assert.ok(cy);
    const chats = createChatsStorage(db);
    const chat = await chats.create({ name: "Cy chat", mode: "conversation", characterIds: [cy.id] });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, { conversationSchedulesEnabled: false });
    let statusRequest: PromiseLike<{ statusCode: number; body: string }> | undefined;
    await withCharacterUpdateQueue(cy.id, async () => {
      const before = await extensionsOf(cy.id);
      statusRequest = app.inject({ method: "GET", url: `/status/${chat.id}` });
      await pause(200);
      await storage.update(
        cy.id,
        { extensions: { ...before, wardrobeTags: ["scarf"] } } as Partial<CharacterData>,
        undefined,
        { skipVersionSnapshot: true, mergeExtensions: false },
      );
    });
    const response = await statusRequest!;
    assert.equal(response.statusCode, 200, response.body);
    const extensions = await extensionsOf(cy.id);
    assert.deepEqual(extensions.wardrobeTags, ["scarf"], "the editor save survives");
    assert.notEqual(extensions.conversationStatus, "stale", "the status sync survives the editor save");
  }

  // 4. schedule_update reads presence, then waits on the queue while the user sets a manual status (no end time).
  //    The manual status still wins: the command looks at the card again inside the queue.
  {
    const di = await storage.create(card("Di"));
    assert.ok(di);
    const chats = createChatsStorage(db);
    const chat = await chats.create({ name: "Di chat", mode: "conversation", characterIds: [di.id] });
    assert.ok(chat);
    const manual = { status: "offline", activity: "Away", createdAt: new Date().toISOString(), expiresAt: null };
    const updates: Array<Record<string, unknown>> = [];
    let commandRun: Promise<unknown> | undefined;
    await withCharacterUpdateQueue(di.id, async () => {
      const [command] = parseCharacterCommands('[schedule_update: status="online", duration="1h"]').commands;
      commandRun = handleConversationScheduleCommand({
        command,
        characterId: di.id,
        chatId: chat.id,
        chats,
        characters: storage,
        sendUpdated: (data: Record<string, unknown>) => updates.push(data),
      } as never);
      await pause(200);
      await storage.update(
        di.id,
        { extensions: { conversationStatusOverride: manual } } as Partial<CharacterData>,
        undefined,
        {
          skipVersionSnapshot: true,
        },
      );
    });
    await commandRun;
    assert.deepEqual(updates, [], "the command does not report a status it did not set");
    assert.deepEqual((await extensionsOf(di.id)).conversationStatusOverride, manual, "the manual status is kept");
  }

  console.log("character-extension-write-queue: ok");
} finally {
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
