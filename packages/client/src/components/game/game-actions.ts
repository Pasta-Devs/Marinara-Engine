// ──────────────────────────────────────────────
// Game mode on a phone: the Actions sheet's rows
//
// A phone showed the game tools under the narration as four icons with no words (Logs, Inventory, Combat,
// Collapse), and Map and Party were only tabs of the game pane behind the header's gamepad button. One labelled
// "Actions" button now opens a bottom sheet that lists them all with a word and a line each (fix round 3, A5/A6).
// Tablets held upright use the sheet too (QC panel 6, p8-05); tablets held sideways and computers keep the
// labelled row. Which rows show, in which order and with what state is decided
// here, apart from the drawing, so it can be checked without a browser.
// ──────────────────────────────────────────────

/**
 * Phones (narrower than Tailwind's `sm`, where the tool buttons lose their words) and tablets held upright, where the
 * row lost the words of Map, Party and Journal (QC panel 6, p8-05). Tablets held sideways and computers keep the row.
 */
export const GAME_ACTIONS_PHONE_QUERY = "(max-width: 639.98px), (orientation: portrait) and (max-width: 1024px)";

/** Asks the game's message box to open its dice picker, as its own Roll dice button does. */
export const GAME_OPEN_DICE_EVENT = "marinara:game-open-dice";

/** Asks the narration box to open its log, as its own Logs button does; the game pane's Logs button sends it. */
export const GAME_OPEN_LOGS_EVENT = "marinara:game-open-logs";

export type GameActionId = "logs" | "inventory" | "combat" | "map" | "party" | "journal" | "dice" | "collapse";

/** The game pane tabs the game tools open: the same three on every device (phone panel p8-08). */
export const GAME_PANE_ACTIONS = ["map", "party", "journal"] as const;
export type GamePaneActionId = (typeof GAME_PANE_ACTIONS)[number];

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
  /** The game pane exists (the new layout), so Map, Party and Journal can open it on their tab. */
  pane: boolean;
  /** The message box with its Roll dice button is on screen. */
  diceReady: boolean;
  /** The narration box can be folded or unfolded from here. */
  collapse: boolean;
};

/**
 * The game tools, in the mockup's order: Logs, Inventory, Combat, Map, Party, Journal, Roll dice, then Collapse (or
 * Expand) narration. A phone lists them all in its Actions sheet; tablets and computers draw the same ones as the
 * labelled row under the narration (Roll dice sits in their message box, Collapse is the row's ⌄).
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
  if (available.pane) rows.push(...GAME_PANE_ACTIONS.map((id) => ({ id })));
  rows.push({ id: "dice", disabled: !available.diceReady });
  if (available.collapse) rows.push({ id: "collapse" });
  return rows;
}
