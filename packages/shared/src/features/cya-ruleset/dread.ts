// What seeing too much does to somebody's mind: the same rules in a fight and out of one.
import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import type { CyaUnit } from "../cya-combat/types.js";
import type { RulesetLiveState } from "../rulesets/live-state.js";
import { CyaFighters, cyaThrowOf, fighterData, type CyaSheet } from "./fighters.js";
import { createSkillCheckTagRegex, readGmTagAttributes } from "../../utils/skill-check-tag.js";
import { throwCya } from "./throws.js";

/** The limits a loss has now reached, put on the sheet: what each says, by its first condition. */
export function reachDreadLimits(fighters: CyaFighters, unit: CyaUnit): Array<{ label: string; text?: string }> {
  const live = fighters.live(unit);
  if (!live) return [];
  const at = (id: string) => live.tracks.find((one) => one.id === id)?.value ?? 0;
  const reached: Array<{ label: string; text?: string }> = [];
  for (const limit of fighters.cya.dread?.limits ?? []) {
    const value = at(limit.track);
    const over = limit.part ? value > 0 && value >= at(limit.part.of) * limit.part.share : value <= limit.falls!;
    if (!over) continue;
    const fresh = limit.conditions.filter((id) => fighters.hold(unit, id, true));
    for (const [state, to] of Object.entries(limit.states ?? {}))
      fighters.sheet(unit, { op: "state", state, value: to });
    if (fresh.length)
      reached.push({ label: fighters.conditionLabel(fresh[0]!), ...(limit.text ? { text: limit.text } : {}) });
  }
  return reached;
}

/**
 * A loss on the save of `dread` made outside a fight: a mind that breaks has its bout there and then, for the Game
 * Master to play. Null for a loss that comes to nothing more, or a ruleset without such rules.
 */
export function rulesetDreadTaken(
  definition: RulesetDefinition,
  sheet: CyaSheet,
  live: RulesetLiveState,
  lost: number,
  roll: (sides: number) => number,
): { live: RulesetLiveState; said: string[] } | null {
  const { cya } = definition;
  if (!cya?.dread || lost <= 0) return null;
  const unit: CyaUnit = { id: "one", name: "", side: "party", run: "player", meters: [], marks: [] };
  fighterData(unit).live = live;
  const fighters = new CyaFighters(definition, cya, { one: sheet });
  const said: string[] = [];
  const { breaks } = cya.dread;
  if (breaks && lost >= breaks.at) {
    const of = breaks.check && fighters.choices(unit, breaks.check)[0];
    const thrown = of && throwCya(definition, { ...cyaThrowOf(of) }, roll);
    const breaksNow = !thrown || thrown.success === (breaks.on === "success");
    const check = thrown ? `${thrown.label} ${thrown.total}: ` : "";
    if (breaksNow) {
      const bout = breaks.bouts[roll(breaks.bouts.length) - 1]!;
      for (const id of breaks.conditions ?? []) fighters.hold(unit, id, true);
      for (const [state, value] of Object.entries(breaks.states ?? {}))
        fighters.sheet(unit, { op: "state", state, value });
      const named = breaks.conditions?.length ? `${fighters.conditionLabel(breaks.conditions[0]!)}, ` : "";
      said.push(`${check}${named}${bout.label}. ${bout.text}`);
    } else if (check) said.push(`${check}the mind holds`);
  }
  for (const one of reachDreadLimits(fighters, unit)) said.push(one.text ? `${one.label}. ${one.text}` : one.label);
  // (a state or a counter that has moved is kept, whether or not there is anything to say of it)
  const now = fighterData(unit).live;
  return said.length || now !== live ? { live: (now ?? {}) as RulesetLiveState, said } : null;
}

/**
 * Who rolled the save of `dread` on this page of the story, by the name the roll gives. A roll that names nobody is the
 * player's own, given as null. The fight that begins there does not ask them for the same sight again.
 */
export function rulesetDreadFaced(definition: RulesetDefinition, page: string): Array<string | null> {
  const id = definition.cya?.dread?.save;
  if (!id) return [];
  const label = definition.sheet.saves.find((one) => one.id === id)?.label;
  const names = new Set([id, label].flatMap((one) => (one ? [one.toLowerCase()] : [])));
  return [...page.matchAll(createSkillCheckTagRegex())].flatMap((match) => {
    const said = new Map(
      readGmTagAttributes(match[1]!).map((one) => [one.key.toLowerCase(), one.rawValue.replace(/^['"]|['"]$/gu, "")]),
    );
    // (only a roll that was thrown: the bare request has no result yet)
    if (!said.has("result") || !names.has((said.get("skill") ?? "").trim().toLowerCase())) return [];
    return [said.get("who")?.trim() || null];
  });
}
