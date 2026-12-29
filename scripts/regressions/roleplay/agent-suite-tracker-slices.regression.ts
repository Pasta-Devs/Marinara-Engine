// Editing trackers in the Agent Suite: each tracker's fields are editable without replacing the data beside them, and
// every tracker editing error has an English message.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AGENT_SUITE_TRACKER_SLICES,
  refreshUntouchedTrackerFields,
  TRACKER_SLICE_ERROR_KEYS,
  trackerSliceErrorMessage,
  type TrackerSliceError,
} from "../../../packages/client/src/lib/agent-suite-tracker-slices.js";
import type { GameState } from "../../../packages/shared/src/types/game-state.js";

const englishLocale = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
{
  // #4937: Agent Suite tracker editing must expose every field owned by the
  // World State and Persona Stats trackers without replacing adjacent data.
  const gameState = {
    id: "state-4937",
    chatId: "chat-4937",
    messageId: "message-4937",
    swipeIndex: 0,
    date: "August 12",
    time: "10:00",
    location: "Lab",
    weather: "Clear",
    temperature: "20 C",
    worldCustomFields: [{ name: "Moon", value: "Full", icon: "moon" }],
    presentCharacters: [],
    recentEvents: [],
    personaStats: [{ name: "Energy", value: 8, max: 10, color: "blue" }],
    playerStats: {
      stats: [],
      attributes: null,
      skills: { alchemy: 4 },
      inventory: [{ name: "Vial", description: "Sealed", quantity: 2, location: "on_person" }],
      activeQuests: [],
      status: "Focused",
    },
    createdAt: "2026-08-12T08:00:00.000Z",
  } satisfies GameState;
  assert.deepEqual(
    (AGENT_SUITE_TRACKER_SLICES["world-state"]!.getValue(gameState) as Record<string, unknown>).worldCustomFields,
    gameState.worldCustomFields,
  );
  assert.deepEqual(AGENT_SUITE_TRACKER_SLICES["persona-stats"]!.getValue(gameState), {
    status: "Focused",
    personaStats: gameState.personaStats,
    personaPools: [],
    personaOutfit: "",
    personaCustomFields: [],
    inventory: gameState.playerStats.inventory,
  });
  assert.deepEqual(
    AGENT_SUITE_TRACKER_SLICES["persona-stats"]!.buildPatch(gameState, {
      personaStats: [],
      inventory: [{ name: "Key", description: "Brass", quantity: 1, location: "stored" }],
    }),
    {
      personaStats: [],
      playerStats: {
        ...gameState.playerStats,
        inventory: [{ name: "Key", description: "Brass", quantity: 1, location: "stored" }],
      },
    },
    "Persona inventory edits must preserve skills, status, and other player stats",
  );
  assert.deepEqual(AGENT_SUITE_TRACKER_SLICES["world-state"]!.buildPatch(gameState, { worldCustomFields: "invalid" }), {
    error: { code: "notArray", field: "worldCustomFields" },
  });
  assert.deepEqual(
    AGENT_SUITE_TRACKER_SLICES["persona-stats"]!.buildPatch(gameState, { personaStats: [] }),
    { personaStats: [] },
    "Dropping inventory from an AI rewrite must leave the saved inventory unchanged",
  );

  // #11894: every Persona Stats field saves on its own, and saving one never stores the empty stand-in of a field
  // this chat doesn't have: an empty list means "the user removed them all", so the card's pools would never start.
  const personaSlice = AGENT_SUITE_TRACKER_SLICES["persona-stats"]!;
  const shownPersona = personaSlice.getValue(gameState) as Record<string, unknown>;
  const pools = [{ name: "HP", value: 3, max: 9, color: "red" }];
  const customFields = [{ name: "Reputation", value: "Feared" }];
  assert.deepEqual(personaSlice.buildPatch(gameState, { ...shownPersona, personaPools: pools }), {
    personaPools: pools,
  });
  for (const [key, value] of [
    ["status", "Resting"],
    ["personaOutfit", "Travel cloak"],
    ["personaCustomFields", customFields],
  ] as const) {
    assert.deepEqual(
      personaSlice.buildPatch(gameState, { ...shownPersona, [key]: value }),
      { playerStats: { ...gameState.playerStats, [key]: value } },
      `editing ${key} sends nothing else`,
    );
  }
  assert.deepEqual(personaSlice.buildPatch(gameState, shownPersona), {}, "an unchanged draft sends nothing");
  const personaState = {
    ...gameState,
    personaPools: pools,
    playerStats: { ...gameState.playerStats, personaCustomFields: customFields },
  };
  assert.deepEqual(
    personaSlice.buildPatch(personaState, { status: null, personaPools: [], personaCustomFields: [] }),
    { personaPools: [], playerStats: { ...personaState.playerStats, status: "", personaCustomFields: [] } },
    "clearing a stored field is kept",
  );
  for (const row of [null, { name: "Reputation" }, { name: " ", value: "Feared" }, { name: "Gold", value: 5 }]) {
    assert.deepEqual(
      personaSlice.buildPatch(gameState, { personaCustomFields: [...customFields, row] }),
      { error: { code: "invalidPersonaCustomField" } },
      "a custom field the trackers can't show is refused",
    );
  }

  // The Agent Suite saves the whole draft over a fresh snapshot: what a reply changed meanwhile must survive.
  const afterReply = { ...gameState, playerStats: { ...gameState.playerStats, status: "Running" } };
  assert.deepEqual(
    personaSlice.buildPatch(
      afterReply,
      refreshUntouchedTrackerFields(
        { ...shownPersona, personaOutfit: "Travel cloak" },
        shownPersona,
        personaSlice.getValue(afterReply),
      ),
    ),
    { playerStats: { ...afterReply.playerStats, personaOutfit: "Travel cloak" } },
  );

  // The Inventory Tracker editor must refuse malformed rows rather than normalize
  // them away. The shared normalizer drops rows it cannot read, so accepting this
  // payload would empty a group the author had just typed out.
  const inventorySlice = AGENT_SUITE_TRACKER_SLICES["inventory-tracker"]!;
  const malformedRows = inventorySlice.buildPatch(gameState, {
    currencies: [],
    equipped: [],
    inventory: [{ foo: 1 }],
  });
  assert.deepEqual(
    malformedRows,
    { error: { code: "invalidInventoryRow", group: "inventory", problem: { code: "missingName", index: 0 } } },
    "a row without a name must be reported, naming the group it came from",
  );
  assert.deepEqual(
    inventorySlice.buildPatch(gameState, {
      currencies: [],
      equipped: [],
      inventory: [{ name: "Rope", qty: 0 }],
    }),
    { error: { code: "invalidInventoryRow", group: "inventory", problem: { code: "qtyBelowOne", index: 0 } } },
    "a quantity below 1 must be reported rather than silently clamped",
  );

  // #7738: slice errors are codes the UI localizes. Every code must name an English key, and the
  // English text must read as it did before the errors were localized.
  const collectKeys = (value: unknown): string[] =>
    typeof value === "string" ? [value] : Object.values(value as object).flatMap(collectKeys);
  const trackerErrorKeys = collectKeys(TRACKER_SLICE_ERROR_KEYS);
  assert.equal(trackerErrorKeys.length, 22, "every tracker slice error code has a key");
  for (const key of trackerErrorKeys) {
    assert.equal(typeof englishLocale[key], "string", `${key} must exist in en.json`);
  }
  const renderEnglish = (error: TrackerSliceError) =>
    trackerSliceErrorMessage(error, (key, values) =>
      englishLocale[key]!.replace(/\{\{(\w+)\}\}/gu, (_, name: string) => {
        const value = (values as Record<string, unknown> | undefined)?.[name];
        assert.ok(value !== undefined, `${key} needs {{${name}}}`);
        return String(value);
      }),
    );
  const sliceError = (slice: string, parsed: unknown) =>
    (AGENT_SUITE_TRACKER_SLICES[slice]!.buildPatch(gameState, parsed) as { error: TrackerSliceError }).error;
  const inventoryRows = (inventory: unknown[]) =>
    sliceError("inventory-tracker", { currencies: [], equipped: [], inventory });
  for (const [error, english] of [
    [sliceError("world-state", []), "Scene data must be a JSON object"],
    [sliceError("world-state", { worldCustomFields: "invalid" }), "World custom fields must be a JSON array"],
    [sliceError("character-tracker", {}), "Present characters must be a JSON array"],
    [sliceError("persona-stats", []), "Persona stats data must be a JSON object"],
    [sliceError("persona-stats", { personaStats: {} }), "Persona stats must be a JSON array"],
    [sliceError("persona-stats", { inventory: {} }), "Inventory must be a JSON array"],
    [sliceError("persona-stats", { personaPools: null }), "RPG pools must be a JSON array"],
    [sliceError("persona-stats", { personaCustomFields: {} }), "Persona custom fields must be a JSON array"],
    [sliceError("persona-stats", { status: 4 }), "Status must be text"],
    [sliceError("persona-stats", { personaOutfit: [] }), "Outfit must be text"],
    [sliceError("custom-tracker", {}), "Custom tracker fields must be a JSON array"],
    [sliceError("inventory-tracker", null), "Inventory Tracker data must be a JSON object"],
    [
      sliceError("inventory-tracker", { currencies: [] }),
      "Inventory Tracker data must include currencies, equipped, and inventory arrays",
    ],
    [
      { code: "invalidInventoryRow", group: "currencies", problem: { code: "notArray" } },
      'Inventory Tracker "currencies": must be an array',
    ],
    [inventoryRows(["Rope"]), 'Inventory Tracker "inventory": row 0 must be an object'],
    [inventoryRows([{ foo: 1 }]), 'Inventory Tracker "inventory": row 0 is missing a string "name"'],
    [inventoryRows([{ name: "Rope" }, { name: "  " }]), 'Inventory Tracker "inventory": row 1 has an empty "name"'],
    [
      inventoryRows([{ name: "Rope", location: 3 }]),
      'Inventory Tracker "inventory": row 0 has a non-string "location"',
    ],
    [inventoryRows([{ name: "Rope", qty: "lots" }]), 'Inventory Tracker "inventory": row 0 has a non-numeric "qty"'],
    [inventoryRows([{ name: "Rope", qty: 0 }]), 'Inventory Tracker "inventory": row 0 has a "qty" below 1'],
    [sliceError("quest", {}), "Active quests must be a JSON array"],
  ] as const) {
    assert.equal(renderEnglish(error), english);
  }

  // Accepted payloads still get the shared invariants applied.
  const equippedWins = inventorySlice.buildPatch(gameState, {
    currencies: [],
    equipped: [{ name: "Short axe" }],
    inventory: [{ name: "short  axe" }, { name: "Waterskin" }],
  }) as { playerStats: Record<string, unknown> };
  assert.deepEqual(
    equippedWins.playerStats.inventoryTrackerInventory,
    [{ name: "Waterskin" }],
    "an equipped item must not survive in carried inventory through the JSON editor",
  );
}
