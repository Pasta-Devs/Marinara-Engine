// Nested sidebar folders (#10402): library folders, character and persona groups, chat folders and connection
// folders take a parent. The server refuses a folder inside itself or one of its subfolders, a parent of another
// scope, library or chat mode, and anything deeper than six levels; a deleted folder's subfolders and contents move to
// its parent; a paused regex folder pauses its subfolders' scripts; and the character catalog counts a subfolder's
// cards for the folders it sits inside.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-nested-folders-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const { canNestFolder, folderParents, MAX_FOLDER_DEPTH } =
  await import("../../../packages/shared/src/utils/folder-tree.js");

// ── The tree helpers ──
// A loop shows its folders at the top level; a folder pointing into a loop it is not part of keeps its parent.
const looped = folderParents([
  { id: "a", parentId: "b" },
  { id: "b", parentId: "a" },
  { id: "x", parentId: "a" },
  { id: "orphan", parentId: "gone" },
]);
assert.deepEqual(Object.fromEntries(looped), { a: null, b: null, x: "a", orphan: null });
assert.equal(MAX_FOLDER_DEPTH, 6);
// A new folder (null) may go under a level-5 folder but not under a level-6 one.
const chain = Array.from({ length: 6 }, (_, index) => ({ id: `l${index + 1}`, parentId: index ? `l${index}` : null }));
assert.deepEqual(canNestFolder(chain, null, "l5"), { ok: true });
assert.deepEqual(canNestFolder(chain, null, "l6"), { ok: false, reason: "depth" });
// The top level still counts the folder's own levels: l2 holds five, too many for four; a leaf fits one.
assert.deepEqual(canNestFolder(chain, "l2", null, 4), { ok: false, reason: "depth" });
assert.deepEqual(canNestFolder(chain, "l6", null, 1), { ok: true });

const { buildApp } = await import("../../../packages/server/src/app.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { apiConnections, characters, chats } = await import("../../../packages/server/src/db/schema/index.js");
const { createRegexScriptsStorage } =
  await import("../../../packages/server/src/services/storage/regex-scripts.storage.js");

type Folder = { id: string; parentId: string | null; itemIds?: string[] };
const app = await buildApp();
try {
  await app.ready();
  const db = await getDB();
  const call = async (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) => {
    const response = await app.inject({ method, url, payload: payload as Record<string, unknown> | undefined });
    return { status: response.statusCode, body: response.body ? (response.json() as Record<string, unknown>) : {} };
  };
  const made = async (url: string, payload: unknown) => {
    const response = await call("POST", url, payload);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return response.body as unknown as Folder;
  };
  const refused = async (method: "POST" | "PATCH", url: string, payload: unknown, message: RegExp) => {
    const response = await call(method, url, payload);
    assert.equal(response.status, 400, `${method} ${url} ${JSON.stringify(payload)} should be refused`);
    assert.match(String(response.body.error ?? response.body.message), message);
  };

  // ── Library folders (lorebooks) ──
  const L = "/api/library-folders/lorebooks";
  const top = await made(L, { name: "Top" });
  assert.equal(top.parentId, null);
  const levels = [top];
  for (let level = 2; level <= 6; level += 1) {
    levels.push(await made(L, { name: `Level ${level}`, parentId: levels.at(-1)!.id }));
  }
  assert.equal(levels[1]!.parentId, top.id);
  await refused("POST", L, { name: "Too deep", parentId: levels[5]!.id }, /up to 6 levels/);
  await refused("PATCH", `${L}/${top.id}`, { parentId: levels[3]!.id }, /own subfolders/);
  await refused("PATCH", `${L}/${top.id}`, { parentId: top.id }, /inside itself/);
  await refused("PATCH", `${L}/${top.id}`, { parentId: "no-such-folder" }, /no longer exists/);
  // A folder with two levels under it can't go under a level-5 folder (it would reach level 8).
  const other = await made(L, { name: "Other" });
  const otherChild = await made(L, { name: "Other child", parentId: other.id });
  await made(L, { name: "Other grandchild", parentId: otherChild.id });
  await refused("PATCH", `${L}/${other.id}`, { parentId: levels[4]!.id }, /up to 6 levels/);
  // A folder of another scope is not a parent here.
  const presetFolder = await made("/api/library-folders/presets", { name: "Presets" });
  await refused("PATCH", `${L}/${other.id}`, { parentId: presetFolder.id }, /no longer exists/);
  // Moving back to the top level always works.
  const moved = await call("PATCH", `${L}/${otherChild.id}`, { parentId: null });
  assert.equal(moved.status, 200);
  assert.equal((moved.body as unknown as Folder).parentId, null);

  // Deleting a middle folder: its subfolders and its lorebooks move to its parent.
  await call("PATCH", `${L}/${levels[1]!.id}`, { itemIds: ["book-a", "book-b"] });
  await call("PATCH", `${L}/${top.id}`, { itemIds: ["book-b", "book-c"] });
  assert.equal((await call("DELETE", `${L}/${levels[1]!.id}`)).status, 204);
  const afterDelete = (await call("GET", L)).body as unknown as Folder[];
  const byId = new Map(afterDelete.map((folder) => [folder.id, folder]));
  assert.equal(byId.has(levels[1]!.id), false);
  assert.equal(byId.get(levels[2]!.id)!.parentId, top.id, "the subfolder moved up to the deleted folder's parent");
  assert.deepEqual(byId.get(top.id)!.itemIds, ["book-b", "book-c", "book-a"], "its lorebooks moved up, once each");

  // Saved lorebook sets are lists: a parent is ignored.
  const set = await made("/api/library-folders/lorebook-sets", { name: "Set", parentId: top.id });
  assert.equal(set.parentId, null);

  // ── A paused regex folder pauses the scripts of its subfolders ──
  const R = "/api/library-folders/regex";
  const pausedParent = await made(R, { name: "Paused" });
  const innerFolder = await made(R, { name: "Inner", parentId: pausedParent.id });
  const scripts = createRegexScriptsStorage(db);
  const script = (await scripts.create({
    name: "Inner script",
    findRegex: "A",
    replaceString: "B",
    placement: ["ai_output"],
    applyMode: "both",
  }))!;
  await call("PATCH", `${R}/${innerFolder.id}`, { itemIds: [script.id] });
  const pausedOf = async () => (await scripts.list()).find((row) => row.id === script.id)!.pausedByFolder;
  assert.equal(await pausedOf(), false);
  await call("PATCH", `${R}/${pausedParent.id}`, { paused: true });
  assert.equal(await pausedOf(), true, "the parent's pause reaches the subfolder's script");

  // ── Chat folders: one mode per tree; a deleted folder's chats move to its parent ──
  const C = "/api/chat-folders";
  const roleplay = await made(C, { name: "Roleplay", mode: "roleplay" });
  const conversation = await made(C, { name: "Conversation", mode: "conversation" });
  const nestedChats = await made(C, { name: "Nested", mode: "roleplay", parentId: roleplay.id });
  const innermost = await made(C, { name: "Innermost", mode: "roleplay", parentId: nestedChats.id });
  await refused("POST", C, { name: "Wrong mode", mode: "roleplay", parentId: conversation.id }, /no longer exists/);
  await refused("PATCH", `${C}/${roleplay.id}`, { parentId: innermost.id }, /own subfolders/);
  const timestamp = "2026-12-07T00:00:00.000Z";
  await db.insert(chats).values({
    id: "chat-nested",
    name: "Nested chat",
    mode: "roleplay",
    folderId: nestedChats.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  assert.equal((await call("DELETE", `${C}/${nestedChats.id}`)).status, 200);
  const [chat] = await db.select().from(chats);
  assert.equal(chat!.folderId, roleplay.id, "the chat moved to the deleted folder's parent");
  const chatFolders = (await call("GET", C)).body as unknown as Folder[];
  assert.equal(chatFolders.find((folder) => folder.id === innermost.id)!.parentId, roleplay.id);

  // ── Connection folders ──
  const K = "/api/connection-folders";
  const providers = await made(K, { name: "Providers" });
  const local = await made(K, { name: "Local", parentId: providers.id });
  const small = await made(K, { name: "Small", parentId: local.id });
  await db.insert(apiConnections).values({
    id: "connection-local",
    name: "Local model",
    provider: "openai",
    folderId: local.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  assert.equal((await call("DELETE", `${K}/${local.id}`)).status, 200);
  const [connection] = await db.select().from(apiConnections);
  assert.equal(connection!.folderId, providers.id);
  const connectionFolders = (await call("GET", K)).body as unknown as Folder[];
  assert.equal(connectionFolders.find((folder) => folder.id === small.id)!.parentId, providers.id);

  // ── Character and persona groups ──
  const G = "/api/characters/groups";
  const heroes = await made(G, { name: "Heroes" });
  const knights = await made(G, { name: "Knights", parentId: heroes.id, characterIds: ["card-fav"] });
  const order = await made(G, { name: "Order", parentId: knights.id, characterIds: ["card-big"] });
  const personas = await made("/api/characters/persona-groups", { name: "Me" });
  await refused("POST", G, { name: "Across libraries", parentId: personas.id }, /no longer exists/);
  await refused("POST", "/api/characters/persona-groups", { name: "Across", parentId: heroes.id }, /no longer exists/);
  const nestedPersonas = await made("/api/characters/persona-groups", { name: "Moods", parentId: personas.id });
  assert.equal(nestedPersonas.parentId, personas.id);

  // The catalog counts a subfolder's cards for the folders above it.
  await db.insert(characters).values([
    {
      id: "card-fav",
      data: JSON.stringify({ name: "Favourite", description: "word ".repeat(100), extensions: { fav: true } }),
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: "card-big",
      data: JSON.stringify({ name: "Big", description: "word ".repeat(400) }),
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ]);
  const catalog = (await call("GET", "/api/characters/catalog?view=summary&sort=tokens-desc")).body as {
    items: Array<{ id: string; tokenEstimate: number }>;
    favoriteFolderIds: string[];
    folderTokenTotals: Record<string, number>;
  };
  const tokens = new Map(catalog.items.map((item) => [item.id, item.tokenEstimate]));
  assert.deepEqual(new Set(catalog.favoriteFolderIds), new Set([knights.id, heroes.id]));
  assert.equal(catalog.folderTokenTotals[order.id], tokens.get("card-big"));
  assert.equal(catalog.folderTokenTotals[knights.id], tokens.get("card-big")! + tokens.get("card-fav")!);
  assert.equal(catalog.folderTokenTotals[heroes.id], tokens.get("card-big")! + tokens.get("card-fav")!);

  // Deleting the middle group: its member and its subgroup move to its parent.
  assert.equal((await call("DELETE", `${G}/${knights.id}`)).status, 204);
  const groups = (await call("GET", `${G}/list`)).body as unknown as Array<Folder & { characterIds: string }>;
  const heroesAfter = groups.find((group) => group.id === heroes.id)!;
  assert.deepEqual(JSON.parse(heroesAfter.characterIds), ["card-fav"]);
  assert.equal(groups.find((group) => group.id === order.id)!.parentId, heroes.id);

  console.log("nested folders: ok");
} finally {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
