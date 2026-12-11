// Deleting a character, persona, lorebook or preset moves it to Recently deleted, like a chat (QC panel 7 p2-01, owner's
// call): it leaves every list and by-id read, keeps everything it links to (the chats that use it, lorebook links,
// entries, gallery pictures), comes back with Restore as it was, and is removed for good by Delete now, Empty trash, or
// the sweep once the chat trash's retention period has passed.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-library-trash-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

let app: { close(): Promise<void>; inject(options: Record<string, unknown>): Promise<any>; db: any } | null = null;
try {
  const { buildApp } = await import("../../../packages/server/src/app.js");
  const schema = await import("../../../packages/server/src/db/schema/index.js");
  const { eq } = await import("../../../packages/server/src/db/file-query.js");
  const { createLibraryTrash } = await import("../../../packages/server/src/services/storage/library-trash.js");
  const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
  const { MESSAGE_TRASH_RETENTION_DAYS } = await import("../../../packages/shared/src/index.ts");
  app = (await buildApp()) as unknown as typeof app;
  await (app as unknown as { ready(): Promise<void> }).ready();
  const db = app!.db;
  const send = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const response = await send(method, url, payload);
    assert.ok(response.statusCode < 300, `${method} ${url}: ${response.statusCode} ${response.body}`);
    return response.statusCode === 204 ? null : response.json();
  };
  const trash = async () =>
    (await ok("GET", "/api/library-trash")) as Array<{ kind: string; id: string; name: string; deletedAt: string }>;
  const ids = (rows: unknown) =>
    ((Array.isArray(rows) ? rows : (rows as { items: unknown[] }).items) as Array<{ id: string }>).map((row) => row.id);

  // ── A character: out of every list, its chat, lorebook link and gallery kept, back with Restore ──
  const wren = (await ok("POST", "/api/characters", { data: { name: "Wren", description: "A lamplighter." } })).id;
  const book = await ok("POST", "/api/lorebooks", { name: "Lamps", characterIds: [wren] });
  await ok("POST", `/api/lorebooks/${book.id}/entries`, {
    name: "Wick",
    content: "The wick burns blue.",
    keys: ["wick"],
  });
  const chat = await ok("POST", "/api/chats", { name: "Night shift", mode: "roleplay", characterIds: [wren] });
  await db.insert(schema.characterImages).values({
    id: "wren-picture",
    characterId: wren,
    filePath: `${wren}/lamp.png`,
    prompt: "",
    provider: "",
    model: "",
    width: 1,
    height: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
  });

  await ok("DELETE", `/api/characters/${wren}`);
  assert.equal((await send("GET", `/api/characters/${wren}`)).statusCode, 404, "a deleted character is not found");
  assert.equal(ids(await ok("GET", "/api/characters")).includes(wren), false, "and leaves the character list");
  const trashed = await trash();
  assert.deepEqual(
    trashed.map((item) => [item.kind, item.id, item.name]),
    [["character", wren, "Wren"]],
  );
  assert.ok(!Number.isNaN(Date.parse(trashed[0]!.deletedAt)), "the row says when it was deleted");
  const chatRow = (await db.select().from(schema.chats).where(eq(schema.chats.id, chat.id)))[0];
  assert.deepEqual(JSON.parse(chatRow.characterIds), [wren], "the chat keeps it in its cast meanwhile");
  assert.equal(
    (await db.select().from(schema.characterImages).where(eq(schema.characterImages.characterId, wren))).length,
    1,
    "its gallery is kept",
  );
  assert.equal(
    (await send("POST", `/api/library-trash/persona/${wren}/restore`)).statusCode,
    404,
    "Restore names the kind it was deleted as",
  );
  await ok("POST", `/api/library-trash/character/${wren}/restore`);
  assert.equal((await ok("GET", `/api/characters/${wren}`)).id, wren, "Restore puts it back");
  assert.ok(ids(await ok("GET", "/api/characters")).includes(wren));
  assert.deepEqual((await ok("GET", `/api/lorebooks/${book.id}`)).characterIds, [wren], "with its lorebook link");
  assert.equal((await trash()).length, 0);

  // ── A persona, through the persona route ──
  const pia = (await ok("POST", "/api/characters/personas", { name: "Pia" })).id;
  await ok("DELETE", `/api/characters/personas/${pia}`);
  assert.equal((await send("GET", `/api/characters/personas/${pia}`)).statusCode, 404);
  assert.equal(ids(await ok("GET", "/api/characters/personas/list")).includes(pia), false);
  assert.deepEqual(
    (await trash()).map((item) => [item.kind, item.id]),
    [["persona", pia]],
  );
  await ok("POST", `/api/library-trash/persona/${pia}/restore`);
  assert.equal((await ok("GET", `/api/characters/personas/${pia}`)).name, "Pia");

  // ── A lorebook: out of the list and the prompt, back with its entries ──
  const lorebooks = createLorebooksStorage(db);
  const active = async () => (await lorebooks.listActiveEntries({ characterIds: [wren] })).map((e) => e.name);
  assert.deepEqual(await active(), ["Wick"]);
  await ok("DELETE", `/api/lorebooks/${book.id}`);
  assert.equal((await send("GET", `/api/lorebooks/${book.id}`)).statusCode, 404);
  assert.equal(ids(await ok("GET", "/api/lorebooks")).includes(book.id), false);
  assert.deepEqual(await active(), [], "a deleted lorebook no longer reaches the prompt");
  assert.deepEqual(
    (await trash()).map((item) => [item.kind, item.name]),
    [["lorebook", "Lamps"]],
  );
  await ok("POST", `/api/library-trash/lorebook/${book.id}/restore`);
  assert.deepEqual(await active(), ["Wick"], "Restore brings its entries back");

  // ── A preset ──
  const preset = await ok("POST", "/api/prompts", { name: "Lantern preset" });
  await ok("DELETE", `/api/prompts/${preset.id}`);
  assert.equal((await send("GET", `/api/prompts/${preset.id}`)).statusCode, 404);
  assert.equal(ids(await ok("GET", "/api/prompts")).includes(preset.id), false);
  await ok("POST", `/api/library-trash/preset/${preset.id}/restore`);
  assert.equal((await ok("GET", `/api/prompts/${preset.id}`)).name, "Lantern preset");

  // ── Delete now removes it for good, with what it linked to ──
  await ok("DELETE", `/api/characters/${wren}`);
  await ok("DELETE", `/api/library-trash/character/${wren}`);
  assert.equal((await db.select().from(schema.characters).where(eq(schema.characters.id, wren))).length, 0);
  const chatAfter = (await db.select().from(schema.chats).where(eq(schema.chats.id, chat.id)))[0];
  assert.deepEqual(JSON.parse(chatAfter.characterIds), [], "for good, it leaves the chat's cast");
  assert.deepEqual((await ok("GET", `/api/lorebooks/${book.id}`)).characterIds, [], "and the lorebook's links");
  assert.equal((await trash()).length, 0);
  assert.equal((await send("DELETE", `/api/library-trash/character/${wren}`)).statusCode, 404);

  // ── The sweep removes an item only after the retention period ──
  await ok("DELETE", `/api/lorebooks/${book.id}`);
  const day = 24 * 60 * 60 * 1000;
  const sweep = createLibraryTrash(db);
  assert.equal(await sweep.purgeExpired(Date.now() + (MESSAGE_TRASH_RETENTION_DAYS - 1) * day), 0);
  assert.equal((await trash()).length, 1, "still restorable a day before the period ends");
  assert.equal(await sweep.purgeExpired(Date.now() + (MESSAGE_TRASH_RETENTION_DAYS + 1) * day), 1);
  assert.equal((await trash()).length, 0);
  assert.equal((await db.select().from(schema.lorebooks).where(eq(schema.lorebooks.id, book.id))).length, 0);
  assert.equal(
    (await db.select().from(schema.lorebookEntries).where(eq(schema.lorebookEntries.lorebookId, book.id))).length,
    0,
    "its entries go with it",
  );

  // ── Empty trash ──
  await ok("DELETE", `/api/characters/personas/${pia}`);
  await ok("DELETE", `/api/prompts/${preset.id}`);
  assert.deepEqual(await ok("DELETE", "/api/library-trash"), { purged: 2 });
  assert.equal((await trash()).length, 0);
  assert.equal((await db.select().from(schema.promptPresets).where(eq(schema.promptPresets.id, preset.id))).length, 0);

  console.log("library trash: ok");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
}
