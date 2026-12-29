// Characterization of the persona REST surface (`/api/characters/personas...`).
//
// It pins what the routes return today, so a storage refactor underneath them (card rows instead of
// the flat persona row) can be proven output-neutral: this file must pass unchanged before and after.
// Every action is a REST request and every assertion reads a REST response, except the raw reads and
// writes of the persona rows and their version rows, which pin the on-disk shape.
// It deliberately imports none of the flat-row helpers (`persona-card-storage`, `persona-projector`,
// the storage factory): those are the surface being refactored.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-rest-characterization-"));
const previousDataDir = process.env.DATA_DIR;
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const previousMarinaraFileStorageDir = process.env.MARINARA_FILE_STORAGE_DIR;

type Json = Record<string, any>;

let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

try {
  const fileStorageDir = join(dataDir, "file-storage");
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = fileStorageDir;
  process.env.MARINARA_FILE_STORAGE_DIR = fileStorageDir;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { selectPersonaRow, selectPersonaVersionRows, updatePersonaRow }] = await Promise.all(
    [
      import("../../../packages/server/src/app.js"),
      import("../../../packages/server/src/db/connection.js"),
      import("../fixtures/persona-card-rows.js"),
    ],
  );

  app = await buildApp();
  await app.ready();
  const db = await getDB();

  async function request(method: string, url: string, expectedStatus: number, payload?: unknown) {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, expectedStatus, `${method} ${url}: ${response.body}`);
    return response;
  }

  async function requestJson(method: string, url: string, payload?: unknown): Promise<any> {
    return (await request(method, url, 200, payload)).json();
  }

  /** Replace the nondeterministic record fields with placeholders after checking their type. */
  function normalizePersona(body: Json): Json {
    assert.equal(typeof body.id, "string");
    assert.ok(body.id.length > 0);
    assert.match(body.createdAt, ISO_TIMESTAMP);
    assert.match(body.updatedAt, ISO_TIMESTAMP);
    return { ...body, id: "<id>", createdAt: "<createdAt>", updatedAt: "<updatedAt>" };
  }

  function assertPersona(actual: Json, expected: Json, label: string) {
    assert.deepEqual(
      normalizePersona(actual),
      { ...expected, id: "<id>", createdAt: "<createdAt>", updatedAt: "<updatedAt>" },
      label,
    );
  }

  // These PATCHes are the editor's Save, which keeps the version; `saveVersion` is its Save version (`bumpVersion`),
  // the one write that raises it (QC panel 6, p3-06/p6-13).
  const patchPersona = (id: string, payload: Json) => requestJson("PATCH", `/api/characters/personas/${id}`, payload);
  const saveVersion = (id: string, payload: Json) =>
    requestJson("PATCH", `/api/characters/personas/${id}`, { ...payload, bumpVersion: true });
  const getPersona = (id: string) => requestJson("GET", `/api/characters/personas/${id}`);

  async function rawStoredPersona(id: string) {
    const row = await selectPersonaRow(db, id);
    assert.ok(row, `persona row ${id}`);
    return row;
  }

  async function rawCard(id: string): Promise<Json> {
    const row = await rawStoredPersona(id);
    assert.equal(typeof row.data, "string", "the persona row stores its card as serialized JSON in `data`");
    return JSON.parse(row.data) as Json;
  }

  // ════════════════════════════════════════════════════════════════════
  // 1. Rich create, then every read of it
  // ════════════════════════════════════════════════════════════════════

  const richBars = [
    { name: "Energy", value: 4, max: 10, color: "#0c0" },
    { name: "Focus", value: 7, max: 9, color: "#00c" },
  ];
  const richRpgStats = {
    enabled: true,
    attributes: [{ name: "STR", value: 10 }],
    hp: { value: 80, max: 100 },
    pools: [{ name: "MP", value: 5, max: 10, color: "#00f" }],
  };
  const richRulesetSheets = { "ruleset-a": { level: 3, build: ["x", "y"] } };
  const richAlternatives = [
    {
      id: "alt-1",
      field: "appearance",
      label: "Formal",
      value: "Formal look",
      chatIds: ["chat-x"],
      imageAppearance: "suit, tie",
      imageNegativeTags: "hat",
      imageAppearanceEnabled: true,
    },
    { id: "alt-2", field: "description", value: "Alternative description", chatIds: [] },
  ];
  const richBody = {
    name: "Rich Persona",
    comment: "Rich comment",
    description: "Rich description",
    personality: "Rich personality",
    scenario: "Rich scenario",
    summary: "Rich summary",
    mes_example: "<START>\n{{user}}: Rich example",
    creator: "Rich creator",
    creatorNotes: "Rich creator notes",
    personaVersion: "2.3",
    phoneticName: "Ritch",
    backstory: "Rich backstory",
    appearance: "Rich appearance",
    publicFace: "Rich public face",
    imageAppearanceEnabled: true,
    imageAppearance: "1girl, silver hair",
    imageNegativeTags: "blurry",
    nameColor: "#c00",
    dialogueColor: "#0c0",
    boxColor: "linear-gradient(90deg, #111, #222)",
    trackerCardColors: {
      mode: "custom",
      nameColor: "#c00",
      nameColorOpacity: 42,
      portraitFocusX: 30,
      statIcons: [{ name: "Health", occurrence: 0, icon: "heart-pulse" }],
    },
    avatarCrop: { srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.5 },
    personaStats: { enabled: true, bars: richBars, rpgStats: richRpgStats, rulesetSheets: richRulesetSheets },
    trackerCustomFieldDefaults: [
      { name: "Injuries", value: "None", trackingNote: "Only what still hurts." },
      { name: "Oath", value: "" },
    ],
    tags: ["a", "b"],
    savedStatusOptions: ["Available", "Busy"],
    nameAliases: ["Richie", "R"],
    convoDisplayName: "Rich Display",
    aboutMe: "Rich about me",
    convoBehavior: { instruction: "Stay in character.", insertionStrategy: "constant_after" },
    cardFieldAlternatives: richAlternatives,
    wardrobe: { items: [{ id: "outfit-pyjamas", name: "Pyjamas", mode: "outfit", prose: "Striped pyjamas." }] },
  };

  /** The decoded Persona a rich create reads back as. Mutated step by step below. */
  let rich: Json = {
    ...richBody,
    versioningEnabled: true,
    avatarPath: null,
    characterSheetImageId: null,
    useCharacterSheetAsReference: false,
    isActive: false,
  };

  const richCreated = await requestJson("POST", "/api/characters/personas", richBody);
  const richId = richCreated.id as string;
  const richCreatedAt = richCreated.createdAt as string;
  assertPersona(richCreated, rich, "POST create returns the full decoded Persona");
  assertPersona(await getPersona(richId), rich, "GET by id returns the same decoded Persona");
  assert.deepEqual(await getPersona(richId), richCreated, "GET by id equals the create response, timestamps included");

  const fullList = (await requestJson("GET", "/api/characters/personas/list")) as Json[];
  assert.ok(Array.isArray(fullList), "the unpaged list is a bare array");
  assert.deepEqual(
    fullList.find((persona) => persona.id === richId),
    richCreated,
    "the unpaged list carries the full decoded Persona",
  );

  const page = await requestJson("GET", "/api/characters/personas/list?limit=50&offset=0");
  assert.deepEqual(Object.keys(page).sort(), ["hasMore", "items", "limit", "offset"]);
  assert.deepEqual(
    { limit: page.limit, offset: page.offset, hasMore: page.hasMore },
    {
      limit: 50,
      offset: 0,
      hasMore: false,
    },
  );
  assert.deepEqual(
    (page.items as Json[]).find((persona) => persona.id === richId),
    richCreated,
    "the paged list carries the full decoded Persona",
  );

  // Search runs on the decoded fields; a miss leaves the envelope intact.
  const searchHit = await requestJson("GET", "/api/characters/personas/list?search=richie");
  assert.deepEqual(
    { ids: (searchHit.items as Json[]).map((persona) => persona.id), limit: searchHit.limit, offset: searchHit.offset },
    { ids: [richId], limit: 100, offset: 0 },
  );
  assert.deepEqual(await requestJson("GET", "/api/characters/personas/list?search=no-such-persona-anywhere"), {
    items: [],
    limit: 100,
    offset: 0,
    hasMore: false,
  });

  // ════════════════════════════════════════════════════════════════════
  // 2. Minimal create: the defaults every field reads as
  // ════════════════════════════════════════════════════════════════════

  const minimalDefaults: Json = {
    cardFieldAlternatives: [],
    name: "Minimal Persona",
    comment: "",
    creator: "",
    personaVersion: "1.0",
    versioningEnabled: true,
    creatorNotes: "",
    summary: "",
    mes_example: "",
    description: "",
    personality: "",
    scenario: "",
    backstory: "",
    appearance: "",
    imageAppearanceEnabled: false,
    imageAppearance: "",
    imageNegativeTags: "",
    wardrobe: { items: [] },
    avatarPath: null,
    characterSheetImageId: null,
    useCharacterSheetAsReference: false,
    avatarCrop: null,
    isActive: false,
    nameColor: "",
    dialogueColor: "",
    boxColor: "",
    trackerCardColors: { mode: "chat" },
    tags: [],
    savedStatusOptions: [],
    nameAliases: [],
  };
  const minimalCreated = await requestJson("POST", "/api/characters/personas", { name: "Minimal Persona" });
  const minimalId = minimalCreated.id as string;
  assertPersona(minimalCreated, minimalDefaults, "a name-only create reads as these defaults");
  // Empty optional strings are left out of the JSON rather than sent as "".
  // CURRENT QUIRK: an unset personaStats / convoBehavior is left out of the JSON too (the projector
  // returns undefined), while an unset avatarCrop is an explicit null.
  for (const absent of ["phoneticName", "publicFace", "convoDisplayName", "aboutMe", "personaStats", "convoBehavior"]) {
    assert.equal(absent in minimalCreated, false, `${absent} is absent from a minimal Persona`);
  }
  assert.equal(minimalCreated.createdAt, minimalCreated.updatedAt, "a new Persona has one timestamp for both");
  assert.deepEqual(await getPersona(minimalId), minimalCreated);
  assert.deepEqual(
    (await requestJson("GET", `/api/characters/personas/${minimalId}/versions`)).map((version: Json) => version.id),
    [`current:${minimalId}`],
    "a new Persona has no saved versions, only the current entry",
  );
  await request("GET", "/api/characters/personas/no-such-persona", 404);

  // ════════════════════════════════════════════════════════════════════
  // 5. Duplicate (run here, while the source still carries every field)
  // ════════════════════════════════════════════════════════════════════

  // The PATCH route nulls a sheet image id that is not in the persona's gallery, so it is written to the row
  // directly to make the duplicate's reset observable. Since storage format 12 (#10015) the card keeps no
  // `isActive` (the active persona lives in settings), so a stored "true" is not projected.
  {
    const card = await rawCard(richId);
    card.extensions.characterSheetImageId = "sheet-image-1";
    card.extensions.useCharacterSheetAsReference = true;
    await updatePersonaRow(db, richId, { data: JSON.stringify(card), isActive: "true" });
  }
  rich = { ...rich, characterSheetImageId: "sheet-image-1", useCharacterSheetAsReference: true, isActive: false };
  assertPersona(await getPersona(richId), rich, "raw sheet-image values are projected; isActive is always false");

  const duplicated = await requestJson("POST", `/api/characters/personas/${richId}/duplicate`, {});
  assert.notEqual(duplicated.id, richId);
  assertPersona(
    duplicated,
    {
      ...rich,
      name: "Rich Persona (Copy)",
      cardFieldAlternatives: richAlternatives.map((alternative) => ({ ...alternative, chatIds: [] })),
      characterSheetImageId: null,
      useCharacterSheetAsReference: false,
      isActive: false,
    },
    "a duplicate copies every field except name, chat assignments, the sheet image and isActive",
  );
  assert.equal(duplicated.createdAt, duplicated.updatedAt);
  assert.deepEqual(await getPersona(duplicated.id), duplicated);
  assertPersona(await getPersona(richId), rich, "duplicating does not change the source");
  assert.deepEqual(
    (await requestJson("GET", `/api/characters/personas/${duplicated.id}/versions`)).map((version: Json) => version.id),
    [`current:${duplicated.id}`],
    "a duplicate starts without the source's version history",
  );
  await request("POST", "/api/characters/personas/no-such-persona/duplicate", 404, {});

  // ════════════════════════════════════════════════════════════════════
  // 3. PATCH semantics (Save keeps personaVersion)
  // ════════════════════════════════════════════════════════════════════

  // (a) One scalar field changes only that field, and keeps the version.
  rich = { ...rich, description: "Edited description", personaVersion: "2.3" };
  const scalarPatched = await patchPersona(richId, { description: "Edited description" });
  assertPersona(scalarPatched, rich, "3a: a description PATCH changes description and keeps the version");
  assert.equal(scalarPatched.createdAt, richCreatedAt, "3a: createdAt never moves on PATCH");
  assert.deepEqual(await getPersona(richId), scalarPatched, "3a: the PATCH response equals the next GET");

  // (b) personaStats is replaced per field, not deep merged: a sub-key the PATCH leaves out is gone.
  rich = {
    ...rich,
    personaStats: { enabled: true, bars: richBars, rpgStats: richRpgStats },
    personaVersion: "2.3",
  };
  assertPersona(
    await patchPersona(richId, { personaStats: { enabled: true, bars: richBars, rpgStats: richRpgStats } }),
    rich,
    "3b: a personaStats PATCH without rulesetSheets drops rulesetSheets",
  );
  assert.equal("rulesetSheets" in (await rawCard(richId)).extensions, false, "3b: rulesetSheets left the stored card");

  rich = { ...rich, personaStats: { enabled: true, bars: richBars }, personaVersion: "2.3" };
  assertPersona(
    await patchPersona(richId, { personaStats: { enabled: true, bars: richBars } }),
    rich,
    "3b: a personaStats PATCH without rpgStats drops rpgStats",
  );
  assert.equal("rpgStats" in (await rawCard(richId)).extensions, false, "3b: rpgStats left the stored card");

  rich = { ...rich, personaStats: { enabled: false, bars: [richBars[1]] }, personaVersion: "2.3" };
  assertPersona(
    await patchPersona(richId, { personaStats: { enabled: false, bars: [richBars[1]] } }),
    rich,
    "3b: a personaStats PATCH with one bar fewer drops that bar",
  );

  // (c) personaStats: null clears: the key leaves the response (see the minimal-create quirk).
  rich = { ...rich, personaVersion: "2.3" };
  delete rich.personaStats;
  assertPersona(await patchPersona(richId, { personaStats: null }), rich, "3c: personaStats null clears");
  assertPersona(await getPersona(richId), rich, "3c: the cleared personaStats persists");

  // A new crop alone is kept in history but does not raise the version number (QC panel 3, p3-04/p3-05).
  // (d) avatarCrop: null clears.
  rich = { ...rich, avatarCrop: null, personaVersion: "2.3" };
  assertPersona(await patchPersona(richId, { avatarCrop: null }), rich, "3d: avatarCrop null clears");

  // (e) trackerCardColors.
  // CURRENT QUIRK: a trackerCardColors object PATCH is NOT a wholesale replace. The route merges it
  // over the stored config (`mergePersonaTrackerCardColors`), so keys the PATCH leaves out
  // (nameColorOpacity, statIcons) survive, and the stored portrait keys always win: a portrait value
  // in the PATCH is ignored (portraitFocusX stays 30) and a new portrait key is dropped (portraitZoom).
  rich = {
    ...rich,
    trackerCardColors: {
      mode: "custom",
      nameColor: "#00c",
      nameColorOpacity: 42,
      portraitFocusX: 30,
      statIcons: [{ name: "Health", occurrence: 0, icon: "heart-pulse" }],
      boxColor: "#333",
    },
    personaVersion: "2.3",
  };
  assertPersona(
    await patchPersona(richId, {
      trackerCardColors: { mode: "custom", nameColor: "#00c", boxColor: "#333", portraitFocusX: 77, portraitZoom: 2 },
    }),
    rich,
    "3e: an object trackerCardColors PATCH merges over the stored config and keeps the stored portrait",
  );

  // `{ mode: "chat" }` alone is the paint clear: everything goes except the portrait keys.
  rich = { ...rich, trackerCardColors: { mode: "chat", portraitFocusX: 30 }, personaVersion: "2.3" };
  assertPersona(
    await patchPersona(richId, { trackerCardColors: { mode: "chat" } }),
    rich,
    '3e: { mode: "chat" } clears the paint and keeps the portrait',
  );

  // The empty string is the complete reset, portrait included.
  rich = { ...rich, trackerCardColors: { mode: "chat" }, personaVersion: "2.3" };
  assertPersona(
    await patchPersona(richId, { trackerCardColors: "" }),
    rich,
    '3e: "" resets trackerCardColors completely',
  );

  // (f) comment: "" clears the comment.
  rich = { ...rich, comment: "", personaVersion: "2.3" };
  assertPersona(await patchPersona(richId, { comment: "" }), rich, '3f: comment "" clears the comment');

  // (g) imageAppearanceEnabled: false keeps the authored tags.
  rich = { ...rich, imageAppearanceEnabled: false, personaVersion: "2.3" };
  assertPersona(
    await patchPersona(richId, { imageAppearanceEnabled: false }),
    rich,
    "3g: imageAppearanceEnabled false turns the override off and keeps its text",
  );

  // Clearing an optional string removes the key from the response.
  rich = { ...rich, personaVersion: "2.3" };
  delete rich.phoneticName;
  delete rich.publicFace;
  delete rich.convoDisplayName;
  delete rich.aboutMe;
  const optionalCleared = await patchPersona(richId, {
    phoneticName: "",
    publicFace: "",
    convoDisplayName: "",
    aboutMe: "",
  });
  assertPersona(optionalCleared, rich, "clearing optional strings drops their keys from the response");

  // Arrays and convoBehavior replace wholesale; null clears convoBehavior.
  rich = {
    ...rich,
    tags: ["c"],
    savedStatusOptions: [],
    nameAliases: ["Solo"],
    cardFieldAlternatives: [richAlternatives[1]],
    personaVersion: "2.3",
  };
  delete rich.convoBehavior;
  assertPersona(
    await patchPersona(richId, {
      tags: ["c"],
      savedStatusOptions: [],
      nameAliases: ["Solo"],
      convoBehavior: null,
      cardFieldAlternatives: [richAlternatives[1]],
    }),
    rich,
    "array fields and cardFieldAlternatives replace wholesale; convoBehavior null clears",
  );

  // A PATCH that changes nothing leaves the version alone.
  const beforeNoop = await getPersona(richId);
  const historyBeforeNoop = await requestJson("GET", `/api/characters/personas/${richId}/versions`);
  assert.equal(
    historyBeforeNoop.length,
    14,
    "thirteen content PATCHes left thirteen saved versions plus the current entry",
  );
  assertPersona(await patchPersona(richId, { tags: ["c"] }), rich, "an unchanged value does not bump the version");
  // The current entry follows the persona's updatedAt; only the saved versions must stay the same.
  const savedVersions = (history: Array<{ isCurrent: boolean }>) => history.filter((entry) => !entry.isCurrent);
  assert.deepEqual(
    savedVersions(await requestJson("GET", `/api/characters/personas/${richId}/versions`)),
    savedVersions(historyBeforeNoop),
    "the no-op PATCH saves no version",
  );
  assert.equal(beforeNoop.personaVersion, "2.3");
  await request("PATCH", "/api/characters/personas/no-such-persona", 404, { description: "x" });

  // ════════════════════════════════════════════════════════════════════
  // 4. Versioning
  // ════════════════════════════════════════════════════════════════════

  const versionsUrl = (id: string) => `/api/characters/personas/${id}/versions`;
  const listVersions = (id: string) => requestJson("GET", versionsUrl(id)) as Promise<Json[]>;

  const versionedBody = {
    name: "Versioned Persona",
    comment: "First comment",
    description: "Description v1",
    appearance: "Appearance v1",
    tags: ["v"],
    personaStats: { enabled: true, bars: [richBars[0]], rpgStats: richRpgStats },
    trackerCardColors: { mode: "custom", nameColor: "#c00" },
    avatarCrop: { srcX: 0, srcY: 0, srcWidth: 1, srcHeight: 1 },
    convoBehavior: { instruction: "Be brief.", insertionStrategy: "constant_after" },
    imageAppearanceEnabled: true,
  };
  const v1 = await requestJson("POST", "/api/characters/personas", versionedBody);
  const versionedId = v1.id as string;
  assert.equal(v1.personaVersion, "1.0");

  /** The flat snapshot of the versioned persona as first created. Its JSON-backed fields are strings. */
  const snapshotV1: Json = {
    name: "Versioned Persona",
    creator: "",
    personaVersion: "1.0",
    versioningEnabled: "true",
    creatorNotes: "",
    phoneticName: "",
    cardFieldAlternatives: "[]",
    summary: "",
    mes_example: "",
    description: "Description v1",
    personality: "",
    scenario: "",
    backstory: "",
    appearance: "Appearance v1",
    publicFace: "",
    imageAppearanceEnabled: "true",
    imageAppearance: "",
    imageNegativeTags: "",
    wardrobe: '{"items":[]}',
    characterSheetImageId: "",
    useCharacterSheetAsReference: "false",
    avatarCrop: JSON.stringify({ srcX: 0, srcY: 0, srcWidth: 1, srcHeight: 1 }),
    nameColor: "",
    dialogueColor: "",
    boxColor: "",
    trackerCardColors: JSON.stringify({ mode: "custom", nameColor: "#c00" }),
    personaStats: JSON.stringify({ enabled: true, bars: [richBars[0]], rpgStats: richRpgStats }),
    tags: JSON.stringify(["v"]),
    savedStatusOptions: "[]",
    nameAliases: "[]",
    convoDisplayName: "",
    aboutMe: "",
    convoBehavior: JSON.stringify({ instruction: "Be brief.", insertionStrategy: "constant_after" }),
  };

  // Save version snapshots the replaced card and bumps the version.
  const cardV1 = await rawCard(versionedId);
  await sleep(5);
  const v2 = await saveVersion(versionedId, { description: "Description v2" });
  assert.equal(v2.personaVersion, "1.1", "Save version bumps 1.0 to 1.1");
  let versions = await listVersions(versionedId);
  assert.equal(versions.length, 2);
  const savedV1Id = versions[1]!.id as string;
  assert.equal(typeof savedV1Id, "string");
  assert.equal(savedV1Id.startsWith("current:"), false);
  assert.deepEqual(versions, [
    {
      id: `current:${versionedId}`,
      personaId: versionedId,
      data: { ...snapshotV1, description: "Description v2", personaVersion: "1.1" },
      comment: "First comment",
      avatarPath: null,
      version: "1.1",
      source: "current",
      reason: "",
      createdAt: v2.updatedAt,
      revision: 2,
      isCurrent: true,
    },
    {
      id: savedV1Id,
      personaId: versionedId,
      data: snapshotV1,
      comment: "First comment",
      avatarPath: null,
      version: "1.0",
      source: "manual",
      reason: "",
      // The snapshot keeps the replaced card's own edit time.
      createdAt: v1.updatedAt,
      revision: 1,
      isCurrent: false,
    },
  ]);

  // The stored version row (the database row the file store persists) is a `character_card_versions` row
  // keyed by the persona id, and its `data` is the persona's card: the flat snapshot above is only how the
  // routes answer it (pinned through the versions list). The on-disk migration is pinned in persona-card-migration.
  {
    const rows = await selectPersonaVersionRows(db, versionedId);
    assert.equal(rows.length, 1);
    const row = rows[0]!;
    assert.deepEqual(
      { ...row, data: "<data>" },
      {
        id: savedV1Id,
        characterId: versionedId,
        data: "<data>",
        comment: "First comment",
        avatarPath: null,
        version: "1.0",
        source: "manual",
        reason: "",
        createdAt: v1.updatedAt,
      },
    );
    assert.equal(typeof row.data, "string");
    const stored = JSON.parse(row.data) as Json;
    assert.equal(typeof stored.extensions, "object", "the stored version is a character card");
    assert.equal("personaStats" in stored, false, "the flat persona fields live in the card extensions");
    // The stored version is the whole card as it was before the PATCH, card-only fields included.
    assert.deepEqual(stored, cardV1, "the stored version is the complete replaced card");
  }

  // An explicit personaVersion is used as given, and the version labels come from the request.
  await sleep(5);
  const v3 = await patchPersona(versionedId, {
    description: "Description v3",
    comment: "Second comment",
    personaVersion: "5.0",
    versionSource: "agent",
    versionReason: "Explicit version",
  });
  assert.equal(v3.personaVersion, "5.0", "an explicit personaVersion is not bumped");
  assert.equal(v3.comment, "Second comment");
  versions = await listVersions(versionedId);
  assert.deepEqual(
    versions.map(({ version, source, reason, revision, isCurrent, comment, createdAt }) => ({
      version,
      source,
      reason,
      revision,
      isCurrent,
      comment,
      createdAt,
    })),
    [
      {
        version: "5.0",
        source: "current",
        reason: "",
        revision: 3,
        isCurrent: true,
        comment: "Second comment",
        createdAt: v3.updatedAt,
      },
      {
        version: "1.1",
        source: "agent",
        reason: "Explicit version",
        revision: 2,
        isCurrent: false,
        comment: "First comment",
        createdAt: v2.updatedAt,
      },
      {
        version: "1.0",
        source: "manual",
        reason: "",
        revision: 1,
        isCurrent: false,
        comment: "First comment",
        createdAt: v1.updatedAt,
      },
    ],
  );
  const savedV2Id = versions[1]!.id as string;
  assert.deepEqual(versions[1]!.data, { ...snapshotV1, description: "Description v2", personaVersion: "1.1" });

  // A version-only PATCH (no content change) still snapshots, and keeps the requested version.
  await sleep(5);
  const v4 = await patchPersona(versionedId, { personaVersion: "6.0" });
  assert.equal(v4.personaVersion, "6.0");
  assert.equal((await listVersions(versionedId)).length, 4, "a changed personaVersion alone saves a snapshot");

  // skipVersionSnapshot: the content changes, nothing is saved and the version stays.
  await sleep(5);
  const skipped = await patchPersona(versionedId, { description: "Description skipped", skipVersionSnapshot: true });
  assert.equal(skipped.description, "Description skipped");
  assert.equal(skipped.personaVersion, "6.0");
  assert.equal((await listVersions(versionedId)).length, 4);

  // versioningEnabled false: no snapshot and no bump, for the switch itself and for later content edits.
  await sleep(5);
  const frozen = await patchPersona(versionedId, { versioningEnabled: false });
  assert.equal(frozen.versioningEnabled, false);
  assert.equal(frozen.personaVersion, "6.0");
  const frozenEdit = await patchPersona(versionedId, { description: "Description frozen", tags: ["frozen"] });
  assert.equal(frozenEdit.description, "Description frozen");
  assert.equal(frozenEdit.personaVersion, "6.0", "an unversioned Persona keeps its version on a content edit");
  assert.equal((await listVersions(versionedId)).length, 4, "an unversioned Persona saves no snapshots");
  // Turning versioning back on is not a content change either.
  const thawed = await patchPersona(versionedId, { versioningEnabled: true });
  assert.equal(thawed.versioningEnabled, true);
  assert.equal(thawed.personaVersion, "6.0");
  assert.equal((await listVersions(versionedId)).length, 4);

  // The tracker-card paint route never snapshots.
  const painted = await requestJson("PATCH", `/api/characters/personas/${versionedId}/tracker-card-colors`, {
    paint: { mode: "custom", nameColor: "#0c0" },
  });
  assert.deepEqual(painted.trackerCardColors, { mode: "custom", nameColor: "#0c0" });
  assert.equal(painted.personaVersion, "6.0");
  assert.equal((await listVersions(versionedId)).length, 4);

  // Rename a saved version: the label changes in both `version` and the snapshot's personaVersion.
  const renamed = await requestJson("PATCH", `${versionsUrl(versionedId)}/${savedV2Id}`, { version: "Named" });
  assert.deepEqual(renamed, {
    id: savedV2Id,
    personaId: versionedId,
    data: { ...snapshotV1, description: "Description v2", personaVersion: "Named" },
    comment: "First comment",
    avatarPath: null,
    version: "Named",
    source: "agent",
    reason: "Explicit version",
    createdAt: v2.updatedAt,
  });
  await request("PATCH", `${versionsUrl(versionedId)}/no-such-version`, 404, { version: "x" });

  // Delete a saved version.
  const deleted = await request("DELETE", `${versionsUrl(versionedId)}/${savedV2Id}`, 204);
  assert.equal(deleted.body, "");
  await request("DELETE", `${versionsUrl(versionedId)}/${savedV2Id}`, 404);
  versions = await listVersions(versionedId);
  assert.deepEqual(
    versions.map((version) => [version.version, version.revision, version.isCurrent]),
    [
      ["6.0", 3, true],
      ["5.0", 2, false],
      ["1.0", 1, false],
    ],
    "revisions are renumbered over the versions that remain",
  );

  // Restore the first version: content, comment and version come back, and the replaced card is saved.
  await sleep(5);
  const beforeRestore = await getPersona(versionedId);
  const restored = await requestJson("POST", `${versionsUrl(versionedId)}/${savedV1Id}/restore`, {});
  assertPersona(
    restored,
    {
      ...minimalDefaults,
      name: "Versioned Persona",
      comment: "First comment",
      description: "Description v1",
      appearance: "Appearance v1",
      tags: ["v"],
      personaStats: { enabled: true, bars: [richBars[0]], rpgStats: richRpgStats },
      trackerCardColors: { mode: "custom", nameColor: "#c00" },
      avatarCrop: { srcX: 0, srcY: 0, srcWidth: 1, srcHeight: 1 },
      convoBehavior: { instruction: "Be brief.", insertionStrategy: "constant_after" },
      imageAppearanceEnabled: true,
      personaVersion: "1.0",
    },
    "restore brings back the first version's content, comment and version",
  );
  assert.deepEqual(restored, { ...v1, updatedAt: restored.updatedAt }, "the restored Persona equals the original");
  assert.notEqual(restored.updatedAt, v1.updatedAt);
  versions = await listVersions(versionedId);
  assert.equal(versions.length, 4);
  const restoreSnapshot = versions.find((version) => version.source === "restore");
  assert.ok(restoreSnapshot, "restoring saves the replaced card as a restore snapshot");
  assert.deepEqual(
    { ...restoreSnapshot, id: "<id>" },
    {
      id: "<id>",
      personaId: versionedId,
      data: {
        ...snapshotV1,
        description: "Description frozen",
        personaVersion: "6.0",
        tags: JSON.stringify(["frozen"]),
        trackerCardColors: JSON.stringify({ mode: "custom", nameColor: "#0c0" }),
      },
      comment: "Second comment",
      avatarPath: null,
      version: "6.0",
      source: "restore",
      reason: "Saved before restoring an earlier version",
      createdAt: beforeRestore.updatedAt,
      revision: 3,
      isCurrent: false,
    },
  );
  // Restoring what is already current saves nothing more.
  await requestJson("POST", `${versionsUrl(versionedId)}/${savedV1Id}/restore`, {});
  assert.equal((await listVersions(versionedId)).length, 4);
  await request("POST", `${versionsUrl(versionedId)}/no-such-version/restore`, 404, {});
  await request("POST", `${versionsUrl(versionedId)}/current:${versionedId}/restore`, 404, {});

  // Reset: history is emptied and the version returns to 1.0; content stays.
  await patchPersona(versionedId, { description: "Description before reset", personaVersion: "9.9" });
  // Save version with no other change still raises the number, and keeps the 9.9 card in history.
  const versionsBeforeBareBump = (await listVersions(versionedId)).length;
  const bareBump = await saveVersion(versionedId, {});
  assert.equal(bareBump.personaVersion, "9.10");
  assert.equal((await listVersions(versionedId)).length, versionsBeforeBareBump + 1);
  const reset = await requestJson("POST", `${versionsUrl(versionedId)}/reset`, {});
  assert.equal(reset.personaVersion, "1.0");
  assert.equal(reset.description, "Description before reset");
  assert.equal(reset.comment, "First comment");
  versions = await listVersions(versionedId);
  assert.deepEqual(
    versions.map(({ id, version, source, revision, isCurrent }) => ({ id, version, source, revision, isCurrent })),
    [{ id: `current:${versionedId}`, version: "1.0", source: "current", revision: 1, isCurrent: true }],
    "after a reset only the current entry is left",
  );
  assert.equal((await selectPersonaVersionRows(db, versionedId)).length, 0);
  await request("POST", `${versionsUrl("no-such-persona")}/reset`, 404, {});
  await request("GET", versionsUrl("no-such-persona"), 404);

  // ════════════════════════════════════════════════════════════════════
  // 6. Foreign card data survives a PATCH
  // ════════════════════════════════════════════════════════════════════

  {
    const card = await rawCard(minimalId);
    card.extensions.someForeignKey = { a: 1 };
    card.first_mes = "Kept greeting";
    card.alternate_greetings = ["Kept alternate"];
    await updatePersonaRow(db, minimalId, { data: JSON.stringify(card) });

    assertPersona(
      await patchPersona(minimalId, { description: "Patched through REST" }),
      { ...minimalDefaults, description: "Patched through REST", personaVersion: "1.0" },
      "foreign card data does not leak into the decoded Persona",
    );
    const after = await rawCard(minimalId);
    assert.deepEqual(after.extensions.someForeignKey, { a: 1 }, "a PATCH keeps a foreign card extension");
    assert.equal(after.first_mes, "Kept greeting", "a PATCH keeps the card's greeting");
    assert.deepEqual(after.alternate_greetings, ["Kept alternate"]);
    assert.equal(after.description, "Patched through REST");
    assert.equal(after.character_version, "1.0");

    // The same holds for the other write paths that rewrite the card.
    await requestJson("PATCH", `/api/characters/personas/${minimalId}/tracker-card-colors`, {
      paint: { mode: "custom", nameColor: "#c00" },
    });
    await requestJson("POST", `${versionsUrl(minimalId)}/reset`, {});
    const afterOtherWrites = await rawCard(minimalId);
    assert.deepEqual(afterOtherWrites.extensions.someForeignKey, { a: 1 });
    assert.equal(afterOtherWrites.first_mes, "Kept greeting");
    assert.equal(afterOtherWrites.character_version, "1.0");
  }

  // ════════════════════════════════════════════════════════════════════
  // On-disk card shape of the rich persona (where each decoded field lives)
  // ════════════════════════════════════════════════════════════════════

  {
    const row = await rawStoredPersona(duplicated.id);
    assert.deepEqual(Object.keys(row).sort(), [
      "avatarPath",
      "comment",
      "createdAt",
      "data",
      "embedding",
      "id",
      "isActive",
      "updatedAt",
    ]);
    assert.equal(row.comment, "Rich comment");
    assert.equal(row.isActive, "false");
    const card = JSON.parse(row.data) as Json;
    assert.equal(card.name, "Rich Persona (Copy)");
    assert.equal(card.description, "Rich description");
    assert.equal(card.character_version, "2.3");
    assert.equal(card.creator_notes, "Rich creator notes");
    assert.deepEqual(card.tags, ["a", "b"]);
    assert.equal(card.extensions.backstory, "Rich backstory");
    assert.equal(card.extensions.phoneticName, "Ritch");
    assert.deepEqual(card.extensions.personaStats, { enabled: true, bars: richBars });
    assert.deepEqual(card.extensions.rpgStats, richRpgStats);
    assert.deepEqual(card.extensions.rulesetSheets, richRulesetSheets);
    assert.deepEqual(card.extensions.nameAliases, ["Richie", "R"]);
  }

  // 7. Chat-scoped read with card field alternatives: not covered here. No persona REST route passes a
  // chatId to `getPersona` / `listPersonas` (GET /personas/:id and /personas/list take none), so the
  // decoded REST output never applies an alternative.
} finally {
  await app?.close();
  for (const [key, previous] of [
    ["DATA_DIR", previousDataDir],
    ["FILE_STORAGE_DIR", previousFileStorageDir],
    ["MARINARA_FILE_STORAGE_DIR", previousMarinaraFileStorageDir],
  ] as const) {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("Persona REST characterization regression passed.");
