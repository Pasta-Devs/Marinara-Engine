/**
 * An item whose use harms its own user (2026-10-23 playtest): a fake Potion of Healing that is really
 * Poison. Drunk outside a fight, its save is rolled against its difficulty, a failed one costs its
 * damage and applies what it applies, and a made one costs nothing (or half, where it says so).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  readRulesetLive,
  rulesetItemBook,
  rulesetItemUseLine,
  useRulesetItemOutsideFight,
  type GameInventoryStack,
} from "../../../packages/shared/src/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const doc = JSON.parse(readFileSync(join(root, "docs/development/ruleset-5e-2014.example.json"), "utf8")) as Record<
  string,
  any
>;
const poison = (onSuccess: "none" | "half" | "negates" | "basic") => ({
  kind: "attack",
  budget: "action",
  range: 0,
  targets: "self",
  amount: { dice: "3d6" },
  damageType: "poison",
  save: { save: "con_save", onSuccess },
  saveDifficulty: 13,
  applies: [{ condition: "poisoned", duration: "until-dispelled" }],
  consumes: true,
});
doc.items = { categories: [{ id: "potion", label: "Potion" }] };
doc.catalogs.push({
  id: "gear",
  label: "Gear",
  holds: "items",
  entries: [
    { id: "bad", label: "Potion of Poison", item: { category: "potion", use: poison("none") } },
    { id: "worse", label: "Potion of Worse Poison", item: { category: "potion", use: poison("half") } },
    { id: "mild", label: "Potion of Mild Poison", item: { category: "potion", use: poison("negates") } },
    {
      id: "heal",
      label: "Potion of Healing",
      item: {
        category: "potion",
        use: { kind: "heal", budget: "action", range: 0, targets: "ally", amount: { dice: "2d4+2" }, consumes: true },
      },
    },
  ],
});
const result = parseRulesetDefinition(doc);
assert.ok(result.ok, result.ok ? "" : result.issues.join("; "));
const definition = result.definition;
const book = rulesetItemBook(
  definition,
  Object.fromEntries((definition.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []])),
);
const build = defaultRulesetSheetBuild(definition);
build.fields = { ...build.fields, hp_max: 30 };
const drink = (item: string, face: number, save = face) => {
  const stacks: GameInventoryStack[] = [{ id: "st", name: "Bottle", item: `gear/${item}`, quantity: 2 }];
  const used = useRulesetItemOutsideFight({
    definition,
    itemOf: book.itemOf,
    stacks,
    stackId: "st",
    user: { name: "Ada", build, live: {} },
    roll: (sides: number) => (sides === 20 ? save : face),
  });
  assert.ok(used.ok, JSON.stringify(used));
  return used;
};
const hp = (live: unknown) => readRulesetLive(definition, build, live).pools.find((one) => one.key === "hp")!.value;
const poisoned = (live: unknown) =>
  readRulesetLive(definition, build, live).conditions.some((one) => one.id === "poisoned" && one.active);

// Failed (every die a 1): harmed and rattled, and said so, never "aimed at somebody else".
{
  const failed = drink("bad", 1);
  const line = rulesetItemUseLine(failed.said);
  assert.doesNotMatch(line, /aimed at somebody else/u);
  assert.match(line, /save \d+ against 13, failed/u);
  assert.ok(poisoned(failed.live), line);
  assert.equal(hp(failed.live), 27, "three 1s of poison");
  assert.match(line, /Constitution save 1 against 13, failed, takes 3 poison \(Hit points 27\/30\)/u);
  assert.match(line, /1 left\.$/u);
  assert.equal(failed.stacks[0]?.quantity, 1);
}
// Made (every die a 6, the save a 20): "none" still takes it all and only keeps off what it applies
// (the SRD's Potion of Poison), "half" half, "negates" nothing.
{
  const made = drink("bad", 6, 20);
  const line = rulesetItemUseLine(made.said);
  assert.match(line, /made, takes 18 poison/u);
  assert.ok(!poisoned(made.live));
  assert.equal(hp(made.live), 12);
  const half = drink("worse", 6, 20);
  assert.equal(hp(half.live), 21, "half of 18");
  assert.ok(!poisoned(half.live));
  const mild = drink("mild", 6, 20);
  assert.match(rulesetItemUseLine(mild.said), /made, takes nothing/u);
  assert.equal(hp(mild.live), 30);
}
// A basic save (Capability API 1.855), where the ruleset reads four outcome bands: the share its band
// leaves, as in a fight. 3d6 of 3s is 9 against DC 13; the drinker's save is +0.
{
  const banded = structuredClone(doc);
  banded.resolution.outcomes = {
    by: "margin",
    naturals: "shift",
    tiers: [
      { id: "crit_success", label: "Critical success", atLeast: 10, success: true, critical: true },
      { id: "success", label: "Success", atLeast: 0, success: true },
      { id: "failure", label: "Failure", atLeast: -9 },
      { id: "crit_failure", label: "Critical failure", critical: true },
    ],
  };
  Object.assign(banded.combat.attackRoll, { naturals: { max: "none", min: "none" }, outcomes: "resolution" });
  banded.catalogs
    .find((one: { id: string }) => one.id === "gear")
    .entries.push({ id: "basic", label: "Potion of Basic Poison", item: { category: "potion", use: poison("basic") } });
  const parsed = parseRulesetDefinition(banded);
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.issues.join("; "));
  const rules = parsed.definition;
  const basicBook = rulesetItemBook(
    rules,
    Object.fromEntries((rules.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []])),
  );
  const basicBuild = defaultRulesetSheetBuild(rules);
  basicBuild.fields = { ...basicBuild.fields, hp_max: 30 };
  const left = (save: number) => {
    const used = useRulesetItemOutsideFight({
      definition: rules,
      itemOf: basicBook.itemOf,
      stacks: [{ id: "st", name: "Bottle", item: "gear/basic", quantity: 2 }],
      stackId: "st",
      user: { name: "Ada", build: basicBuild, live: {} },
      roll: (sides: number) => (sides === 20 ? save : 3),
    });
    assert.ok(used.ok, JSON.stringify(used));
    return readRulesetLive(rules, basicBuild, used.live).pools.find((one) => one.key === "hp")!.value;
  };
  assert.equal(left(15), 26, "a success: half of 9, rounded down");
  assert.equal(left(20), 30, "a natural 20, one band better: nothing");
  assert.equal(left(5), 21, "a failure: all 9");
  assert.equal(left(2), 12, "ten under: double, 18");

  // A ruleset whose checks make a natural 20 a critical success, and whose bands do not shift on a
  // natural: a basic save reads only its band, as in a fight. A natural 20 is 20 against DC 25, five
  // short: a failure, all 9.
  const strict = structuredClone(banded);
  delete strict.resolution.outcomes.naturals;
  strict.resolution.naturals = { check: "both", save: "both" };
  strict.catalogs
    .find((one: { id: string }) => one.id === "gear")
    .entries.push({
      id: "hard",
      label: "Potion of Hard Poison",
      item: { category: "potion", use: { ...poison("basic"), saveDifficulty: 25 } },
    });
  const strictParsed = parseRulesetDefinition(strict);
  assert.ok(strictParsed.ok, strictParsed.ok ? "" : strictParsed.issues.join("; "));
  const strictRules = strictParsed.definition;
  const strictBook = rulesetItemBook(
    strictRules,
    Object.fromEntries((strictRules.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []])),
  );
  const strictBuild = defaultRulesetSheetBuild(strictRules);
  strictBuild.fields = { ...strictBuild.fields, hp_max: 30 };
  const hard = useRulesetItemOutsideFight({
    definition: strictRules,
    itemOf: strictBook.itemOf,
    stacks: [{ id: "st", name: "Bottle", item: "gear/hard", quantity: 2 }],
    stackId: "st",
    user: { name: "Ada", build: strictBuild, live: {} },
    roll: (sides: number) => (sides === 20 ? 20 : 3),
  });
  assert.ok(hard.ok, JSON.stringify(hard));
  assert.equal(
    readRulesetLive(strictRules, strictBuild, hard.live).pools.find((one) => one.key === "hp")!.value,
    21,
    "a natural 20 five short of the DC fails a basic save: all 9",
  );
  assert.match(rulesetItemUseLine(hard.said), /20 against 25, failed/u);

  // The same with an open-ended die (a low face subtracts another throw): the kept natural still
  // reads the band, so a natural 20 five short of the DC fails a basic save: all 9.
  const open = structuredClone(strict);
  open.resolution.openEnded = { low: 1 };
  const openParsed = parseRulesetDefinition(open);
  assert.ok(openParsed.ok, openParsed.ok ? "" : openParsed.issues.join("; "));
  const openRules = openParsed.definition;
  const openBook = rulesetItemBook(
    openRules,
    Object.fromEntries((openRules.catalogs ?? []).map((catalog) => [catalog.id, catalog.entries ?? []])),
  );
  const openBuild = defaultRulesetSheetBuild(openRules);
  openBuild.fields = { ...openBuild.fields, hp_max: 30 };
  const openHard = useRulesetItemOutsideFight({
    definition: openRules,
    itemOf: openBook.itemOf,
    stacks: [{ id: "st", name: "Bottle", item: "gear/hard", quantity: 2 }],
    stackId: "st",
    user: { name: "Ada", build: openBuild, live: {} },
    roll: (sides: number) => (sides === 20 ? 20 : 3),
  });
  assert.ok(openHard.ok, JSON.stringify(openHard));
  assert.equal(
    readRulesetLive(openRules, openBuild, openHard.live).pools.find((one) => one.key === "hp")!.value,
    21,
    "an open-ended natural 20 five short of the DC fails a basic save: all 9",
  );
  assert.match(rulesetItemUseLine(openHard.said), /20 against 25, failed/u);
}
// A drinker with no live state yet who makes the save: still a state, never undefined (2026-10-23 retest:
// the server read its keys and threw).
{
  const stacks: GameInventoryStack[] = [{ id: "st", name: "Bottle", item: "gear/mild", quantity: 2 }];
  const used = useRulesetItemOutsideFight({
    definition,
    itemOf: book.itemOf,
    stacks,
    stackId: "st",
    user: { name: "Ada", build, live: undefined },
    roll: (sides: number) => (sides === 20 ? 20 : 6),
  });
  assert.ok(used.ok, JSON.stringify(used));
  assert.deepEqual(used.live, {});
}

// The dead drink nothing back to life (laptop pass 6 2026-10-26: a Potion of Healing healed a hero with
// every death save failed); the living still drink it.
{
  const stacks: GameInventoryStack[] = [{ id: "st", name: "Bottle", item: "gear/heal", quantity: 1 }];
  const use = (live: unknown) =>
    useRulesetItemOutsideFight({
      definition,
      itemOf: book.itemOf,
      stacks,
      stackId: "st",
      user: { name: "Ada", build, live },
      roll: () => 3,
    });
  const dead = use({ pools: { hp: { value: 0 } }, tracks: { death_save_failures: 3 } });
  assert.equal(dead.ok ? "" : dead.reason, "dead");
  assert.ok(use({ pools: { hp: { value: 0 } }, tracks: { death_save_failures: 2 } }).ok, "one still dying drinks it");
}

console.log(
  "A fake potion drunk: its save, its harm and what it applies, on whoever drank it; the dead drink nothing.",
);
