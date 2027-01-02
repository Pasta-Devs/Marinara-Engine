// A lorebook's "New entries" setting places every entry whose creator names no position. An agent that saved memories
// always wrote them before the character, so each one had to be moved to its Outlet by hand. The setting only places:
// the order stays with the agent's New entry order.
//
// Project imports are DYNAMIC, after the env assignments (see the gallery suites for why).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-new-entry-placement-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { resolveGenerationTools } =
  await import("../../../packages/server/src/services/generation/tool-resolution-runtime.js");
const { persistLorebookKeeperUpdates } =
  await import("../../../packages/server/src/routes/generate/lorebook-keeper-utils.js");
const { MariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
const { importMarinara } = await import("../../../packages/server/src/services/import/marinara.importer.js");
const { lorebooksRoutes } = await import("../../../packages/server/src/routes/lorebooks.routes.js");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");

const db = await getDB();
const lorebooks = createLorebooksStorage(db);
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });

const memories = { position: 7 as const, outletName: "memory_fragments", depth: 4 };
const place = (entry: any) => [entry?.position, entry?.outletName];
const OUTLET = [7, "memory_fragments"];
const BEFORE = [0, ""];

try {
  const chat = (await chats.create({ name: "Placement", mode: "roleplay", characterIds: [] }))!;

  /** Saves through save_lorebook_entry, as a custom agent with the Lorebook Writer on does. */
  const agentSaves = async (lorebookId: string, name: string, newLorebookEntryOrder?: unknown) => {
    const agent = {
      id: "memory-agent",
      type: "memory-agent",
      name: "Memory agent",
      phase: "parallel",
      promptTemplate: "Save memories",
      connectionId: null,
      settings: { enabledTools: ["save_lorebook_entry"], writableLorebookId: lorebookId, newLorebookEntryOrder },
      isCustomAgent: true,
      provider: {},
      model: "fixture",
    } as any;
    await resolveGenerationTools({
      requestBody: {},
      chatId: chat.id,
      chatMetadata: {},
      chats,
      agentsStore: {},
      customToolsStore: { listEnabled: async () => [] },
      lorebooksStore: lorebooks,
      resolvedAgents: [agent],
      enabledConfigs: [],
      promptCharacterIds: [],
      personaId: null,
      activeLorebookIds: [],
      excludedLorebookIds: [],
      excludedSourceAgentIds: [],
      gameSpotifyMusicEnabled: false,
      agentContext: {
        chatId: chat.id,
        chatMode: "roleplay",
        recentMessages: [],
        mainResponse: null,
        gameState: null,
        characters: [],
        persona: null,
        memory: {},
        writableLorebookIds: [lorebookId],
        chatSummary: null,
      },
      emitMetadataPatch() {},
      getLorebookSourceMessageRefs: () => [],
    } as any);
    const result = JSON.parse(
      await agent.toolContext.executeToolCall({
        id: name,
        type: "function",
        function: {
          name: "save_lorebook_entry",
          arguments: JSON.stringify({ name, content: `${name} happened.`, keys: [name], mode: "create" }),
        },
      }),
    );
    assert.equal(result.applied, true, JSON.stringify(result));
    return (await lorebooks.getEntry(result.entryId))!;
  };

  await runNamedCases([
    {
      name: "the agent's entries land in the Outlet under every New entry order",
      run: async () => {
        const book = (await lorebooks.create({ name: "Memories", newEntryPlacement: memories }))!;
        assert.deepEqual(book.newEntryPlacement, memories, "the setting is stored and read back");
        await lorebooks.createEntry({ lorebookId: book.id, name: "Older", order: 703, position: 1 });

        const growing = await agentSaves(book.id, "Day 26", "growing");
        assert.deepEqual([...place(growing), growing.order], [...OUTLET, 704], "Growing still counts up");
        const next = await agentSaves(book.id, "Day 27", "growing");
        assert.deepEqual([...place(next), next.order], [...OUTLET, 705]);
        const fixed = await agentSaves(book.id, "Fixed", 50);
        assert.deepEqual([...place(fixed), fixed.order], [...OUTLET, 50], "Fixed keeps its number");
        const unset = await agentSaves(book.id, "Default");
        assert.deepEqual([...place(unset), unset.order], [...OUTLET, 100], "Default stays 100");

        // Lorebook Keeper and approved proposals write here, with the same order setting.
        await persistLorebookKeeperUpdates({
          lorebooksStore: lorebooks,
          chatId: chat.id,
          preferredTargetLorebookId: book.id,
          writableLorebookIds: [book.id],
          writerOrder: "growing",
          updates: [
            { name: "Kept", content: "Kept by Keeper." },
            { name: "Older", content: "Rewritten by Keeper." },
          ],
        } as any);
        const entries = await lorebooks.listEntries(book.id);
        const kept = entries.find((entry) => entry.name === "Kept")!;
        assert.deepEqual([...place(kept), kept.order], [...OUTLET, 706]);
        assert.deepEqual(
          place(entries.find((entry) => entry.name === "Older")),
          [1, ""],
          "an agent updating an entry leaves it where it is",
        );
      },
    },

    {
      name: "the API: Add Entry sends no position, a copy sends its own",
      run: async () => {
        const book = (await lorebooks.create({ name: "API", newEntryPlacement: memories }))!;
        const post = async (path: string, payload: unknown) => {
          const response = await app.inject({
            method: "POST",
            url: `/api/lorebooks/${book.id}/${path}`,
            payload,
          } as any);
          assert.equal(response.statusCode, 200, response.body);
          return response.json();
        };
        assert.deepEqual(place(await post("entries", { name: "New Entry" })), OUTLET);
        assert.deepEqual(place(await post("entries", { name: "Copy", position: 0 })), BEFORE, "a sent position wins");
        const bulk = await post("entries/bulk", { entries: [{ name: "Bulk" }, { name: "Bulk copy", position: 1 }] });
        assert.deepEqual(bulk.map(place), [OUTLET, [1, ""]]);

        const patch = async (newEntryPlacement: unknown) => {
          const response = await app.inject({
            method: "PATCH",
            url: `/api/lorebooks/${book.id}`,
            payload: { newEntryPlacement },
          } as any);
          assert.equal(response.statusCode, 200, response.body);
        };
        await patch({ position: 2, outletName: "", depth: 1 });
        const atDepth = await post("entries", { name: "At depth" });
        assert.deepEqual([atDepth.position, atDepth.depth], [2, 1]);

        await patch({ position: 7, outletName: "  ", depth: 4 });
        assert.deepEqual(
          place(await post("entries", { name: "No outlet name" })),
          BEFORE,
          "an Outlet without a name would never reach the prompt",
        );
        await patch(null);
        const plain = await post("entries", { name: "Setting removed" });
        assert.deepEqual([...place(plain), plain.depth], [...BEFORE, 4]);
      },
    },

    {
      name: "a lorebook without the setting behaves as before",
      run: async () => {
        const book = (await lorebooks.create({ name: "Untouched" }))!;
        assert.equal(book.newEntryPlacement, null);
        assert.deepEqual(place(await agentSaves(book.id, "Plain", "growing")), BEFORE);
      },
    },

    {
      name: "Professor Mari writes rows herself, so she reads the setting too",
      run: async () => {
        const book = (await lorebooks.create({ name: "Mari", newEntryPlacement: memories }))!;
        const mari = new MariDbService(db);
        const add = async (args: Record<string, unknown>) => {
          const result = await mari.executeAction({
            action: "lorebook.addEntry",
            lorebookId: book.id,
            data: args,
            apply: true,
          } as any);
          assert.equal(result.ok, true, JSON.stringify(result));
        };
        await add({ name: "By Mari", content: "Mari wrote this." });
        await add({ name: "Placed by Mari", content: "Mari placed this.", position: 1 });
        await add({ name: "Blank name", content: "Mari left the name empty.", outletName: "" });
        await lorebooks.update(book.id, { newEntryPlacement: { position: 2, outletName: "", depth: 1 } });
        await add({ name: "Stray depth", content: "Mari repeated the usual depth.", depth: 4 });
        const shown = (await mari.executeAction({ action: "lorebook.get", id: book.id } as any)) as any;
        assert.equal(shown.output.newEntryPlacement?.position, 2, "Mari reads the setting as an object");
        const entries = await lorebooks.listEntries(book.id);
        assert.deepEqual(place(entries.find((entry) => entry.name === "By Mari")), OUTLET);
        assert.deepEqual(place(entries.find((entry) => entry.name === "Placed by Mari")), [1, ""]);
        assert.deepEqual(place(entries.find((entry) => entry.name === "Blank name")), OUTLET);
        const stray = entries.find((entry) => entry.name === "Stray depth");
        assert.deepEqual([stray?.position, stray?.depth], [2, 1]);
      },
    },

    {
      name: "an imported lorebook keeps the setting, and its entries keep their own places",
      run: async () => {
        const result = (await importMarinara(
          {
            type: "marinara_lorebook",
            version: 1,
            exportedAt: new Date().toISOString(),
            data: {
              lorebook: { name: "Imported", newEntryPlacement: memories },
              entries: [{ name: "Before", content: "Stays before.", position: 0 }],
              folders: [],
            },
          } as any,
          db,
        )) as any;
        assert.equal(result.success, true, JSON.stringify(result));
        const book = (await lorebooks.list()).find((candidate: any) => candidate.name === "Imported") as any;
        assert.deepEqual(book.newEntryPlacement, memories);
        assert.deepEqual((await lorebooks.listEntries(book.id)).map(place), [BEFORE]);
      },
    },
  ]);
} finally {
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}

console.log("lorebook-new-entry-placement: ok");
