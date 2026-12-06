// Interactive onboarding ("skeleton persona") — slice 1.
//
// The card carries an `extensions.onboarding` block describing a persona the
// player fills in when a chat starts. Nothing reads it yet; this file pins the
// parts that are easy to get silently wrong:
//
//   1. The block survives a card round-trip (parse -> store shape -> re-parse).
//   2. A card without it is unchanged, so existing cards are untouched.
//   3. Variables keep the preset-variable shape (minus randomPick) and stay
//      lenient, so an unfinished variable never blocks a card import.
//   4. Export policy: Marinara Native and the Compatible PNG keep it (so an
//      author's card still onboards when someone else imports it); the
//      Compatible JSON export drops it and stays a clean V2 card.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  characterCardV2Schema,
  characterDataSchema,
  characterExtensionsSchema,
  dropUnreadableOnboarding,
  ONBOARDING_MAX_QUESTIONS,
  withUniqueOnboardingIds,
  withoutUnreadableOnboarding,
} from "../../packages/shared/src/index.js";
import { buildCompatibleCharacterExport } from "../../packages/server/src/routes/characters.routes.js";
import { normalizeNativeCharacterData } from "../../packages/server/src/services/import/marinara.importer.js";

const VARIABLE_DEFAULTS = {
  allowCustom: false,
  multiSelect: false,
  separator: ", ",
  displayMode: "auto",
  optionSort: "manual",
} as const;

// Fully specified (defaults included) so a parse must return it unchanged.
const ONBOARDING = {
  enabled: true,
  description: "{{player}} serves the {{faction}}.",
  personality: "Quietly stubborn.",
  backstory: "{{#if class == custom}}{{customClass}}{{else}}A {{class}}.{{/if}}",
  appearance: "{{looks}}",
  scenario: "You arrive at the guildhall at dusk.",
  variables: [
    // free text
    { ...VARIABLE_DEFAULTS, id: "v1", variableName: "player", question: "What is your name?", options: [] },
    // choice, first option is the default
    {
      ...VARIABLE_DEFAULTS,
      id: "v2",
      variableName: "faction",
      question: "Which faction do you serve?",
      options: [
        // optional player-facing help text must survive the round-trips below
        { id: "o1", label: "Crown", value: "Crown", description: "Sworn to the old throne." },
        { id: "o2", label: "Guild", value: "Guild" },
      ],
    },
    // choice + "write your own"
    {
      ...VARIABLE_DEFAULTS,
      id: "v3",
      variableName: "class",
      question: "What is your class?",
      allowCustom: true,
      displayMode: "listbox",
      options: [{ id: "o3", label: "Ranger", value: "ranger" }],
    },
  ],
  // Card variables (#7434): a second list whose answers become chat variables.
  cardVariables: [
    {
      ...VARIABLE_DEFAULTS,
      id: "c1",
      variableName: "relationshipToUser",
      question: "Who are you to her?",
      options: [{ id: "co1", label: "Childhood friend", value: "a childhood friend" }],
    },
    { ...VARIABLE_DEFAULTS, id: "c2", variableName: "mood", question: "Your mood?", options: [] },
  ],
};

// ── 1. A card carrying onboarding parses and keeps every field ──
const cardWithOnboarding = characterDataSchema.parse({
  name: "Anastasia",
  description: "The character, not the player.",
  extensions: { onboarding: ONBOARDING },
});
assert.deepEqual(
  cardWithOnboarding.extensions.onboarding,
  ONBOARDING,
  "every onboarding field must survive a card parse unchanged",
);

// A full V2 envelope round-trip (what an imported PNG/JSON actually is).
const envelope = {
  spec: "chara_card_v2",
  spec_version: "2.0",
  data: { name: "Anastasia", extensions: { onboarding: ONBOARDING } },
};
const reparsed = characterCardV2Schema.parse(JSON.parse(JSON.stringify(envelope)));
assert.deepEqual(
  reparsed.data.extensions.onboarding,
  ONBOARDING,
  "onboarding must survive a JSON round-trip of the V2 envelope",
);

// ── 2. A card WITHOUT onboarding is untouched ──
const plain = characterDataSchema.parse({ name: "Plain", extensions: { backstory: "B." } });
assert.equal("onboarding" in plain.extensions, false, "a card without onboarding must not gain the key");
assert.equal(
  characterExtensionsSchema.parse({}).onboarding,
  undefined,
  "onboarding is optional and must not be defaulted in",
);

// `enabled` defaults to false when an author ships a block but omits the flag,
// so a half-authored block never switches onboarding on by accident.
assert.equal(
  characterExtensionsSchema.parse({ onboarding: {} }).onboarding?.enabled,
  false,
  "an onboarding block with no explicit enabled flag must default to off",
);

// ── Variables ──
// A bare variable fills every preset-style default, and `randomPick` (a
// per-generation re-roll that means nothing once answers are resolved) is not
// part of the shape.
const bareVariable = characterExtensionsSchema.parse({ onboarding: { variables: [{ id: "v" }] } }).onboarding
  ?.variables[0];
assert.deepEqual(
  bareVariable,
  { ...VARIABLE_DEFAULTS, id: "v", variableName: "", question: "", options: [] },
  "a bare variable must parse as an empty free-text question with preset defaults",
);
assert.equal(
  bareVariable && "randomPick" in bareVariable,
  false,
  "randomPick must not be carried over from preset variables",
);

// Lenient on content: an author's unfinished or oddly named variable must not
// make the whole card fail to import. Naming rules are the validator's job.
assert.doesNotThrow(
  () =>
    characterDataSchema.parse({
      name: "Draft",
      extensions: { onboarding: { variables: [{ id: "v", variableName: "has space", options: [] }] } },
    }),
  "an unfinished variable name must not break parsing the card",
);

// ── 3. Export policy ──
const source = { name: "Anastasia", extensions: { onboarding: ONBOARDING, retained: true } };

assert.deepEqual(
  buildCompatibleCharacterExport(source).data.extensions.onboarding,
  undefined,
  "Compatible JSON must omit onboarding so the card stays a clean V2 for other apps",
);
assert.equal(
  (buildCompatibleCharacterExport(source).data.extensions as Record<string, unknown>).retained,
  true,
  "stripping onboarding must not disturb other extension keys",
);
assert.deepEqual(
  buildCompatibleCharacterExport(source, [], { keepOnboarding: true }).data.extensions.onboarding,
  ONBOARDING,
  "Compatible PNG must keep onboarding so an imported card still onboards",
);

// Adding the option must not change the existing compatible-export behaviour
// for the other keys it already rewrites.
const portable = buildCompatibleCharacterExport({
  name: "Portable",
  description: "Base.",
  extensions: {
    backstory: "A history.",
    appearance: "Silver hair.",
    characterSheetImageId: "x",
    onboarding: ONBOARDING,
  },
});
assert.equal(
  portable.data.description,
  "Base.\n\nBackstory:\nA history.\n\nAppearance:\nSilver hair.",
  "the existing compatible description merge must be unchanged",
);
assert.equal(
  (portable.data.extensions as Record<string, unknown>).characterSheetImageId,
  undefined,
  "the existing characterSheetImageId stripping must be unchanged",
);
assert.equal(
  (portable.data.extensions as Record<string, unknown>).useCharacterSheetAsReference,
  false,
  "the existing useCharacterSheetAsReference reset must be unchanged",
);

// ── 5. No length limits: the editor doesn't cap its inputs ──
// Onboarding is saved with the whole card, so a schema limit the editor doesn't
// enforce would let one long question wipe the onboarding or block every save
// (#7308 review). Long questions, help text, separators and 100+ questions
// must all parse. The question cap lives in the editor and in imports (§6, §7).
const long = "x".repeat(5000);
const unlimited = {
  ...ONBOARDING,
  variables: Array.from({ length: 150 }, (_, index) => ({
    ...ONBOARDING.variables[1],
    id: `v${index}`,
    variableName: `q${index}_${long.slice(0, 200)}`,
    question: long,
    separator: long,
    options: [{ id: "o", label: "A", value: "a", description: long }],
  })),
};
assert.deepEqual(
  characterExtensionsSchema.parse({ onboarding: unlimited }).onboarding,
  unlimited,
  "onboarding must have no length limits the editor doesn't enforce",
);

// ── 6. Imports never fail on unreadable onboarding ──
// A hand-edited card can carry onboarding the schema refuses (here: a question
// that isn't text). The card still imports, just without its onboarding.
const unreadable = { ...ONBOARDING, variables: [{ ...ONBOARDING.variables[0], question: 42 }] };
const nativeKept = normalizeNativeCharacterData({ name: "Ana", extensions: { onboarding: ONBOARDING } });
assert.deepEqual(nativeKept?.extensions.onboarding, ONBOARDING, "native import keeps readable onboarding");
const nativeDropped = normalizeNativeCharacterData({
  name: "Ana",
  extensions: { backstory: "B.", onboarding: unreadable },
});
assert.ok(nativeDropped, "native import must not refuse a card over its onboarding");
assert.equal("onboarding" in nativeDropped.extensions, false, "unreadable onboarding is dropped");
assert.equal(nativeDropped.extensions.backstory, "B.", "the rest of the card is kept");
assert.deepEqual(
  dropUnreadableOnboarding({ fav: true, onboarding: unreadable }),
  { extensions: { fav: true }, dropped: true, truncated: false },
  "V2/PNG imports drop unreadable onboarding with the same helper",
);
assert.deepEqual(
  dropUnreadableOnboarding({ fav: true }),
  { extensions: { fav: true }, dropped: false, truncated: false },
  "extensions without onboarding pass through",
);
// Thousands of questions freeze the editor (#7308 review): imports keep the first ones.
const nativeCapped = normalizeNativeCharacterData({ name: "Ana", extensions: { onboarding: unlimited } });
assert.equal(nativeCapped?.extensions.onboarding?.variables.length, ONBOARDING_MAX_QUESTIONS, "imports cap questions");
assert.equal(nativeCapped?.extensions.onboarding?.variables[0]?.id, "v0", "and keep the first ones, in order");
assert.equal(dropUnreadableOnboarding({ onboarding: unlimited }).truncated, true, "V2/PNG imports cap them too");
assert.equal(dropUnreadableOnboarding({ onboarding: null }).dropped, true, "a null block is unreadable, not empty");
// Repeated or empty ids: the editor edits, deletes and reorders by id, so twins
// would change together or multiply on reorder past the cap (#7308 review).
const twins = {
  ...ONBOARDING,
  variables: Array.from({ length: 3 }, (_, index) => ({
    ...ONBOARDING.variables[1],
    id: index === 2 ? "" : "same",
    variableName: `twin${index}`,
    options: [
      { id: "o", label: "A", value: "a" },
      { id: "o", label: "B", value: "b" },
    ],
  })),
};
const unique = dropUnreadableOnboarding({ onboarding: twins }).extensions.onboarding as typeof twins;
const questionIds = unique.variables.map((variable) => variable.id);
assert.deepEqual(questionIds, ["same", "same_2", "question_2"], "repeated and empty question ids are made unique");
assert.deepEqual(
  unique.variables[0]!.options.map((option) => option.id),
  ["o", "o_2"],
  "repeated option ids within a question are made unique",
);
assert.deepEqual(
  dropUnreadableOnboarding({ onboarding: unique }).extensions.onboarding,
  unique,
  "unique ids stay as they are, so re-reading a card is stable",
);
assert.deepEqual(
  normalizeNativeCharacterData({
    name: "Ana",
    extensions: { onboarding: twins },
  })?.extensions.onboarding?.variables.map((variable) => variable.id),
  ["same", "same_2", "question_2"],
  "native import stores the unique ids too, not only V2/PNG",
);
// Card data is untrusted and options per question aren't capped: making 50,000
// repeated ids unique must stay linear (it was quadratic: ~2 min for 40,000,
// blocking the server during import).
for (const repeated of ["", "a"]) {
  const hostile = {
    enabled: true,
    variables: [
      {
        id: "q",
        variableName: "x",
        options: Array.from({ length: 50_000 }, () => ({ id: repeated, label: "a", value: "" })),
      },
    ],
  };
  const started = performance.now();
  const fixed = dropUnreadableOnboarding({ onboarding: hostile }).extensions.onboarding as typeof twins;
  assert.ok(performance.now() - started < 2000, "repeated option ids must be made unique in one linear pass");
  assert.equal(new Set(fixed.variables[0]!.options.map((option) => option.id)).size, 50_000, "and all end up unique");
}
// Read-only checks (chat identity, persona-as-character) ignore an onboarding
// block they can't read instead of rejecting the whole character.
const foreign = { name: "Ana", extensions: { backstory: "B.", onboarding: "made by another tool" } };
assert.equal(characterDataSchema.safeParse(foreign).success, false);
assert.equal(characterDataSchema.safeParse(withoutUnreadableOnboarding(foreign)).success, true);
assert.deepEqual(withoutUnreadableOnboarding({ name: "Ana" }), { name: "Ana" });
const noOnboarding = { name: "Ana", extensions: { fav: true } };
assert.equal(
  withoutUnreadableOnboarding(noOnboarding),
  noOnboarding,
  "data without onboarding passes through unchanged",
);
const parsedDemo = characterExtensionsSchema.parse({ onboarding: ONBOARDING }).onboarding!;
assert.equal(
  withUniqueOnboardingIds(parsedDemo),
  parsedDemo,
  "nothing to fix returns the same object (no editor churn)",
);

// ── 7. The editor never shows unreadable onboarding as empty defaults ──
// If it did, the next edit would replace the author's data (#7308 review).
// The tab lives in CharacterOnboardingTab.tsx and the save guard in the editor screen (#10015 D4d-2b): read both.
const editorSource = [
  "characters/CharacterOnboardingTab.tsx",
  "cards/CardEditorScreen.tsx",
  "characters/use-character-card-actions.tsx",
]
  .map((name) => readFileSync(new URL(`../../packages/client/src/components/${name}`, import.meta.url), "utf8"))
  .join("\n");
assert.match(editorSource, /const unreadable = !parsedOnboarding\.success;/, "the tab must know when it can't read");
assert.match(
  editorSource,
  /\) => \{\s*if \(unreadable\) return;/,
  "edits must be ignored while the stored onboarding can't be read",
);
assert.match(editorSource, /maxCount=\{ONBOARDING_MAX_QUESTIONS\}/, "the editor stops adding questions at the cap");
assert.match(
  editorSource,
  /onboarding === undefined \? \{\} :/,
  "only a missing block reads as empty; null is unreadable",
);
assert.match(editorSource, /withUniqueOnboardingIds\(parsedOnboarding\.data/, "the editor reads unique ids");
assert.match(editorSource, /pool\.delete\(id\);/, "a reorder takes each question once, so it can't grow the list");
assert.match(
  editorSource,
  /saveBlocked: unreadableOnboarding,/,
  "the character's card actions block Save while onboarding is unreadable",
);
assert.match(
  editorSource,
  /saveDisabled\s*=\s*!saveState\.canSave\s*\|\|\s*!!actions\.saveBlocked/,
  "Save is disabled while the library blocks it",
);
assert.match(
  editorSource,
  /if \(unreadableOnboarding\) \{\s*toast\.error\(localizeUi\("ui\.characters\.onboarding\.unreadable"\)\);\s*return "failed";/,
  "a save (including the leave-page save) explains why instead of sending a card the server rejects",
);
const wizardSource = readFileSync(
  new URL("../../packages/client/src/components/chat/use-wizard-onboarding.tsx", import.meta.url),
  "utf8",
);
// The wizard used to parse the card itself and call `withUniqueOnboardingIds` on
// the result. That parse moved into shared `readCardOnboarding` (#7795), which
// makes the ids unique as part of reading, so the uniqueness proof lives where the
// parse does (`onboarding-followups.regression.ts`). What has to hold HERE is that
// the wizard still reads through it rather than hand-rolling a parse again — a
// second parse is exactly how the wizard and the Chat Settings drawer could start
// disagreeing about which cards offer questions. Both wizards (Roleplay and
// Conversation) read through `useWizardOnboarding`, so the check reads that file.
assert.match(
  wizardSource,
  /readCardOnboarding\(character\.data\)/,
  "the wizard reads cards through the shared parse, which is where ids are made unique",
);

console.log("onboarding-s1: all assertions passed");
