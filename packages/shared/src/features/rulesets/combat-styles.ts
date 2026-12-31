// Which combat styles a game on a ruleset may play (Capability API 1.379): `combat.styles`.
//
// A ruleset whose rules need a board (areas, reach, cover) loses them when its fights are played
// without one, so it may name the styles its games play. Everything here is pure and reads only the
// definition; a ruleset that names none allows every style.

import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import { BUILT_IN_GAME_COMBAT_STYLES, type GameCombatStyle } from "../../types/game.js";
import { recordOrNull } from "../../utils/json-record.js";

/** The styles this ruleset allows, in its own order, or null when it allows every one. */
export function rulesetCombatStyles(definition: RulesetDefinition | null | undefined): readonly string[] | null {
  // Choose Your Action needs the ruleset's own rules for it, and is played wherever they are.
  const styles = definition?.combat?.styles?.filter((id) => id !== "cya" || definition.cya);
  if (styles?.length) return definition?.cya && !styles.includes("cya") ? [...styles, "cya"] : styles;
  // Rules for Choose Your Action and none for a battle screen: that is how it fights, or in the story alone.
  return definition?.cya && !definition.combat ? ["cya", "narrated"] : null;
}

/** The styles to name when a game asks for one its ruleset can't play. */
export function rulesetPlayedCombatStyles(definition: RulesetDefinition | null | undefined): readonly string[] {
  return (
    rulesetCombatStyles(definition) ??
    BUILT_IN_GAME_COMBAT_STYLES.filter((id) => id !== "cya" || gamePlaysCya(definition))
  );
}

/** Where a game plays by Marinara's own rules (MRPG: Classic classes, no ruleset), which have Choose Your Action too. */
export interface CyaPlayOptions {
  marinara?: boolean;
}

/** Whether Choose Your Action can be played here: a ruleset brings its own rules for it (Capability API 1.882), or a game
 *  with no ruleset plays by Marinara's (MRPG). */
export function gamePlaysCya(definition: RulesetDefinition | null | undefined, options: CyaPlayOptions = {}): boolean {
  return !!definition?.cya || (!definition && options.marinara === true);
}

/** Whether a saved game plays by Marinara's own rules: Classic classes and no ruleset. */
export function marinaraPlaysCya(metadata: Record<string, unknown> | null | undefined): boolean {
  return metadata?.gameRuleset == null && recordOrNull(metadata?.gameSetupConfig)?.marinaraClasses === true;
}

/** Whether a game on this ruleset may play `style`. A game that names no style plays classic. */
export function rulesetAllowsCombatStyle(
  definition: RulesetDefinition | null | undefined,
  style: GameCombatStyle | null | undefined,
  options: CyaPlayOptions = {},
): boolean {
  if (style === "cya" && !gamePlaysCya(definition, options)) return false;
  const styles = rulesetCombatStyles(definition);
  return !styles || styles.includes(style || "classic");
}

/**
 * The style a game on this ruleset plays when `style` is what it saved: that style when the ruleset
 * allows it (and `known` has it), otherwise the first style the ruleset lists that `known` has (a client passes the styles
 * it can draw), else the first built-in style it lists, which every client draws and a checked list
 * always holds. Without `known` (the server) it is the first style listed.
 */
export function rulesetCombatStyle(
  definition: RulesetDefinition | null | undefined,
  style: GameCombatStyle | null | undefined,
  known?: readonly string[],
  options: CyaPlayOptions = {},
): GameCombatStyle {
  const styles = rulesetCombatStyles(definition);
  const asked = style === "cya" && !gamePlaysCya(definition, options) ? "classic" : style || "classic";
  if (!styles || (styles.includes(asked) && (!known || known.includes(asked)))) return asked;
  // The server knows no client's registrations, so it reads the list as written.
  if (!known) return styles[0]!;
  return (
    styles.find((id) => known.includes(id)) ??
    styles.find((id) => (BUILT_IN_GAME_COMBAT_STYLES as readonly string[]).includes(id)) ??
    styles[0]!
  );
}

/**
 * The style a game's fight plays, from its saved metadata: while a fight is on, the style it started
 * with, so a change in Chat Settings waits for the next one; otherwise the game's own choice.
 */
export function gameCombatStyleInPlay(
  metadata: Record<string, unknown>,
  definition: RulesetDefinition | null | undefined,
  known?: readonly string[],
): GameCombatStyle {
  if (metadata.gameActiveState === "combat") {
    const pinned = recordOrNull(metadata.gameCombatState)?.combatStyle;
    if (typeof pinned === "string" && pinned) return pinned;
    // Older saves pinned no style: their board says it.
    if (recordOrNull(metadata.gameTacticalCombatSnapshot)) return "tactical";
  }
  const style = rulesetCombatStyle(
    definition,
    (metadata.gameCombatStyle as string) ||
      (recordOrNull(metadata.gameSetupConfig)?.combatStyle as string) ||
      "classic",
    known,
    { marinara: !definition && marinaraPlaysCya(metadata) },
  );
  return gameRoomCombatStyle(style, gameRoomHosted(metadata));
}

/** Whether this game is a shared room that its Engine hosts now. */
export function gameRoomHosted(metadata: Record<string, unknown>): boolean {
  const room = recordOrNull(metadata.multiplayer);
  return room?.role === "host" && room.status !== "ended";
}

/** Choose Your Action is one player's for now: in a shared room its fights are told in the story. */
export const gameRoomCombatStyle = (style: GameCombatStyle, hosted: boolean): GameCombatStyle =>
  hosted && style === "cya" ? "narrated" : style;

/** Whether a fight told in the story (`narrated`) is on. Its save holds only the style and the message
 *  that started it, and goes when the scene's state leaves combat. */
export function narratedFightOn(metadata: Record<string, unknown>): boolean {
  return metadata.gameActiveState === "combat" && recordOrNull(metadata.gameCombatState)?.combatStyle === "narrated";
}

/** The message a Choose Your Action fight started from, while one is on. */
export function cyaFightOn(metadata: Record<string, unknown>): string | null {
  const fight = recordOrNull(metadata.gameCombatState);
  if (metadata.gameActiveState !== "combat" || fight?.combatStyle !== "cya") return null;
  return typeof fight.startMessageId === "string" ? fight.startMessageId : null;
}
