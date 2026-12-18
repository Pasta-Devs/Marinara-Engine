// A ruleset's supplies (Capability API 1.873), read for the world map: what the party carries and uses up out on
// the land, how many of it a stretch of travel, a rest or the dark takes, and what running out does. The Engine
// keeps the count of each supply's items in the party's inventory; these helpers only do the sums.

import type {
  RULESET_SUPPLY_OUTS,
  RULESET_SUPPLY_USES,
  RULESET_WILD_HABITATS,
  RulesetDefinition,
} from "../../schemas/ruleset.schema.js";

type Habitat = (typeof RULESET_WILD_HABITATS)[number];
type SupplyUse = (typeof RULESET_SUPPLY_USES)[number];
export type RulesetSupplyOut = (typeof RULESET_SUPPLY_OUTS)[number];
export type RulesetSupply = NonNullable<NonNullable<RulesetDefinition["items"]>["supplies"]>[number];

/** The ruleset's supplies used on one occasion, in its order; all of them when no use is named. */
export function rulesetSupplies(definition: RulesetDefinition, use?: SupplyUse): RulesetSupply[] {
  return (definition.items?.supplies ?? []).filter((supply) => !use || supply.use === use);
}

/** Whether a travel means is fed by a vehicle's supply: its name holds one of the supply's words, whole. */
export function rulesetSupplyFeeds(supply: RulesetSupply, means: string): boolean {
  const words = new Set(
    means
      .toLowerCase()
      .split(/[^a-z-]+/)
      .filter(Boolean),
  );
  return (supply.vehicles ?? []).some((word) => words.has(word));
}

/** How many of a supply one occasion takes: `units` days, rests, hours of dark or map cells (spread by the
 *  supply's `every`, rounded up), times the members or vehicles it is counted for, times `harsh` on its
 *  lands. A kept supply is held, not used: this is then how many the party must hold. */
export function rulesetSupplyNeed(
  supply: RulesetSupply,
  at: { units: number; members: number; vehicles?: number; habitat?: Habitat },
): number {
  if (at.units <= 0) return 0;
  const heads = supply.per === "member" ? Math.max(0, at.members) : supply.per === "vehicle" ? (at.vehicles ?? 1) : 1;
  // `every` spreads only the dark's hours and a vehicle's cells; a day or a rest is one use each.
  const every = supply.use === "dark" || supply.use === "distance" ? (supply.every ?? 1) : 1;
  const uses = supply.kept ? 1 : Math.ceil(at.units / every);
  const harsh = supply.harsh && at.habitat && supply.harsh.habitats.includes(at.habitat) ? supply.harsh.times : 1;
  return uses * heads * supply.count * harsh;
}

/** How many of a supply the party holds: any of its items, one each (an item listed twice counts once). */
export function rulesetSupplyHeld(supply: RulesetSupply, held: (item: string) => number): number {
  return [...new Set(supply.items)].reduce((sum, item) => sum + Math.max(0, held(item)), 0);
}

/** What going short of a supply does after `short` uses without it (counting this one): its effects at once,
 *  and its condition once more than `after` uses have gone short. */
export function rulesetSupplyShort(
  supply: RulesetSupply,
  short: number,
): { effects: RulesetSupplyOut[]; condition?: string } {
  if (short <= 0) return { effects: [] };
  const condition = supply.out.puts !== undefined && short > supply.out.after ? supply.out.puts : undefined;
  return condition ? { effects: [...supply.out.effects], condition } : { effects: [...supply.out.effects] };
}
