// In a fight the Game Master tells, the Engine throws the round beforehand and writes what it did: the story names what the
// party does with [act: ...], and no wound, cost or foe's health is left to the Game Master.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applySheetCommandTags,
  defaultRulesetSheetBuild,
  parseRulesetDefinition,
  type RulesetCatalogEntriesById,
} from "../../../packages/shared/src/index.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "narrated-round-"));
process.env.FILE_STORAGE_DIR = join(process.env.DATA_DIR, "storage");
const { narratedFightNow, narratedRound, toldCreatures } =
  await import("../../../packages/server/src/services/game/narrated-foes.service.js");
const { toldRoundText, writeToldRound } =
  await import("../../../packages/server/src/services/game/narrated-round.service.js");

const parsed = parseRulesetDefinition(
  JSON.parse(readFileSync(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8")),
);
assert.ok(parsed.ok);
const { definition } = parsed;
const bestiary: RulesetCatalogEntriesById = {};
for (const catalog of definition.catalogs ?? [])
  if (catalog.holds === "creatures")
    bestiary[catalog.id] = (catalog as unknown as { entries: RulesetCatalogEntriesById[string] }).entries;
const creatures = toldCreatures(definition, bestiary);
const [first] = creatures;
const build = defaultRulesetSheetBuild(definition);
const party = {
  definition,
  cards: ["Ada", "Bo"].map((name) => ({ name, build })),
  rawCards: ["Ada", "Bo"].map((name) => ({ name, rulesetSheet: { v: definition.sheet.version, build } })),
  playerName: "Ada",
  live: null,
  partyCatalogs: {},
  bestiary,
  creatures,
  difficulty: "normal",
};
const kind = first!.label;
const page = `They charge. [foes: 2 ${kind}] [state: combat]`;
const fight = narratedFightNow([page])!;
const round = (await narratedRound(fight, party))!;
assert.ok(round, "a ruleset with fights on numbers has its rounds thrown");
assert.deepEqual(
  round.foes.map(({ name }) => name),
  [`${kind} 1`, `${kind} 2`],
  "each of a kind is one of its own",
);
assert.deepEqual(await narratedRound(fight, party), round, "the same page always throws the same");
const text = toldRoundText(round);
for (const { name, max } of round.foes) assert.ok(text.includes(`- ${name} (health ${max}):`));

// A blow of the party: what the list said is taken from the foe it was aimed at, and shown with its dice.
const hitting = round.party[0]!.actions.find(
  (one) => one.side === "foe" && [...one.throws[0]!.at.values()].some(({ harm }) => harm > 0),
);
const blow = hitting ?? round.party[0]!.actions.find((one) => one.side === "foe")!;
const target = round.foes.find(({ id }) => (blow.throws[0]!.at.get(id)?.harm ?? 0) > 0) ?? round.foes[0]!;
const harm = blow.throws[0]!.at.get(target.id)?.harm ?? 0;
const told = writeToldRound(
  round,
  `She strikes. [act: who="Ada" does="${blow.label}" at="${target.name}"] [sheet: who="Bo" op="damage" amount="99" from="${kind.split(" ")[0]}: Claws"]`,
);
assert.doesNotMatch(told.content, /\[act:|amount="99"/u, "the reply's own numbers for a foe's blow are dropped");
assert.match(told.content, /\[skill_check: skill="[^"]+" dc="\d+" rolls=/u);
const left = Math.max(0, target.value - harm);
if (left > 0) assert.ok(told.content.includes(`${target.name} (${left} of ${target.max} health left)`));
else assert.ok(!told.content.includes(`${target.name} (`));
assert.equal(told.over, false);
// The next page counts on from there.
const next = (await narratedRound(narratedFightNow([page, told.content])!, party))!;
if (left > 0) assert.equal(next.foes.find(({ name }) => name === target.name)!.value, left);

// Every standing foe's harm reaches the sheets, and a foe who left does nothing.
const thrown = round.foes.flatMap(({ effects }) => effects.flatMap(({ sheet }) => sheet));
const quiet = writeToldRound(round, "They wait.");
assert.equal(quiet.sheet, thrown.join(" "));
const applied = applySheetCommandTags(quiet.sheet, { definition, cards: party.cards, playerName: "Ada", live: {} });
assert.ok(
  applied.outcomes.every(({ ok }) => ok),
  JSON.stringify(applied.outcomes),
);
const gone = writeToldRound(round, `One runs. [foe_out: ${kind} 1]`);
assert.equal(gone.sheet, round.foes[1]!.effects.flatMap(({ sheet }) => sheet).join(" "));
assert.ok(!gone.content.includes(`${kind} 1`) && gone.content.includes(`${kind} 2 (`));
const all = writeToldRound(round, `Both run. [foe_out: ${kind} 1; ${kind} 2]`);
assert.ok(all.over && all.content.endsWith("[state: exploration]") && all.sheet === "");
// Somebody new joins those who stand; who is there already is not doubled.
const more = writeToldRound(round, `A horn. [foes: 2 ${kind}; Vance the Red]`).content;
assert.ok(more.includes("Vance the Red") && more.split(`${kind} `).length === 3, more);

// Whoever the ruleset has no creature for fights all the same.
const strange = (await narratedRound(narratedFightNow([`[foes: ${kind}; Qworvath] [state: combat]`])!, party))!;
assert.deepEqual(
  strange.foes.map(({ name }) => name),
  [kind, "Qworvath"],
);
assert.ok(strange.foes[1]!.max > 0 && strange.foes[1]!.does.length > 0);

// A friend whose dying is stopped without a point of health is stable on the sheet too, and that stays in the list
// (Sonnet D&D playtest, 2026-12-29: Spare the Dying was told and nothing changed).
const aidDoc = JSON.parse(
  readFileSync(new URL("../../../docs/development/ruleset-5e-2014.example.json", import.meta.url), "utf8"),
);
aidDoc.combat.contests.push({
  id: "first_aid",
  label: "First aid",
  budget: "action",
  attacker: { checks: ["might"] },
  difficulty: 1,
  targets: "ally",
  targetDying: true,
  onWin: { stabilizes: true },
});
const aidRules = parseRulesetDefinition(aidDoc);
assert.ok(aidRules.ok, JSON.stringify(!aidRules.ok && aidRules.issues));
const lying = { bo: { pools: { hp: { value: 0 } }, conditions: ["unconscious"] } };
const tended = (await narratedRound(fight, { ...party, definition: aidRules.definition, live: lying as never }))!;
assert.equal(tended.party.find(({ name }) => name === "Bo")!.down, true);
const aided = writeToldRound(tended, `She kneels. [act: who="Ada" does="First aid" at="Bo"]`);
assert.match(aided.sheet, /who="Bo" op="track" track="[^"]+" to="3"/u);

// What an attack shoots leaves the bag, never more than was in it.
const shooting = structuredClone(round);
shooting.party[0]!.actions = [{ ...blow, label: "Bow", shoots: { item: "Arrows", per: 1, held: 2 } }];
const act = '[act: who="Ada" does="Bow"]';
assert.match(
  writeToldRound(shooting, `${act} ${act} ${act}`).content,
  /\[inventory: action="remove" item="Arrows" count="2" who="Ada"\]/u,
);
console.log("narrated round: ok");
