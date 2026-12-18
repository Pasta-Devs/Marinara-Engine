// A ruleset's gathering lines and recipes (Capability API 1.870), read for the world map: which loot table a
// gathering spot rolls, and what the party can make at a camp or a workshop. The rolling is the loot tables'
// own (`rollRulesetLootTable`); what a gathered or made thing does is its item's `use`.

import type {
  RULESET_GATHER_KINDS,
  RULESET_RECIPE_STATIONS,
  RULESET_WILD_HABITATS,
  RulesetDefinition,
} from "../../schemas/ruleset.schema.js";

type Habitat = (typeof RULESET_WILD_HABITATS)[number];
type GatherKind = (typeof RULESET_GATHER_KINDS)[number];
type Station = (typeof RULESET_RECIPE_STATIONS)[number];
export type RulesetRecipe = NonNullable<NonNullable<RulesetDefinition["items"]>["recipes"]>[number];

/** The loot table a gathering spot of this kind on this land rolls: the first line that fits it. None when
 *  no line does (the spot gives Game Mode's own plain things) or the line's table is gone. */
export function rulesetGatherTable(
  definition: RulesetDefinition,
  habitat: Habitat,
  kind: GatherKind,
): string | undefined {
  const items = definition.items;
  const line = items?.gathering?.find(
    (each) => each.habitats.includes(habitat) && (!each.kinds || each.kinds.includes(kind)),
  );
  return line && items?.lootTables?.some((table) => table.id === line.table) ? line.table : undefined;
}

/** The recipes the party can make at a station, in the ruleset's order. */
export function rulesetRecipesAt(definition: RulesetDefinition, station: Station): RulesetRecipe[] {
  return (definition.items?.recipes ?? []).filter((recipe) => recipe.station === station);
}

/** Whether the party holds every input of a recipe, by item ref and how many it holds of it. An item named
 *  on two input lines needs both counts together. */
export function rulesetRecipeReady(recipe: RulesetRecipe, held: (item: string) => number): boolean {
  const needs = new Map<string, number>();
  for (const part of recipe.inputs) needs.set(part.item, (needs.get(part.item) ?? 0) + part.count);
  return [...needs].every(([item, count]) => held(item) >= count);
}
