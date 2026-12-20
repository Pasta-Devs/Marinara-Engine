/**
 * A ruleset sheet outside a game:
 *
 *   - The library's sheet shows what it has to spend at its most (spell slots, ki), from the same
 *     pools a game's sheet starts with.
 */
import assert from "node:assert/strict";
import {
  defaultRulesetSheetBuild,
  listRulesetLivePools,
  parseRulesetDefinition,
} from "../../../packages/shared/src/index.js";
import { fiveEText } from "../fixtures/ruleset-harness.js";

// ── The pools a sheet has, at their most ──
{
  const parsed = parseRulesetDefinition(JSON.parse(fiveEText));
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.issues.join("; "));
  const build = defaultRulesetSheetBuild(parsed.definition);
  build.fields = { ...build.fields, hp_max: 31 };
  const hp = listRulesetLivePools(parsed.definition, build).find((pool) => pool.key === "hp");
  assert.equal(hp?.max, 31, "hit points at their most");
}

console.log("Ruleset library sheet: pools at their most outside a game.");
