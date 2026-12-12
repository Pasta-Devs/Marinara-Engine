/**
 * A ruleset sheet outside a game (playtest of 2026-10-23):
 *
 *   - The library's sheet shows what it has to spend at its most (spell slots, ki), from the same
 *     pools a game's sheet starts with.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  defaultRulesetSheetBuild,
  listRulesetLivePools,
  parseRulesetDefinition,
} from "../../../packages/shared/src/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const readSource = (path: string) => readFileSync(join(root, path), "utf8");

// ── The pools a sheet has, at their most ──
{
  const parsed = parseRulesetDefinition(JSON.parse(readSource("docs/development/ruleset-5e-2014.example.json")));
  assert.ok(parsed.ok, parsed.ok ? "" : parsed.issues.join("; "));
  const build = defaultRulesetSheetBuild(parsed.definition);
  build.fields = { ...build.fields, hp_max: 31 };
  const hp = listRulesetLivePools(parsed.definition, build).find((pool) => pool.key === "hp");
  assert.equal(hp?.max, 31, "hit points at their most");
}

console.log("Ruleset library sheet: pools at their most outside a game.");
