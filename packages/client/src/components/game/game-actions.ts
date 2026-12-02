// ──────────────────────────────────────────────
// Game mode on a phone: the Actions sheet's rows
//
// A phone showed the game tools under the narration as four icons with no words (Logs, Inventory, Combat,
// Collapse), and Map and Party were only tabs of the game pane behind the header's gamepad button. One labelled
// "Actions" button now opens a bottom sheet that lists them all with a word and a line each (fix round 3, A5/A6).
// Tablets and computers keep the labelled row. Which rows show, in which order and with what state is decided
// here, apart from the drawing, so it can be checked without a browser.
// ──────────────────────────────────────────────

/** Phones: narrower than Tailwind's `sm`, where the tool buttons lose their words. */
export const GAME_ACTIONS_PHONE_QUERY = "(max-width: 639.98px)";

/** Asks the game's message box to open its dice picker, as its own Roll dice button does. */
export const GAME_OPEN_DICE_EVENT = "marinara:game-open-dice";

export type GameActionId = "logs" | "inventory" | "combat" | "map" | "party" | "dice" | "collapse";

export type GameActionRow = {
  id: GameActionId;
  /** Shown but not pressable (no narration yet for Logs, a fight being set up, the message box not on screen). */
  disabled?: boolean;
  /** Inventory: how many items, shown on the row like the button's badge. */
  count?: number;
  /** Combat: drawn in the combat colour, like its button. */
  tone?: "combat";
};

export type GameActionAvailability = {
  /** The narration box offers Logs. */
  logs: boolean;
  /** Nothing narrated yet, so the log is empty. */
  logsEmpty: boolean;
  /** Inventory can be opened from here (not on a note or book the player is reading). */
  inventory: boolean;
  inventoryCount: number;
  /** Combat can be started from here (not on a note or book). */
  combat: boolean;
  /** A fight is being set up. */
  combatStarting: boolean;
  /** The game pane exists (the new layout), so Map and Party can open it on their tab. */
  pane: boolean;
  /** The message box with its Roll dice button is on screen. */
  diceReady: boolean;
  /** The narration box can be folded or unfolded from here. */
  collapse: boolean;
};

/**
 * The rows the Actions sheet lists, in the mockup's order: Logs, Inventory, Combat, Map, Party, Roll dice, then
 * Collapse (or Expand) narration, which has no button of its own on a phone any more.
 */
export function gameActionRows(available: GameActionAvailability): GameActionRow[] {
  const rows: GameActionRow[] = [];
  if (available.logs) rows.push({ id: "logs", disabled: available.logsEmpty });
  if (available.inventory) {
    rows.push(
      available.inventoryCount > 0 ? { id: "inventory", count: available.inventoryCount } : { id: "inventory" },
    );
  }
  if (available.combat) rows.push({ id: "combat", tone: "combat", disabled: available.combatStarting });
  if (available.pane) rows.push({ id: "map" }, { id: "party" });
  rows.push({ id: "dice", disabled: !available.diceReady });
  if (available.collapse) rows.push({ id: "collapse" });
  return rows;
}
