import { rulesetKeptBuild } from "../rulesets/plan-memo.js";
import type { RulesetCombatant, RulesetEncounterState } from "./types.js";

/** A fighter without their sheet's build, for copying everything else. */
function unbuilt(one: RulesetCombatant): RulesetCombatant {
  return one.sheet ? { ...one, sheet: { ...one.sheet, build: null as unknown as typeof one.sheet.build } } : one;
}

/** A copy of one fighter to change, sharing their sheet's build (see `copyRulesetEncounter`). */
export function copyRulesetCombatant(one: RulesetCombatant): RulesetCombatant {
  const copy = structuredClone(unbuilt(one));
  if (one.sheet) copy.sheet!.build = rulesetKeptBuild(one.sheet.build);
  return copy;
}

/** A copy of a fight to change. The sheets' builds are shared with the original: nothing in a fight writes into one (what
 *  changes is the sheet's `live`), they are the bulk of a fighter, and a build kept as one object is recognized without
 *  being read through again. */
export function copyRulesetEncounter(state: RulesetEncounterState): RulesetEncounterState {
  const copy = structuredClone({ ...state, combatants: state.combatants.map(unbuilt) });
  for (const [index, one] of state.combatants.entries())
    if (one.sheet) copy.combatants[index]!.sheet!.build = rulesetKeptBuild(one.sheet.build);
  return copy;
}
