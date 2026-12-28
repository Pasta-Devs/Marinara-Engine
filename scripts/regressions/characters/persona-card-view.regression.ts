// The persona editor's flat form over a card draft (#10015). The editor holds the card; each persona field
// writes back to its own card path and nothing else, so an edit can't move a field the user didn't touch, and the
// form derived from the edited card reads the edit back.
import assert from "node:assert/strict";
import {
  cardFromPersona,
  defaultPersonaBars,
  type AuthoredPersona,
} from "../../../packages/shared/src/utils/authored-card.js";
import type { CharacterData } from "@marinara-engine/shared";
import { MARI_EDITOR_KINDS, mariPatchFieldId } from "../../../packages/shared/src/utils/mari-editor-fields.js";
import { formFieldValue } from "../../../packages/client/src/lib/mari-editor-fields.js";
import {
  parsePersonaBarsJson,
  personaFieldCardPath,
  personaFieldText,
  personaFormFromPersona,
  personaOfCard,
  withPersonaField,
} from "../../../packages/client/src/components/personas/persona-card-view.js";
import { layoutStateJson } from "../../../packages/client/src/lib/state-editor/state-editor-json.js";
import {
  cardFieldValue,
  changedCardFields,
  TRACKER_PAINT_FIELD,
} from "../../../packages/client/src/components/cards/card-editor-fields.js";

const record = { id: "p1", comment: "", avatarPath: null };
const base: CharacterData = cardFromPersona({ name: "Ava", description: "Before." } as AuthoredPersona);
const draft = (data: CharacterData) => ({ data, comment: "" });
const withExtensionsOf = (data: CharacterData, entries: Record<string, unknown>): CharacterData => ({
  ...data,
  extensions: { ...data.extensions, ...entries } as CharacterData["extensions"],
});
const formOf = (data: CharacterData) => personaFormFromPersona(personaOfCard(data, record));

// ── Every form field has a card path (the comment rides beside the card) ──
const formKeys = Object.keys(formOf(base)).filter((key) => key !== "comment");
for (const key of formKeys) {
  assert.doesNotThrow(
    () => withPersonaField(base, key, (formOf(base) as Record<string, unknown>)[key]),
    `${key} has a card path`,
  );
}
assert.throws(() => withPersonaField(base, "notAField", "x"), /no card path/);

// ── Each edit lands on its own card field and nothing else; the form reads it back ──
type Case = { key: string; value: unknown; fields: string[]; readBack?: boolean };
const CASES: Case[] = [
  { key: "name", value: "Bea", fields: ["data.name"] },
  { key: "description", value: "After.", fields: ["data.description"] },
  { key: "personality", value: "Calm.", fields: ["data.personality"] },
  { key: "scenario", value: "A room.", fields: ["data.scenario"] },
  { key: "summary", value: "Short.", fields: ["data.summary"] },
  { key: "mes_example", value: "<START>", fields: ["data.mes_example"] },
  { key: "creator", value: "Me", fields: ["data.creator"] },
  { key: "tags", value: ["a", "b"], fields: ["data.tags"] },
  { key: "personaVersion", value: "2.0", fields: ["data.character_version"] },
  { key: "creatorNotes", value: "Notes.", fields: ["data.creator_notes"] },
  { key: "phoneticName", value: "Ay-va", fields: ["ext.phoneticName"] },
  { key: "versioningEnabled", value: false, fields: ["ext.versioningEnabled"] },
  { key: "backstory", value: "Long ago.", fields: ["ext.backstory"] },
  { key: "appearance", value: "Tall.", fields: ["ext.appearance"] },
  { key: "publicFace", value: "Smiles.", fields: ["ext.publicFace"] },
  { key: "imageAppearanceEnabled", value: true, fields: ["ext.imageAppearanceEnabled"] },
  { key: "imageAppearance", value: "red coat", fields: ["ext.imageAppearance"] },
  { key: "imageNegativeTags", value: "blurry", fields: ["ext.imageNegativeTags"] },
  { key: "characterSheetImageId", value: "img1", fields: ["ext.characterSheetImageId"] },
  { key: "useCharacterSheetAsReference", value: true, fields: ["ext.useCharacterSheetAsReference"] },
  { key: "nameColor", value: "#111111", fields: ["ext.nameColor"] },
  { key: "dialogueColor", value: "#222222", fields: ["ext.dialogueColor"] },
  { key: "boxColor", value: "#333333", fields: ["ext.boxColor"] },
  { key: "savedStatusOptions", value: ["Busy"], fields: ["ext.savedStatusOptions"] },
  { key: "nameAliases", value: ["Bo"], fields: ["ext.nameAliases"] },
  { key: "convoDisplayName", value: "Avi", fields: ["ext.convoDisplayName"] },
  { key: "aboutMe", value: "Hi.", fields: ["ext.aboutMe"] },
  {
    key: "convoBehavior",
    value: { instruction: "Brief.", insertionStrategy: "constant_after" },
    fields: ["ext.convoBehavior"],
  },
  {
    key: "avatarCrop",
    value: { srcX: 0.1, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 },
    fields: ["ext.avatarCrop"],
    readBack: false,
  },
  {
    key: "wardrobe",
    value: { items: [{ id: "w1", name: "Coat", prompt: "red coat" }] },
    fields: ["ext.wardrobe"],
    readBack: false,
  },
  // The editor edits only the stat icons here; the paint (saved in Tracker card settings) is never written.
  {
    key: "trackerCardColors",
    value: { mode: "custom", nameColor: "#111111", statIcons: [{ name: "HP", occurrence: 0, icon: "heart" }] },
    fields: ["ext.trackerCardColors.statIcons"],
    readBack: false,
  },
  {
    key: "personaStats",
    value: {
      enabled: true,
      bars: [{ name: "Energy", value: 50, max: 100, color: "#22c55e" }],
      rpgStats: { enabled: true, attributes: [], hp: { value: 10, max: 10 } },
    },
    fields: ["ext.personaStats", "ext.rpgStats"],
    readBack: false,
  },
  {
    key: "trackerCustomFieldDefaults",
    value: [{ name: "Injuries", value: "None", trackingNote: "Only what still hurts." }],
    fields: ["ext.trackerCustomFieldDefaults"],
  },
];
for (const { key, value, fields, readBack = true } of CASES) {
  const edited = withPersonaField(base, key, value);
  assert.deepEqual(
    changedCardFields(draft(edited), draft(base)).sort(),
    [...fields].sort(),
    `${key}: only its card field`,
  );
  if (readBack) {
    assert.deepEqual((formOf(edited) as Record<string, unknown>)[key], value, `${key}: the form reads the edit back`);
  }
}
// Every form field is covered by a case (or by the clears below).
assert.deepEqual(
  formKeys.filter((key) => !CASES.some((entry) => entry.key === key)).sort(),
  ["cardFieldAlternatives"],
  "a new form field needs a case here",
);

// ── The stats tab writes only the parts it changed ──
{
  // No stats yet: the tab shows its defaults; picking a combat icon stores the icon, no default bars or RPG stats.
  const shown = formOf(base).personaStats ?? { enabled: false, bars: defaultPersonaBars() };
  const iconOnly = withPersonaField(base, "personaStats", {
    ...shown,
    combatIcon: { source: "preset", preset: "sword" },
  });
  assert.deepEqual(changedCardFields(draft(iconOnly), draft(base)), ["ext.combatIcon"], "only the combat icon");
  // RPG stats on, no status bars (a card moved from Characters): the projected bars show "on", but a combat-icon edit
  // must not store them and switch the status bars on.
  const rpg = withExtensionsOf(base, { rpgStats: { enabled: true, attributes: [], hp: { value: 10, max: 10 } } });
  const projected = formOf(rpg).personaStats!;
  const iconOnRpg = withPersonaField(rpg, "personaStats", {
    ...projected,
    combatIcon: { source: "preset", preset: "bow" },
  });
  assert.deepEqual(changedCardFields(draft(iconOnRpg), draft(rpg)), ["ext.combatIcon"], "the bars stay unstored");
  // Switching RPG stats on for a persona without stats keeps the status bars off: the bars are stored with it.
  const rpgOn = withPersonaField(base, "personaStats", {
    ...shown,
    rpgStats: { enabled: true, attributes: [], hp: { value: 10, max: 10 } },
  });
  assert.equal(formOf(rpgOn).personaStats?.enabled, false, "status bars stay off");
  assert.deepEqual(changedCardFields(draft(rpgOn), draft(base)).sort(), ["ext.personaStats", "ext.rpgStats"]);
  // A card with no extensions at all still reads.
  const bare = { ...base, extensions: undefined } as unknown as CharacterData;
  assert.equal(formOf(bare).name, "Ava", "a card without extensions reads");
  // Unchanged stats write nothing.
  assert.deepEqual(changedCardFields(draft(withPersonaField(rpg, "personaStats", projected)), draft(rpg)), []);
}

// ── A stat icon on a card with stored paint: the paint stays as stored, key for key ──
{
  const painted = withExtensionsOf(base, {
    trackerCardColors: { mode: "custom", nameColor: "#222222", tintIntensity: 40 },
  });
  const form = formOf(painted).trackerCardColors;
  const iconed = withPersonaField(painted, "trackerCardColors", {
    ...form,
    statIcons: [{ name: "HP", occurrence: 0, icon: "battery" }],
  });
  assert.deepEqual(
    cardFieldValue(draft(iconed), TRACKER_PAINT_FIELD),
    cardFieldValue(draft(painted), TRACKER_PAINT_FIELD),
  );
  assert.deepEqual(changedCardFields(draft(iconed), draft(painted)), ["ext.trackerCardColors.statIcons"]);
}

// ── Clears follow the persona save ──
{
  const behaved = withPersonaField(base, "convoBehavior", {
    instruction: "Brief.",
    insertionStrategy: "constant_after",
  });
  const blank = withPersonaField(behaved, "convoBehavior", { instruction: "  ", insertionStrategy: "constant_after" });
  assert.equal(blank.extensions.convoBehavior, undefined, "a blank conversation behaviour clears it");

  const cropped = withPersonaField(base, "avatarCrop", { srcX: 0.1, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 });
  assert.equal(
    Object.hasOwn(withPersonaField(cropped, "avatarCrop", null).extensions, "avatarCrop"),
    false,
    "a null crop removes it",
  );

  const statted = withPersonaField(base, "personaStats", {
    enabled: true,
    bars: [],
    rpgStats: { enabled: true, attributes: [], hp: { value: 10, max: 10 } },
    combatIcon: { source: "preset", preset: "sword" },
  });
  const cleared = withPersonaField(statted, "personaStats", null).extensions as Record<string, unknown>;
  for (const key of ["personaStats", "rpgStats", "combatIcon", "rulesetSheets"]) {
    assert.equal(Object.hasOwn(cleared, key), false, `null stats remove ${key}`);
  }

  const sheet = withPersonaField(base, "characterSheetImageId", "img1");
  assert.equal(
    withPersonaField(sheet, "characterSheetImageId", null).extensions.characterSheetImageId,
    null,
    "a removed sheet stays null (the card route takes it)",
  );
}
// Prof. Mari names persona fields by flat ids. Each one has a card path, the path maps back to the same id, and the
// card read gives the text the flat form showed, so her review reads and writes the card directly.
{
  const filled = cardFromPersona({
    name: "Ava",
    phoneticName: "AH-va",
    creator: "Me",
    creatorNotes: "Notes",
    summary: "Sum",
    description: "Desc",
    personality: "Pers",
    backstory: "Back",
    appearance: "Look",
    imageAppearance: "tags",
    imageNegativeTags: "neg",
    scenario: "Scene",
    publicFace: "Face",
    mes_example: "Ex",
    tags: ["a"],
  } as AuthoredPersona);
  const card = { data: filled, comment: "AU" };
  const form = personaFormFromPersona(personaOfCard(filled, { ...record, comment: "AU" }));
  for (const id of MARI_EDITOR_KINDS.persona.fieldIds) {
    const path = personaFieldCardPath(id);
    assert.ok(path, `${id} has a card path`);
    assert.equal(mariPatchFieldId("persona", path), id, `${path} maps back to ${id}`);
    assert.equal(personaFieldText(card, id), formFieldValue(form, id), `${id} reads as the flat form did`);
  }
  assert.equal(personaFieldCardPath("creatorNotes"), "creator_notes");
  assert.equal(personaFieldCardPath("backstory"), "extensions.backstory");
  assert.equal(personaFieldText(card, "comment"), "AU");
  assert.equal(personaFieldText(null, "name"), "");
  assert.equal(personaFieldCardPath("nope"), null);
}

// ── Status Bars as JSON (#10514): a pasted list saves like bars set in Fields; anything else saves nothing ──
{
  // What the JSON view shows pastes back as the same bars.
  assert.deepEqual(parsePersonaBarsJson(layoutStateJson(defaultPersonaBars()).text), {
    ok: true,
    bars: defaultPersonaBars(),
  });
  assert.deepEqual(parsePersonaBarsJson("[]"), { ok: true, bars: [] }, "an empty list removes every bar");

  const pasted = parsePersonaBarsJson(
    JSON.stringify([
      { color: "#22c55e", name: "Battery", value: 80, max: 120 },
      { name: "Mana", value: 0, max: 1, color: "red", glow: true },
    ]),
  );
  assert.ok(pasted.ok, "rows with a name, value, max and color are taken");
  const saved = withPersonaField(base, "personaStats", { enabled: true, bars: pasted.bars });
  assert.deepEqual(formOf(saved).personaStats?.bars, pasted.bars, "the persona keeps every pasted bar as it was taken");
  assert.deepEqual(changedCardFields(draft(saved), draft(base)), ["ext.personaStats"], "through the bars' own field");

  const refusal = (text: string) => {
    const parsed = parsePersonaBarsJson(text);
    if (parsed.ok) return "taken";
    return parsed.error === "bar" ? `bar ${parsed.row}` : parsed.error;
  };
  const energy = '{"name": "Energy", "value": 50, "max": 100, "color": "#22c55e"}';
  assert.equal(refusal(`[${energy}`), "json", "half-typed JSON");
  assert.equal(refusal(energy), "notList", "one bar without the list around it");
  assert.equal(refusal(`[${energy}, {"name": "Mood", "value": "50", "max": 100, "color": "#eab308"}]`), "bar 2");
  assert.equal(refusal(`[${energy}, {"name": "Mood", "value": 50, "color": "#eab308"}]`), "bar 2", "a missing max");
  assert.equal(refusal('[{"name": "Mood", "value": 0, "max": 0, "color": "#eab308"}]'), "bar 1", "max below 1");
  assert.equal(refusal('[{"name": 7, "value": 1, "max": 1, "color": "#eab308"}]'), "bar 1", "a number for a name");
  assert.equal(refusal("[null]"), "bar 1", "a row that isn't a bar");

  // #11937: the optional parts are taken as pasted. One the card would drop or cut is named instead of lost.
  const full = [
    {
      name: "Thermal Comfort",
      min: -100,
      value: -80,
      max: 100,
      color: "#22c55e",
      direction: "neutral",
      trackingNote: "-100 = freezing, +100 = overheating.",
      ranges: [
        { min: -100, max: -60, label: "Freezing", color: "#3b82f6", effect: "{{random::Shivers@9::Stumbles@1}}" },
        { min: -59, max: 100, label: "Fine" },
      ],
    },
  ];
  assert.deepEqual(parsePersonaBarsJson(JSON.stringify(full)), { ok: true, bars: full });
  const refusedPart = (part: Record<string, unknown>) => {
    const parsed = parsePersonaBarsJson(JSON.stringify([{ ...full[0], ...part }]));
    return parsed.ok ? "taken" : parsed.error === "part" ? parsed.part : parsed.error;
  };
  assert.equal(refusedPart({ min: 100 }), "min", "a minimum that isn't below max");
  assert.equal(refusedPart({ direction: "up" }), "direction");
  assert.equal(refusedPart({ trackingNote: "n".repeat(2001) }), "trackingNote");
  assert.equal(refusedPart({ ranges: [{ min: 0, max: 10 }] }), "ranges", "a range without a label");
  assert.equal(refusedPart({ ranges: Array(21).fill({ min: 0, max: 10, label: "Fine" }) }), "ranges");
}
console.log("persona-card-view: ok");
