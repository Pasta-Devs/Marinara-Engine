/** Capability API 1.151: bounded, reversible guided choices, planted answers and import refusals. */
import assert from "node:assert/strict";
import { fiveEText, getCapabilityPackageInstallIssue } from "../fixtures/ruleset-harness.js";
import {
  applyRulesetBuilder,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  readRulesetBuilderState,
  rulesetBuilderAbilitySlots,
  rulesetBuilderTrainedSlots,
  rulesetBuilderEntrySlots,
  rulesetBuilderGranting,
  rulesetBuilderOptions,
  rulesetBuilderPicks,
  rulesetBuilderPickReason,
  rulesetBuilderRemaining,
  rulesetBuilderStepVisible,
  rulesetCatalogEntryIssues,
  RULESET_CATALOG_ROW_KEY,
  type RulesetDefinition,
  type RulesetBuilderState,
  type RulesetCatalogEntriesById,
} from "../../../packages/shared/src/index.js";

const base = () => JSON.parse(fiveEText);
const parse = (doc: unknown) => {
  const result = parseRulesetDefinition(doc);
  assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
  return result.definition;
};
const catalogsOf = (definition: RulesetDefinition): RulesetCatalogEntriesById =>
  Object.fromEntries((definition.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []]));
const refuse = (doc: unknown, message: RegExp) => {
  const result = parseRulesetDefinition(doc);
  assert.ok(
    !result.ok && result.issues.some((issue) => message.test(issue)),
    result.ok ? "unexpectedly accepted" : result.issues.join("; "),
  );
};
const row = (id: string, filters: Record<string, string | number> = {}) => ({
  id,
  label: id,
  filters,
  rows: [{ list: "features", values: { name: id } }],
});
const fixture = () => {
  const doc = base();
  doc.sheet.fields.push({ id: "choice_count", label: "Choices", type: "number", min: 0, max: 20, default: 2 });
  doc.sheet.derived.push({ id: "trained_count", label: "Training count", op: "sum", of: [{ field: "choice_count" }] });
  doc.catalogs.push({
    id: "origins",
    label: "Origins",
    entries: [
      {
        id: "human",
        label: "Human",
        grants: {
          abilities: {
            choose: [
              { id: "restricted", count: 1, amount: 2, from: ["str", "dex"] },
              {
                id: "free_boost",
                count: 1,
                amount: 2,
                from: ["str", "dex", "con"],
                excludeChoices: ["background/restricted"],
              },
            ],
          },
          trained: {
            skills: ["athletics"],
            choose: [
              {
                id: "background_skill",
                what: "skills",
                count: 1,
                from: ["athletics", "perception"],
                onDuplicate: "replace",
              },
            ],
          },
        },
      },
    ],
  });
  doc.sheet.builder = {
    tier: "proficient",
    steps: [
      { id: "counts", label: "Counts", kind: "fields", fields: ["choice_count"] },
      { id: "background", label: "Background", kind: "catalog", catalog: "origins" },
      {
        id: "career",
        label: "Career",
        kind: "trained",
        choose: [{ id: "skills", what: "skills", count: 1, from: ["acrobatics", "survival"] }],
      },
      {
        id: "human",
        label: "Non-career ranks",
        kind: "trained",
        choose: [
          {
            id: "noncareer",
            what: "skills",
            count: 1,
            max: 3,
            countFrom: { derived: "trained_count" },
            only: "untrained",
            tier: "expertise",
            excludeChoices: ["career/skills"],
          },
        ],
      },
      {
        id: "subrace",
        label: "Subrace",
        kind: "catalog",
        catalog: "origins",
        filters: {},
        requiredWhen: { field: "choice_count" },
        when: { field: "choice_count" },
      },
    ],
  };
  return doc;
};

// PF2e boosts remain distinct; duplicate training opens a separately saved replacement.
const doc = fixture();
const definition = parse(doc);
const catalogs = catalogsOf(definition);
const planted: RulesetBuilderState = {
  picks: { background: ["human"] },
  abilityChoices: { "background/human/restricted": ["str"], "background/human/free_boost": ["str"] },
  trainedChoices: {
    "background/human/background_skill": ["athletics"],
    "background/human/background_skill/replacement": ["perception"],
    "career//skills": ["acrobatics"],
    "human//noncareer": ["acrobatics", "survival", "stealth"],
  },
};
let result = applyRulesetBuilder(definition, defaultRulesetSheetBuild(definition), planted, catalogs);
assert.equal(result.build.abilities.str, 12, "an excluded boost grants nothing");
assert.deepEqual(result.state.abilityChoices, planted.abilityChoices, "invalid answers retained");
const boosts = rulesetBuilderAbilitySlots(definition, result.state, catalogs, result.build);
assert.equal(boosts[1]!.disabled!.str, "excluded");
assert.deepEqual(boosts[1]!.chosen, []);
assert.equal(result.build.skills.athletics, "proficient");
assert.equal(result.build.skills.perception, "proficient");
assert.equal(result.build.skills.acrobatics, "proficient");
assert.equal(result.build.skills.survival, "expertise");
assert.equal(result.build.skills.stealth, "expertise");
const slots = rulesetBuilderTrainedSlots(definition, result.state, catalogs, result.build);
assert.deepEqual(slots.find((slot) => slot.replacement)?.chosen, ["perception"]);
assert.equal(slots.find((slot) => slot.key === "human//noncareer")!.disabled!.acrobatics, "trained");
assert.deepEqual(
  applyRulesetBuilder(definition, result.build, readRulesetBuilderState({ builder: result.state }), catalogs),
  result,
  "reopen does not award again",
);
const manual = {
  ...result.build,
  abilities: { ...result.build.abilities, str: 17 },
  skills: { ...result.build.skills, perception: "expertise" },
};
const unchanged = applyRulesetBuilder(definition, manual, result.state, catalogs);
assert.equal(unchanged.build.abilities.str, 17);
assert.equal(unchanged.build.skills.perception, "expertise", "manual tier survives");
const unpicked = applyRulesetBuilder(definition, result.build, { ...result.state, picks: {} }, catalogs);
assert.equal(unpicked.build.skills.athletics, undefined);
assert.equal(unpicked.build.skills.perception, undefined);
assert.equal(unpicked.build.abilities.str, 10);
assert.deepEqual(unpicked.state.trainedChoices, planted.trainedChoices);
const described = applyRulesetBuilder(definition, result.build, { ...planted, describing: true }, catalogs);
assert.deepEqual(described.build, result.build);
assert.deepEqual(
  applyRulesetBuilder(definition, described.build, { ...described.state, describing: false }, catalogs).build,
  described.build,
);

// A career change deactivates downstream answers without losing them; repair uses the same key.
result = applyRulesetBuilder(
  definition,
  result.build,
  { ...result.state, trainedChoices: { ...result.state.trainedChoices, "career//skills": ["survival"] } },
  catalogs,
);
assert.equal(result.build.skills.survival, "proficient");
assert.equal(result.state.trainedChoices!["human//noncareer"]![1], "survival");
assert.deepEqual(
  rulesetBuilderTrainedSlots(definition, result.state, catalogs, result.build).find(
    (slot) => slot.key === "human//noncareer",
  )!.chosen,
  ["acrobatics", "stealth"],
);
const decreased = applyRulesetBuilder(
  definition,
  { ...result.build, fields: { ...result.build.fields, choice_count: 1 } },
  result.state,
  catalogs,
);
assert.equal(decreased.build.skills.stealth, undefined, "excess count becomes inactive");
assert.equal(decreased.state.trainedChoices!["human//noncareer"]!.length, 3);
const hidden = { ...result.build, fields: { ...result.build.fields, choice_count: 0 } };
assert.equal(rulesetBuilderStepVisible(definition, definition.sheet.builder!.steps[4]!, hidden), false);
assert.equal(rulesetBuilderRemaining(definition, hidden, result.state, catalogs).subrace, 0);
assert.equal(rulesetBuilderRemaining(definition, result.build, result.state, catalogs).subrace, 1);
const required = fixture();
delete required.sheet.builder.steps[4].when;
const requiredDef = parse(required);
assert.equal(rulesetBuilderStepVisible(requiredDef, requiredDef.sheet.builder!.steps[4]!, hidden), true);
assert.equal(
  rulesetBuilderRemaining(requiredDef, hidden, result.state, catalogs).subrace,
  0,
  "requiredWhen changes badges only",
);
const hiddenPick = applyRulesetBuilder(
  definition,
  hidden,
  { ...result.state, picks: { subrace: ["human"] } },
  catalogs,
);
assert.deepEqual(hiddenPick.state.picks, { subrace: ["human"] });
assert.deepEqual(rulesetBuilderPicks(definition, "subrace", hiddenPick.state, catalogs, hiddenPick.build), []);

const countedBoostDoc = fixture();
countedBoostDoc.catalogs.at(-1).entries[0].grants.abilities.choose[0] = {
  id: "restricted",
  count: 1,
  max: 3,
  countFrom: { field: "choice_count" },
  amount: 1,
  from: ["str", "dex", "con"],
};
const countedBoostDef = parse(countedBoostDoc);
const countedBoost = applyRulesetBuilder(
  countedBoostDef,
  defaultRulesetSheetBuild(countedBoostDef),
  { picks: { background: ["human"] }, abilityChoices: { "background/human/restricted": ["str", "dex", "con"] } },
  catalogsOf(countedBoostDef),
);
assert.equal(countedBoost.build.abilities.str, 11);
assert.equal(countedBoost.build.abilities.dex, 11);
assert.equal(countedBoost.build.abilities.con, 10);
assert.deepEqual(countedBoost.state.abilityChoices!["background/human/restricted"], ["str", "dex", "con"]);
countedBoostDoc.catalogs.at(-1).entries[0].grants.abilities.choose.unshift({ id: "inserted", count: 1, amount: 1 });
const reordered = parse(countedBoostDoc);
assert.deepEqual(
  applyRulesetBuilder(reordered, countedBoost.build, countedBoost.state, catalogsOf(reordered)).build,
  countedBoost.build,
  "stable choice IDs survive inserting another slot",
);

// Fate: one +4, two +3, three +2 and four +1, with each skill chosen once.
const fate = base();
fate.resolution.proficiencyTiers.push(
  ...[1, 2, 3, 4].map((rating) => ({ id: `rating_${rating}`, label: `Rating ${rating}`, flat: rating })),
);
const skillIds = fate.sheet.skills
  .filter((skill: { id: string }) => !skill.id.includes("_"))
  .slice(0, 10)
  .map((skill: { id: string }) => skill.id);
fate.catalogs.push({
  id: "ratings",
  label: "Ratings",
  filters: [
    { id: "rating", label: "Rating", type: "number" },
    { id: "skill", label: "Skill", type: "text" },
  ],
  entries: skillIds.flatMap((id: string) =>
    [1, 2, 3, 4].map((rating) => ({
      ...row(`${id}-${rating}`, { rating, skill: id }),
      grants: { trained: { skills: [id], tier: `rating_${rating}` } },
    })),
  ),
  feeds: ["features"],
});
fate.sheet.builder = {
  steps: [
    {
      id: "ratings",
      label: "Ratings",
      kind: "catalog",
      catalog: "ratings",
      min: 10,
      max: 10,
      quotas: [1, 2, 3, 4].map((value) => ({ filter: "rating", value, min: 5 - value, max: 5 - value })),
      distinctBy: "skill",
    },
  ],
};
const fateDef = parse(fate);
const fateCatalogs = catalogsOf(fateDef);
const fateStep = fateDef.sheet.builder!.steps[0]!;
assert.ok(fateStep.kind === "catalog");
const ratings = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const fateState = { picks: { ratings: skillIds.map((id: string, index: number) => `${id}-${ratings[index]}`) } };
const rated = applyRulesetBuilder(fateDef, defaultRulesetSheetBuild(fateDef), fateState, fateCatalogs);
assert.equal(rulesetBuilderRemaining(fateDef, rated.build, rated.state, fateCatalogs).ratings, 0);
assert.deepEqual(
  skillIds.map((id: string) => rated.build.skills[id]),
  ratings.map((rating) => `rating_${rating}`),
);
assert.equal(
  rulesetBuilderPickReason(fateDef, fateStep, rated.state, fateCatalogs, rated.build, `${skillIds[1]}-4`),
  "distinct",
);
const badFate = { picks: { ratings: [`${skillIds[0]}-4`, `${skillIds[1]}-4`, `${skillIds[0]}-3`] } };
assert.equal(rulesetBuilderPicks(fateDef, "ratings", badFate, fateCatalogs, rated.build).length, 1);
assert.ok(rulesetBuilderRemaining(fateDef, rated.build, badFate, fateCatalogs).ratings! > 0);

// Genesys: removing a supporting talent deactivates higher tiers, and restoring it repairs them.
const pyramid = base();
pyramid.catalogs.push({
  id: "talents",
  label: "Talents",
  feeds: ["features"],
  filters: [{ id: "tier", label: "Tier", type: "number" }],
  entries: [
    row("a", { tier: 1 }),
    row("b", { tier: 1 }),
    row("c", { tier: 1 }),
    row("d", { tier: 2 }),
    row("e", { tier: 2 }),
    row("f", { tier: 3 }),
  ],
});
pyramid.sheet.builder = {
  steps: [
    {
      id: "talents",
      label: "Talents",
      kind: "catalog",
      catalog: "talents",
      min: 6,
      max: 6,
      quotaBelow: { filter: "tier" },
    },
  ],
};
const pyramidDef = parse(pyramid);
const pyramidCatalogs = catalogsOf(pyramidDef);
const all = ["f", "e", "d", "c", "b", "a"];
const built = applyRulesetBuilder(
  pyramidDef,
  defaultRulesetSheetBuild(pyramidDef),
  { picks: { talents: all } },
  pyramidCatalogs,
);
assert.equal(built.build.lists.features!.length, 6);
const removed = applyRulesetBuilder(
  pyramidDef,
  built.build,
  { ...built.state, picks: { talents: all.filter((id) => id !== "a") } },
  pyramidCatalogs,
);
assert.deepEqual(
  rulesetBuilderPicks(pyramidDef, "talents", removed.state, pyramidCatalogs, removed.build).map((entry) => entry.id),
  ["e", "c", "b"],
);
assert.equal(removed.build.lists.features!.length, 3);
assert.ok(removed.state.picks!.talents!.includes("f"));
assert.equal(
  applyRulesetBuilder(pyramidDef, removed.build, { ...removed.state, picks: { talents: all } }, pyramidCatalogs).build
    .lists.features!.length,
  6,
);

// Row choices share quotas and counted slots without recursively applying their grants.
const entriesDoc = fixture();
entriesDoc.catalogs.push({
  id: "gifts",
  label: "Gifts",
  feeds: ["features"],
  filters: [{ id: "origin", label: "Origin", type: "text" }],
  entries: [
    { ...row("gift-a", { origin: "sun" }), grants: { abilities: { add: { str: 9 } } } },
    row("gift-b", { origin: "sun" }),
    row("gift-c", { origin: "moon" }),
  ],
});
entriesDoc.catalogs.at(-2).entries[0].grants.entries = {
  choose: [
    {
      id: "gifts",
      catalog: "gifts",
      count: 1,
      max: 3,
      countFrom: { field: "choice_count" },
      distinctBy: "origin",
      quotas: [{ filter: "origin", value: "sun", min: 1, max: 1 }],
    },
  ],
};
entriesDoc.sheet.builder.steps.push({ id: "gifts", label: "Gifts", kind: "choices", catalog: "gifts" });
const entriesDef = parse(entriesDoc);
const entriesCatalogs = catalogsOf(entriesDef);
const gifts = applyRulesetBuilder(
  entriesDef,
  defaultRulesetSheetBuild(entriesDef),
  { picks: { background: ["human"] }, entryChoices: { "background/human/gifts": ["gift-a", "gift-b", "gift-c"] } },
  entriesCatalogs,
);
assert.equal(gifts.build.abilities.str, 10);
assert.deepEqual(rulesetBuilderEntrySlots(entriesDef, gifts.state, entriesCatalogs, gifts.build)[0]!.chosen, [
  "gift-a",
  "gift-c",
]);
assert.equal(gifts.build.lists.features!.length, 2);
const missing = { ...entriesCatalogs, gifts: [] };
assert.ok(
  rulesetBuilderRemaining(entriesDef, gifts.build, gifts.state, missing).gifts! >= 2,
  "missing content never looks complete",
);

const expertiseDoc = fixture();
expertiseDoc.sheet.builder.steps = [
  {
    id: "expertise",
    label: "Expertise",
    kind: "trained",
    choose: [{ id: "rank", what: "skills", count: 1, only: "trained", tier: "expertise" }],
  },
];
const expertiseDef = parse(expertiseDoc);
const manualTraining = { ...defaultRulesetSheetBuild(expertiseDef), skills: { perception: "proficient" } };
const expertiseState = { describing: true, trainedChoices: { "expertise//rank": ["perception"] } };
const upgradedTraining = applyRulesetBuilder(
  expertiseDef,
  manualTraining,
  { ...expertiseState, describing: false },
  catalogsOf(expertiseDef),
);
assert.equal(
  upgradedTraining.build.skills.perception,
  "expertise",
  "trained-only choices can upgrade existing training",
);
assert.deepEqual(
  applyRulesetBuilder(expertiseDef, upgradedTraining.build, upgradedTraining.state, catalogsOf(expertiseDef)),
  upgradedTraining,
  "reopening does not award the upgrade again",
);
assert.equal(
  applyRulesetBuilder(
    expertiseDef,
    upgradedTraining.build,
    { ...upgradedTraining.state, trainedChoices: {} },
    catalogsOf(expertiseDef),
  ).build.skills.perception,
  "proficient",
  "unpick restores baseline training",
);
const manualTier = { ...upgradedTraining.build, skills: { perception: "half" } };
assert.equal(
  applyRulesetBuilder(expertiseDef, manualTier, upgradedTraining.state, catalogsOf(expertiseDef)).build.skills
    .perception,
  "half",
  "later manual edits still survive",
);

const describedTraining = applyRulesetBuilder(expertiseDef, manualTraining, expertiseState, catalogsOf(expertiseDef));
assert.deepEqual(
  rulesetBuilderTrainedSlots(
    expertiseDef,
    describedTraining.state,
    catalogsOf(expertiseDef),
    describedTraining.build,
  )[0]!.chosen,
  ["perception"],
);
const finishedTraining = applyRulesetBuilder(
  expertiseDef,
  describedTraining.build,
  { ...describedTraining.state, describing: false },
  catalogsOf(expertiseDef),
);
assert.deepEqual(finishedTraining.build, manualTraining, "described manual training survives eligibility checks");
assert.deepEqual(
  applyRulesetBuilder(
    expertiseDef,
    finishedTraining.build,
    { ...finishedTraining.state, trainedChoices: {} },
    catalogsOf(expertiseDef),
  ).build,
  manualTraining,
);

const replacementDoc = base();
replacementDoc.sheet.builder = {
  tier: "proficient",
  steps: [
    {
      id: "training",
      label: "Training",
      kind: "trained",
      choose: [{ id: "new", what: "skills", count: 1, only: "untrained" }],
    },
  ],
};
const replacementDef = parse(replacementDoc);
const trackedManual = applyRulesetBuilder(
  replacementDef,
  { ...defaultRulesetSheetBuild(replacementDef), skills: { perception: "proficient" } },
  {},
  {},
);
const manuallyRemoved = applyRulesetBuilder(
  replacementDef,
  { ...trackedManual.build, skills: { perception: "none" } },
  trackedManual.state,
  {},
);
const givenAgain = applyRulesetBuilder(
  replacementDef,
  manuallyRemoved.build,
  { ...manuallyRemoved.state, trainedChoices: { "training//new": ["perception"] } },
  {},
);
assert.equal(givenAgain.build.skills.perception, "proficient");
assert.deepEqual(applyRulesetBuilder(replacementDef, givenAgain.build, givenAgain.state, {}), givenAgain);
const removedAgain = applyRulesetBuilder(
  replacementDef,
  givenAgain.build,
  { ...givenAgain.state, trainedChoices: {} },
  {},
);
assert.equal(
  removedAgain.build.skills.perception,
  undefined,
  "unpick cannot resurrect manually removed training from an old snapshot",
);

// Merged 1.104 ownership is resolved before a 1.151 exclusion reads a named choice.
const mergedTrainingDoc = base();
mergedTrainingDoc.sheet.builder = {
  tier: "proficient",
  steps: [
    { id: "first", label: "First", kind: "trained", choose: [{ id: "skill", what: "skills", count: 1 }] },
    { id: "second", label: "Second", kind: "trained", choose: [{ id: "skill", what: "skills", count: 1 }] },
    {
      id: "third",
      label: "Third",
      kind: "trained",
      choose: [{ id: "skill", what: "skills", count: 1, tier: "expertise", excludeChoices: ["second/skill"] }],
    },
  ],
};
const mergedTrainingDef = parse(mergedTrainingDoc);
const mergedTraining = applyRulesetBuilder(
  mergedTrainingDef,
  defaultRulesetSheetBuild(mergedTrainingDef),
  {
    trainedChoices: {
      "first//skill": ["acrobatics"],
      "second//skill": ["acrobatics", "survival"],
      "third//skill": ["survival", "stealth"],
    },
  },
  {},
);
const mergedSlots = rulesetBuilderTrainedSlots(mergedTrainingDef, mergedTraining.state, {}, mergedTraining.build);
assert.deepEqual(mergedSlots[1]!.chosen, ["survival"]);
assert.deepEqual(mergedSlots[2]!.chosen, ["stealth"]);
assert.equal(mergedSlots[2]!.disabled!.survival, "excluded");

// A named, counted Expertise choice keeps its lower training and restores saved picks on growth.
const heldDoc = fixture();
heldDoc.catalogs.at(-1).entries[0].grants.trained = {
  skills: ["athletics", "perception"],
  choose: [
    {
      id: "expert",
      what: "skills",
      count: 1,
      countFrom: { field: "choice_count" },
      max: 3,
      tier: "expertise",
      held: "proficient",
    },
  ],
};
heldDoc.sheet.builder.steps = heldDoc.sheet.builder.steps.slice(0, 3);
const heldDef = parse(heldDoc);
const heldCatalogs = catalogsOf(heldDef);
const held = applyRulesetBuilder(
  heldDef,
  defaultRulesetSheetBuild(heldDef),
  {
    picks: { background: ["human"] },
    trainedChoices: { "background/human/expert": ["athletics", "perception", "stealth"] },
  },
  heldCatalogs,
);
const heldSlot = rulesetBuilderTrainedSlots(heldDef, held.state, heldCatalogs, held.build)[0]!;
assert.deepEqual(heldSlot.chosen, ["athletics", "perception"]);
assert.ok(!heldSlot.from.includes("stealth"));
const heldShrunk = applyRulesetBuilder(
  heldDef,
  {
    ...held.build,
    fields: { ...held.build.fields, choice_count: 1 },
  },
  held.state,
  heldCatalogs,
);
assert.equal(heldShrunk.build.skills.perception, "proficient");
assert.deepEqual(heldShrunk.state.trainedChoices, held.state.trainedChoices);
assert.equal(
  applyRulesetBuilder(
    heldDef,
    {
      ...heldShrunk.build,
      fields: { ...heldShrunk.build.fields, choice_count: 2 },
    },
    heldShrunk.state,
    heldCatalogs,
  ).build.skills.perception,
  "expertise",
);

const invalidHeldDoc = structuredClone(heldDoc);
invalidHeldDoc.catalogs.at(-1).entries[0].grants.trained.choose[0].held = "expertise";
refuse(invalidHeldDoc, /is not below the tier/);
const ownHeldDoc = base();
ownHeldDoc.sheet.builder = {
  tier: "expertise",
  steps: [
    {
      id: "expert",
      label: "Expert",
      kind: "trained",
      choose: [{ what: "skills", count: 1, held: "proficient" }],
    },
  ],
};
parse(ownHeldDoc);
const invalidOwnHeldDoc = structuredClone(ownHeldDoc);
invalidOwnHeldDoc.sheet.builder.steps[0].choose[0].held = "expertise";
refuse(invalidOwnHeldDoc, /is not below the tier/);

// Entry offeredWhen still gates named, counted choices with distinctness and quotas.
const gatedGiftsDoc = structuredClone(entriesDoc);
gatedGiftsDoc.catalogs.at(-1).entries[0].offeredWhen = { field: "xp" };
const gatedGiftsDef = parse(gatedGiftsDoc);
const gatedGifts = applyRulesetBuilder(
  gatedGiftsDef,
  defaultRulesetSheetBuild(gatedGiftsDef),
  {
    picks: { background: ["human"] },
    entryChoices: { "background/human/gifts": ["gift-a", "gift-c"] },
  },
  catalogsOf(gatedGiftsDef),
);
const gatedGiftSlot = rulesetBuilderEntrySlots(
  gatedGiftsDef,
  gatedGifts.state,
  catalogsOf(gatedGiftsDef),
  gatedGifts.build,
)[0]!;
assert.deepEqual(gatedGiftSlot.chosen, ["gift-c"]);
assert.ok(!gatedGiftSlot.from.includes("gift-a"));
assert.equal(gatedGiftSlot.missing, 1);
assert.deepEqual(gatedGifts.state.entryChoices!["background/human/gifts"], ["gift-a", "gift-c"]);

// Strict objects, reference types, declared maxima, tier mappings and forward-only dependencies.
for (const [edit, message] of [
  [(doc: any) => (doc.sheet.builder.steps[3].choose[0].max = undefined), /A counted choice must declare its maximum/],
  [(doc: any) => (doc.sheet.builder.steps[3].choose[0].countFrom = { field: "race" }), /number/],
  [
    (doc: any) => (doc.sheet.builder.steps[3].choose[0].only = "sometimes"),
    /choose\.0\.only: Invalid option: expected one of "any"\|"trained"\|"untrained"/,
  ],
  [(doc: any) => (doc.sheet.builder.steps[3].choose[0].tier = "missing"), /offered tier/],
  [(doc: any) => (doc.sheet.builder.steps[3].choose[0].excludeChoices = ["human/noncareer"]), /No earlier choice/],
  [(doc: any) => (doc.sheet.builder.steps[2].choose[0].excludeChoices = ["human/noncareer"]), /No earlier choice/],
  [(doc: any) => (doc.sheet.builder.steps[3].when = { live: "hp" }), /live|Unrecognized/],
  [(doc: any) => (doc.sheet.builder.steps[3].when = { skillMod: "stealth" }), /earlier steps/],
  [(doc: any) => (doc.sheet.builder.steps[3].choose[0].predicate = "true"), /Unrecognized/],
  [
    (doc: any) => (doc.catalogs.at(-1).entries[0].grants.abilities.choose[1].id = "restricted"),
    /Duplicate builder choice/,
  ],
] as const) {
  const refusedDoc = fixture();
  edit(refusedDoc);
  refuse(refusedDoc, message);
}
for (const [edit, message] of [
  [(doc: any) => (doc.sheet.builder.steps[0].quotas[0].min = 11), /quota/],
  [(doc: any) => (doc.sheet.builder.steps[0].quotas[0].value = "four"), /filter/],
  [(doc: any) => (doc.sheet.builder.steps[0].distinctBy = "unknown"), /distinctness/],
  [(doc: any) => (doc.sheet.builder.steps[0].quotaBelow = { filter: "skill" }), /number filter/],
  [
    (doc: any) => (doc.sheet.builder.steps[0].quotas = Array(13).fill({ filter: "rating", value: 1, min: 0, max: 1 })),
    /12/,
  ],
] as const) {
  const refusedDoc = structuredClone(fate);
  edit(refusedDoc);
  refuse(refusedDoc, message);
}
const fileDef = structuredClone(definition);
const origins = fileDef.catalogs!.find((catalog) => catalog.id === "origins")!;
const fileEntries = origins.entries!;
delete origins.entries;
origins.asset = "catalogs/origins.json";
assert.deepEqual(
  rulesetCatalogEntryIssues(fileDef, origins, fileEntries),
  [],
  "catalog-file choices validated with their source entries",
);
const badFile = structuredClone(fileEntries);
badFile[0]!.grants!.abilities!.choose![1]!.excludeChoices = ["background/nope"];
assert.ok(
  rulesetCatalogEntryIssues(fileDef, origins, badFile).some((issue) => /No earlier choice/.test(issue.message)),
);

const conditionalFileDoc = base();
conditionalFileDoc.catalogs.push({ id: "origins", label: "Origins", asset: "catalogs/origins.json" });
conditionalFileDoc.sheet.builder = {
  steps: [
    { id: "details", label: "Details", kind: "fields", fields: ["xp"] },
    { id: "origin", label: "Origin", kind: "catalog", catalog: "origins", when: { field: "xp" } },
  ],
};
const conditionalFileDef = parse(conditionalFileDoc);
const conditionalHeader = conditionalFileDef.catalogs!.find((catalog) => catalog.id === "origins")!;
assert.deepEqual(
  rulesetCatalogEntryIssues(conditionalFileDef, conditionalHeader, [
    { id: "human", label: "Human", grants: { abilities: { add: { str: 2 } } } },
  ]),
  [],
);
assert.ok(
  rulesetCatalogEntryIssues(conditionalFileDef, conditionalHeader, [
    { id: "human", label: "Human", grants: { sets: { xp: 0 } } },
  ]).some((issue) => /earlier steps/.test(issue.message)),
  "a file cannot change the value that enables its own step",
);
const hiddenHostDoc = fixture();
hiddenHostDoc.sheet.builder.steps[2].when = { skillMod: "perception" };
refuse(hiddenHostDoc, /earlier steps/);
const overlap = structuredClone(fate);
overlap.sheet.builder.steps[0].quotas = Array(12).fill({ filter: "rating", value: 4, min: 1, max: 1 });
parse(overlap); // One pick may satisfy several quotas, so their minima are not added together.

// Capability API 1.871: entries a grant gives apply their own grants, a catalog step writes only what it can
// offer, a given entry may count once per source, and a grant may raise what an earlier choice holds.
const chainDoc = () => {
  const doc = base();
  doc.sheet.fields.push(
    { id: "feat_ancestral_paragon", label: "Ancestral Paragon", type: "number", min: 0, max: 1, default: 0 },
    { id: "feat_reach", label: "Reach Spell", type: "number", min: 0, max: 1, default: 0 },
  );
  doc.catalogs.push(
    {
      id: "talents",
      label: "Talents",
      feeds: ["features"],
      filters: [
        { id: "type", label: "Type", type: "text" },
        { id: "level", label: "Level", type: "number" },
      ],
      entries: [
        { ...row("reach-spell", { type: "spellshape" }), grants: { sets: { feat_reach: 1 } } },
        {
          ...row("widen-spell", { type: "spellshape" }),
          grants: {
            trained: { choose: [{ id: "widen_skill", what: "skills", count: 1, from: ["arcana", "history"] }] },
          },
        },
        { ...row("fleet", { type: "general", level: 1 }) },
        { ...row("ancestral-paragon", { type: "general", level: 1 }), grants: { sets: { feat_ancestral_paragon: 1 } } },
        { ...row("dwarven-lore", { type: "ancestry", level: 1 }), grants: { trained: { skills: ["history"] } } },
        { ...row("rock-runner", { type: "ancestry", level: 1 }) },
        {
          ...row("multilingual", { type: "general", level: 1 }),
          grants: { entries: { choose: [{ id: "tongues", catalog: "tongues", count: 1 }] } },
        },
      ],
    },
    {
      id: "tongues",
      label: "Tongues",
      feeds: ["proficiencies"],
      entries: ["draconic", "elven", "orcish", "sylvan"].map((id) => ({
        id,
        label: id,
        rows: [{ list: "proficiencies", values: { name: id } }],
      })),
    },
    {
      id: "theses",
      label: "Theses",
      entries: [
        {
          id: "experimental",
          label: "Experimental Spellshaping",
          grants: {
            entries: {
              choose: [
                { id: "spellshape", catalog: "talents", count: 1, filters: { type: "spellshape" }, applyGrants: true },
              ],
            },
          },
        },
        {
          id: "plain",
          label: "Plain Thesis",
          grants: {
            entries: { choose: [{ id: "plain_shape", catalog: "talents", count: 1, filters: { type: "spellshape" } }] },
          },
        },
      ],
    },
    {
      id: "origins2",
      label: "Origins",
      filters: [{ id: "kind", label: "Kind", type: "text" }],
      entries: [
        {
          id: "emissary",
          label: "Emissary",
          filters: { kind: "background" },
          grants: {
            entries: { add: [{ catalog: "talents", ids: ["multilingual"], applyGrants: true, stacks: true }] },
          },
        },
        {
          id: "angelkin",
          label: "Angelkin",
          filters: { kind: "lineage" },
          grants: {
            entries: { add: [{ catalog: "talents", ids: ["multilingual"], applyGrants: true, stacks: true }] },
          },
        },
        {
          id: "skilled",
          label: "Skilled Heritage",
          filters: { kind: "heritage" },
          grants: { trained: { choose: [{ id: "heritage_skill", what: "skills", count: 1 }] } },
        },
      ],
    },
    {
      id: "advancement",
      label: "Advancement",
      filters: [{ id: "level", label: "Level", type: "number" }],
      entries: [
        {
          id: "skilled-5",
          label: "Skilled Heritage (5th)",
          filters: { level: 5 },
          grants: { trained: { tier: "expertise", fromChoices: ["heritage/heritage_skill"] } },
        },
      ],
    },
  );
  doc.sheet.builder = {
    tier: "proficient",
    steps: [
      { id: "level", label: "Level", kind: "fields", fields: ["level"] },
      {
        id: "background",
        label: "Background",
        kind: "catalog",
        catalog: "origins2",
        min: 0,
        filters: { kind: "background" },
      },
      { id: "lineage", label: "Lineage", kind: "catalog", catalog: "origins2", min: 0, filters: { kind: "lineage" } },
      {
        id: "heritage",
        label: "Heritage",
        kind: "catalog",
        catalog: "origins2",
        min: 0,
        filters: { kind: "heritage" },
      },
      { id: "thesis", label: "Thesis", kind: "catalog", catalog: "theses", min: 0 },
      {
        id: "general",
        label: "General feat",
        kind: "catalog",
        catalog: "talents",
        min: 0,
        filters: { type: "general" },
      },
      {
        id: "extra",
        label: "Ancestral Paragon",
        kind: "catalog",
        catalog: "talents",
        min: 0,
        filters: { type: "ancestry", level: 1 },
        when: { field: "feat_ancestral_paragon" },
      },
      {
        id: "skills",
        label: "Skills",
        kind: "trained",
        choose: [{ id: "increase", what: "skills", count: 1, tier: "expertise" }],
      },
      {
        id: "advance",
        label: "Advancement",
        kind: "catalog",
        catalog: "advancement",
        min: 0,
        max: 5,
        takesAll: true,
        upTo: { filter: "level", value: { field: "level" } },
      },
      { id: "feats", label: "Feats", kind: "choices", catalog: "talents" },
      { id: "tongues", label: "Languages", kind: "choices", catalog: "tongues" },
    ],
  };
  return doc;
};
const chainDef = parse(chainDoc());
const chainCatalogs = catalogsOf(chainDef);
type Built = ReturnType<typeof applyRulesetBuilder>;
// A change made on an earlier result keeps what that result recorded as written.
const chainBuild = (state: RulesetBuilderState, level = 1, prior?: Built) => {
  const build = prior?.build ?? defaultRulesetSheetBuild(chainDef);
  return applyRulesetBuilder(
    chainDef,
    { ...build, fields: { ...build.fields, level } },
    { ...prior?.state, ...state },
    chainCatalogs,
  );
};
const features = (built: { build: { lists: Record<string, unknown> } }) =>
  ((built.build.lists.features ?? []) as { name: string }[]).map((one) => one.name);

// A spellshape feat chosen through the thesis applies its own grants, and choosing it again elsewhere is moot.
const thesis = chainBuild({
  picks: { thesis: ["experimental"] },
  entryChoices: { "thesis/experimental/spellshape": ["reach-spell"] },
});
assert.equal(thesis.build.fields.feat_reach, 1, "a chosen entry's sets apply");
assert.deepEqual(features(thesis), ["reach-spell"], "its rows are written once");
const widened = chainBuild(
  {
    picks: { thesis: ["experimental"] },
    entryChoices: { "thesis/experimental/spellshape": ["widen-spell"] },
    trainedChoices: { "thesis/talents:widen-spell/widen_skill": ["arcana"] },
  },
  1,
  thesis,
);
assert.equal(widened.build.fields.feat_reach, undefined, "changing the choice takes the old entry's grant back");
assert.equal(widened.build.skills.arcana, "proficient", "a chosen entry's own choice is offered and applied");
assert.deepEqual(features(widened), ["widen-spell"]);
assert.ok(
  rulesetBuilderTrainedSlots(chainDef, widened.state, chainCatalogs, widened.build).some(
    (slot) => slot.key === "thesis/talents:widen-spell/widen_skill" && slot.entry?.id === "widen-spell",
  ),
);
const plain = chainBuild({
  picks: { thesis: ["plain"] },
  entryChoices: { "thesis/plain/plain_shape": ["reach-spell"] },
});
assert.equal(plain.build.fields.feat_reach, 0, "without applyGrants a chosen entry still writes rows only");
assert.deepEqual(features(plain), ["reach-spell"]);
const dropped = chainBuild({ picks: {}, entryChoices: {} }, 1, thesis);
assert.equal(dropped.build.fields.feat_reach, undefined);
assert.deepEqual(features(dropped), []);

// Ancestral Paragon: the extra step reads a field only a general feat sets, which its filters never offer.
const fleet = chainBuild({ picks: { general: ["fleet"] } });
assert.equal(rulesetBuilderStepVisible(chainDef, chainDef.sheet.builder!.steps[6]!, fleet.build), false);
const paragon = chainBuild({ picks: { general: ["ancestral-paragon"], extra: ["dwarven-lore"] } });
assert.equal(rulesetBuilderStepVisible(chainDef, chainDef.sheet.builder!.steps[6]!, paragon.build), true);
assert.deepEqual(
  rulesetBuilderOptions(
    chainDef,
    chainDef.sheet.builder!.steps[6] as never,
    paragon.state,
    chainCatalogs,
    paragon.build,
  ).map((entry) => entry.id),
  ["dwarven-lore", "rock-runner"],
);
assert.deepEqual(features(paragon), ["ancestral-paragon", "dwarven-lore"]);
assert.equal(paragon.build.skills.history, "proficient");
const unparagon = chainBuild({ picks: { general: ["fleet"], extra: ["dwarven-lore"] } }, 1, paragon);
assert.deepEqual(features(unparagon), ["fleet"], "a pick at the hidden step counts for nothing");
assert.equal(unparagon.build.skills.history, undefined);
const unfiltered = chainDoc();
delete unfiltered.sheet.builder.steps[6].filters;
refuse(unfiltered, /may only read values changed by earlier steps/);

// Multilingual from a background and from a lineage: two copies, each with its own language.
const nephilim = chainBuild({
  picks: { background: ["emissary"], lineage: ["angelkin"] },
  entryChoices: {
    "background/emissary>talents:multilingual/tongues": ["elven"],
    "lineage/angelkin>talents:multilingual/tongues": ["draconic"],
  },
});
assert.deepEqual(features(nephilim), ["multilingual", "multilingual"], "each source writes its own copy");
assert.deepEqual(((nephilim.build.lists.proficiencies ?? []) as { name: string }[]).map((one) => one.name).sort(), [
  "draconic",
  "elven",
]);
const oneSource = chainBuild({ picks: { background: ["emissary"] } }, 1, nephilim);
assert.deepEqual(features(oneSource), ["multilingual"], "dropping one source takes back its copy only");
assert.deepEqual(
  ((oneSource.build.lists.proficiencies ?? []) as { name: string }[]).map((one) => one.name),
  ["elven"],
);
const unstacked = chainDoc();
for (const entry of unstacked.catalogs.find((one: { id: string }) => one.id === "origins2").entries.slice(0, 2))
  delete entry.grants.entries.add[0].stacks;
const unstackedDef = parse(unstacked);
const once = applyRulesetBuilder(
  unstackedDef,
  defaultRulesetSheetBuild(unstackedDef),
  {
    picks: { background: ["emissary"], lineage: ["angelkin"] },
    entryChoices: { "background/talents:multilingual/tongues": ["elven"] },
  },
  catalogsOf(unstackedDef),
);
assert.deepEqual(features(once), ["multilingual"], "without stacks the entry counts once");
// A copy the player added stands for one; taking the sources back leaves it.
const playerCopy = { ...defaultRulesetSheetBuild(chainDef) };
playerCopy.lists = {
  ...playerCopy.lists,
  features: [{ name: "multilingual", [RULESET_CATALOG_ROW_KEY]: "talents/multilingual" }],
};
const withPlayer = chainBuild({ picks: { background: ["emissary"], lineage: ["angelkin"] } }, 1, {
  build: playerCopy,
  state: {},
} as unknown as Built);
assert.deepEqual(features(withPlayer), ["multilingual", "multilingual"], "the builder writes only the copy missing");
assert.deepEqual(
  features(chainBuild({ picks: { lineage: ["angelkin"] } }, 1, withPlayer)),
  ["multilingual"],
  "one source left: the player's copy covers it",
);
assert.deepEqual(features(chainBuild({ picks: {} }, 1, withPlayer)), ["multilingual"], "the player's copy stays");
// The player's edited copy, added after the builder's, stays when the builder's goes.
const builderFirst = chainBuild({ picks: { background: ["emissary"] } });
const edited = {
  ...builderFirst,
  build: {
    ...builderFirst.build,
    lists: {
      ...builderFirst.build.lists,
      features: [
        ...(builderFirst.build.lists.features ?? []),
        { name: "multilingual", text: "mine", [RULESET_CATALOG_ROW_KEY]: "talents/multilingual" },
      ],
    },
  },
};
assert.deepEqual(
  (chainBuild({ picks: {} }, 1, edited).build.lists.features ?? []).map((row) => row.text),
  ["mine"],
  "the untouched builder row goes, the edited one stays",
);
// An entry writing two rows to one list, which a grant somewhere stacks, takes both back when unpicked.
const twinEntry = {
  id: "twin",
  label: "twin",
  filters: { type: "general", level: 1 },
  rows: [
    { list: "features", values: { name: "twin-a" } },
    { list: "features", values: { name: "twin-b" } },
  ],
};
const twinDoc = chainDoc();
twinDoc.catalogs
  .find((one: { id: string }) => one.id === "talents")
  .entries.push(twinEntry, {
    id: "twin-giver",
    label: "twin giver",
    filters: { type: "other" },
    grants: { entries: { add: [{ catalog: "talents", ids: ["twin"], stacks: true }] } },
  });
const twinDef = parse(twinDoc);
// No grant stacks it: a pick whose rows the player already has in part writes none, and unpicking it
// leaves the player's.
const plainTwinDoc = chainDoc();
plainTwinDoc.catalogs.find((one: { id: string }) => one.id === "talents").entries.push(twinEntry);
const plainTwinDef = parse(plainTwinDoc);
const partial = {
  ...defaultRulesetSheetBuild(plainTwinDef),
  lists: { features: [{ name: "twin-a", [RULESET_CATALOG_ROW_KEY]: "talents/twin" }] },
};
const pickedOverPartial = applyRulesetBuilder(
  plainTwinDef,
  partial,
  { picks: { general: ["twin"] } },
  catalogsOf(plainTwinDef),
);
assert.deepEqual(features(pickedOverPartial), ["twin-a"], "the player's row stands for the pick");
assert.deepEqual(
  features(
    applyRulesetBuilder(
      plainTwinDef,
      pickedOverPartial.build,
      { ...pickedOverPartial.state, picks: {} },
      catalogsOf(plainTwinDef),
    ),
  ),
  ["twin-a"],
  "and unpicking leaves it",
);
const twin = applyRulesetBuilder(
  twinDef,
  defaultRulesetSheetBuild(twinDef),
  { picks: { general: ["twin"] } },
  catalogsOf(twinDef),
);
assert.deepEqual(features(twin), ["twin-a", "twin-b"]);
assert.deepEqual(
  features(applyRulesetBuilder(twinDef, twin.build, { ...twin.state, picks: {} }, catalogsOf(twinDef))),
  [],
);
// With the player's partly edited copy after it, the builder's whole copy goes and theirs stays whole.
const twinRows = twin.build.lists.features ?? [];
const twinTwice = {
  ...twin,
  build: {
    ...twin.build,
    lists: { ...twin.build.lists, features: [...twinRows, { ...twinRows[0]!, text: "mine" }, { ...twinRows[1]! }] },
  },
};
assert.deepEqual(
  (
    applyRulesetBuilder(twinDef, twinTwice.build, { ...twin.state, picks: {} }, catalogsOf(twinDef)).build.lists
      .features ?? []
  ).map((row) => `${row.name}${row.text ? `:${row.text}` : ""}`),
  ["twin-a:mine", "twin-b"],
);
// One stacked giver and one ordinary giver make two copies, whichever comes first.
for (const plainGiver of [0, 1]) {
  const mixed = chainDoc();
  delete mixed.catalogs.find((one: { id: string }) => one.id === "origins2").entries[plainGiver].grants.entries.add[0]
    .stacks;
  const mixedDef = parse(mixed);
  const built = applyRulesetBuilder(
    mixedDef,
    defaultRulesetSheetBuild(mixedDef),
    { picks: { background: ["emissary"], lineage: ["angelkin"] } },
    catalogsOf(mixedDef),
  );
  assert.deepEqual(features(built), ["multilingual", "multilingual"], `plain giver ${plainGiver}`);
}
// A stacked grant whose entry gives back its giver would never end.
const loop = chainDoc();
loop.catalogs
  .find((one: { id: string }) => one.id === "talents")
  .entries.find((one: { id: string }) => one.id === "multilingual").grants.entries.add = [
  { catalog: "talents", ids: ["multilingual"], applyGrants: true, stacks: true },
];
refuse(loop, /These stacked grants give back the entry that gives them, so they would never end/);

// The skilled heritage: what its choice holds becomes expertise at 5th level, never lowered, nothing when empty.
const skilled = (level: number, extra: RulesetBuilderState = {}) =>
  chainBuild(
    { picks: { heritage: ["skilled"] }, trainedChoices: { "heritage/skilled/heritage_skill": ["insight"] }, ...extra },
    level,
  );
assert.equal(skilled(1).build.skills.insight, "proficient");
assert.equal(skilled(5).build.skills.insight, "expertise");
assert.equal(
  skilled(5, { trainedChoices: { "heritage/skilled/heritage_skill": ["insight"], "skills//increase": ["insight"] } })
    .build.skills.insight,
  "expertise",
  "raised twice stays at the higher tier",
);
const halfDoc = chainDoc();
halfDoc.catalogs.find((one: { id: string }) => one.id === "advancement").entries[0].grants.trained.tier = "half";
const halfDef = parse(halfDoc);
assert.equal(
  applyRulesetBuilder(
    halfDef,
    { ...defaultRulesetSheetBuild(halfDef), fields: { ...defaultRulesetSheetBuild(halfDef).fields, level: 5 } },
    { picks: { heritage: ["skilled"] }, trainedChoices: { "heritage/skilled/heritage_skill": ["insight"] } },
    catalogsOf(halfDef),
  ).build.skills.insight,
  "proficient",
  "a lower tier never lowers what the choice trained",
);
const empty = chainBuild({ picks: { heritage: ["skilled"] } }, 5);
assert.deepEqual(empty.build.skills, {}, "an empty choice raises nothing");
const badRef = chainDoc();
badRef.catalogs.find((one: { id: string }) => one.id === "advancement").entries[0].grants.trained.fromChoices = [
  "heritage/nothing",
];
refuse(badRef, /No earlier skill or save choice "heritage\/nothing"/);

// A name into a later step is refused even while a catalog file is unread, since the steps are all here.
const laterRef = chainDoc();
laterRef.catalogs.push({ id: "spare", label: "Spare", asset: "catalogs/spare.json", feeds: ["features"] });
laterRef.catalogs
  .find((one: { id: string }) => one.id === "origins2")
  .entries.find((one: { id: string }) => one.id === "skilled").grants.trained.fromChoices = ["skills/increase"];
refuse(laterRef, /No earlier skill or save choice "skills\/increase"/);
// One entry stacking the same entry twice is refused: it would write two copies and ask their choices once.
const twiceStacked = chainDoc();
twiceStacked.catalogs
  .find((one: { id: string }) => one.id === "origins2")
  .entries[0].grants.entries.add.push({ catalog: "talents", ids: ["multilingual"], applyGrants: true, stacks: true });
refuse(twiceStacked, /given twice by stacked grants of one entry/);
// So is an entry whose stacked grants fan out past the bound.
const fanned = chainDoc();
const fanTalents = fanned.catalogs.find((one: { id: string }) => one.id === "talents").entries;
const spokes = Array.from({ length: 65 }, (_, index) => `spoke-${index}`);
fanTalents.push(...spokes.map((id) => row(id, { type: "other" })), {
  ...row("hub", { type: "other" }),
  grants: {
    entries: {
      add: [0, 20, 40, 60].map((from) => ({
        catalog: "talents",
        ids: spokes.slice(from, from + 20),
        applyGrants: true,
        stacks: true,
      })),
    },
  },
});
refuse(fanned, /more than 64 copies/);
const fanAdds = fanTalents.at(-1).grants.entries.add;
for (const given of fanAdds) delete given.applyGrants;
refuse(fanned, /more than 64 copies/);
// A copy without its grants still counts, but a reference back to the hub does not recurse.
fanAdds.at(-1).ids.pop();
fanAdds[0].ids[0] = "hub";
parse(fanned);

// An entry chosen through a choice that gives itself again stays chosen, and its grants apply.
const selfGiving = chainDoc();
const reachSpell = selfGiving.catalogs
  .find((one: { id: string }) => one.id === "talents")
  .entries.find((one: { id: string }) => one.id === "reach-spell");
reachSpell.grants = { ...reachSpell.grants, entries: { add: [{ catalog: "talents", ids: ["reach-spell"] }] } };
const selfGivingDef = parse(selfGiving);
const selfGiven = applyRulesetBuilder(
  selfGivingDef,
  defaultRulesetSheetBuild(selfGivingDef),
  { picks: { thesis: ["experimental"] }, entryChoices: { "thesis/experimental/spellshape": ["reach-spell"] } },
  catalogsOf(selfGivingDef),
);
assert.equal(selfGiven.build.fields.feat_reach, 1, "its own grants apply");
assert.deepEqual(features(selfGiven), ["reach-spell"]);
assert.deepEqual(
  rulesetBuilderEntrySlots(selfGivingDef, selfGiven.state, catalogsOf(selfGivingDef), selfGiven.build).find(
    (slot) => slot.key === "thesis/experimental/spellshape",
  )?.chosen,
  ["reach-spell"],
  "the choice keeps the entry it gives",
);

// A chain longer than any fixed number of rounds still reaches its last link.
const longChain = chainDoc();
const links = Array.from({ length: 70 }, (_, index) => `link-${index}`);
longChain.catalogs.push({
  id: "links",
  label: "Links",
  feeds: ["spells"],
  filters: [{ id: "first", label: "First", type: "text" }],
  entries: links.map((id, index) => ({
    id,
    label: id,
    ...(index === 0 ? { filters: { first: "yes" } } : {}),
    rows: [{ list: "spells", values: { name: id } }],
    grants:
      index === links.length - 1
        ? { sets: { feat_reach: 1 } }
        : { entries: { add: [{ catalog: "links", ids: [links[index + 1]], applyGrants: true }] } },
  })),
});
longChain.sheet.builder.steps.splice(1, 0, {
  id: "chain",
  label: "Chain",
  kind: "catalog",
  catalog: "links",
  min: 0,
  filters: { first: "yes" },
});
const longChainDef = parse(longChain);
const chainEnd = applyRulesetBuilder(
  longChainDef,
  defaultRulesetSheetBuild(longChainDef),
  { picks: { chain: ["link-0"] } },
  catalogsOf(longChainDef),
);
assert.equal(chainEnd.build.fields.feat_reach, 1, "the 70th link's grants apply");
assert.equal((chainEnd.build.lists.spells ?? []).length, 70);

// A copy a grant stacks goes on whole: while one list it writes to is full, none of it is written.
const wholeDoc = chainDoc();
const wholeTalentsCatalog = wholeDoc.catalogs.find((one: { id: string }) => one.id === "talents");
wholeTalentsCatalog.feeds.push("counters");
const wholeTalents = wholeTalentsCatalog.entries;
const multilingualEntry = wholeTalents.find((one: { id: string }) => one.id === "multilingual");
multilingualEntry.rows.push({ list: "counters", values: { name: "multilingual-use" } });
const wholeDef = parse(wholeDoc);
const fullCounters = {
  ...defaultRulesetSheetBuild(wholeDef),
  lists: { counters: Array.from({ length: 11 }, (_, index) => ({ name: `own-${index}` })) },
};
const waiting = applyRulesetBuilder(
  wholeDef,
  fullCounters,
  { made: "builder", picks: { background: ["emissary"], lineage: ["angelkin"] } },
  catalogsOf(wholeDef),
);
assert.deepEqual(features(waiting), ["multilingual"], "the copy that does not fit waits");
assert.equal((waiting.build.lists.counters ?? []).length, 12);
const freed = applyRulesetBuilder(
  wholeDef,
  { ...waiting.build, lists: { ...waiting.build.lists, counters: (waiting.build.lists.counters ?? []).slice(1) } },
  waiting.state,
  catalogsOf(wholeDef),
);
assert.deepEqual(features(freed), ["multilingual", "multilingual"], "and is written once there is room");
assert.equal(
  (freed.build.lists.counters ?? []).filter((one) => (one as { name: string }).name === "multilingual-use").length,
  2,
);

// The thesis grants a skill choice through a feat and raises it at the very same step.
const sameStepRaise = chainDoc();
sameStepRaise.catalogs.find((one: { id: string }) => one.id === "theses").entries[0].grants = {
  entries: { add: [{ catalog: "talents", ids: ["widen-spell"], applyGrants: true }] },
  trained: { tier: "expertise", fromChoices: ["thesis/widen_skill"] },
};
const sameStepDef = parse(sameStepRaise);
const sameStepCatalogs = catalogsOf(sameStepDef);
const sameStepBuilt = applyRulesetBuilder(
  sameStepDef,
  defaultRulesetSheetBuild(sameStepDef),
  {
    picks: { thesis: ["experimental"] },
    trainedChoices: { "thesis/talents:widen-spell/widen_skill": ["arcana"], "skills//increase": ["arcana"] },
  },
  sameStepCatalogs,
);
assert.equal(sameStepBuilt.build.skills.arcana, "expertise");
const sameStepIncrease = rulesetBuilderTrainedSlots(
  sameStepDef,
  sameStepBuilt.state,
  sameStepCatalogs,
  sameStepBuilt.build,
).find((slot) => slot.key === "skills//increase")!;
assert.ok(!sameStepIncrease.from.includes("arcana"), "the later increase cannot repeat the same-step raise");
assert.deepEqual(sameStepIncrease.chosen, []);

// A raise follows the replacement, while an exclusion still sees both the original and the replacement.
const replacedRaise = chainDoc();
replacedRaise.catalogs.find((one: { id: string }) => one.id === "theses").entries[0].grants.trained = {
  tier: "expertise",
  choose: [{ id: "study", what: "skills", count: 1, tier: "proficient", onDuplicate: "replace" }],
  fromChoices: ["thesis/study"],
};
replacedRaise.sheet.builder.steps
  .find((step: { id: string }) => step.id === "skills")
  .choose.push({
    id: "other",
    what: "skills",
    count: 1,
    onDuplicate: "replace",
    excludeChoices: ["thesis/study"],
  });
const replacedDef = parse(replacedRaise);
const replacedCatalogs = catalogsOf(replacedDef);
const replacedBuilt = applyRulesetBuilder(
  replacedDef,
  { ...defaultRulesetSheetBuild(replacedDef), skills: { insight: "proficient" } },
  {
    made: "builder",
    picks: { thesis: ["experimental"] },
    trainedChoices: {
      "thesis/experimental/study": ["insight"],
      "thesis/experimental/study/replacement": ["arcana"],
    },
  },
  replacedCatalogs,
);
assert.equal(replacedBuilt.build.skills.insight, "proficient");
assert.equal(replacedBuilt.build.skills.arcana, "expertise");
const replacedSlots = rulesetBuilderTrainedSlots(
  replacedDef,
  replacedBuilt.state,
  replacedCatalogs,
  replacedBuilt.build,
);
const replacedIncrease = replacedSlots.find((slot) => slot.key === "skills//increase")!;
assert.ok(replacedIncrease.from.includes("insight"), "a replaced answer is still eligible for an increase");
assert.ok(!replacedIncrease.from.includes("arcana"), "only the replacement has been raised");
const excludedAnswers = replacedSlots.find((slot) => slot.key === "skills//other")!.disabled!;
assert.equal(excludedAnswers.insight, "excluded");
assert.equal(excludedAnswers.arcana, "excluded");

// A `held` choice a grant raises holds only what is trained to its floor without that raise.
const heldRaise = chainDoc();
heldRaise.sheet.builder.steps.find((step: { id: string }) => step.id === "skills").choose[0].held = "proficient";
heldRaise.catalogs.find((one: { id: string }) => one.id === "advancement").entries[0].grants.trained.fromChoices = [
  "skills/increase",
];
const heldRaiseDef = parse(heldRaise);
const raiseAt = (trainedChoices: Record<string, string[]>) =>
  applyRulesetBuilder(
    heldRaiseDef,
    {
      ...defaultRulesetSheetBuild(heldRaiseDef),
      fields: { ...defaultRulesetSheetBuild(heldRaiseDef).fields, level: 5 },
    },
    { picks: { heritage: ["skilled"] }, trainedChoices },
    catalogsOf(heldRaiseDef),
  ).build.skills.insight;
assert.equal(raiseAt({ "heritage/skilled/heritage_skill": ["insight"], "skills//increase": ["insight"] }), "expertise");
assert.equal(
  raiseAt({ "skills//increase": ["insight"] }),
  undefined,
  "without the training it builds on, the raise cannot qualify the choice",
);

// A raise lifts a lower rank the player set by hand, and gives it back when it goes.
const byHand = {
  ...defaultRulesetSheetBuild(chainDef),
  skills: { insight: "proficient" },
  fields: { ...defaultRulesetSheetBuild(chainDef).fields, level: 5 },
};
const lifted = applyRulesetBuilder(
  chainDef,
  byHand,
  {
    made: "builder",
    picks: { heritage: ["skilled"] },
    trainedChoices: { "heritage/skilled/heritage_skill": ["insight"] },
  },
  chainCatalogs,
);
assert.equal(lifted.build.skills.insight, "expertise");
const lowered = applyRulesetBuilder(
  chainDef,
  { ...lifted.build, fields: { ...lifted.build.fields, level: 1 } },
  lifted.state,
  chainCatalogs,
);
assert.equal(lowered.build.skills.insight, "proficient", "the player's own rank comes back");

// A rank the player typed over the builder's is lifted by a raise, and theirs again once the raise goes.
const halfSkill = chainDoc();
halfSkill.catalogs
  .find((one: { id: string }) => one.id === "origins2")
  .entries.find((one: { id: string }) => one.id === "skilled").grants.trained.choose[0].tier = "half";
const halfSkillDef = parse(halfSkill);
const halfAt = (level: number, prior?: Built) =>
  applyRulesetBuilder(
    halfSkillDef,
    {
      ...(prior?.build ?? defaultRulesetSheetBuild(halfSkillDef)),
      fields: { ...(prior?.build ?? defaultRulesetSheetBuild(halfSkillDef)).fields, level },
    },
    {
      ...prior?.state,
      picks: { heritage: ["skilled"] },
      trainedChoices: { "heritage/skilled/heritage_skill": ["insight"] },
    },
    catalogsOf(halfSkillDef),
  );
const halfFirst = halfAt(1);
assert.equal(halfFirst.build.skills.insight, "half");
const typedOver = { ...halfFirst, build: { ...halfFirst.build, skills: { insight: "proficient" } } };
const raisedOver = halfAt(5, typedOver);
assert.equal(raisedOver.build.skills.insight, "expertise", "the raise lifts the typed rank");
assert.equal(halfAt(1, raisedOver).build.skills.insight, "proficient", "the typed rank comes back, not the choice's");
// Typed over the raised rank while the raise stands, then raised higher: the latest typed rank is the one
// given back.
halfSkill.resolution.proficiencyTiers.push({ id: "master", label: "Master", multiplier: 3 });
halfSkill.catalogs
  .find((one: { id: string }) => one.id === "advancement")
  .entries.push({
    id: "skilled-9",
    label: "Skilled Heritage (9th)",
    filters: { level: 9 },
    grants: { trained: { tier: "master", fromChoices: ["heritage/heritage_skill"] } },
  });
const masterDef = parse(halfSkill);
const masterAt = (level: number, prior: Built) =>
  applyRulesetBuilder(
    masterDef,
    { ...prior.build, fields: { ...prior.build.fields, level } },
    prior.state,
    catalogsOf(masterDef),
  );
const typedUnder = { ...raisedOver, build: { ...raisedOver.build, skills: { insight: "half" } } };
const mastered = masterAt(9, typedUnder);
assert.equal(mastered.build.skills.insight, "master");
assert.equal(masterAt(1, mastered).build.skills.insight, "half", "the latest typed rank comes back");

// An ordinary pick's rows go on whole: while one list is full, none is written, and they come with room.
const fleetDoc = chainDoc();
const fleetTalents = fleetDoc.catalogs.find((one: { id: string }) => one.id === "talents");
fleetTalents.feeds.push("counters");
fleetTalents.entries
  .find((one: { id: string }) => one.id === "fleet")
  .rows.push({ list: "counters", values: { name: "fleet-use" } });
const fleetDef = parse(fleetDoc);
const fleetWaits = applyRulesetBuilder(
  fleetDef,
  {
    ...defaultRulesetSheetBuild(fleetDef),
    lists: { counters: Array.from({ length: 12 }, (_, index) => ({ name: `own-${index}` })) },
  },
  { made: "builder", picks: { general: ["fleet"] } },
  catalogsOf(fleetDef),
);
assert.deepEqual(features(fleetWaits), [], "none of its rows while one list is full");
const fleetFits = applyRulesetBuilder(
  fleetDef,
  { ...fleetWaits.build, lists: { ...fleetWaits.build.lists, counters: [] } },
  fleetWaits.state,
  catalogsOf(fleetDef),
);
assert.deepEqual(features(fleetFits), ["fleet"]);
assert.deepEqual(
  (fleetFits.build.lists.counters ?? []).map((one) => (one as { name: string }).name),
  ["fleet-use"],
);

// The 64-copy limit applies to each source. A takesAll step can give more than 4,096 copies in total.
const manySources = chainDoc();
const leaves = Array.from({ length: 65 }, (_, index) => `leaf-${index}`);
manySources.catalogs
  .find((one: { id: string }) => one.id === "talents")
  .entries.push(
    ...leaves.map((id, index) => ({
      ...row(id),
      ...(index === 64 ? { grants: { sets: { feat_reach: 1 } } } : {}),
    })),
  );
const sources = manySources.catalogs.find((one: { id: string }) => one.id === "advancement").entries;
for (let index = 0; index < 65; index++) {
  const ids = index === 64 ? leaves.slice(1) : leaves.slice(0, 64);
  const add = [0, 20, 40, 60].map((start) => ({
    catalog: "talents",
    ids: ids.slice(start, start + 20),
    applyGrants: true,
    stacks: true,
  }));
  sources.push({
    id: `source-${index}`,
    label: `Source ${index}`,
    filters: { level: 1 },
    grants: { entries: { add } },
  });
}
const manyDef = parse(manySources);
const manyBuild = applyRulesetBuilder(manyDef, defaultRulesetSheetBuild(manyDef), {}, catalogsOf(manyDef));
assert.equal(manyBuild.build.fields.feat_reach, 1, "the last leaf of the 65th source applies its grants");

// Two choices give each other as rows. The earlier choice still applies its own grants.
const reciprocal = chainDoc();
const shapes = reciprocal.catalogs.find((one: { id: string }) => one.id === "talents").entries;
shapes.find((one: { id: string }) => one.id === "reach-spell").grants = {
  sets: { feat_reach: 1 },
  entries: { add: [{ catalog: "talents", ids: ["widen-spell"] }] },
};
shapes.find((one: { id: string }) => one.id === "widen-spell").grants = {
  sets: { feat_ancestral_paragon: 1 },
  entries: { add: [{ catalog: "talents", ids: ["reach-spell"] }] },
};
const shapeSlots = reciprocal.catalogs
  .find((one: { id: string }) => one.id === "theses")
  .entries.find((one: { id: string }) => one.id === "experimental").grants.entries.choose;
shapeSlots.push({ ...shapeSlots[0], id: "second" });
const reciprocalDef = parse(reciprocal);
const reciprocalCatalogs = catalogsOf(reciprocalDef);
const reciprocalBuild = applyRulesetBuilder(
  reciprocalDef,
  defaultRulesetSheetBuild(reciprocalDef),
  {
    picks: { thesis: ["experimental"] },
    entryChoices: { "thesis/experimental/spellshape": ["reach-spell"], "thesis/experimental/second": ["widen-spell"] },
  },
  reciprocalCatalogs,
);
assert.deepEqual(features(reciprocalBuild).sort(), ["reach-spell", "widen-spell"]);
assert.equal(reciprocalBuild.build.fields.feat_reach, 1);
assert.equal(reciprocalBuild.build.fields.feat_ancestral_paragon, 0);
assert.deepEqual(
  rulesetBuilderEntrySlots(reciprocalDef, reciprocalBuild.state, reciprocalCatalogs, reciprocalBuild.build).map(
    (slot) => slot.chosen,
  ),
  [["reach-spell"], []],
);

// A separate pick gives Reach outright before either choice. Only Widen can now be chosen.
reciprocal.catalogs
  .find((one: { id: string }) => one.id === "origins2")
  .entries.find((one: { id: string }) => one.id === "skilled").grants.entries = {
  add: [{ catalog: "talents", ids: ["reach-spell"] }],
};
const independent = parse(reciprocal);
const independentBuild = applyRulesetBuilder(
  independent,
  defaultRulesetSheetBuild(independent),
  {
    picks: { thesis: ["experimental"], heritage: ["skilled"] },
    entryChoices: { "thesis/experimental/spellshape": ["reach-spell"], "thesis/experimental/second": ["widen-spell"] },
  },
  catalogsOf(independent),
);
assert.equal(independentBuild.build.fields.feat_reach, 0);
assert.equal(independentBuild.build.fields.feat_ancestral_paragon, 1);

// Count entry ID reads during grant resolution so the bound is independent of machine speed.
const measuredCatalogs = catalogsOf(longChainDef);
let linkReads = 0;
measuredCatalogs.links = measuredCatalogs.links!.map((entry) => ({
  ...entry,
  get id() {
    linkReads++;
    return entry.id;
  },
}));
const measuredChain = rulesetBuilderGranting(longChainDef, { picks: { chain: ["link-0"] } }, measuredCatalogs);
assert.deepEqual(
  measuredChain.filter((grant) => grant.catalog === "links").map((grant) => grant.entry.id),
  links,
);
assert.ok(linkReads <= 20 * links.length, `resolving ${links.length} links read ${linkReads} IDs`);

const manifest = (minor: number) => ({
  schemaVersion: 2,
  capabilityApi: { major: 1, minor },
  builtAgainst: { engineVersion: "2.4.6", engineCommit: "0".repeat(40) },
  id: "builder-choices",
  name: "Builder choices",
  version: "1.0.0",
  description: "Choice proof",
  engine: { min: "2.4.6", maxExclusive: "4.0.0" },
  kind: ["ruleset"],
  entrypoints: {},
  contributions: { assets: { paths: ["ruleset.json", "catalogs/origins.json"] } },
  files: [{ path: "ruleset.json", sha256: "0".repeat(64), bytes: 10 }],
  permissions: [],
  restartRequired: false,
});
const issue = (minor: number, doc: unknown, files?: Map<string, unknown>) =>
  getCapabilityPackageInstallIssue(manifest(minor) as any, doc, files);
assert.match(issue(150, doc) ?? "", /1\.151/);
assert.equal(issue(151, doc), null);
const filed = base();
filed.catalogs.push({ id: "origins", label: "Origins", asset: "catalogs/origins.json" });
assert.match(issue(150, filed, new Map([["catalogs/origins.json", { entries: fileEntries }]])) ?? "", /1\.151/);
assert.equal(issue(151, filed, new Map([["catalogs/origins.json", { entries: fileEntries }]])), null);
assert.equal(issue(150, base()), null, "older rulesets remain compatible");
assert.match(issue(104, ownHeldDoc) ?? "", /1\.105/);
assert.match(issue(870, chainDoc()) ?? "", /1\.871/);
assert.equal(issue(871, chainDoc()), null);
const commented = base();
commented.$comment = { grants: { trained: { fromChoices: ["heritage/heritage_skill"] } } };
assert.equal(issue(870, commented), null, "what a $comment holds needs no 1.871");
assert.equal(issue(105, ownHeldDoc), null);
console.log("game-ruleset-builder-choices: passed");
