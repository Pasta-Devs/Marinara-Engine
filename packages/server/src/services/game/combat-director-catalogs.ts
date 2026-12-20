// The ruleset catalogs a directed fight reads: the party's own rows, the bestiary, and the lists the Game Master's
// invented sheets fill.
import {
  rulesetBestiarySheetCatalogIds,
  rulesetUninventedLists,
  type RulesetCatalogEntriesById,
  type RulesetDefinition,
} from "@marinara-engine/shared";
import { loadRulesetCatalogEntries } from "./ruleset-catalog.service.js";
import { logger } from "../../lib/logger.js";

/** The creatures a fight may meet, and the catalogs their sheets read their lists out of. A creature
 *  described by a sheet takes its spells or tricks from the ruleset's other catalogs, the way a
 *  character does, so those are loaded too; a bestiary with no sheets in it loads nothing more. A
 *  Game Master's invented sheet names its rows rather than marking them, so every catalog feeding a
 *  list one of those fills is loaded for it as well. */
export async function loadBestiary(
  packageId: string | null,
  definition: RulesetDefinition,
  proposedLists: ReadonlySet<string>,
): Promise<RulesetCatalogEntriesById> {
  const creatures = await loadFightCatalogs(packageId, definition, (c) => c.holds === "creatures");
  const marked = new Set(rulesetBestiarySheetCatalogIds(definition, creatures));
  // A proposal that sets fields reads them off the entries that set them (a class), whatever list
  // those feed (an invented Cleric 5 never loaded the classes catalog), so
  // every catalog of rows is loaded for it.
  const wanted = (c: NonNullable<RulesetDefinition["catalogs"]>[number]) =>
    marked.has(c.id) ||
    (c.feeds ?? []).some((list) => proposedLists.has(list)) ||
    (proposedLists.has(RULESET_PROPOSED_FIELDS) && c.holds !== "items" && c.holds !== "creatures");
  if (marked.size === 0 && proposedLists.size === 0) return creatures;
  return { ...creatures, ...(await loadFightCatalogs(packageId, definition, wanted)) };
}

/** Among `proposedSheetLists`: some proposal sets fields, so the entries that set them are wanted. No
 *  list id has a colon in it. */
const RULESET_PROPOSED_FIELDS = ":fields";

/** The lists the Game Master's invented sheets fill, read off the raw proposals: which catalogs a
 *  fight needs is decided before any proposal is parsed. Every list a creature CHOOSES from is among
 *  them too, whether a proposal wrote it or not, because its open choices are filled from there. */
export function proposedSheetLists(
  definition: RulesetDefinition,
  enemies: ReadonlyArray<{
    proposed?: unknown;
    attacks?: ReadonlyArray<{ reaction?: unknown; kind?: unknown; spell?: unknown }>;
    /** The Game Master's own skills, which become its attacks: one not an attack is a kind. */
    skills?: ReadonlyArray<{ reaction?: unknown; type?: unknown; spell?: unknown }>;
  }>,
): Set<string> {
  const lists = new Set<string>();
  const hasClosedLists = rulesetUninventedLists(definition).size > 0;
  for (const given of enemies) {
    // Read as the fight reads them (a Cult Healer written with skills had
    // no class list loaded, so its Cure Wounds was dropped as beyond its sheet).
    const enemy = {
      ...given,
      attacks: [
        ...(given.attacks ?? []),
        ...(given.skills ?? []).map((skill) => ({
          reaction: skill.reaction,
          kind: skill.type !== "attack" ? skill.type : undefined,
          spell: skill.spell,
        })),
      ],
    };
    // A reaction it was given by name may be an entry of the ruleset's own (a Counterspell that is a
    // spell), read off whichever list that entry's catalog feeds; and so may a spell or a feature
    // written beside the attacks of one with no sheet, which it is given a sheet for, with a class.
    // One written with numbers and no sheet is given one as well.
    const proposed = enemy.proposed as { sheet?: { lists?: unknown }; actions?: unknown } | undefined;
    const sheet = proposed?.sheet;
    const sheetless = sheet === undefined && !!enemy.attacks?.some((attack) => attack.kind || attack.spell);
    // The director checks numeric actions against closed entries even without a spell hint.
    // It needs the open lists too, since an open entry can have the same name.
    const checkNames =
      hasClosedLists &&
      ((Array.isArray(proposed?.actions) && proposed.actions.length > 0) || (!!sheet && enemy.attacks.length > 0));
    if (sheetless || checkNames || enemy.attacks?.some((attack) => attack.reaction))
      for (const list of definition.sheet.lists) lists.add(list.id);
    if (sheetless) {
      lists.add(RULESET_PROPOSED_FIELDS);
      for (const catalog of definition.catalogs ?? [])
        if (catalog.holds !== "items" && catalog.holds !== "creatures")
          for (const list of catalog.feeds ?? []) lists.add(list);
    }
    if (!sheet || typeof sheet !== "object") continue;
    if (sheet.lists && typeof sheet.lists === "object") for (const id of Object.keys(sheet.lists)) lists.add(id);
    // A level it gives itself is read off the entry that sets it (a class), which may set more.
    const fields = (sheet as { fields?: unknown }).fields;
    // A parsed catalog of rows says so (`holds: "rows"`), so it is told apart from items and creatures.
    // One with rows and no fields may be given a class to cast them, so it
    // reads them too.
    const rows = sheet.lists && typeof sheet.lists === "object" && Object.keys(sheet.lists).length > 0;
    if (rows || (fields && typeof fields === "object" && Object.keys(fields).length > 0)) {
      lists.add(RULESET_PROPOSED_FIELDS);
      for (const catalog of definition.catalogs ?? [])
        if (catalog.holds !== "items" && catalog.holds !== "creatures")
          for (const list of catalog.feeds ?? []) lists.add(list);
    }
    // Not a list closed to invented opponents, whose open choices are never filled.
    for (const source of definition.combat?.abilities ?? [])
      if (source.onlyWhen && source.invented !== false) lists.add(source.list);
  }
  return lists;
}

/** The catalogs this fight needs: the ones the party's own rows came from, and every bestiary the
 *  ruleset ships. A catalog that cannot be read is logged and left out, which costs an ability its
 *  price or an opponent its stat block rather than costing the battle. */
export async function loadFightCatalogs(
  packageId: string | null,
  definition: RulesetDefinition,
  wanted: (catalog: NonNullable<RulesetDefinition["catalogs"]>[number]) => boolean,
): Promise<RulesetCatalogEntriesById> {
  const catalogs: RulesetCatalogEntriesById = {};
  for (const catalog of definition.catalogs ?? []) {
    if (!wanted(catalog)) continue;
    try {
      const read = await loadRulesetCatalogEntries(packageId, definition, catalog);
      if (read.ok) catalogs[catalog.id] = read.entries;
      else
        logger.warn(
          "[game/combat:ruleset] Catalog %s of %s could not be read: %s",
          catalog.id,
          definition.id,
          read.issues.slice(0, 3).join("; "),
        );
    } catch (error) {
      logger.warn(error, "[game/combat:ruleset] Could not read catalog %s of %s", catalog.id, definition.id);
    }
  }
  return catalogs;
}
