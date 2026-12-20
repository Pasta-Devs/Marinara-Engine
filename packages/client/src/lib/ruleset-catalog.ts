// The decidable half of the ruleset catalog picker and of Refresh from ruleset: which filter options
// a catalog offers, what a filter starts on, what the sheet already holds, what a selection would
// cost each list, which picked rows the ruleset has newer text for, and the one-line reading of an
// entry's mechanics. None of it needs React, so the client-lane regression checks it directly.
//
// Nothing here knows a system by name: every word comes from a localization key or from the
// ruleset's own labels, and every value comes from the catalog file.
import {
  catalogEntryHiddenByLayers,
  catalogRowRef,
  rowsFromCatalogEntry,
  rulesetListRowIssues,
  rulesetValueRefLabel,
  RULESET_CATALOG_ROW_KEY,
  type RulesetCatalogEntry,
  type RulesetCatalogEntryRow,
  type RulesetCatalogFilter,
  type RulesetCatalogHeader,
  type RulesetCatalogMechanics,
  type RulesetDefinition,
  type RulesetLayerOptions,
  type RulesetList,
  type RulesetListColumn,
  type RulesetSheetBuild,
  type RulesetValueRef,
  sheetFieldMatchTexts,
  rulesetPutsFacts,
  rulesetPutsOnSuccess,
  type RulesetPutsFact,
} from "@marinara-engine/shared";
import type { TFunction } from "i18next";
import { rulesetPoolGroupLabel } from "./ruleset-sheet-view";
import { rulesetConditionName } from "./ruleset-condition-name";

/** Moved to shared so a fight holds an invented creature to the same match the picker opens on. */
export { sheetFieldMatchTexts } from "@marinara-engine/shared";

type Scalar = number | string | boolean;
export type CatalogListRow = Record<string, Scalar>;

/** What a filter's select holds while nothing is chosen. A catalog value is never empty, so this
 *  can never collide with one, even when a ruleset offers a literal "Any". */
export const CATALOG_FILTER_ANY = "";

/** How many rows the picker draws before it asks the user to narrow the search instead. A catalog
 *  may hold two thousand entries, and a list that long is neither readable nor cheap to render. */
export const CATALOG_VISIBLE_LIMIT = 200;

function compare(left: string, right: string): number {
  return left.localeCompare(right, "en");
}

/** What one entry says for one filter, as the texts the picker shows and matches: every tag of a
 *  tags value, a number as its text, a non-empty string as itself. */
export function catalogEntryFilterTexts(entry: RulesetCatalogEntry, filterId: string): string[] {
  const value = entry.filters?.[filterId];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "number") return [String(value)];
  return typeof value === "string" && value ? [value] : [];
}

/** The distinct values the loaded entries actually carry for one declared filter. Derived from the
 *  entries rather than from the header, so a filter never offers a value nothing has. */
export function catalogFilterOptions(filter: RulesetCatalogFilter, entries: readonly RulesetCatalogEntry[]): string[] {
  const seen = new Set<string>();
  for (const entry of entries) {
    for (const text of catalogEntryFilterTexts(entry, filter.id)) seen.add(text);
  }
  const options = [...seen];
  // Numbers sort as numbers: a cost of 10 belongs after 9, not between 1 and 2.
  return filter.type === "number" ? options.sort((left, right) => Number(left) - Number(right)) : options.sort(compare);
}

/** The option a filter opens on: the sheet's own value when some entry carries it, "Any" otherwise.
 *  The match ignores case because a file and a sheet spell the same word differently often enough. */
export function catalogFilterStartValue(options: readonly string[], texts: readonly string[]): string {
  const wanted = texts.map((text) => text.trim().toLowerCase()).filter(Boolean);
  if (wanted.length === 0) return CATALOG_FILTER_ANY;
  return options.find((option) => wanted.includes(option.trim().toLowerCase())) ?? CATALOG_FILTER_ANY;
}

export type CatalogFilterView = {
  filter: RulesetCatalogFilter;
  options: string[];
  /** What the picker selects when it opens. The user can always change it. */
  start: string;
};

/** Every filter worth drawing, with its options and its starting value. A filter no loaded entry
 *  carries is dropped: a select whose only choice is "Any" filters nothing. */
export function catalogFilterViews(
  catalog: Pick<RulesetCatalogHeader, "filters">,
  entries: readonly RulesetCatalogEntry[],
  definition: RulesetDefinition,
  build: RulesetSheetBuild,
): CatalogFilterView[] {
  const views: CatalogFilterView[] = [];
  for (const filter of catalog.filters ?? []) {
    const options = catalogFilterOptions(filter, entries);
    if (options.length === 0) continue;
    const fieldId = filter.startFrom?.field;
    const field = fieldId ? definition.sheet.fields.find((entry) => entry.id === fieldId) : undefined;
    const texts = fieldId ? sheetFieldMatchTexts(field, build.fields[fieldId]) : [];
    views.push({ filter, options, start: catalogFilterStartValue(options, texts) });
  }
  return views;
}

/** Whether one entry passes one filter's current choice. An entry that carries no value for the
 *  filter is out once a value is chosen: it is not what the user asked for. */
export function catalogEntryMatchesFilter(
  entry: RulesetCatalogEntry,
  filter: RulesetCatalogFilter,
  chosen: string,
): boolean {
  if (chosen === CATALOG_FILTER_ANY) return true;
  const value = entry.filters?.[filter.id];
  if (value === undefined) return false;
  return Array.isArray(value) ? value.includes(chosen) : String(value) === chosen;
}

/** Search runs over what the picker shows: the entry's label and its one-line summary. */
export function catalogEntryMatchesSearch(entry: RulesetCatalogEntry, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return `${entry.label} ${entry.summary ?? ""}`.toLowerCase().includes(needle);
}

export function filterCatalogEntries(
  entries: readonly RulesetCatalogEntry[],
  views: readonly CatalogFilterView[],
  search: string,
  chosen: Readonly<Record<string, string>>,
): RulesetCatalogEntry[] {
  return entries.filter(
    (entry) =>
      catalogEntryMatchesSearch(entry, search) &&
      views.every((view) =>
        catalogEntryMatchesFilter(entry, view.filter, chosen[view.filter.id] ?? CATALOG_FILTER_ANY),
      ),
  );
}

/** The entries the picker may offer at all: everything the catalog holds, minus what the game's
 *  layers hide. It runs before the filters, so a filter never offers a value only a hidden entry
 *  carries, and the count of matches is the count of things that can actually be picked.
 *
 *  Only the PICKER is narrowed. Refresh from ruleset and the scaled columns read the catalog
 *  straight from the query, so a row the sheet already holds keeps working after a layer hides its
 *  entry: hidden means not offered, not gone. Outside a game there is no pin, no options are passed
 *  and nothing is hidden. */
export function visibleCatalogEntries(
  definition: Pick<RulesetDefinition, "layers">,
  options: RulesetLayerOptions | null | undefined,
  catalogId: string,
  entries: readonly RulesetCatalogEntry[],
): RulesetCatalogEntry[] {
  if (!options) return [...entries];
  return entries.filter((entry) => !catalogEntryHiddenByLayers(definition, options, catalogId, entry));
}

/** A stored sheet is read tolerantly, so a list the file holds as something other than rows reads
 *  as having none instead of throwing in the middle of the picker. */
function storedRows(lists: RulesetSheetBuild["lists"], listId: string): CatalogListRow[] {
  const rows: unknown = lists[listId];
  return Array.isArray(rows) ? (rows as CatalogListRow[]) : [];
}

/** Whether the sheet already holds a row this entry wrote, in any list the catalog feeds. Picking it
 *  again is allowed and adds another copy, so this only marks, it never blocks. */
export function catalogEntryAlreadyAdded(
  catalogId: string,
  entry: RulesetCatalogEntry,
  feeds: readonly string[],
  lists: RulesetSheetBuild["lists"],
): boolean {
  const ref = catalogRowRef(catalogId, entry.id);
  return feeds.some((listId) => storedRows(lists, listId).some((row) => row[RULESET_CATALOG_ROW_KEY] === ref));
}

export type CatalogAdditionTarget = {
  listId: string;
  label: string;
  /** Rows the list holds now. */
  current: number;
  /** Rows this selection would add. */
  adding: number;
  /** Rows the list could still take. */
  room: number;
};

export type CatalogAdditionPlan = {
  /** Only the lists that change, each with its full new rows, ready for one `commit({ lists })`. */
  lists: Record<string, CatalogListRow[]>;
  targets: CatalogAdditionTarget[];
  /** Entries left out because one of their rows does not fit the list it is meant for. */
  dropped: number;
  /** Labels of the lists this selection would push past `maxItems`. */
  full: string[];
};

/** What picking these entries would do to the sheet. The rows come from the shared
 *  `rowsFromCatalogEntry`, so the reserved mark is set exactly once and in one place, and each is
 *  checked with the shared `rulesetListRowIssues` against the list it would land in: the row editor
 *  must never be handed a value the ruleset itself would refuse. */
export function planCatalogAddition(
  definition: RulesetDefinition,
  catalogId: string,
  selected: readonly RulesetCatalogEntry[],
  lists: RulesetSheetBuild["lists"],
  /** Lists `hideWhen` hides on THIS sheet. They do not exist for this character, so a row meant for
   *  one is not written where nobody could see or remove it. */
  skipLists: ReadonlySet<string> = new Set(),
): CatalogAdditionPlan {
  const listById = new Map(definition.sheet.lists.map((list) => [list.id, list]));
  const next: Record<string, CatalogListRow[]> = {};
  let dropped = 0;

  for (const entry of selected) {
    // Built and declared rows run in step: `rowsFromCatalogEntry` maps one to one over `entry.rows`,
    // and the declared values are what the list's columns are checked against. An entry is added
    // whole or not at all: a knack without the limited-use row that belongs to it is half a knack.
    const all = rowsFromCatalogEntry(catalogId, entry);
    const fits = all.every((row, index) => {
      if (skipLists.has(row.list)) return true;
      const list = listById.get(row.list);
      const values = entry.rows?.[index]?.values;
      return Boolean(list && values && rulesetListRowIssues(list, values).length === 0);
    });
    const built = all.filter((row) => !skipLists.has(row.list));
    // An entry whose every row belongs to a hidden list would add nothing, which is left out too.
    if (!fits || built.length === 0) {
      dropped += 1;
      continue;
    }
    for (const row of built) {
      const rows = next[row.list] ?? [...storedRows(lists, row.list)];
      rows.push(row.row);
      next[row.list] = rows;
    }
  }

  const targets: CatalogAdditionTarget[] = [];
  const full: string[] = [];
  // The sheet's own list order, so the footer reads the way the editor does.
  for (const list of definition.sheet.lists) {
    const rows = next[list.id];
    if (!rows) continue;
    const current = storedRows(lists, list.id).length;
    const target = {
      listId: list.id,
      label: list.label,
      current,
      adding: rows.length - current,
      room: Math.max(0, list.maxItems - current),
    };
    targets.push(target);
    if (target.adding > target.room) full.push(list.label);
  }
  return { lists: next, targets, dropped, full };
}

// Refresh from ruleset

/** The column a row of this list is shown under: what the Game Master's sheet block prints it as,
 *  then the name a row pool is keyed by, then the list's first text column. The shared live-state
 *  reader chooses the same column for the same reasons and keeps its own copy of this private. */
function listNameColumn(definition: RulesetDefinition, list: RulesetList): string | undefined {
  return (
    definition.gm.sheetSummary.lists.find((entry) => entry.list === list.id)?.nameColumn ??
    list.pools?.nameColumn ??
    list.columns.find((column) => column.type === "text")?.id
  );
}

/**
 * The entry's value as text the column could really hold, or null when it is not comparable.
 *
 * Only text-like columns are ever compared. A number or a switch is where the player's own state
 * lives (prepared, proficient, a magic weapon's bonus, a maximum they set by hand) and there is no
 * stored base to merge against, so the ruleset's copy of it is never offered. A value the column
 * would refuse is left out too: a refresh must never write something the editor cannot then show.
 */
function refreshableText(column: RulesetListColumn, value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (column.type === "enum") return column.values.includes(value) ? value : null;
  if (column.type === "dice") return value.length <= 40 ? value : null;
  if (column.type === "text" || column.type === "longtext") return value.length <= column.maxLength ? value : null;
  return null;
}

/**
 * The entry's value for a column the row does NOT carry at all, whatever the column's type.
 *
 * The rule above exists because a number or a switch is where the player's own state lives and
 * overwriting it would throw away what they typed. A column the row has never had is not the
 * player's state: they have never seen it. A ruleset that ADDS a column (a weapon list that grows
 * a reach) could otherwise only reach an existing row by having the player delete it and pick it
 * again, which is a thing a package README should not have to say.
 *
 * Still held to what the column can hold, for the same reason as above: a refresh must never write
 * something the editor cannot then show.
 */
function refreshableNewValue(column: RulesetListColumn, value: unknown): string | number | boolean | null {
  if (typeof value === "number") return column.type === "number" && Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return column.type === "boolean" ? value : null;
  return refreshableText(column, value);
}

export type CatalogRefreshColumn = {
  columnId: string;
  label: string;
  /** What the sheet holds now. Empty when the row never carried the column. */
  current: string;
  /** What the ruleset says now, as text a reader can compare. */
  next: string;
  /** Exactly what applying writes. A string for every column the row already had; a number or a
   *  switch only ever for a column the row is GAINING. */
  value: string | number | boolean;
  /** True when the row does not carry this column at all, so the review can word it as something
   *  the row gained rather than as a change to what it holds. */
  added?: boolean;
};

export type CatalogRefreshRow = {
  listId: string;
  /** Where the row sits in the stored list. Unique inside one list, so a chosen row is keyed by it. */
  index: number;
  /** What to call the row while it is reviewed: the name the sheet shows it under, else the entry's. */
  name: string;
  columns: CatalogRefreshColumn[];
};

export type CatalogRefreshList = {
  listId: string;
  label: string;
  rows: CatalogRefreshRow[];
};

/**
 * Which picked rows the ruleset now has different text for, list by list.
 *
 * A row is lined up with the entry row it was copied from by position among the rows carrying the
 * same mark in that list, which only holds while the sheet still has as many of them as the entry
 * writes. Otherwise the only safe reading is an entry with a single row for the list: any other
 * pairing would be a guess, and a guess here rewrites somebody's character. A row whose entry the
 * catalog no longer has is skipped, silently: nothing is known about it any more.
 */
export function planCatalogRefresh(
  definition: RulesetDefinition,
  catalogId: string,
  entries: readonly RulesetCatalogEntry[],
  lists: RulesetSheetBuild["lists"],
): CatalogRefreshList[] {
  const byRef = new Map<string, RulesetCatalogEntry>();
  for (const entry of entries) byRef.set(catalogRowRef(catalogId, entry.id), entry);
  if (byRef.size === 0) return [];

  const plans: CatalogRefreshList[] = [];
  for (const list of definition.sheet.lists) {
    const rows = storedRows(lists, list.id);
    if (rows.length === 0) continue;
    const columnById = new Map(list.columns.map((column) => [column.id, column]));
    const nameColumn = listNameColumn(definition, list);

    // Where this catalog's rows sit in this list, gathered per entry.
    const marked = new Map<string, number[]>();
    rows.forEach((row, index) => {
      const ref = row?.[RULESET_CATALOG_ROW_KEY];
      if (typeof ref !== "string" || !byRef.has(ref)) return;
      const found = marked.get(ref);
      if (found) found.push(index);
      else marked.set(ref, [index]);
    });

    const refreshed: CatalogRefreshRow[] = [];
    for (const [ref, indexes] of marked) {
      const entry = byRef.get(ref)!;
      const entryRows = (entry.rows ?? []).filter((row) => row.list === list.id);
      const pairedWith = (position: number): RulesetCatalogEntryRow | undefined => {
        if (entryRows.length === indexes.length) return entryRows[position];
        return entryRows.length === 1 ? entryRows[0] : undefined;
      };
      indexes.forEach((index, position) => {
        const entryRow = pairedWith(position);
        const row = rows[index];
        if (!entryRow || !row) return;
        const columns: CatalogRefreshColumn[] = [];
        for (const [columnId, value] of Object.entries(entryRow.values)) {
          // A column the ruleset keeps itself follows the sheet, not the file, so it is never part
          // of a refresh: the editor already holds it at whatever this character's numbers say.
          if (entryRow.scaled && Object.hasOwn(entryRow.scaled, columnId)) continue;
          const column = columnById.get(columnId);
          if (!column) continue;
          // A column the row HAS is the rule above, unchanged: only text is compared, because the
          // number and the switch are the player's. Tested on the KEY, never on the value, so a
          // column holding 0, false or "" is a column the row has and stays the player's.
          const isNew = !Object.hasOwn(row, columnId);
          const next = isNew ? refreshableNewValue(column, value) : refreshableText(column, value);
          if (next === null) continue;
          const stored = row[columnId];
          if (stored === next) continue;
          columns.push({
            columnId,
            label: column.label,
            current: stored === undefined ? "" : String(stored),
            next: String(next),
            value: next,
            ...(isNew ? { added: true } : {}),
          });
        }
        if (columns.length === 0) return;
        const name = nameColumn ? row[nameColumn] : undefined;
        refreshed.push({
          listId: list.id,
          index,
          name: typeof name === "string" && name.trim() ? name : entry.label,
          columns,
        });
      });
    }

    if (refreshed.length === 0) continue;
    // The sheet's own row order, so the review reads down the list the way the editor draws it.
    refreshed.sort((left, right) => left.index - right.index);
    plans.push({ listId: list.id, label: list.label, rows: refreshed });
  }
  return plans;
}

/** The lists a refresh changes, each with its full new rows, ready for one `commit({ lists })`. Only
 *  the differing columns of the chosen rows are written, so everything else the row holds survives:
 *  the `_catalog` mark, the player's own numbers, and any column the entry does not set. */
export function applyCatalogRefresh(
  lists: RulesetSheetBuild["lists"],
  chosen: readonly CatalogRefreshRow[],
): Record<string, CatalogListRow[]> {
  const next: Record<string, CatalogListRow[]> = {};
  for (const chosenRow of chosen) {
    const rows = next[chosenRow.listId] ?? [...storedRows(lists, chosenRow.listId)];
    const current = rows[chosenRow.index];
    if (!current || typeof current !== "object") continue;
    const patched = { ...current };
    for (const column of chosenRow.columns) patched[column.columnId] = column.value;
    rows[chosenRow.index] = patched;
    next[chosenRow.listId] = rows;
  }
  return next;
}

// The mechanics line

const KIND_KEYS: Readonly<Record<RulesetCatalogMechanics["kind"], string>> = Object.freeze({
  attack: "game.ruleset.catalog.kind.attack",
  heal: "game.ruleset.catalog.kind.heal",
  buff: "game.ruleset.catalog.kind.buff",
  debuff: "game.ruleset.catalog.kind.debuff",
  utility: "game.ruleset.catalog.kind.utility",
  rider: "game.ruleset.catalog.kind.rider",
});

const SHAPE_KEYS: Readonly<Record<"burst" | "cone" | "line" | "box" | "wall", string>> = Object.freeze({
  burst: "game.ruleset.catalog.shape.burst",
  cone: "game.ruleset.catalog.shape.cone",
  line: "game.ruleset.catalog.shape.line",
  box: "game.ruleset.catalog.shape.box",
  wall: "game.ruleset.catalog.shape.wall",
});

const TARGET_KEYS: Readonly<Record<"self" | "ally" | "enemy" | "any", string>> = Object.freeze({
  self: "game.ruleset.catalog.targets.self",
  ally: "game.ruleset.catalog.targets.ally",
  enemy: "game.ruleset.catalog.targets.enemy",
  any: "game.ruleset.catalog.targets.any",
});

/** What each result of a save puts on, and at which number (1.860): "Success: Frightened 1; Failure:
 *  Frightened 2". What names no result goes on only a failed save once others name theirs, and says so.
 *  `w` puts the ruleset's own words in the player's language. */
export function rulesetPutsText(
  puts: readonly RulesetPutsFact[],
  t: TFunction,
  w: (english: string) => string = (english) => english,
): string {
  const byResult = puts.some(({ result }) => result);
  return puts
    .map(({ result, conditions }) => {
      const named = conditions
        .map(({ label, points }) => rulesetConditionName({ label: w(label), points }, t))
        .join(", ");
      if (result) return t("game.ruleset.catalog.mechanics.byResult", { result: w(result), conditions: named });
      return byResult ? t("game.ruleset.catalog.mechanics.onFailedSave", { conditions: named }) : named;
    })
    .join("; ");
}

const SAVE_KEYS: Readonly<Record<"none" | "half" | "negates" | "basic", string>> = Object.freeze({
  none: "game.ruleset.catalog.mechanics.saveNone",
  half: "game.ruleset.catalog.mechanics.saveHalf",
  negates: "game.ruleset.catalog.mechanics.saveNegates",
  basic: "game.ruleset.catalog.mechanics.saveBasic",
});

export type CatalogMechanicsLabels = {
  /** What a range or an area size is measured in, from the catalog header. */
  units: RulesetCatalogHeader["units"];
  /** Save id to the name the ruleset gives it. */
  saves: Readonly<Record<string, string>>;
  /** Live pool id, or pool group id, to the name the sheet shows. */
  pools: Readonly<Record<string, string>>;
  /** Action-economy budget id to the name the ruleset gives it, for the entries that hand a budget
   *  back or buy a standard action with one. Empty for a ruleset that resolves no combat. */
  budgets: Readonly<Record<string, string>>;
  /** The budget an entry spends when it names none: that of the abilities lists the catalog feeds,
   *  else the ruleset's first. Its label, for the price line (1.856). None where those lists differ: the price
   *  is then said without it. */
  defaultBudget?: string;
  /** A sheet value by the ruleset's own name, for an amount that adds one (1.83). */
  value?: (ref: RulesetValueRef) => string;
  /** Condition id to the name the sheet shows, for a cure that ends some (1.176). */
  conditions?: Readonly<Record<string, string>>;
  /** The name the sheet gives the wounded count a dying rule kept as a value raises (1.876), for a heal
   *  that leaves it alone. */
  wounded?: string;
  /** What an entry puts on by number and result (1.860), and whether a made save still puts something on. */
  puts?: (applies: RulesetCatalogMechanics["applies"]) => { facts?: RulesetPutsFact[]; onSuccess: boolean };
  /** The ruleset's own words (a damage type, a sense) in the player's language (1.806). */
  text?: (english: string) => string;
};

/** The ruleset's own names for everything a mechanics block can point at. A pool group has no label
 *  of its own, so its id is read as words, exactly as the in-game sheet heads its group with. */
export function catalogMechanicsLabels(
  definition: RulesetDefinition,
  catalog: Pick<RulesetCatalogHeader, "units" | "feeds">,
  /** The ruleset's translation of its own words, when the player reads another language. */
  text: (english: string) => string = (english) => english,
): CatalogMechanicsLabels {
  const saves: Record<string, string> = {};
  for (const save of definition.sheet.saves) saves[save.id] = text(save.label);
  const pools: Record<string, string> = {};
  for (const pool of definition.sheet.live.pools) {
    pools[pool.id] = text(pool.label);
    if (pool.group && !(pool.group in pools)) pools[pool.group] = text(rulesetPoolGroupLabel(pool.group));
  }
  const budgets: Record<string, string> = {};
  for (const budget of definition.combat?.economy.budgets ?? []) budgets[budget.id] = text(budget.label);
  const value = (ref: RulesetValueRef) => text(rulesetValueRefLabel(definition, ref).what);
  const conditions: Record<string, string> = {};
  for (const condition of definition.sheet.live.conditions) conditions[condition.id] = text(condition.label);
  const distance = catalog.units?.distance;
  const units = distance?.label
    ? { ...catalog.units, distance: { ...distance, label: text(distance.label) } }
    : catalog.units;
  // Lists that spend different budgets leave none to name (1.856).
  const spent = new Set(
    (definition.combat?.abilities ?? [])
      .filter((source) => catalog.feeds?.includes(source.list))
      .map((source) => source.budget),
  );
  const defaultBudget =
    spent.size > 1 ? undefined : budgets[[...spent][0] ?? definition.combat?.economy.budgets[0]?.id ?? ""];
  const dying = definition.combat?.dying;
  const woundedTrack = dying?.kind === "value" ? dying.wounded : undefined;
  const wounded = definition.sheet.live.tracks.find((track) => track.id === woundedTrack)?.label;
  const puts: CatalogMechanicsLabels["puts"] = (applies) => ({
    facts: rulesetPutsFacts(definition, applies),
    onSuccess: rulesetPutsOnSuccess(definition, applies),
  });
  return {
    units,
    saves,
    pools,
    budgets,
    ...(defaultBudget ? { defaultBudget } : {}),
    value,
    conditions,
    ...(wounded ? { wounded: text(wounded) } : {}),
    puts,
    text,
  };
}

/** Dice and a flat adjustment read as one die expression (`1d8+3`), which every system writes the
 *  same way, so there is nothing here to translate. */
function formatAmount(amount: { dice?: string; flat?: number } | undefined): string {
  if (!amount) return "";
  const { dice, flat } = amount;
  if (dice && flat !== undefined && flat !== 0) return `${dice}${flat > 0 ? "+" : "-"}${Math.abs(flat)}`;
  if (dice) return dice;
  return flat === undefined ? "" : String(flat);
}

/** One compact line saying what an entry does. Every word is a localization key or a label the
 *  ruleset itself wrote; the Engine does not act on any of it yet. */
export function formatCatalogMechanics(
  mechanics: RulesetCatalogMechanics,
  labels: CatalogMechanicsLabels,
  t: TFunction,
): string {
  const distance = (value: number) => {
    const unit = labels.units?.distance?.label;
    return unit ? t("game.ruleset.catalog.mechanics.distance", { value, unit }) : String(value);
  };
  const w = labels.text ?? ((english: string) => english);
  const words = (list: readonly string[]) => list.map(w).join(", ");
  const parts: string[] = [t(KIND_KEYS[mechanics.kind])];

  if (mechanics.check?.reroll) {
    parts.push(
      t(
        mechanics.check.reroll.mode === "once"
          ? "game.ruleset.catalog.mechanics.checkRerollOnce"
          : "game.ruleset.catalog.mechanics.checkRerollUntil",
        { value: mechanics.check.reroll.upTo },
      ),
    );
  }
  if (mechanics.check?.dice) parts.push(t("game.ruleset.catalog.mechanics.checkDice", { count: mechanics.check.dice }));
  if (mechanics.check?.successes) {
    parts.push(t("game.ruleset.catalog.mechanics.checkSuccesses", { count: mechanics.check.successes }));
  }
  if (mechanics.check?.threshold !== undefined) {
    parts.push(t("game.ruleset.catalog.mechanics.checkThreshold", { value: mechanics.check.threshold }));
  }

  if (mechanics.range !== undefined) {
    parts.push(
      mechanics.range === 0
        ? t("game.ruleset.catalog.mechanics.selfOrTouch")
        : mechanics.longRange !== undefined
          ? t("game.ruleset.catalog.mechanics.rangeLong", {
              distance: distance(mechanics.range),
              long: distance(mechanics.longRange),
            })
          : t("game.ruleset.catalog.mechanics.range", { distance: distance(mechanics.range) }),
    );
  }
  if (mechanics.area) {
    parts.push(
      t("game.ruleset.catalog.mechanics.area", {
        shape: t(SHAPE_KEYS[mechanics.area.shape]),
        distance: distance(mechanics.area.size),
      }),
    );
    // Or laid as a ring, as its caster chooses (1.177).
    if (mechanics.area.ring !== undefined) {
      parts.push(t("game.ruleset.catalog.mechanics.ringOf", { distance: distance(mechanics.area.ring) }));
    }
    // Set down several times at once (1.178).
    if (mechanics.area.copies !== undefined) {
      parts.push(t("game.ruleset.catalog.mechanics.copies", { count: mechanics.area.copies }));
    }
  }
  // A rider never reaches the menu, so its line is the only place a reader learns what it does: how
  // much it adds, of what, and how often. Without this the picker says only the word "Rider".
  if (mechanics.rider) {
    const added = formatAmount(mechanics.rider.amount);
    if (added) {
      parts.push(
        t("game.ruleset.catalog.mechanics.riderAmount", {
          amount: added,
          type: mechanics.rider.type ? w(mechanics.rider.type) : t("game.ruleset.catalog.mechanics.riderSameType"),
        }),
      );
    }
    parts.push(
      t(
        mechanics.rider.oncePer === "round"
          ? "game.ruleset.catalog.mechanics.riderOnceRound"
          : "game.ruleset.catalog.mechanics.riderOnceTurn",
      ),
    );
  }
  // What the 1.29 keys do is the whole point of the entries that carry them, and none of them
  // reaches the menu as its own row: an ability that costs no action, or hands one back, or lets
  // its holder Dash with a bonus action, would otherwise read as nothing but its kind.
  if (mechanics.free) parts.push(t("game.ruleset.catalog.mechanics.free"));
  // What one use spends where it is more than one (1.856). A price read off a list's column is not here.
  if (mechanics.actions !== undefined && mechanics.actions > 1) {
    const budget = (mechanics.budget && labels.budgets[mechanics.budget]) || labels.defaultBudget;
    parts.push(
      budget
        ? t("game.ruleset.catalog.mechanics.spendsMany", { count: mechanics.actions, budget })
        : t("game.ruleset.catalog.mechanics.spendsCount", { count: mechanics.actions }),
    );
  }
  for (const given of mechanics.gives ?? []) {
    parts.push(
      t("game.ruleset.catalog.mechanics.gives", {
        count: given.count,
        budget: labels.budgets[given.budget] ?? given.budget,
      }),
    );
  }
  if (mechanics.standard) {
    parts.push(
      t("game.ruleset.catalog.mechanics.standard", {
        actions: mechanics.standard.actions
          .map((action) => t(`game.combat.ruleset.standard.${action}`, { defaultValue: action }))
          .join(", "),
        budget: labels.budgets[mechanics.standard.budget] ?? mechanics.standard.budget,
      }),
    );
  }
  if (mechanics.targets) parts.push(t(TARGET_KEYS[mechanics.targets]));
  if (mechanics.friendlyFire) parts.push(t("game.ruleset.catalog.mechanics.friendlyFire"));
  if (mechanics.attackRoll) parts.push(t("game.ruleset.catalog.mechanics.attackRoll"));

  const declared = formatAmount(mechanics.amount);
  // What the sheet adds is named, not worked out: the catalog shows the entry, not anybody's sheet.
  const amount =
    declared && mechanics.amountAdd
      ? t("game.ruleset.catalog.mechanics.amountAdd", {
          amount: declared,
          value: labels.value?.(mechanics.amountAdd) ?? "",
        })
      : declared;
  if (amount) {
    parts.push(
      mechanics.damageType
        ? t("game.ruleset.catalog.mechanics.amountOfType", { amount, type: w(mechanics.damageType) })
        : amount,
    );
  }
  // Each clause beside the first amount is rolled and typed on its own, so each says so on its own
  // rather than being summed into a number no die matches.
  for (const clause of mechanics.plus ?? []) {
    const added = formatAmount(clause);
    if (!added) continue;
    parts.push(
      t("game.ruleset.catalog.mechanics.plus", {
        amount: added,
        type: clause.type ? w(clause.type) : t("game.ruleset.catalog.mechanics.riderSameType"),
      }),
    );
    // A clause may ask the target for a saving throw of its OWN, which is a different throw from
    // the action's and is the only thing standing between the target and this part of the blow.
    // Said right after the clause it belongs to, so a reader can tell the two saves apart.
    if (clause.save) {
      parts.push(t(SAVE_KEYS[clause.save.onSuccess], { save: labels.saves[clause.save.save] ?? clause.save.save }));
    }
  }
  const perStep = formatAmount(mechanics.perCostStep);
  if (perStep) parts.push(t("game.ruleset.catalog.mechanics.perStep", { amount: perStep }));
  if (mechanics.targetsPerCostStep) {
    const count = mechanics.targetsPerCostStep;
    const steps = mechanics.targetsPerCostStepsEvery ?? 1;
    parts.push(
      steps > 1
        ? t("game.ruleset.catalog.mechanics.targetsPerInterval", { count, steps })
        : t("game.ruleset.catalog.mechanics.targetsPerStep", { count }),
    );
  }

  const puts = labels.puts?.(mechanics.applies);
  if (mechanics.save) {
    const save = labels.saves[mechanics.save.save] ?? mechanics.save.save;
    const { onSuccess } = mechanics.save;
    parts.push(
      puts?.onSuccess && (onSuccess === "negates" || onSuccess === "none")
        ? t(
            onSuccess === "negates" && mechanics.amount
              ? "game.ruleset.catalog.mechanics.saveResultDamage"
              : "game.ruleset.catalog.mechanics.saveResult",
            { save },
          )
        : t(SAVE_KEYS[onSuccess], { save }),
    );
  }
  if (puts?.facts) parts.push(rulesetPutsText(puts.facts, t, w));
  // A ray rolled for each target (1.468).
  if (mechanics.rays) {
    parts.push(
      t("game.ruleset.catalog.mechanics.rays", {
        dice: mechanics.rays.dice,
        rays: words(mechanics.rays.rows.map((row) => row.label)),
      }),
    );
  }
  for (const cost of mechanics.cost ?? []) {
    parts.push(
      t("game.ruleset.catalog.mechanics.cost", { count: cost.amount, pool: labels.pools[cost.pool] ?? cost.pool }),
    );
  }
  if (mechanics.concentration) parts.push(t("game.ruleset.catalog.mechanics.concentration"));
  // What it cures (1.176): conditions it ends, the dying it steadies, the dead it brings back.
  if (mechanics.ends) {
    const named = mechanics.ends.conditions.map((id) => labels.conditions?.[id] ?? id).join(", ");
    const count = mechanics.ends.count;
    parts.push(
      count !== undefined && count < mechanics.ends.conditions.length
        ? t("game.ruleset.catalog.mechanics.endsSome", { count, conditions: named })
        : t("game.ruleset.catalog.mechanics.ends", { conditions: named }),
    );
  }
  if (mechanics.stabilizes) parts.push(t("game.ruleset.catalog.mechanics.stabilizes"));
  if (mechanics.sparesWounded && labels.wounded) {
    parts.push(t("game.ruleset.catalog.mechanics.sparesWounded", { wounded: labels.wounded }));
  }
  if (mechanics.revives) {
    parts.push(
      t("game.ruleset.catalog.mechanics.revives", {
        count: mechanics.revives.withinRounds,
        amount: formatAmount(mechanics.revives.health),
      }),
    );
  }
  // An area that stays (1.172): how long, and when it does its effect again.
  if (mechanics.zone) {
    parts.push(
      t(
        // A zone that is only ground (1.173) does nothing "again".
        mechanics.zone.triggers.length === 0
          ? "game.ruleset.catalog.mechanics.zoneStays"
          : mechanics.zone.anchor === "caster"
            ? "game.ruleset.catalog.mechanics.zoneCaster"
            : "game.ruleset.catalog.mechanics.zone",
        {
          count: mechanics.zone.rounds,
          when: mechanics.zone.triggers.map((trigger) => t(ZONE_WHEN_KEYS[trigger])).join(", "),
        },
      ),
    );
    // Moved by its caster, drifting, and what its ground does (1.173).
    if (mechanics.zone.move) {
      parts.push(t("game.ruleset.catalog.mechanics.zoneMove", { distance: distance(mechanics.zone.move.distance) }));
    }
    if (mechanics.zone.drift) {
      parts.push(t("game.ruleset.catalog.mechanics.zoneDrift", { distance: distance(mechanics.zone.drift.distance) }));
    }
    if (mechanics.zone.move?.ram) parts.push(t("game.ruleset.catalog.mechanics.zoneRam"));
    if (mechanics.zone.terrain?.difficult) parts.push(t("game.ruleset.catalog.mechanics.zoneDifficult"));
    // Ground that costs several steps, and halved speed (1.175).
    if (mechanics.zone.terrain?.costTimes !== undefined) {
      parts.push(t("game.ruleset.catalog.mechanics.zoneCostTimes", { count: mechanics.zone.terrain.costTimes }));
    }
    if (mechanics.zone.terrain?.halvesSpeed) parts.push(t("game.ruleset.catalog.mechanics.zoneHalvesSpeed"));
    const ground = mechanics.zone.terrain?.perDistance;
    if (ground) {
      parts.push(
        t("game.ruleset.catalog.mechanics.zoneGround", {
          amount: [ground.amount.dice, ground.amount.flat].filter((part) => part !== undefined).join("+"),
          distance: distance(ground.every),
        }),
      );
    }
    // What it does to concentration, and the damage it ends at (1.174).
    if (mechanics.zone.breaksConcentration) parts.push(t("game.ruleset.catalog.mechanics.zoneBreaksConcentration"));
    // What it does to whoever it already holds (1.175).
    const held = mechanics.zone.whileHeld;
    if (held) {
      parts.push(
        t("game.ruleset.catalog.mechanics.zoneWhileHeld", {
          amount: [held.amount.dice, held.amount.flat].filter((part) => part !== undefined).join("+"),
          condition: labels.conditions?.[held.condition] ?? held.condition,
        }),
      );
    }
    if (mechanics.zone.damageCap !== undefined) {
      parts.push(t("game.ruleset.catalog.mechanics.zoneDamageCap", { count: mechanics.zone.damageCap }));
    }
    // What a wall stops, and its one side (1.177).
    const blocks = mechanics.zone.blocks ?? [];
    if (blocks.length) {
      parts.push(
        t(
          blocks.length === 2
            ? "game.ruleset.catalog.mechanics.zoneBlocksBoth"
            : blocks[0] === "move"
              ? "game.ruleset.catalog.mechanics.zoneBlocksMove"
              : "game.ruleset.catalog.mechanics.zoneBlocksSight",
        ),
      );
    }
    // Nobody sees into it but by the senses that pierce it (1.178).
    if (mechanics.zone.obscures) {
      const pierced = mechanics.zone.obscures.pierced ?? [];
      parts.push(
        pierced.length
          ? t("game.ruleset.catalog.mechanics.zoneObscuresBut", { senses: words(pierced) })
          : t("game.ruleset.catalog.mechanics.zoneObscures"),
      );
    }
    // What standing inside does, what it stops and what it wards off (1.179).
    const inside = mechanics.zone.inside;
    if (inside?.conditions?.length) {
      parts.push(
        t("game.ruleset.catalog.mechanics.zoneInsideConditions", {
          conditions: inside.conditions.map((id) => labels.conditions?.[id] ?? id).join(", "),
        }),
      );
    }
    if (inside?.immune?.length) {
      parts.push(t("game.ruleset.catalog.mechanics.zoneInsideImmune", { types: words(inside.immune) }));
    }
    if (mechanics.zone.forbids?.components) {
      parts.push(
        t("game.ruleset.catalog.mechanics.zoneForbids", { components: words(mechanics.zone.forbids.components) }),
      );
    }
    // No teleporting into, out of or within it (1.467).
    if (mechanics.zone.forbids?.teleport === true) parts.push(t("game.ruleset.catalog.mechanics.zoneForbidsTeleport"));
    // Nobody into it at all (1.753): Forbiddance.
    else if (mechanics.zone.forbids?.teleport === "into")
      parts.push(t("game.ruleset.catalog.mechanics.zoneForbidsTeleportInto"));
    // Or out of it only past a save (1.603).
    else if (mechanics.zone.forbids?.teleport)
      parts.push(
        t("game.ruleset.catalog.mechanics.zoneForbidsTeleportSave", {
          save: labels.saves[mechanics.zone.forbids.teleport.save] ?? mechanics.zone.forbids.teleport.save,
        }),
      );
    if (mechanics.zone.wards) {
      parts.push(t("game.ruleset.catalog.mechanics.zoneWards", { level: mechanics.zone.wards.maxLevel }));
    }
    const side = mechanics.zone.side;
    if (side) {
      parts.push(
        t("game.ruleset.catalog.mechanics.zoneSide", {
          distance: distance(side.distance),
          when: side.triggers.map((trigger) => t(ZONE_WHEN_KEYS[trigger])).join(", "),
        }),
      );
    }
  }
  if (mechanics.seen) parts.push(t("game.ruleset.catalog.mechanics.seen"));
  if (mechanics.components?.length) {
    parts.push(t("game.ruleset.catalog.mechanics.components", { components: words(mechanics.components) }));
  }
  if (mechanics.reaction) parts.push(t("game.ruleset.catalog.mechanics.reaction"));
  return parts.join(" · ");
}

/** What each of a zone's triggers is called (1.172). */
const ZONE_WHEN_KEYS = {
  enter: "game.ruleset.catalog.mechanics.zoneWhenEnter",
  "turn-start": "game.ruleset.catalog.mechanics.zoneWhenTurnStart",
  "turn-end": "game.ruleset.catalog.mechanics.zoneWhenTurnEnd",
} as const;
