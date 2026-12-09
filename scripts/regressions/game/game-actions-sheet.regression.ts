// A phone's game tools: one Actions button opens a sheet listing every tool with a word and a line (fix round 3,
// A5/A6). The rows, their order and their state come from gameActionRows, checked here.
import assert from "node:assert/strict";
import {
  GAME_ACTIONS_PHONE_QUERY,
  GAME_PANE_ACTIONS,
  gameActionRows,
  type GameActionAvailability,
} from "../../../packages/client/src/components/game/game-actions.js";

const everything: GameActionAvailability = {
  logs: true,
  logsEmpty: false,
  inventory: true,
  inventoryCount: 3,
  combat: true,
  combatStarting: false,
  pane: true,
  diceReady: true,
  collapse: true,
};

// The mockup's order, then Collapse narration, which has no button of its own on a phone. Journal is listed like
// Map and Party, the game pane's other places (phone panel p8-08: it was reachable only from the pane).
assert.deepEqual(
  gameActionRows(everything).map((row) => row.id),
  ["logs", "inventory", "combat", "map", "party", "journal", "dice", "collapse"],
);
// Tablets and computers draw the same pane places under the narration.
assert.deepEqual([...GAME_PANE_ACTIONS], ["map", "party", "journal"]);

// The inventory's count shows on its row; an empty inventory shows no badge.
assert.equal(gameActionRows(everything).find((row) => row.id === "inventory")?.count, 3);
assert.equal(
  gameActionRows({ ...everything, inventoryCount: 0 }).find((row) => row.id === "inventory")?.count,
  undefined,
);

// Combat keeps its colour and waits while a fight is being set up.
const combat = gameActionRows({ ...everything, combatStarting: true }).find((row) => row.id === "combat");
assert.equal(combat?.tone, "combat");
assert.equal(combat?.disabled, true);

// Logs with nothing narrated, and Roll dice while the message box is not on screen, show but can't be pressed.
assert.equal(gameActionRows({ ...everything, logsEmpty: true })[0]?.disabled, true);
assert.equal(gameActionRows({ ...everything, diceReady: false }).find((row) => row.id === "dice")?.disabled, true);

// A note or book being read: no Inventory or Combat, as its row had only Logs and Collapse.
assert.deepEqual(
  gameActionRows({ ...everything, inventory: false, combat: false }).map((row) => row.id),
  ["logs", "map", "party", "journal", "dice", "collapse"],
);

// Without the game pane (the old layout) there is no Map, Party or Journal row to open it with.
assert.ok(
  !gameActionRows({ ...everything, pane: false }).some((row) =>
    (GAME_PANE_ACTIONS as readonly string[]).includes(row.id),
  ),
);

// Phones (narrower than Tailwind's sm, 640px) and tablets held upright get the Actions sheet; tablets held sideways
// and computers keep the labelled row (QC panel 6, p8-05).
assert.equal(GAME_ACTIONS_PHONE_QUERY, "(max-width: 639.98px), (orientation: portrait) and (max-width: 1024px)");

console.log("game actions sheet regression passed");
