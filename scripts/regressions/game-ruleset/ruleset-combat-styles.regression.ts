/** Capability API 1.379: a ruleset names the combat styles its games may play (`combat.styles`). The
 *  list reads and is checked, the helpers allow, refuse and fall back as the docs say, the gate asks
 *  for 1.379, and the wizard, the settings, the game surface and the server all go through it. */
import assert from "node:assert/strict";
import {
  BUILT_IN_GAME_COMBAT_STYLES,
  gameCombatStyleInPlay,
  narratedFightOn,
  parseRulesetDefinition,
  rulesetAllowsCombatStyle,
  rulesetCombatStyle,
  rulesetCombatStyles,
} from "../../../packages/shared/src/index.js";
import {
  fiveEText as baseText,
  getCapabilityPackageInstallIssue,
  manifest,
  parsed as parse,
} from "../fixtures/ruleset-harness.js";
import { readPublishedRulesetSchema } from "../fixtures/ruleset-schema.js";

const fixture = (styles?: unknown) => {
  const doc = JSON.parse(baseText) as Record<string, any>;
  if (styles !== undefined) doc.combat.styles = styles;
  return doc;
};
const issuesOf = (doc: unknown) => {
  const result = parseRulesetDefinition(doc);
  return result.ok ? "" : result.issues.join("; ");
};

// ── The list ──
const open = parse(fixture());
const tactical = parse(fixture(["tactical"]));
const registered = parse(fixture(["hex-board", "tactical"]));
assert.equal(open.combat?.styles, undefined);
assert.deepEqual(tactical.combat?.styles, ["tactical"]);
assert.match(issuesOf(fixture(["tactical", "tactical"])), /Duplicate combat style "tactical"/);
assert.notEqual(issuesOf(fixture([])), "", "an empty list says nothing and is refused");
assert.equal(
  issuesOf(fixture(["classic", "Tactical"])),
  "combat.styles.1: Invalid string: must match pattern /^[a-z][a-z0-9_-]{0,47}$/",
  "only the lower-case ID check fails",
);
assert.match(
  issuesOf(fixture(["hex-board"])),
  /Also list classic or tactical \(or narrated\), for a client/,
  "a list of registered styles only could leave a client with nothing it may draw",
);
const eightStyles = ["classic", ...Array.from({ length: 7 }, (_, index) => `style-${index}`)];
assert.deepEqual(parse(fixture(eightStyles)).combat?.styles, eightStyles, "exactly eight styles are accepted");
assert.equal(
  issuesOf(fixture([...eightStyles, "style-7"])),
  "combat.styles: Too big: expected array to have <=8 items",
  "only the nine-item length check fails",
);

// The published JSON Schema says what the refinement does: each style once, one of them built in.
const findCombatStyles = (node: unknown): Record<string, unknown> | undefined => {
  if (!node || typeof node !== "object") return undefined;
  const properties = (node as { properties?: Record<string, Record<string, unknown>> }).properties;
  if (properties?.styles && properties.distance) return properties.styles;
  for (const child of Object.values(node)) {
    const found = findCombatStyles(child);
    if (found) return found;
  }
  return undefined;
};
const publishedStyles = findCombatStyles(readPublishedRulesetSchema());
assert.equal(publishedStyles?.uniqueItems, true);
assert.deepEqual(publishedStyles?.contains, { enum: [...BUILT_IN_GAME_COMBAT_STYLES] });

// ── The helpers ──
assert.equal(rulesetCombatStyles(open), null, "no list allows every style");
assert.equal(rulesetCombatStyles(null), null);
assert.equal(rulesetAllowsCombatStyle(open, "classic"), true);
assert.equal(rulesetAllowsCombatStyle(tactical, "tactical"), true);
assert.equal(rulesetAllowsCombatStyle(tactical, "classic"), false);
assert.equal(rulesetAllowsCombatStyle(tactical, undefined), false, "a game that names no style plays classic");
assert.equal(rulesetCombatStyle(open, "classic"), "classic");
assert.equal(rulesetCombatStyle(open, undefined), "classic");
assert.equal(rulesetCombatStyle(null, "hex-board"), "hex-board", "no ruleset leaves the pick alone");
assert.equal(rulesetCombatStyle(tactical, "classic"), "tactical", "a style left out plays the first listed");
assert.equal(rulesetCombatStyle(tactical, null), "tactical");
assert.equal(rulesetCombatStyle(registered, "classic"), "hex-board");
assert.equal(
  rulesetCombatStyle(registered, "classic", ["classic", "tactical"]),
  "tactical",
  "a client without the registered style plays the first listed one it has",
);
assert.equal(
  rulesetCombatStyle(registered, "classic", ["classic"]),
  "tactical",
  "a client that has no listed style it registered plays the first built-in one listed, never classic",
);
// Whatever a client has registered, the style it plays is one the ruleset lists and one it can draw.
for (const known of [["classic", "tactical"], ["classic", "tactical", "hex-board"], ["classic"]]) {
  for (const saved of ["classic", "tactical", "hex-board", undefined]) {
    const played = rulesetCombatStyle(registered, saved, known);
    assert.ok(registered.combat!.styles!.includes(played), `${saved} on ${known} plays a listed style`);
    assert.ok(known.includes(played) || played === "tactical", `${saved} on ${known} plays a style the client draws`);
  }
}

// Choose Your Action runs on Marinara's own classes: no ruleset plays it, whatever its list says.
assert.equal(rulesetAllowsCombatStyle(open, "cya"), false);
assert.equal(rulesetCombatStyle(open, "cya"), "classic");
assert.ok(rulesetAllowsCombatStyle(null, "cya", { marinara: true }) && !rulesetAllowsCombatStyle(null, "cya"));

// ── Narrated (#11583, 1.878): offered only where it is listed, by the same rule ──
const narratedOnly = parse(fixture(["narrated"]));
const withNarrated = parse(fixture(["tactical", "narrated"]));
assert.equal(rulesetAllowsCombatStyle(open, "narrated"), true);
assert.equal(rulesetAllowsCombatStyle(withNarrated, "narrated"), true);
assert.equal(rulesetAllowsCombatStyle(tactical, "narrated"), false);
assert.equal(rulesetCombatStyle(tactical, "narrated"), "tactical", "a ruleset that leaves it out plays its own");
assert.equal(rulesetCombatStyle(narratedOnly, "classic", [...BUILT_IN_GAME_COMBAT_STYLES]), "narrated");

// The style a game's fight plays: a fight keeps the one it started with, the next takes the saved choice.
const narratedFight = {
  gameActiveState: "combat",
  gameCombatState: { party: [], enemies: [], combatStyle: "narrated" },
  gameCombatStyle: "classic",
};
assert.equal(narratedFightOn(narratedFight), true);
assert.equal(gameCombatStyleInPlay(narratedFight, null), "narrated");
assert.equal(gameCombatStyleInPlay({ ...narratedFight, gameActiveState: "exploration" }, null), "classic");
assert.equal(narratedFightOn({ ...narratedFight, gameActiveState: "exploration" }), false);
assert.equal(gameCombatStyleInPlay({ gameSetupConfig: { combatStyle: "narrated" } }, null), "narrated");
assert.equal(gameCombatStyleInPlay({ gameCombatStyle: "narrated" }, tactical), "tactical");
assert.equal(
  gameCombatStyleInPlay(
    { ...narratedFight, gameCombatState: { combatStyle: "classic" }, gameCombatStyle: "narrated" },
    null,
  ),
  "classic",
  "a battle on a screen keeps its screen when the player picks Narrated for the next",
);

// ── The gate ──
const gate = /capabilityApi 1\.379 or newer/;
const issueAt = (minor: number, doc: unknown) =>
  getCapabilityPackageInstallIssue(manifest(minor) as never, doc as never, undefined as never) ?? "";
assert.doesNotMatch(issueAt(378, fixture()), gate, "the example asks for nothing new");
assert.match(issueAt(378, fixture(["tactical"])), gate);
assert.doesNotMatch(issueAt(778, fixture(["tactical"])), gate);
const narratedGate = /only built-in combat style is narrated .*capabilityApi 1\.878 or newer/;
assert.match(issueAt(877, fixture(["narrated"])), narratedGate, "an older Engine refuses a list it knows nothing of");
assert.doesNotMatch(issueAt(877, fixture(["tactical", "narrated"])), narratedGate);
assert.doesNotMatch(issueAt(878, fixture(["narrated"])), narratedGate);

console.log("Ruleset combat styles: the list, the fallbacks and the gate.");
