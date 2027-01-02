// The metadata route validates the ruleset/style pair it actually saves, inside the chat queue.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage, withChatMetadataPatchQueue } =
  await import("../../packages/server/src/services/storage/chats.storage.js");
const { createGameRulesetsStorage } =
  await import("../../packages/server/src/services/storage/game-rulesets.storage.js");
const { chats } = await import("../../packages/server/src/db/schema/index.js");
const db = await getDB();
const storage = createChatsStorage(db);
let afterRouteChatRead: (() => void) | undefined;
const routeDb = new Proxy(db, {
  get(target, key, receiver) {
    if (key !== "select") return Reflect.get(target, key, receiver);
    return (...args: Parameters<typeof db.select>) => {
      const selection = db.select(...args);
      const from = selection.from.bind(selection);
      selection.from = (table) => {
        const query = from(table);
        if (table === chats) {
          const run = query.run.bind(query);
          query.run = async () => {
            const rows = await run();
            const notify = afterRouteChatRead;
            afterRouteChatRead = undefined;
            notify?.();
            return rows;
          };
        }
        return query;
      };
      return selection;
    };
  },
});
const app = Fastify();
app.decorate("db", routeDb);
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.ready();

const pin = (id: string) => ({ id: `local/${id}`, version: 1, packageId: null, options: {} });
const read = async (id: string) => {
  const chat = await storage.getById(id);
  assert.ok(chat);
  return { chat, metadata: JSON.parse(chat.metadata as string) as Record<string, unknown> };
};
const create = async (metadata: Record<string, unknown>) => {
  const chat = await storage.create({ name: "Combat guard fixture", mode: "game", characterIds: [] });
  assert.ok(chat);
  await storage.patchMetadata(chat.id, metadata);
  return chat.id;
};
const patch = (id: string, payload: Record<string, unknown>) =>
  app.inject({ method: "PATCH", url: `/api/chats/${id}/metadata`, payload });
// Hold the write ahead of this request until the route reads the old row, then commit it
// before the request can enter the metadata queue.
async function patchBehindWrite(id: string, earlierPatch: Record<string, unknown>, payload: Record<string, unknown>) {
  let entered!: () => void;
  const enteredQueue = new Promise<void>((resolve) => (entered = resolve));
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => (release = resolve));
  const earlier = withChatMetadataPatchQueue(id, async () => {
    entered();
    await blocked;
    await storage.patchMetadata(id, earlierPatch, { metadataQueueHeld: true });
  });
  await enteredQueue;
  const staleRowRead = new Promise<void>((resolve) => (afterRouteChatRead = resolve));
  const request = patch(id, payload);
  void request.then(() => {});
  await staleRowRead;
  release();
  await earlier;
  return request;
}
const cases: Array<{ name: string; run: () => Promise<void> }> = [];
const check = (name: string, run: () => Promise<void>) => cases.push({ name, run });

try {
  for (const style of ["classic", "tactical"]) {
    const definition = JSON.parse(
      readFileSync(new URL("../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8"),
    );
    definition.id = style;
    definition.version = 1;
    definition.combat.styles = [style];
    await createGameRulesetsStorage(db).put({
      rulesetId: `local/${style}`,
      version: 1,
      sourceKind: "local",
      definition: JSON.stringify(definition),
    });
  }

  for (const hideSummarisedMessages of [undefined, true]) {
    const extra = hideSummarisedMessages === undefined ? {} : { hideSummarisedMessages };
    const path = hideSummarisedMessages === undefined ? "ordinary" : "summary-hiding";
    check(`${path}: ruleset-only change refuses an incompatible saved style without writing`, async () => {
      const id = await create({ gameRuleset: pin("classic"), gameCombatStyle: "classic" });
      const before = await read(id);
      const response = await patch(id, { gameRuleset: pin("tactical"), ...extra });
      assert.equal(response.statusCode, 400, response.body);
      assert.equal(response.json().code, "combat_style_not_allowed");
      assert.deepEqual(await read(id), before, "a refusal cannot write metadata, ordinals or activity");
    });
    check(`${path}: a combined change is checked against the new ruleset`, async () => {
      const id = await create({ gameRuleset: pin("classic"), gameCombatStyle: "classic" });
      const response = await patch(id, { gameRuleset: pin("tactical"), gameCombatStyle: "tactical", ...extra });
      assert.equal(response.statusCode, 200, response.body);
      assert.deepEqual((await read(id)).metadata.gameRuleset, pin("tactical"));
      assert.equal((await read(id)).metadata.gameCombatStyle, "tactical");
    });
    check(`${path}: a combined incompatible change cannot partially save`, async () => {
      const id = await create({ gameRuleset: pin("classic"), gameCombatStyle: "classic" });
      const before = await read(id);
      const response = await patch(id, { gameRuleset: pin("tactical"), gameCombatStyle: "classic", ...extra });
      assert.equal(response.statusCode, 400, response.body);
      assert.deepEqual(await read(id), before);
    });
  }

  check("style-only updates still enforce the saved ruleset", async () => {
    const id = await create({ gameRuleset: pin("tactical"), gameCombatStyle: "tactical" });
    const response = await patch(id, { gameCombatStyle: "classic" });
    assert.equal(response.statusCode, 400);
    assert.equal((await read(id)).metadata.gameCombatStyle, "tactical");
  });
  check("Narrated saves where the ruleset allows it and is refused where its list leaves it out", async () => {
    const free = await create({});
    assert.equal((await patch(free, { gameCombatStyle: "narrated" })).statusCode, 200);
    assert.equal((await read(free)).metadata.gameCombatStyle, "narrated");
    const id = await create({ gameRuleset: pin("tactical"), gameCombatStyle: "tactical" });
    const response = await patch(id, { gameCombatStyle: "narrated" });
    assert.equal(response.statusCode, 400, response.body);
    assert.equal(response.json().code, "combat_style_not_allowed");
    assert.equal((await read(id)).metadata.gameCombatStyle, "tactical");
  });
  check("removing the ruleset restores unrestricted style selection", async () => {
    const id = await create({ gameRuleset: pin("tactical"), gameCombatStyle: "tactical" });
    assert.equal((await patch(id, { gameRuleset: null, gameCombatStyle: "classic" })).statusCode, 200);
    assert.equal((await read(id)).metadata.gameRuleset, null);
    assert.equal((await read(id)).metadata.gameCombatStyle, "classic");
  });
  check("a missing explicit style is validated as the existing classic default", async () => {
    const id = await create({});
    assert.equal((await patch(id, { gameRuleset: pin("tactical") })).statusCode, 400);
    assert.equal((await patch(id, { gameRuleset: pin("classic") })).statusCode, 200);
  });
  check("an unrelated preference does not revalidate an old incompatible pair", async () => {
    const id = await create({ gameRuleset: pin("tactical"), gameCombatStyle: "classic" });
    assert.equal((await patch(id, { chatSettingsHintDismissed: true })).statusCode, 200);
    assert.equal((await read(id)).metadata.chatSettingsHintDismissed, true);
  });
  for (const hideSummarisedMessages of [undefined, true]) {
    check(`a queued style change reads fresh ruleset state (${hideSummarisedMessages ?? "ordinary"})`, async () => {
      const id = await create({ gameRuleset: pin("classic"), gameCombatStyle: "classic" });
      const response = await patchBehindWrite(
        id,
        { gameRuleset: pin("tactical"), gameCombatStyle: "tactical" },
        { gameCombatStyle: "classic", ...(hideSummarisedMessages === undefined ? {} : { hideSummarisedMessages }) },
      );
      assert.equal(response.statusCode, 400, response.body);
      assert.equal((await read(id)).metadata.gameCombatStyle, "tactical");
      assert.deepEqual((await read(id)).metadata.gameRuleset, pin("tactical"));
    });
  }

  check("a draft opened before hosting cannot replace the shared roster without a base", async () => {
    const solo = { gameCharacterCards: [{ name: "Juno", rulesetSheet: { v: 1 } }] };
    const id = await create({});
    assert.equal((await patch(id, solo)).statusCode, 200);
    const multiplayer = { version: 1, role: "host", status: "active", roomId: "room_003", revision: 1 };
    const gameCharacterCards = [{ name: "Juno", rulesetSheet: { v: 2 } }];
    await storage.patchMetadata(id, { multiplayer, gameCharacterCards });
    const stale = await patch(id, solo);
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().code, "stale_room_sheet");
    assert.deepEqual((await read(id)).metadata.gameCharacterCards, gameCharacterCards);
  });

  check("a host with an older party roster cannot overwrite a guest sheet", async () => {
    const cards = [{ name: "Juno", class: "Scout", multiplayerParticipantId: "guest_01" }];
    const multiplayer = { version: 1, role: "host", status: "active", roomId: "room_001", revision: 3 };
    const id = await create({ gameCharacterCards: cards });
    await storage.patchMetadata(id, { multiplayer });
    const save = (expected: typeof cards) =>
      patch(id, {
        multiplayerSheetBase: { roomId: multiplayer.roomId, expected: { gameCharacterCards: expected } },
        gameCharacterCards: [{ ...cards[0], class: "Mage" }],
      });
    assert.equal((await save([{ ...cards[0]!, class: "Knight" }])).statusCode, 409);
    assert.deepEqual((await read(id)).metadata.gameCharacterCards, cards);
    // A pass advances the room without changing the sheet this host is editing.
    await storage.patchMetadata(id, { multiplayer: { ...multiplayer, revision: 4 } });
    assert.equal((await save(cards)).statusCode, 200);
    const saved = (await read(id)).metadata;
    assert.deepEqual(saved.gameCharacterCards, [{ ...cards[0], class: "Mage" }]);
    assert.ok(!Object.hasOwn(saved, "multiplayerSheetBase"));
  });
  check("a host save invalidates another tab's old roster and spoiler drafts under the metadata queue", async () => {
    const cards = [{ name: "Juno", class: "Scout" }];
    const room = { version: 1, role: "host", status: "active", roomId: "room_002", revision: 1 };
    const id = await create({ gameCharacterCards: cards, gameStoryArc: "The harbor" });
    await storage.patchMetadata(id, { multiplayer: room });
    const save = (base: Record<string, unknown>, fields: Record<string, unknown>) =>
      patch(id, { multiplayerSheetBase: { roomId: room.roomId, expected: base }, ...fields });
    const original = { gameCharacterCards: cards };
    const first = { gameCharacterCards: [{ name: "Juno", class: "Knight" }] };
    const second = { gameCharacterCards: [{ name: "Juno", class: "Mage" }] };
    assert.equal((await save(original, first)).statusCode, 200);
    const stale = await save(original, second);
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().code, "stale_room_sheet");
    assert.deepEqual((await read(id)).metadata.gameCharacterCards, first.gameCharacterCards);
    const spoilers = { ...first, gameStoryArc: "The harbor" };
    await storage.patchMetadata(id, { gameStoryArc: "A new island" });
    assert.equal((await save(spoilers, { ...first, gameStoryArc: "The docks" })).statusCode, 409);
    assert.equal((await save(first, second)).statusCode, 200, "a fresh sheet does not depend on the story arc");
    assert.equal((await read(id)).metadata.gameStoryArc, "A new island");
    const competing = await patchBehindWrite(id, first, {
      multiplayerSheetBase: { roomId: room.roomId, expected: second },
      ...original,
    });
    assert.equal(competing.statusCode, 409);
    assert.equal(competing.json().code, "stale_room_sheet");
    assert.deepEqual((await read(id)).metadata.gameCharacterCards, first.gameCharacterCards);
  });
  const failures: string[] = [];
  for (const { name, run } of cases) {
    try {
      await run();
      process.stdout.write(`PASS ${name}\n`);
    } catch (error) {
      failures.push(name);
      process.stderr.write(`FAIL ${name}: ${String(error)}\n`);
    }
  }
  assert.deepEqual(failures, [], "all real metadata route controls pass");
} finally {
  await app.close();
  await closeDB();
}
