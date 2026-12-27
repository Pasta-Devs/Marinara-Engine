// Game: changes the screen makes to a game's state (#10605): a skill check rolled into its GM turn, morale, the
// game's mode, the clock, an encounter roll and NPC reputation.
import { z } from "zod";
import {
  gameRouteSkillCheckSchema,
  type SkillCheckResult,
  gameRouteMoraleSchema,
  gameRouteStateTransitionSchema,
  type GameActiveState,
  gameRouteTimeAdvanceBodySchema,
  gameRouteEncounterRollBodySchema,
  normalizeGameDifficulty,
  gameRouteReputationUpdateBodySchema,
  narratedFightOn,
  type GameNpc,
} from "@marinara-engine/shared";
import {
  resolveChatSkillCheck,
  SkillCheckDifficultyError,
  SkillCheckUntrainedError,
  SkillCheckRollerError,
  replaceFirstUnresolvedSkillCheckTag,
} from "./skill-check-resolution.service.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { parseMeta, updateLatestGameStateWithTrackerLocks } from "./game-chat-records.js";
import { applyMoraleEvent, type MoraleEvent } from "./morale.service.js";
import { buildMoraleMetadataUpdates } from "./session-conclusion.js";
import { validateTransition } from "./state-machine.service.js";
import { assertSoloGameSettled } from "../multiplayer/generation-policy.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { createCheckpointService } from "./checkpoint.service.js";
import {
  type GameTime,
  createInitialTime,
  addMinutes,
  isTimeOfDayLabel,
  setTimeOfDay,
  advanceTime,
  gameTimeMinutes,
  formatGameTime,
} from "./time.service.js";
import { passGameInventoryTime } from "./game-inventory.service.js";
import { rollEncounter, rollEnemyCount } from "./encounter.service.js";
import { describeSkippedReputation, gamePartyNames, processReputationActions } from "./reputation.service.js";
import { logger } from "../../lib/logger.js";
import type { DB } from "../../db/connection.js";
import { createGameMetaLoaders } from "./game-meta-loaders.js";

export function createGameStateActions(db: DB) {
  const { buildHydratedGameMeta } = createGameMetaLoaders(db);

  const rollSkillCheck = async (input: z.infer<typeof gameRouteSkillCheckSchema>) => {
    // The modifier lookup this endpoint used to inline lives in the shared
    // service now, so generation post-processing rolls checks the same way.
    let result: SkillCheckResult;
    try {
      result = await resolveChatSkillCheck(db, input.chatId, {
        skill: input.skill,
        dc: input.dc,
        advantage: input.advantage,
        disadvantage: input.disadvantage,
        preRolledD20: input.preRolledD20,
        who: input.who,
        withAbility: input.withAbility,
        ...(input.purpose ? { purpose: input.purpose } : {}),
        threshold: input.threshold,
        bonusDice: input.bonusDice,
        difficulty: input.difficulty,
        explode: input.explode,
        double: input.double,
        reroll: input.reroll,
        ...(input.plot ? { plot: true } : {}),
        shift: input.shift,
        hunger: input.hunger,
        gear: input.gear,
      });
    } catch (err) {
      // A step no ladder in this game has, or a game with no ladder at all: nothing to roll against.
      if (err instanceof SkillCheckDifficultyError) {
        return new GameRouteRefusal(400, { error: err.message, code: "skill_check_difficulty_unknown" });
      }
      // A check the character cannot attempt untrained is not there to roll.
      if (err instanceof SkillCheckUntrainedError) {
        return new GameRouteRefusal(400, { error: err.message, code: "skill_check_untrained" });
      }
      if (err instanceof SkillCheckRollerError) {
        return new GameRouteRefusal(400, { error: err.message, code: "skill_check_unknown_roller" });
      }
      throw err;
    }

    let updatedContent: string | undefined;
    if (input.messageId) {
      const chats = createChatsStorage(db);
      const message = await chats.getMessage(input.messageId);
      if (message?.chatId === input.chatId && (message.role === "assistant" || message.role === "narrator")) {
        const nextContent = replaceFirstUnresolvedSkillCheckTag(
          message.content,
          { skill: input.skill, dc: input.dc, difficulty: input.difficulty },
          result,
        );
        if (nextContent !== message.content) {
          await chats.updateMessageContent(input.messageId, nextContent);
          updatedContent = nextContent;
        }
      }
    }

    return { result, updatedContent };
  };

  const applyMorale = async (input: z.infer<typeof gameRouteMoraleSchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const currentMorale = (meta.gameMorale as number) ?? 50;
    const result = applyMoraleEvent(currentMorale, input.event as MoraleEvent);

    await chats.patchMetadata(input.chatId, (freshMeta) => buildMoraleMetadataUpdates(freshMeta, result.value));

    return { morale: result };
  };

  const transitionGameState = async ({ chatId, newState }: z.infer<typeof gameRouteStateTransitionSchema>) => {
    const chats = createChatsStorage(db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const currentState = (meta.gameActiveState as GameActiveState) || "exploration";
    const validatedState = validateTransition(currentState, newState);

    await chats.patchMetadata(chatId, (current) => {
      assertSoloGameSettled(current);
      return {
        gameActiveState: validatedState,
        // A narrated fight has no screen that ends it: leaving combat does, and its save goes with it.
        ...(validatedState !== "combat" && narratedFightOn(current) ? { gameCombatState: null } : {}),
      };
    });

    // Push OOC influence for combat transitions (exciting events)
    if (validatedState === "combat" && chat.connectedChatId) {
      await chats.createInfluence(
        chatId,
        chat.connectedChatId as string,
        `The game just entered combat! The party is now in a fight.`,
      );
    }

    // Auto-checkpoint on combat transitions
    const enteringCombat = validatedState === "combat";
    const leavingCombat = currentState === "combat" && validatedState !== "combat";
    if (enteringCombat || leavingCombat) {
      try {
        const stateStore = createGameStateStorage(db);
        const snap = await stateStore.getLatest(chatId);
        if (snap) {
          const cpSvc = createCheckpointService(db);
          await cpSvc.create({
            chatId,
            snapshotId: snap.id,
            messageId: snap.messageId,
            label: validatedState === "combat" ? "Combat Started" : "Combat Ended",
            triggerType: validatedState === "combat" ? "combat_start" : "combat_end",
            location: snap.location,
            gameState: validatedState,
            weather: snap.weather,
            timeOfDay: snap.time,
          });
        }
      } catch {
        /* non-fatal */
      }
    }

    return { previousState: currentState, newState: validatedState };
  };

  const advanceGameTime = async (body: z.infer<typeof gameRouteTimeAdvanceBodySchema>) => {
    const { chatId } = body;
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    // #5076: recompute the new time against the queue-fresh metadata and write ONLY the gameTime key
    // through the queued patch path. The old whole-blob updateMetadata (spreading a request-time
    // `meta`) silently reverted any concurrent metadata write that landed in between — most damagingly
    // a World Maps definition revision bump, which then permanently fails movement validation as
    // spatial_transition_stale_definition. patchMetadata re-reads and merges under the per-chat queue.
    let newTime: GameTime | undefined;
    let passed = 0;
    const updated = await chats.patchMetadata(chatId, (freshMeta) => {
      const currentTime = (freshMeta.gameTime as GameTime) ?? createInitialTime();
      newTime =
        "minutes" in body
          ? addMinutes(currentTime, body.minutes)
          : isTimeOfDayLabel(body.action)
            ? setTimeOfDay(currentTime, body.action)
            : advanceTime(currentTime, body.action);
      passed = gameTimeMinutes(newTime) - gameTimeMinutes(currentTime);
      return { gameTime: newTime };
    });
    if (!updated || !newTime) throw new Error("Chat not found");
    // What waits on game time counts it (1.556).
    await passGameInventoryTime(db, chatId, passed);

    // Also update the game state snapshot so WeatherEffects picks it up
    const gameStateStore = createGameStateStorage(db);
    await updateLatestGameStateWithTrackerLocks(gameStateStore, chatId, {
      time: formatGameTime(newTime),
    });

    return { time: newTime, formatted: formatGameTime(newTime) };
  };

  const rollGameEncounter = async ({ chatId, action, location }: z.infer<typeof gameRouteEncounterRollBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const difficulty = normalizeGameDifficulty((meta.gameSetupConfig as Record<string, unknown>)?.difficulty);
    const encounter = rollEncounter(action, difficulty, location);

    let enemyCount = 0;
    if (encounter.triggered && encounter.type === "combat") {
      const partySize = ((meta.gamePartyCharacterIds as string[]) ?? []).length + 1; // +1 for player
      enemyCount = rollEnemyCount(partySize, difficulty);
    }

    return { encounter, enemyCount };
  };

  const updateReputation = async ({ chatId, actions }: z.infer<typeof gameRouteReputationUpdateBodySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const currentNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
    const {
      npcs: updatedNpcs,
      changes,
      milestones,
      added,
      skipped,
    } = processReputationActions(currentNpcs, actions, { excludedNames: gamePartyNames(meta) });
    if (added.length) logger.info(`[game/reputation] New NPCs tracked: ${added.join(", ")}`);
    if (skipped.length)
      logger.info(`[game/reputation] Tags that changed nobody: ${describeSkippedReputation(skipped)}`);

    const hydratedMeta = await buildHydratedGameMeta(chatId, { ...meta, gameNpcs: updatedNpcs });
    await chats.updateMetadata(chatId, hydratedMeta);

    return { npcs: (hydratedMeta.gameNpcs as GameNpc[]) ?? updatedNpcs, changes, milestones };
  };

  return { rollSkillCheck, applyMorale, transitionGameState, advanceGameTime, rollGameEncounter, updateReputation };
}
