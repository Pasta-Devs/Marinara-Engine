import assert from "node:assert/strict";
import type { CharacterCatalogEntry } from "../../../packages/shared/src/types/character-catalog.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import {
  createCharacterCatalog,
  toCharacterCatalogSummary,
} from "../../../packages/server/src/services/storage/character-catalog.js";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

const full: CharacterCatalogEntry & { searchText: string; cardSpec: string; cardSpecVersion: string } = {
  id: "char-1",
  name: "Example",
  comment: "Alias",
  creator: "Creator",
  version: "2",
  tags: ["tag"],
  favorite: true,
  summary: `  ${"long ".repeat(60)}  `,
  explicitSummary: "private explicit summary",
  description: "private description",
  personality: "private personality",
  scenario: "private scenario",
  firstMessage: "private first message",
  creatorNotes: "private creator notes",
  tokenEstimate: 45,
  hasOnboarding: true,
  nameAliases: ["Doc"],
  nameColor: "red",
  avatarPath: "/avatar.png",
  avatarCrop: { x: 1 },
  createdAt: "2026-01-01",
  updatedAt: "2026-01-02",
  cardSpec: "chara_card_v2",
  cardSpecVersion: "2.0",
  searchText: "private searchable text",
};

const summary = toCharacterCatalogSummary(full);
assert.equal(summary.summary.length, 200);
assert.equal(summary.summary.startsWith("long "), true);
assert.deepEqual(
  Object.keys(summary).sort(),
  [
    "id",
    "name",
    "nameAliases",
    "comment",
    "creator",
    "version",
    "tags",
    "favorite",
    "summary",
    "tokenEstimate",
    "hasOnboarding",
    "nameColor",
    "avatarPath",
    "avatarCrop",
    "createdAt",
    "updatedAt",
    "cardSpec",
    "cardSpecVersion",
  ].sort(),
);
assert.equal(summary.cardSpec, "chara_card_v2");
assert.equal(full.description, "private description", "slimming does not mutate cached full rows");

const [{ buildApp }, { getDB }, { characters, characterGroups }] = await Promise.all([
  import("../../../packages/server/src/app.js"),
  import("../../../packages/server/src/db/connection.js"),
  import("../../../packages/server/src/db/schema/index.js"),
]);
const app = await buildApp();
try {
  await app.ready();
  const db = await getDB();
  const timestamp = "2026-01-01T00:00:00.000Z";
  await db.insert(characters).values(
    Array.from({ length: 105 }, (_, index) => ({
      id: `summary-${String(index).padStart(3, "0")}`,
      data: JSON.stringify({
        name: `Character ${index}`,
        tags: index === 104 ? ["only-last"] : index === 103 ? ["ＲＰＧ", "Science  Fiction"] : [],
        description: index === 104 ? "needle hidden in long description" : "long card text ".repeat(200),
        extensions: {
          fav: index === 104,
          ...(index === 102 ? { nameAliases: ["Kal-El", 7] } : {}),
          ...(index === 101
            ? {
                botBrowserSource: "example",
                conversationSchedule: { weekStart: "2026-03-02" },
                conversationScheduleLinks: [{ characterId: "summary-100" }],
                conversationScheduleAutoRenew: true,
                conversationStatus: "idle",
                backstory: "private text",
              }
            : {}),
        },
      }),
      createdAt: timestamp,
      updatedAt: timestamp,
    })),
  );
  await db.insert(characterGroups).values({
    id: "summary-folder",
    name: "Folder",
    characterIds: JSON.stringify(["summary-104"]),
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const get = async (query: string) => {
    const response = await app.inject({ method: "GET", url: `/api/characters/catalog?${query}` });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as {
      items: Array<{ id: string; summary: string; description?: string }>;
      total: number;
      limit: number;
      hasMore: boolean;
      favoriteFolderIds: string[];
    };
  };
  const fullPage = await get("limit=999");
  assert.equal(fullPage.items.length, 100, "default view retains its 100-row page limit");
  assert.equal(fullPage.hasMore, true);
  const all = await get("view=summary&limit=1&offset=1000");
  assert.equal(all.items.length, 105, "summary view ignores paging and returns the whole library");
  assert.equal(all.total, 105);
  assert.equal(all.hasMore, false);
  assert.equal(all.items[0]?.description, undefined);
  assert.deepEqual(all.favoriteFolderIds, ["summary-folder"]);
  const imported = all.items.find((item) => item.id === "summary-101");
  assert.ok(imported && "fromBotBrowser" in imported && imported.fromBotBrowser);
  assert.ok(!JSON.stringify([all, fullPage]).includes("weekStart"), "schedules stay out of ordinary lists");
  const schedules = await app.inject({ method: "GET", url: "/api/characters/catalog/schedules" });
  assert.equal(schedules.statusCode, 200);
  const roster = schedules.json() as Array<{ id: string; extensions: unknown }>;
  assert.equal(roster.length, 105);
  assert.deepEqual(roster.find((row) => row.id === "summary-101")?.extensions, {
    avatarCrop: null,
    conversationSchedule: { weekStart: "2026-03-02" },
    conversationScheduleLinks: [{ characterId: "summary-100" }],
    conversationScheduleAutoRenew: true,
    conversationStatus: "idle",
  });
  assert.doesNotMatch(schedules.body, /long card text|private text|botBrowserSource/);
  const matched = await get("view=summary&search=needle&folder=any&tag=only-last");
  assert.deepEqual(
    matched.items.map((item) => item.id),
    ["summary-104"],
  );
  assert.equal(matched.total, 1);
  assert.equal(matched.items[0]?.description, undefined, "search matches full text before slimming");
  assert.deepEqual((await get("view=summary&search=needle&folder=none")).items, []);
  // #9040: search finds a card by its other names, and the list rows carry them for the client filter.
  const byAlias = await get("view=summary&search=kal-el");
  assert.deepEqual(
    byAlias.items.map((item) => item.id),
    ["summary-102"],
  );
  assert.deepEqual((byAlias.items[0] as { nameAliases?: string[] }).nameAliases, ["Kal-El"]);
  // Typed exclusions arrive normalized, so stored tags must be normalized the same way (NFKC, case, spaces).
  for (const tag of ["rpg", "science fiction"]) {
    const excluded = await get(`view=summary&excludeTag=${encodeURIComponent(tag)}`);
    assert.equal(excluded.total, 104, `excludeTag=${tag} drops the full-width / double-spaced tag`);
    assert.equal(
      excluded.items.some((item) => item.id === "summary-103"),
      false,
    );
  }
  // #10402: the panel asks for its open folders' own cards by a comma-separated list, not every filed card.
  const folder = (id: string, members: string[], parentId: string | null = null) => ({
    id,
    name: id,
    characterIds: JSON.stringify(members),
    parentId,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  await db
    .insert(characterGroups)
    .values([
      folder("open-top", ["summary-000"]),
      folder("open-child", ["summary-001"], "open-top"),
      folder("closed-top", ["summary-002"]),
      folder("closed-child", ["summary-003"], "closed-top"),
    ]);
  const memberIds = async (query: string) => (await get(query)).items.map((item) => item.id).sort();
  assert.deepEqual(await memberIds("view=summary&folder=open-top,open-child"), ["summary-000", "summary-001"]);
  assert.deepEqual(await memberIds("view=summary&folder=open-top"), ["summary-000"], "a subfolder's cards stay out");
  const paged = await get("folder=open-child,open-top&limit=1");
  assert.equal(paged.total, 2, "a list pages like a single folder");
  assert.equal(paged.items.length, 1);
  assert.equal(paged.hasMore, true);
  for (const bad of ["open-top,", "open-top,,open-child", "any,open-top", "open-top,none"]) {
    const response = await app.inject({ method: "GET", url: `/api/characters/catalog?folder=${bad}` });
    assert.equal(response.statusCode, 400, `folder=${bad} is refused`);
  }

  // #11776: after a change, the next list parses the changed card alone and answers like a catalog read from scratch.
  type Row = typeof characters.$inferSelect;
  const listAfterChange = async (change: string, parsedIds: string[], query = "view=summary") => {
    const cards = new Map((await db.select().from(characters)).map((row: Row) => [row.data, row.id]));
    const parsed: string[] = [];
    const parse = JSON.parse;
    JSON.parse = (value, reviver) => {
      const id = cards.get(value);
      if (id) parsed.push(id);
      return parse(value, reviver);
    };
    let list: Awaited<ReturnType<typeof get>>;
    try {
      list = await get(query);
    } finally {
      JSON.parse = parse;
    }
    assert.deepEqual(parsed, parsedIds, `cards parsed after ${change}`);
    for (const library of ["character", "persona"] as const) {
      const options = { library, includeBuiltIn: true, sort: "tokens-desc", limit: 200, offset: 0 };
      assert.deepEqual(
        await createCharacterCatalog(db).list(options),
        await createCharacterCatalog({ ...db }).list(options),
        `the ${library} list after ${change}`,
      );
    }
    return list;
  };
  const send = async (method: "PATCH" | "POST" | "DELETE", url: string, payload?: object) => {
    const response = await app.inject({ method, url: `/api/characters${url}`, ...(payload ? { payload } : {}) });
    assert.ok(response.statusCode < 300, response.body);
    return response;
  };
  const named = (list: Awaited<ReturnType<typeof get>>, id: string) =>
    list.items.find((item) => item.id === id) as CharacterCatalogEntry | undefined;

  await listAfterChange("no change", []);
  await send("PATCH", "/summary-010", { data: { name: "Edited name" } });
  assert.equal(named(await listAfterChange("an edit", ["summary-010"]), "summary-010")?.name, "Edited name");
  await send("POST", "/bulk-tags", { ids: ["summary-011"], add: ["fresh tag"] });
  assert.deepEqual(
    (await listAfterChange("a tag", ["summary-011"], "view=summary&tag=fresh%20tag")).items.map((item) => item.id),
    ["summary-011"],
  );
  const added = (await send("POST", "", { data: { name: "Added card" } })).json() as { id: string };
  const withAdded = await listAfterChange("a new card", [added.id]);
  assert.equal(withAdded.total, 106);
  assert.equal(named(withAdded, added.id)?.name, "Added card");
  await send("DELETE", `/${added.id}`);
  const withoutAdded = await listAfterChange("a delete", []);
  assert.equal(withoutAdded.total, 105);
  assert.equal(named(withoutAdded, added.id), undefined);
  // Each column the list reads counts by itself, also when updatedAt stays the same.
  const rowChanges: Array<Partial<Row>> = [
    { data: JSON.stringify({ name: "Rewritten", tags: ["quiet"], extensions: {} }) },
    { comment: "New note" },
    { avatarPath: "/api/avatars/file/new.png" },
    { createdAt: "2026-01-02T00:00:00.000Z" },
  ];
  for (const change of rowChanges) {
    await db.update(characters).set(change).where(eq(characters.id, "summary-012"));
    const [field] = Object.keys(change) as Array<"data" | "comment" | "avatarPath" | "createdAt">;
    const item = named(await listAfterChange(`a new ${field} alone`, ["summary-012"]), "summary-012");
    if (field === "data") assert.equal(item?.name, "Rewritten");
    else assert.equal(item?.[field!], change[field!]);
  }
  await db.update(characters).set({ library: "persona" }).where(eq(characters.id, "summary-012"));
  assert.equal(named(await listAfterChange("a move to personas", ["summary-012"]), "summary-012"), undefined);
  const personas = await listAfterChange("no change since the move", [], "view=summary&library=persona");
  assert.equal(named(personas, "summary-012")?.name, "Rewritten");
  const personaSchedules = await app.inject({
    method: "GET",
    url: "/api/characters/catalog/schedules?library=persona",
  });
  assert.equal(personaSchedules.statusCode, 200);
  assert.deepEqual(
    personaSchedules.json().map((row: { id: string }) => row.id),
    ["summary-012"],
  );
} finally {
  await app.close();
}

process.stdout.write("Character catalog summary regression passed.\n");
