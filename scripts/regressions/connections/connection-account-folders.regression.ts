// Connection account folders (#10799): an account card has its own folder. A card without Models can move into a
// folder; new and moved-in Models take the card's folder and a place after its Models, and a duplicate sits next to
// its source in the same folder, so the card stays put; deleting a folder moves its cards to the parent. Cards from before keep following their first Model.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "marinara-connection-account-folders-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { apiConnections } = await import("../../../packages/server/src/db/schema/index.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createConnectionFoldersStorage } =
  await import("../../../packages/server/src/services/storage/connection-folders.storage.js");
const { connectionAccountsRoutes } = await import("../../../packages/server/src/routes/connection-accounts.routes.js");
const { connectionFoldersRoutes } = await import("../../../packages/server/src/routes/connection-folders.routes.js");
const { connectionsRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");
const { connectionAccountFolder, isAccountCatalogAnchor } = await import("../../../packages/shared/src/index.js");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");

const db = await getDB();
const connections = createConnectionsStorage(db);
const folderStorage = createConnectionFoldersStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(connectionAccountsRoutes, { prefix: "/accounts" });
await app.register(connectionFoldersRoutes, { prefix: "/folders" });
await app.register(connectionsRoutes, { prefix: "/connections" });
const json = async (method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) => {
  const response = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  return { status: response.statusCode, body: response.body, data: response.body ? JSON.parse(response.body) : null };
};
const rowsOf = async (accountId: string) =>
  db.select().from(apiConnections).where(eq(apiConnections.accountId, accountId));
const rowOf = async (id: string) => (await db.select().from(apiConnections).where(eq(apiConnections.id, id)))[0]!;
const accountOf = async (id: string) =>
  (await json("GET", "/accounts")).data.find((account: { id: string }) => account.id === id);
const addAccount = async (apiKey: string) => {
  const created = await json("POST", "/accounts", { model: "", provider: "openai", apiKey });
  assert.equal(created.status, 201, created.body);
  return created.data.account.id as string;
};
const addFolder = async (name: string, parentId?: string) => {
  const created = await json("POST", "/folders", { name, ...(parentId ? { parentId } : {}) });
  assert.ok(created.status < 300, created.body);
  return created.data.id as string;
};
const addModel = async (accountId: string, model: string) => {
  const row = await connections.create({ name: model, provider: "openai", model, accountId } as never);
  assert(row);
  return row.id as string;
};
// The card's folder, as the Connections panel and the quick switcher read it: from the Models the card lists.
const cardFolder = async (accountId: string) => {
  const account = await accountOf(accountId);
  const listed = (await rowsOf(accountId)).filter((row) => !isAccountCatalogAnchor(row, account.loadedModel));
  return connectionAccountFolder(account, listed);
};

try {
  // ── The rule (pure) ──
  const rows = [
    { id: "b", folderId: "late", sortOrder: 2 },
    { id: "a", folderId: "first", sortOrder: 1 },
  ];
  assert.equal(connectionAccountFolder({ folderId: "own" }, rows), "own", "the account's own folder wins");
  assert.equal(connectionAccountFolder({ folderId: null }, rows), "first", "an older card follows its first Model");
  assert.equal(connectionAccountFolder({}, []), null);

  const folder = await addFolder("Gemini");

  // ── An account without Models moves into a folder ──
  const empty = await addAccount("fixture-openai-key-1111");
  await db.delete(apiConnections).where(eq(apiConnections.accountId, empty));
  assert.equal((await rowsOf(empty)).length, 0);
  const moved = await json("POST", "/folders/move-account", {
    accountId: empty,
    folderId: folder,
    orderedConnectionIds: [],
  });
  assert.equal(moved.status, 200, moved.body);
  assert.equal((await accountOf(empty)).folderId, folder);
  assert.equal(await cardFolder(empty), folder);

  // Its first Models take the folder, in order after each other.
  const first = await addModel(empty, "gpt-a");
  const second = await addModel(empty, "gpt-b");
  assert.equal((await rowOf(first)).folderId, folder);
  assert.equal((await rowOf(second)).folderId, folder);
  assert.ok((await rowOf(second)).sortOrder > (await rowOf(first)).sortOrder);

  // ── An older card (no folder of its own) does not slip out when a Model is added ──
  const legacy = await addAccount("fixture-openai-key-2222");
  // The old drop arranged the Models the card lists (not its catalog anchor) into the folder.
  const legacyRows = [await addModel(legacy, "gpt-old-1"), await addModel(legacy, "gpt-old-2")];
  await folderStorage.reorderConnections(legacyRows, folder);
  assert.equal((await accountOf(legacy)).folderId, null);
  assert.equal(await cardFolder(legacy), folder);
  const added = await addModel(legacy, "gpt-new");
  assert.equal((await rowOf(added)).folderId, folder, "the new Model takes the card's folder");
  assert.ok((await rowOf(added)).sortOrder > legacyRows.length, "and goes after the arranged Models");
  assert.equal(await cardFolder(legacy), folder, "the card stays in its folder");

  // Another card moving into the folder renumbers its rows; an older card must not flip to a Model filed elsewhere.
  const elsewhere = await addFolder("elsewhere");
  await folderStorage.moveConnection(legacyRows[1]!, elsewhere);
  const mover = await addAccount("fixture-openai-key-5555");
  await folderStorage.moveAccount(mover, folder, [legacyRows[1]!, legacyRows[0]!, added]);
  assert.equal(await cardFolder(legacy), folder, "the older card keeps the folder it showed");
  assert.equal((await accountOf(legacy)).folderId, folder, "and is pinned there");
  await folderStorage.moveConnection(legacyRows[1]!, folder);
  assert.equal(await folderStorage.moveAccount(mover, "gone-folder", []), "folder", "a missing folder is refused");

  // Reordering a folder pins an older card first, so its Model filed elsewhere can't become its first.
  const older = await addAccount("fixture-openai-key-6666");
  const olderRows = [await addModel(older, "gpt-older-1"), await addModel(older, "gpt-older-2")];
  await folderStorage.reorderConnections(olderRows, folder);
  assert.equal((await accountOf(older)).folderId, null, "dragging its Models in still carries an older card");
  await folderStorage.moveConnection(olderRows[1]!, elsewhere);
  await folderStorage.reorderConnections([legacyRows[0]!, added, olderRows[0]!], folder);
  assert.equal(await cardFolder(older), folder, "a reorder keeps the older card in its folder");

  // An older card whose catalog anchor (a chat row with no model id, which the panel does not list) was never
  // arranged: the panel placed it by its listed Models, so a new Model must follow those, not the anchor.
  const anchored = await addAccount("fixture-openai-key-4444");
  const [anchor] = await rowsOf(anchored);
  assert.equal(anchor!.model, "", "the add flow without a model saves the catalog anchor");
  const listed = await addModel(anchored, "gpt-listed");
  await folderStorage.reorderConnections([listed], folder);
  assert.equal((await rowOf(anchor!.id)).folderId, null);
  const joined = await addModel(anchored, "gpt-joined");
  assert.equal((await rowOf(joined)).folderId, folder, "the anchor does not decide the folder");

  // A duplicate keeps the source's folder.
  const copy = await json("POST", `/connections/${added}/duplicate`);
  assert.ok(copy.status < 300, copy.body);
  assert.equal((await rowOf(copy.data.id)).folderId, folder);
  assert.equal(await cardFolder(legacy), folder);

  // ── A Model moved to another account takes that card's folder ──
  const outside = await addAccount("fixture-openai-key-3333");
  const traveller = await addModel(outside, "gpt-move");
  assert.equal((await rowOf(traveller)).folderId, null);
  const move = await json("POST", `/connections/${traveller}/move`, { accountId: empty });
  assert.equal(move.status, 200, move.body);
  assert.equal((await rowOf(traveller)).folderId, folder);
  assert.equal(await cardFolder(empty), folder);

  // ── A Model filed in a folder of its own stays there when its card moves ──
  const own = await addFolder("carbon");
  await folderStorage.moveConnection(second, own);
  assert.equal(await cardFolder(empty), folder, "an override does not move the card");

  // ── Moving a card out takes the Models that follow it; the listed order is saved ──
  const out = await json("POST", "/folders/move-account", {
    accountId: empty,
    folderId: null,
    orderedConnectionIds: [traveller, first],
  });
  assert.equal(out.status, 200, out.body);
  assert.equal((await accountOf(empty)).folderId, null);
  // "No folder" was chosen: the override can't pull the card into its folder, however the Models sort.
  assert.equal(await cardFolder(empty), null, "a card moved out stays out");
  assert.equal(
    connectionAccountFolder({ folderId: null, folderSetAt: "2026-12-14" }, [{ id: "a", folderId: own, sortOrder: 0 }]),
    null,
  );
  for (const row of await rowsOf(empty)) {
    if (row.id === second) assert.equal(row.folderId, own, "the override stays in its own folder");
    else assert.equal(row.folderId, null, `${row.id} follows its card`);
  }
  assert.ok((await rowOf(traveller)).sortOrder < (await rowOf(first)).sortOrder);
  // Moving the card into the override's folder brings them together again.
  await folderStorage.moveAccount(empty, own, []);
  for (const row of await rowsOf(empty)) assert.equal(row.folderId, own);
  await folderStorage.moveAccount(empty, null, []);
  for (const row of await rowsOf(empty)) assert.equal(row.folderId, null);

  // ── Unknown folder or account ──
  assert.equal(
    (await json("POST", "/folders/move-account", { accountId: empty, folderId: "nope", orderedConnectionIds: [] }))
      .status,
    404,
  );
  assert.equal(
    (await json("POST", "/folders/move-account", { accountId: "nope", folderId: null, orderedConnectionIds: [] }))
      .status,
    404,
  );

  // ── Deleting a folder moves its cards to the parent ──
  const parent = await addFolder("Parent");
  const child = await addFolder("Child", parent);
  assert.equal(
    (await json("POST", "/folders/move-account", { accountId: empty, folderId: child, orderedConnectionIds: [] }))
      .status,
    200,
  );
  assert.ok((await json("DELETE", `/folders/${child}`)).status < 300);
  assert.equal((await accountOf(empty)).folderId, parent);
  assert.equal(await cardFolder(empty), parent);

  console.log("connection-account-folders: ok");
} finally {
  await app.close();
  await closeDB();
  rmSync(directory, { recursive: true, force: true });
}
