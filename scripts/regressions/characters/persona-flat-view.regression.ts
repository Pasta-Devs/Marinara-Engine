// The flat persona view a client derives from a card row (#10015, D4b). The client reads persona cards
// through the card routes (`/api/characters?library=persona`, `/api/characters/:id`) and turns each row
// into the flat `Persona` with `personaViewOfCard`. That view must equal what the `/personas` routes
// answer for the same card, for a full persona, a hand-edited card with wrong types, and a moved card.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { personaViewOfCard } from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-flat-view-"));
const previous = {
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_FILE_STORAGE_DIR: process.env.MARINARA_FILE_STORAGE_DIR,
};

let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

try {
  const fileStorageDir = join(dataDir, "file-storage");
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = fileStorageDir;
  process.env.MARINARA_FILE_STORAGE_DIR = fileStorageDir;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { characters }, { eq }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/db/file-query.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();

  async function json(method: string, url: string, payload?: unknown) {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, 200, `${method} ${url}: ${response.body}`);
    return response.json();
  }
  /** What the client sees: the view as JSON, the way the route's answer arrives. */
  const viewOf = (row: Parameters<typeof personaViewOfCard>[0]) => JSON.parse(JSON.stringify(personaViewOfCard(row)));

  // 1. A persona with every kind of field the editor writes.
  const full = await json("POST", "/api/characters/personas", {
    name: "Mira",
    comment: "the tall one",
    description: "A cartographer.",
    personality: "Curious",
    scenario: "On a ship",
    backstory: "Grew up on the coast",
    appearance: "Freckles",
    publicFace: "A traveller",
    summary: "Map maker",
    mes_example: "<START>",
    creator: "Ylli",
    personaVersion: "2.1",
    versioningEnabled: false,
    creatorNotes: "notes",
    phoneticName: "Mee-ra",
    imageAppearanceEnabled: true,
    imageAppearance: "freckles, red hair",
    imageNegativeTags: "blurry",
    nameColor: "#ff0000",
    dialogueColor: "#00ff00",
    boxColor: "#0000ff",
    trackerCardColors: { mode: "custom", colors: ["#111111"] },
    tags: ["sailor", "map"],
    savedStatusOptions: ["Busy"],
    nameAliases: ["Mi"],
    convoDisplayName: "mira",
    aboutMe: "hi",
    convoBehavior: { instruction: "be brief", insertionStrategy: "constant_after" },
    personaStats: { enabled: true, bars: [{ name: "Mood", value: 50, max: 100, color: "#eab308" }] },
    avatarCrop: { srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.5 },
    wardrobe: { items: [{ id: "w1", name: "Coat", mode: "outfit", prose: "A blue coat." }] },
    // The persona route applies these only with a chat; the card route never does. Both answer the stored list.
    cardFieldAlternatives: [
      { id: "alt1", field: "description", label: "Older", value: "A retired cartographer.", chatIds: ["chat_1"] },
    ],
  });

  assert.equal(full.cardFieldAlternatives?.length, 1, "the alternative was stored");

  // 2. A persona whose card was hand-edited into wrong types (a `mari db` write, a broken import).
  const odd = await json("POST", "/api/characters/personas", { name: "Odd" });
  const oddRow = (await db.select().from(characters).where(eq(characters.id, odd.id)))[0]!;
  const oddCard = JSON.parse(oddRow.data);
  oddCard.name = 5;
  oddCard.tags = "not-a-list";
  oddCard.extensions = { ...oddCard.extensions, nameColor: 7, personaStats: "x", unknownExtension: { kept: true } };
  await db
    .update(characters)
    .set({ data: JSON.stringify(oddCard) })
    .where(eq(characters.id, odd.id));

  // 3. A persona with no card text at all.
  const bare = await json("POST", "/api/characters/personas", { name: "Bare" });

  // 4. A persona whose stored card is not JSON at all: it reads as an empty card instead of failing the list.
  const broken = await json("POST", "/api/characters/personas", { name: "Broken" });
  await db.update(characters).set({ data: "{" }).where(eq(characters.id, broken.id));

  for (const id of [full.id, odd.id, bare.id, broken.id]) {
    const expected = await json("GET", `/api/characters/personas/${id}`);
    const card = await json("GET", `/api/characters/${id}`);
    assert.equal(card.library, "persona");
    assert.deepEqual(viewOf(card), expected, `the client's view of ${id} equals the persona route's answer`);
  }

  // Both views keep what was written, so the check above cannot pass by both sides dropping a field.
  const fullView = viewOf(await json("GET", `/api/characters/${full.id}`));
  assert.equal(fullView.description, "A cartographer.");
  assert.equal(fullView.versioningEnabled, false);
  assert.equal(fullView.personaVersion, "2.1");
  assert.deepEqual(fullView.tags, ["sailor", "map"]);
  assert.deepEqual(fullView.nameAliases, ["Mi"]);
  assert.equal(fullView.wardrobe?.items[0]?.name, "Coat");
  assert.equal(fullView.cardFieldAlternatives?.[0]?.value, "A retired cartographer.");
  assert.equal(viewOf(await json("GET", `/api/characters/${odd.id}`)).name, "", "a non-text name reads as empty");
  assert.equal(viewOf(await json("GET", `/api/characters/${broken.id}`)).name, "", "an unreadable card reads as empty");

  // 5. The card list in the persona library maps to the persona list, row for row.
  const personaList: Array<Record<string, unknown>> = await json("GET", "/api/characters/personas/list");
  const cardPage = await json("GET", "/api/characters?library=persona&limit=100&offset=0");
  const byId = new Map(personaList.map((persona) => [persona.id, persona]));
  assert.equal(cardPage.items.length, personaList.length, "the same personas in both lists");
  for (const row of cardPage.items) {
    assert.deepEqual(viewOf(row), byId.get(row.id), `list row ${row.id}`);
  }

  // 6. A character card read as a persona (what a chat sees after a Move) gets the persona defaults.
  const character = await json("POST", "/api/characters", { data: { name: "Captain", description: "Sails" } });
  const asPersona = viewOf(await json("GET", `/api/characters/${character.id}`));
  assert.equal(asPersona.name, "Captain");
  assert.equal(asPersona.description, "Sails");
  assert.equal(asPersona.personaVersion, "1.0");
  assert.deepEqual(asPersona.wardrobe, { items: [] });
  assert.equal(asPersona.isActive, false);
} finally {
  await app?.close();
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("Persona flat view regression passed.");
