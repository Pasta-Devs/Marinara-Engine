import type {
  GameState,
  InventoryTrackerRowProblem,
  PlayerStats,
  InventoryTrackerGroup,
} from "@marinara-engine/shared";
import type { TOptions } from "i18next";
import {
  excludeInventoryTrackerCarriedDuplicates,
  findInventoryTrackerRowProblem,
  isJsonRecord,
  normalizeInventoryTrackerRows,
} from "@marinara-engine/shared";
import { stateValuesEqual } from "./state-editor/state-editor-json";

/** Why an edited tracker block doesn't fit its shape. `trackerSliceErrorMessage` words it for the user. */
export type TrackerSliceError =
  | { code: "notObject"; field: keyof typeof TRACKER_SLICE_ERROR_KEYS.notObject }
  | { code: "notArray"; field: keyof typeof TRACKER_SLICE_ERROR_KEYS.notArray }
  | { code: "notText"; field: keyof typeof TRACKER_SLICE_ERROR_KEYS.notText }
  | { code: "invalidPersonaCustomField" }
  | { code: "missingInventoryGroups" }
  | { code: "invalidInventoryRow"; group: InventoryTrackerGroup; problem: InventoryTrackerRowProblem };

/** The English text of every key lives in en.json; the regression checks each one exists. */
export const TRACKER_SLICE_ERROR_KEYS = {
  notObject: {
    worldState: "ui.trackerData.errors.notObject.worldState",
    personaStats: "ui.trackerData.errors.notObject.personaStats",
    inventoryTracker: "ui.trackerData.errors.notObject.inventoryTracker",
  },
  notArray: {
    worldCustomFields: "ui.trackerData.errors.notArray.worldCustomFields",
    presentCharacters: "ui.trackerData.errors.notArray.presentCharacters",
    personaStats: "ui.trackerData.errors.notArray.personaStats",
    personaPools: "ui.trackerData.errors.notArray.personaPools",
    personaCustomFields: "ui.trackerData.errors.notArray.personaCustomFields",
    inventory: "ui.trackerData.errors.notArray.inventory",
    customTrackerFields: "ui.trackerData.errors.notArray.customTrackerFields",
    activeQuests: "ui.trackerData.errors.notArray.activeQuests",
  },
  notText: {
    status: "ui.trackerData.errors.notText.status",
    personaOutfit: "ui.trackerData.errors.notText.personaOutfit",
  },
  invalidPersonaCustomField: "ui.trackerData.errors.invalidPersonaCustomField",
  missingInventoryGroups: "ui.trackerData.errors.missingInventoryGroups",
  invalidInventoryRow: {
    notArray: "ui.trackerData.errors.inventoryRow.notArray",
    rowNotObject: "ui.trackerData.errors.inventoryRow.rowNotObject",
    missingName: "ui.trackerData.errors.inventoryRow.missingName",
    emptyName: "ui.trackerData.errors.inventoryRow.emptyName",
    nonStringField: "ui.trackerData.errors.inventoryRow.nonStringField",
    nonNumericQty: "ui.trackerData.errors.inventoryRow.nonNumericQty",
    qtyBelowOne: "ui.trackerData.errors.inventoryRow.qtyBelowOne",
  } satisfies Record<InventoryTrackerRowProblem["code"], string>,
} as const;

/** Turns a slice error into the user's language. `localize` is react-i18next's `t`. */
export function trackerSliceErrorMessage(
  error: TrackerSliceError,
  localize: (key: string, options?: TOptions) => unknown,
): string {
  switch (error.code) {
    case "notObject":
      return String(localize(TRACKER_SLICE_ERROR_KEYS.notObject[error.field]));
    case "notArray":
      return String(localize(TRACKER_SLICE_ERROR_KEYS.notArray[error.field]));
    case "notText":
      return String(localize(TRACKER_SLICE_ERROR_KEYS.notText[error.field]));
    case "invalidPersonaCustomField":
      return String(localize(TRACKER_SLICE_ERROR_KEYS.invalidPersonaCustomField));
    case "missingInventoryGroups":
      return String(localize(TRACKER_SLICE_ERROR_KEYS.missingInventoryGroups));
    case "invalidInventoryRow": {
      const { problem } = error;
      return String(
        localize(TRACKER_SLICE_ERROR_KEYS.invalidInventoryRow[problem.code], {
          group: error.group,
          ...("index" in problem ? { index: problem.index } : {}),
          ...("field" in problem ? { field: problem.field } : {}),
        }),
      );
    }
  }
}

/** The validation error `buildPatch` returned, or `null` when it built a patch (patches never have an `error` key). */
export function trackerSlicePatchError(
  result: ReturnType<AgentSuiteTrackerSlice["buildPatch"]>,
): TrackerSliceError | null {
  return "error" in result ? (result.error as TrackerSliceError) : null;
}

export type AgentSuiteTrackerSlice = {
  labelKey: string;
  /** Locale key, shared with the State Editor's section of the same data. */
  descriptionKey: string;
  getValue: (gameState: GameState) => unknown;
  buildPatch: (gameState: GameState, parsed: unknown) => Record<string, unknown> | { error: TrackerSliceError };
};

function createEmptyPlayerStats(): PlayerStats {
  return {
    stats: [],
    attributes: null,
    skills: {},
    inventory: [],
    activeQuests: [],
    status: "",
  };
}

/**
 * A draft started from an older snapshot: the fields it left as they were take the fresh value, so saving one
 * field doesn't undo what a reply changed in the others meanwhile. A slice that is one list still saves whole.
 */
export function refreshUntouchedTrackerFields(draft: unknown, opened: unknown, fresh: unknown): unknown {
  if (!isJsonRecord(draft) || !isJsonRecord(opened) || !isJsonRecord(fresh)) return draft;
  return Object.fromEntries(
    Object.entries(draft).map(([key, value]) => [
      key,
      key in fresh && stateValuesEqual(value, opened[key]) ? fresh[key] : value,
    ]),
  );
}

const isNamedText = (row: unknown) =>
  isJsonRecord(row) && typeof row.name === "string" && !!row.name.trim() && typeof row.value === "string";

function personaTrackerValue(gameState: GameState) {
  const { playerStats } = gameState;
  return {
    status: playerStats?.status ?? "",
    personaStats: gameState.personaStats ?? [],
    personaPools: gameState.personaPools ?? [],
    personaOutfit: playerStats?.personaOutfit ?? "",
    personaCustomFields: playerStats?.personaCustomFields ?? [],
    inventory: playerStats?.inventory ?? [],
  };
}

/** Per-tracker-agent slice of the latest game-state snapshot. */
export const AGENT_SUITE_TRACKER_SLICES: Record<string, AgentSuiteTrackerSlice> = {
  "world-state": {
    labelKey: "ui.stateEditor.gameState.sections.worldState.label",
    descriptionKey: "ui.stateEditor.gameState.sections.worldState.description",
    getValue: (gameState) => ({
      date: gameState.date,
      time: gameState.time,
      location: gameState.location,
      weather: gameState.weather,
      temperature: gameState.temperature,
      worldCustomFields: gameState.worldCustomFields ?? [],
    }),
    buildPatch: (_gameState, parsed) => {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { error: { code: "notObject", field: "worldState" } };
      }
      const record = parsed as Record<string, unknown>;
      // Only send keys present in the edited JSON: a dropped key (e.g. from an
      // AI rewrite) means "leave unchanged" — an explicit null still clears.
      const patch: Record<string, unknown> = {};
      for (const key of ["date", "time", "location", "weather", "temperature"] as const) {
        if (key in record) patch[key] = record[key] ?? null;
      }
      if ("worldCustomFields" in record) {
        if (!Array.isArray(record.worldCustomFields)) {
          return { error: { code: "notArray", field: "worldCustomFields" } };
        }
        patch.worldCustomFields = record.worldCustomFields;
      }
      return patch;
    },
  },
  "character-tracker": {
    labelKey: "ui.stateEditor.gameState.sections.characterTracker.label",
    descriptionKey: "ui.stateEditor.gameState.sections.characterTracker.description",
    getValue: (gameState) => gameState.presentCharacters ?? [],
    buildPatch: (_gameState, parsed) =>
      Array.isArray(parsed)
        ? { presentCharacters: parsed }
        : { error: { code: "notArray", field: "presentCharacters" } },
  },
  "persona-stats": {
    labelKey: "ui.stateEditor.gameState.sections.personaStats.label",
    descriptionKey: "ui.stateEditor.gameState.sections.personaStats.description",
    getValue: personaTrackerValue,
    buildPatch: (gameState, parsed) => {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { error: { code: "notObject", field: "personaStats" } };
      }
      const record = parsed as Record<string, unknown>;
      const saved = personaTrackerValue(gameState);
      const totals: Record<string, unknown> = {};
      const playerStats: Record<string, unknown> = {};
      // Only what changed is sent. A field this chat never stored shows as empty, and storing that empty value would
      // mean "the user cleared it": the persona card's pools and the agent's custom fields would never start.
      for (const key of ["personaStats", "personaPools", "personaCustomFields", "inventory"] as const) {
        if (!(key in record)) continue;
        const rows = record[key];
        if (!Array.isArray(rows)) return { error: { code: "notArray", field: key } };
        if (stateValuesEqual(rows, saved[key])) continue;
        // The trackers read each row's name and value, and the server stores the rows as they come.
        if (key === "personaCustomFields" && !rows.every(isNamedText)) {
          return { error: { code: "invalidPersonaCustomField" } };
        }
        (key === "personaStats" || key === "personaPools" ? totals : playerStats)[key] = rows;
      }
      for (const key of ["status", "personaOutfit"] as const) {
        if (!(key in record)) continue;
        const text = record[key] ?? "";
        if (typeof text !== "string") return { error: { code: "notText", field: key } };
        if (text !== saved[key]) playerStats[key] = text;
      }
      return Object.keys(playerStats).length > 0
        ? { ...totals, playerStats: { ...(gameState.playerStats ?? createEmptyPlayerStats()), ...playerStats } }
        : totals;
    },
  },
  "custom-tracker": {
    labelKey: "ui.stateEditor.gameState.sections.customTracker.label",
    descriptionKey: "ui.stateEditor.gameState.sections.customTracker.description",
    getValue: (gameState) => gameState.playerStats?.customTrackerFields ?? [],
    buildPatch: (gameState, parsed) =>
      Array.isArray(parsed)
        ? {
            playerStats: {
              ...(gameState.playerStats ?? createEmptyPlayerStats()),
              customTrackerFields: parsed,
            },
          }
        : { error: { code: "notArray", field: "customTrackerFields" } },
  },
  "inventory-tracker": {
    labelKey: "ui.stateEditor.gameState.sections.inventoryTracker.label",
    descriptionKey: "ui.stateEditor.gameState.sections.inventoryTracker.description",
    getValue: (gameState) => ({
      currencies: gameState.playerStats?.inventoryTrackerCurrencies ?? [],
      equipped: gameState.playerStats?.inventoryTrackerEquipped ?? [],
      inventory: gameState.playerStats?.inventoryTrackerInventory ?? [],
    }),
    buildPatch: (gameState, parsed) => {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { error: { code: "notObject", field: "inventoryTracker" } };
      }
      const record = parsed as Record<string, unknown>;
      if (!Array.isArray(record.currencies) || !Array.isArray(record.equipped) || !Array.isArray(record.inventory)) {
        return { error: { code: "missingInventoryGroups" } };
      }
      // Report malformed rows instead of normalizing them away. The shared normalizer
      // drops rows it cannot read, so `[{ "foo": 1 }]` would silently become `[]` and
      // look to the author like the editor had eaten a group they just typed.
      for (const [group, rows] of [
        ["currencies", record.currencies],
        ["equipped", record.equipped],
        ["inventory", record.inventory],
      ] as const) {
        const problem = findInventoryTrackerRowProblem(rows);
        if (problem) return { error: { code: "invalidInventoryRow", group, problem } };
      }

      const currencies = normalizeInventoryTrackerRows(record.currencies);
      const equipped = normalizeInventoryTrackerRows(record.equipped);
      const carried = normalizeInventoryTrackerRows(record.inventory);
      return {
        playerStats: {
          ...(gameState.playerStats ?? createEmptyPlayerStats()),
          inventoryTrackerCurrencies: currencies,
          inventoryTrackerEquipped: equipped,
          inventoryTrackerInventory: excludeInventoryTrackerCarriedDuplicates(carried, currencies, equipped),
        },
      };
    },
  },
  quest: {
    labelKey: "ui.stateEditor.gameState.sections.quest.label",
    descriptionKey: "ui.stateEditor.gameState.sections.quest.description",
    getValue: (gameState) => gameState.playerStats?.activeQuests ?? [],
    buildPatch: (gameState, parsed) =>
      Array.isArray(parsed)
        ? {
            playerStats: {
              ...(gameState.playerStats ?? createEmptyPlayerStats()),
              activeQuests: parsed,
            },
          }
        : { error: { code: "notArray", field: "activeQuests" } },
  },
};
