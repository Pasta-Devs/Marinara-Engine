// Game: the fights the screen plays itself (#10605): a round of classic combat, and a tactical battle's start and
// turns. The model-run encounter is in combat-encounter.service.ts.
import { z } from "zod";
import {
  gameRouteCombatRoundPartySchema,
  gameInventoryNameKey,
  normalizeGameDifficulty,
  gameWorldElementSet,
  gameRouteCombatTacticalStartBodySchema,
  worldSceneLike,
  gameWorldBattlefields,
  WORLD_DEFAULT_BATTLEFIELDS,
  type TacticalCombatState,
  type TacticalEvent,
  createTacticalCombat,
  type Combatant,
  runInitiativeTurns,
  gameRouteCombatTacticalActionBodySchema,
  applyTacticalTurn,
  type TacticalAction,
} from "@marinara-engine/shared";
import { GameRouteRefusal } from "./game-request-results.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { parseMeta } from "./game-chat-records.js";
import { loadGameFightItems, loadGameFightUseEffects } from "./game-inventory.service.js";
import { rollGameFightItemGate } from "./game-item-use.service.js";
import { resolveCombatRound, type CombatantStats } from "./combat.service.js";
import { resolveTacticalStartPreferences } from "./tactical-battlefield.service.js";
import { gameBattlefieldHere } from "./made-battlefield.service.js";
import { resolveCombatWeather } from "./weather.service.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { logger } from "../../lib/logger.js";
import type { DB } from "../../db/connection.js";

/** Why an item the fight does not offer is refused: one nobody holds, one of the ruleset's items with
 *  no use (or, in screen-played Tactical, any of them), or any item of Game Mode's own that the ruleset
 *  turns off. */
const ITEM_NOT_IN_FIGHT = "That item does nothing in this fight.";

export function createGameCombat(db: DB) {
  const playCombatRound = async ({
    chatId,
    combatants,
    round,
    playerAction,
    mechanics,
    partyActions,
    controlledId,
  }: z.infer<typeof gameRouteCombatRoundPartySchema>) => {
    if (controlledId && !combatants.some((c) => c.id === controlledId && c.hp > 0 && c.side === "player"))
      return new GameRouteRefusal(400, { error: "Controlled combatant must be a living party member." });
    if (
      Object.keys(partyActions ?? {}).some(
        (id) => !combatants.some((c) => c.id === id && c.hp > 0 && c.side === "player"),
      )
    )
      return new GameRouteRefusal(400, { error: "Party commands must name living party members." });
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    // In a game with ruleset items, only an item the fight offers can be used, and one of the ruleset's
    // items does what its `use` says, worked out here rather than taken from the screen (#6905). The rest
    // do what was guessed, and a game without ruleset items is checked no more than it ever was.
    const itemActions = [playerAction, ...Object.values(partyActions ?? {})].filter(
      (action): action is NonNullable<typeof action> => action?.type === "item",
    );
    const fight = itemActions.length > 0 ? await loadGameFightItems(db, meta, []) : null;
    if (fight?.ruleset) {
      // Who uses each item, for the check a gated one asks first: the leader for the player's own
      // command, as the round gives it to them, and each party member for theirs.
      const leader = controlledId ?? combatants.find((c) => c.hp > 0 && c.side === "player")?.id;
      // Each member's order once, in the order the screen spends them: the party's orders as sent, then
      // the leader's own command, unless it is the same use as the leader's order among them (the screen
      // sends both).
      const own = partyActions?.[leader ?? ""];
      const twice = own?.type === "item" && playerAction?.type === "item" && own.itemId === playerAction.itemId;
      const orders = [
        ...Object.entries(partyActions ?? {}).map(([id, action]) => ({ action, user: id as string | undefined })),
        ...(playerAction && !twice ? [{ action: playerAction, user: leader }] : []),
      ].filter(({ action }) => action.type === "item");
      // A use that comes out of a fake does what the fake truly does (1.79): the round's uses of a line
      // come out of its stacks one after another, as the screen spends them.
      const uses = await loadGameFightUseEffects(db, meta);
      const spent = new Map<string, number>();
      for (const { action, user } of orders) {
        const line = fight.lines.find(
          (entry) => gameInventoryNameKey(entry.name) === gameInventoryNameKey(action.itemId ?? ""),
        );
        if (!line) return new GameRouteRefusal(400, { error: ITEM_NOT_IN_FIGHT });
        const worked = fight.effects.find(
          (effect) => effect.ruleset && gameInventoryNameKey(effect.name) === gameInventoryNameKey(line.name),
        );
        if (!worked) continue;
        // ponytail: an order whose member falls before acting is not spent by the screen, so later uses of its
        // line in that round read one stack on. Upgrade: work the effect out as each use resolves. One that
        // holds charges reads the stack its charge comes from once the round's earlier uses spent theirs.
        const nth = spent.get(line.name) ?? 0;
        if (worked.consumes !== false || worked.charges) spent.set(line.name, nth + 1);
        const does = uses ? uses.effectOf(line.ownName ?? line.name, worked, nth) : worked;
        const who = combatants.find((c) => c.id === user)?.name ?? "";
        const gate = line.item ? await rollGameFightItemGate(db, chatId, who, line.item) : null;
        action.itemEffect = gate && !gate.success ? { ...does, failed: gate.line } : does;
        if (twice && action === own && playerAction) playerAction.itemEffect = action.itemEffect;
      }
    }
    const difficulty = normalizeGameDifficulty((meta.gameSetupConfig as Record<string, unknown>)?.difficulty);
    // The setting's own elements, when its kit names them; else the classic preset.
    const elementPreset =
      gameWorldElementSet(meta) ??
      ((meta.gameSetupConfig as Record<string, unknown>)?.elementPreset as string) ??
      "default";
    const result = resolveCombatRound(
      combatants as (CombatantStats & { side?: "player" | "enemy" })[],
      round,
      difficulty,
      elementPreset,
      playerAction,
      mechanics,
      partyActions,
      controlledId,
    );

    return { result, combatants };
  };

  const startTacticalCombat = async (
    input: z.infer<typeof gameRouteCombatTacticalStartBodySchema>,
    randomSeed: () => number,
  ) => {
    const { chatId, party, enemies, seed, formation, battlefield, weather } = input;

    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as Record<string, unknown> | undefined;
    const difficulty = normalizeGameDifficulty(setupConfig?.difficulty);
    const preferences = resolveTacticalStartPreferences({
      setup: setupConfig?.tacticalBattlefield,
      requestSeed: seed,
      requestBattlefield: battlefield,
      randomSeed,
    });
    if (!preferences.ok) return new GameRouteRefusal(400, { error: preferences.error });
    // A board painted for where the fight starts is fought on as painted, in its own scene;
    // the brief's terrain is not used.
    const here = await gameBattlefieldHere(db, chatId, meta, preferences.seed);
    // A scene in the setting's own words is laid out like the battlefield it names.
    const environment =
      here?.scene ??
      worldSceneLike(gameWorldBattlefields(meta) ?? WORLD_DEFAULT_BATTLEFIELDS, input.environment) ??
      input.environment;

    let state: TacticalCombatState;
    let opening: { before: TacticalCombatState; events: TacticalEvent[] } | undefined;
    try {
      state = createTacticalCombat(party as unknown as Combatant[], enemies as unknown as Combatant[], {
        seed: preferences.seed,
        weather:
          weather === null
            ? undefined
            : (weather ??
              resolveCombatWeather(
                meta.gameWeather ?? (await createGameStateStorage(db).getLatestCommitted(chatId))?.weather,
                environment,
                here ? undefined : preferences.battlefield?.exposure,
              )),
        difficulty,
        ...(gameWorldElementSet(meta) ? { elements: gameWorldElementSet(meta) } : {}),
        environment,
        formation,
        ...(here ? { made: here } : { battlefield: preferences.battlefield }),
        // One unit at a time in a rolled order, when the game says so.
        ...((meta.gameTacticalTurnOrder ?? setupConfig?.tacticalTurnOrder) === "initiative"
          ? { turnOrder: "initiative" as const }
          : {}),
      });
      // By initiative everybody before the first unit the player commands takes their turn at once, and
      // the screen is sent those turns to play out from the board as it was laid out.
      if (state.initiative) {
        const before = state;
        const turns = runInitiativeTurns(state);
        state = turns.state;
        if (turns.events.length > 0) opening = { before, events: turns.events };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to generate the requested battlefield.";
      logger.warn(err, "Tactical battlefield generation failed for chat %s", chatId);
      return new GameRouteRefusal(400, { error: `Unable to generate tactical battlefield: ${message}` });
    }

    logger.info(
      "Tactical combat started for chat %s (%d party, %d enemies, difficulty=%s, seed=%d)",
      chatId,
      party.length,
      enemies.length,
      difficulty,
      preferences.seed,
    );

    return { state, ...(opening ? { opening } : {}) };
  };

  const applyTacticalAction = async ({
    chatId,
    state,
    action,
  }: z.infer<typeof gameRouteCombatTacticalActionBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    // This engine heals with any item it is handed and reads no effect, so in a game with ruleset items
    // it takes only an item the battle offers that is not the ruleset's own: one of the ruleset's items
    // does what its `use` says, which this engine cannot do (#6905). The screen offers no items here; the
    // directed battle does.
    const fight = action.type === "item" ? await loadGameFightItems(db, parseMeta(chat.metadata), []) : null;
    if (action.type === "item" && fight?.ruleset) {
      const line = fight.lines.find(
        (entry) => gameInventoryNameKey(entry.name) === gameInventoryNameKey(String(action.itemName ?? "")),
      );
      if (!line || fight.effects.some((effect) => effect.ruleset && effect.name === line.name)) {
        return new GameRouteRefusal(400, { error: ITEM_NOT_IN_FIGHT });
      }
    }

    // The schema only validates the envelope; the engine assumes further
    // internal invariants that a hand-crafted round-tripped state could still
    // violate. Guard against that so a malformed request fails cleanly with a
    // 400 instead of an unhandled 500.
    try {
      if (action.type === "control" && (!action.controller || typeof action.unitId !== "string"))
        return new GameRouteRefusal(400, { error: "Choose a unit and its controller." });
      const applied = applyTacticalTurn(state as unknown as TacticalCombatState, action as unknown as TacticalAction);
      if (!applied.ok) {
        return new GameRouteRefusal(400, { error: applied.error });
      }

      return { state: applied.state, events: applied.events };
    } catch (err) {
      logger.warn(err, "Tactical action failed on round-tripped state for chat %s", chatId);
      return new GameRouteRefusal(400, { error: "Invalid tactical combat state" });
    }
  };

  return { playCombatRound, startTacticalCombat, applyTacticalAction };
}
