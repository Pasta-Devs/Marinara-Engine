import assert from "node:assert/strict";
import { characterDataSchema } from "../../../packages/shared/src/schemas/character.schema.js";
import type { Persona } from "../../../packages/shared/src/types/persona.js";
import {
  storedCardBase,
  personaRowChanges,
  personaRowFromStored,
  storedPersonaFromRow,
} from "../../../packages/server/src/services/personas/persona-card-storage.js";
import { migrateLegacyPersonaRow } from "../../../packages/server/src/db/persona-card-migration.js";
import { encodePersonaUpdate, projectPersona } from "../../../packages/shared/src/utils/persona-flat-view.js";
import type { PersonaStorageRow } from "../../../packages/server/src/services/storage/characters.storage.js";

const minimalRow: PersonaStorageRow = {
  cardFieldAlternatives: "[]",
  id: "persona-minimal",
  // `name` is the one required authored column with no schema default.
  name: "Minimal",
  comment: "",
  creator: "",
  personaVersion: "1.0",
  versioningEnabled: "true",
  creatorNotes: "",
  phoneticName: "",
  summary: "",
  mes_example: "",
  description: "",
  personality: "",
  scenario: "",
  backstory: "",
  appearance: "",
  publicFace: "",
  imageAppearanceEnabled: "false",
  imageAppearance: "",
  imageNegativeTags: "",
  wardrobe: '{"items":[]}',
  avatarPath: null,
  characterSheetImageId: null,
  useCharacterSheetAsReference: "false",
  avatarCrop: "",
  isActive: "false",
  nameColor: "",
  dialogueColor: "",
  boxColor: "",
  trackerCardColors: '{"mode":"chat"}',
  personaStats: "",
  trackerCustomFieldDefaults: "",
  tags: "[]",
  savedStatusOptions: "[]",
  nameAliases: "[]",
  convoDisplayName: "",
  aboutMe: "",
  convoBehavior: "",
  embedding: null,
  createdAt: "2026-01-03T00:00:00.000Z",
  updatedAt: "2026-01-04T00:00:00.000Z",
};

const canonicalRecord = {
  id: "persona-canonical",
  comment: "Private",
  avatarPath: "/avatars/ada.png",
  isActive: "true",
  embedding: "[0.25,0.5]",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

const canonicalPersona: Persona = {
  cardFieldAlternatives: [{ id: "alt-description", field: "description", value: "Alternate", chatIds: ["chat-1"] }],
  id: canonicalRecord.id,
  name: "Ada Lovelace",
  comment: canonicalRecord.comment,
  creator: "Ada",
  personaVersion: "2.0",
  versioningEnabled: false,
  creatorNotes: "Private notes",
  phoneticName: "AY-dah",
  summary: "Mathematician",
  mes_example: "<START>\n{{char}}: hello",
  description: "A curious mathematician.",
  personality: "Curious",
  scenario: "A parlour, late evening.",
  backstory: "Invented the first algorithm.",
  appearance: "Dark hair and a day dress.",
  publicFace: "A well-known mathematician with dark hair.",
  imageAppearanceEnabled: true,
  imageAppearance: "A portrait in candlelight.",
  imageNegativeTags: "blurry, extra fingers",
  avatarPath: canonicalRecord.avatarPath,
  characterSheetImageId: "gallery-image-9",
  useCharacterSheetAsReference: true,
  avatarCrop: { srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.6 },
  isActive: true,
  nameColor: "#ffffff",
  dialogueColor: "#ff0000",
  boxColor: "#000000",
  trackerCardColors: {
    mode: "custom",
    displayEnabled: true,
    nameColor: "#123456",
    nameColorOpacity: 55,
    accentEnabled: true,
    dialogueColor: "#654321",
    dialogueColorOpacity: 45,
    surfaceEnabled: true,
    boxColor: "#101010",
    boxColorOpacity: 35,
    portraitStageBackground: "spotlight",
    portraitFocusX: 40,
    portraitFocusY: 60,
    portraitZoom: 1.25,
  },
  personaStats: {
    enabled: true,
    bars: [
      { name: "Satiety", value: 37, max: 100, color: "#f59e0b" },
      { name: "Energy", value: 88, max: 100, color: "#22c55e" },
    ],
    rpgStats: { enabled: true, attributes: [{ name: "Intellect", value: 18 }], hp: { value: 3, max: 8 } },
    combatIcon: { source: "initials" },
  },
  trackerCustomFieldDefaults: [
    { name: "Injuries", value: "None", trackingNote: "Only what still hurts." },
    { name: "Oath", value: "" },
  ],
  tags: ["regression", "persona"],
  savedStatusOptions: ["At the library", "Asleep"],
  nameAliases: ["Countess", "Ada L."],
  convoDisplayName: "Ada",
  aboutMe: "Mathematician and countess.",
  convoBehavior: { instruction: "Stay in character.", insertionStrategy: "constant_after" },
  createdAt: canonicalRecord.createdAt,
  updatedAt: canonicalRecord.updatedAt,
};

const canonicalRow = {
  ...minimalRow,
  ...canonicalRecord,
  ...encodePersonaUpdate(canonicalPersona),
  characterSheetImageId: canonicalPersona.characterSheetImageId ?? null,
  useCharacterSheetAsReference: String(canonicalPersona.useCharacterSheetAsReference ?? false),
} as PersonaStorageRow;

const legacyRow: PersonaStorageRow = {
  ...minimalRow,
  id: "persona-legacy",
  name: "Legacy",
  personaVersion: "",
  personaStats: "not json",
  tags: '["a", 1]',
  trackerCardColors: "{}",
  convoBehavior: "",
};

const storedRows = {
  canonical: storedPersonaFromRow(canonicalRow),
  minimal: storedPersonaFromRow(minimalRow),
  legacy: storedPersonaFromRow(legacyRow),
};

for (const [fixture, stored] of Object.entries(storedRows)) {
  const parsed = characterDataSchema.safeParse(JSON.parse(stored.data));
  assert.equal(parsed.success, true, `${fixture} data must pass characterDataSchema`);
}

assert.deepEqual(personaRowChanges(minimalRow), []);
assert.deepEqual(personaRowFromStored(storedRows.minimal), minimalRow);

assert.deepEqual(personaRowChanges(legacyRow), ["personaStats", "personaVersion", "tags", "trackerCardColors"]);
assert.deepEqual(projectPersona(legacyRow), projectPersona(personaRowFromStored(storedRows.legacy)));

assert.deepEqual(personaRowChanges(canonicalRow), []);
assert.deepEqual(personaRowFromStored(storedRows.canonical), canonicalRow);

// A flat pre-format-11 row read as if stored reads as its own normalized view.
assert.deepEqual(
  personaRowFromStored(canonicalRow as unknown as Parameters<typeof personaRowFromStored>[0]),
  canonicalRow,
);
// Public Face lives in the card extensions; an empty one adds no key to the stored card.
assert.equal(JSON.parse(storedRows.canonical.data).extensions.publicFace, canonicalPersona.publicFace);
assert.equal(projectPersona(personaRowFromStored(storedRows.canonical)).publicFace, canonicalPersona.publicFace);
assert.equal(Object.hasOwn(JSON.parse(storedRows.minimal.data).extensions, "publicFace"), false);
// Name aliases live in the card extensions and round-trip through the codec.
assert.deepEqual(JSON.parse(storedRows.canonical.data).extensions.nameAliases, ["Countess", "Ada L."]);
assert.deepEqual(projectPersona(personaRowFromStored(storedRows.canonical)).nameAliases, ["Countess", "Ada L."]);
assert.equal(personaRowFromStored(storedRows.canonical).nameAliases, '["Countess","Ada L."]');
assert.equal(personaRowFromStored(storedRows.minimal).nameAliases, "[]");
// Bad values normalize to trimmed, non-empty, unique strings, or to none.
for (const [raw, expected] of [
  ['["  Kit  ", "", "   ", "Kit", 5, null, "Kat"]', ["Kit", "Kat"]],
  ['"Kit"', []],
  ['["Kate", "kate", " KATE ", "Katie"]', ["Kate", "Katie"]],
  ["{not json", []],
  ['{"a":1}', []],
] as const) {
  const row = personaRowFromStored(storedPersonaFromRow({ ...minimalRow, nameAliases: raw }));
  assert.deepEqual(JSON.parse(row.nameAliases), expected, `aliases ${raw} normalize`);
}
for (const bad of [5, "Kit", { a: 1 }, null]) {
  const row = personaRowFromStored({
    ...storedRows.minimal,
    data: JSON.stringify({ name: "X", extensions: { nameAliases: bad } }),
  });
  assert.equal(row.nameAliases, "[]", `card value ${JSON.stringify(bad)} reads as no aliases`);
}
// A character card's aliases show up on the persona view.
assert.equal(
  personaRowFromStored({
    ...storedRows.minimal,
    data: JSON.stringify({ name: "X", extensions: { nameAliases: ["Kit"] } }),
  }).nameAliases,
  '["Kit"]',
);

// A base card keeps what the flat view does not know, and never wins over the flat values.
{
  const base = JSON.parse(storedRows.canonical.data);
  base.name = "Stale name";
  base.description = "Stale description";
  base.first_mes = "Hello from the card";
  base.extensions.someoneElsesKey = { x: 1 };
  base.extensions.nameAliases = ["Stale"];
  const overlaid = JSON.parse(storedPersonaFromRow(canonicalRow, base).data);
  assert.equal(overlaid.name, canonicalRow.name);
  assert.equal(overlaid.description, canonicalRow.description);
  assert.deepEqual(overlaid.extensions.nameAliases, ["Countess", "Ada L."]);
  assert.equal(overlaid.first_mes, "Hello from the card");
  assert.deepEqual(overlaid.extensions.someoneElsesKey, { x: 1 });
  assert.equal(storedCardBase("{not json"), undefined, "an unreadable card means no base");
  assert.equal(storedCardBase("[]"), undefined);
  assert.equal(storedCardBase(undefined), undefined);
}

// Unreadable card JSON keeps the record columns and reads as an empty card instead of throwing.
const unreadable = personaRowFromStored({ ...storedRows.canonical, data: "{not json" });
assert.equal(unreadable.id, canonicalRow.id);
assert.equal(unreadable.avatarPath, canonicalRow.avatarPath);
assert.equal(unreadable.name, "");
assert.equal(personaRowFromStored({ ...storedRows.canonical, data: "[]" }).name, "");

// Game data written before the status bars ever were (Mari's sheet and MRPG actions on a fresh
// persona, staging rows Mari already wrote) has no `enabled` / `bars`. It must survive the codec
// and the migration with the bars off, not be dropped as "no stats".
for (const gameOnly of [
  { rulesetSheets: { "local/gravewatch": { values: { harm: 2 } } } },
  { classic: { tree: "guard", strong: ["defense"], built: true } },
  { combatIcon: { emoji: "🛡️" } },
]) {
  const flat = { ...minimalRow, id: "persona-game-only", personaStats: JSON.stringify(gameOnly) };
  const expected = { ...gameOnly, enabled: false, bars: [] };
  const viaCodec = personaRowFromStored(storedPersonaFromRow(flat));
  assert.deepEqual(JSON.parse(viaCodec.personaStats), expected, `codec keeps ${Object.keys(gameOnly)[0]}`);
  const migrated = personaRowFromStored(
    migrateLegacyPersonaRow(flat as unknown as Record<string, unknown>) as unknown as Parameters<
      typeof personaRowFromStored
    >[0],
  );
  assert.deepEqual(JSON.parse(migrated.personaStats), expected, `migration keeps ${Object.keys(gameOnly)[0]}`);
}
// #11940: a profile backup writes the flat row, and restoring it goes through the migration.
const trackerFields = [{ name: "Injuries", value: "None", trackingNote: "Only what still hurts." }];
const profileRow = personaRowFromStored(
  storedPersonaFromRow({ ...minimalRow, trackerCustomFieldDefaults: JSON.stringify(trackerFields) }),
);
const restoredFields = personaRowFromStored(
  migrateLegacyPersonaRow(profileRow as unknown as Record<string, unknown>) as unknown as Parameters<
    typeof personaRowFromStored
  >[0],
).trackerCustomFieldDefaults;
assert.deepEqual(JSON.parse(restoredFields || "[]"), trackerFields, "a restored profile keeps the tracker fields");
// An empty object and wrong types still mean "no stats".
for (const none of ["{}", '{"enabled":"yes","bars":[]}', '{"enabled":true,"bars":{}}']) {
  assert.equal(personaRowFromStored(storedPersonaFromRow({ ...minimalRow, personaStats: none })).personaStats, "");
}

// A card value of the wrong type (a raw `mari db` write such as `"name": 5`) reads as the column
// default instead of breaking a whole list's search and sort.
const wrongTypes = personaRowFromStored({
  ...storedRows.canonical,
  data: JSON.stringify({ name: 5, description: ["x"], creator: null, extensions: { backstory: 7 } }),
});
for (const column of ["name", "description", "creator", "backstory"] as const) {
  assert.equal(typeof wrongTypes[column], "string", `${column} reads as text`);
}
assert.equal(wrongTypes.name.toLowerCase(), "");
