import { runAsBackgroundWork } from "../background-work.js";
import type { FastifyInstance } from "fastify";
import { FREE_ACTIVITY } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { androidLocalAuthInjectHeaders } from "../../middleware/android-local-auth.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import {
  clearGenerationInProgress,
  getActivityState,
  getEffectiveLastUserContactAt,
  getRecentAutonomousClientPresence,
  EXCHANGE_MAX_REPLIES,
} from "./autonomous.service.js";
import { readFollowedChatUserContactAt, resolveStoryClockSource } from "./story-clock.js";
import { isExchangeIntent, isIntentOnCooldown, resolveIntent, type MessageIntent } from "./intent.service.js";
import { getBusyDelay, getEffectiveCurrentStatus, type WeekSchedule } from "./schedule.service.js";
import { resolveConversationTimeZone, toZonedWallClockDate } from "./timezone.js";
import type { MultiplayerAutonomy } from "../multiplayer/autonomy.js";

const SERVER_AUTONOMOUS_INITIAL_DELAY_MS = 20_000;
const SERVER_AUTONOMOUS_POLL_MS = 60_000;
const RECENT_CLIENT_PRESENCE_MS = 75_000;
const OFFLINE_MAX_FOLLOWUPS = 2;
const MAX_SERVER_AUTONOMOUS_CONCURRENT_EVALUATIONS = 2;
const AUTONOMOUS_FAILURE_BASE_BACKOFF_MS = 5 * 60_000;
const AUTONOMOUS_FAILURE_MAX_BACKOFF_MS = 60 * 60_000;
const AUTONOMOUS_HARD_FAILURE_BACKOFF_MS = 30 * 60_000;

type AutonomousFailureBackoff = {
  attempts: number;
  nextAllowedAt: number;
  lastError: string;
  hardFailure: boolean;
};

type RawChat = {
  id: string;
  mode?: string | null;
  metadata?: string | Record<string, unknown> | null;
};

type AutonomousCheckResult = {
  shouldTrigger?: boolean;
  characterIds?: string[];
  reason?: string;
  inactivityMs?: number;
  generationStartedAt?: number;
  autonomousIntentKey?: string;
  /** False for a Grouped Character Exchange opener: no reply chain follows it (#10835). */
  chainExchangeReplies?: boolean;
};

function resolveAvailableIntent(
  chatId: string,
  characterId: string,
  schedule: WeekSchedule | null,
  chatMeta: Record<string, unknown>,
  now: Date,
): { intent: MessageIntent | null; onCooldown: boolean; disabled: boolean } {
  if (!schedule) return { intent: null, onCooldown: false, disabled: false };

  const state = getActivityState(chatId);
  // Contact in a followed Roleplay counts (#10811).
  const msSinceUserLastSpoke = state ? Date.now() - getEffectiveLastUserContactAt(state) : 0;
  const hadUnansweredUserMessage = state ? state.lastUserMessageAt > state.lastAssistantMessageAt : false;
  const intent = resolveIntent(schedule, msSinceUserLastSpoke, hadUnansweredUserMessage, now);

  return {
    intent,
    onCooldown: isIntentOnCooldown(chatMeta, characterId, intent),
    disabled: intent !== "check_in" && (schedule.disabledAutonomousIntents?.includes(intent) ?? false),
  };
}

function parseMetadata(raw: RawChat["metadata"]): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return raw;
}

function shouldConsiderChat(chat: RawChat): boolean {
  if (chat.mode !== "conversation") return false;
  const meta = parseMetadata(chat.metadata);
  if (meta.internalAssistant === "professor-mari") return false;
  if (meta.multiplayerSetup === true && !meta.multiplayer) return false;
  // Character Exchanges only run on their own while check-ins are on (#10936), so they add no chats here.
  return meta.autonomousMessages === true && meta.sceneStatus !== "active";
}

function parseSsePayload(payload: string): { done: boolean; discarded: boolean; saved: boolean; error: string | null } {
  let done = false;
  let discarded = false;
  let saved = false;
  let error: string | null = null;

  for (const block of payload.split(/\n\n/u)) {
    const line = block
      .split(/\n/u)
      .find((entry) => entry.startsWith("data:"))
      ?.slice(5)
      .trim();
    if (!line) continue;
    try {
      const event = JSON.parse(line) as { type?: string; data?: unknown };
      if (event.type === "done") done = true;
      if (event.type === "generation_discarded") discarded = true;
      if (event.type === "message_saved" && (event.data as { role?: unknown } | null)?.role === "assistant") {
        saved = true;
      }
      if (event.type === "error") {
        error = typeof event.data === "string" ? event.data : "Generation failed";
      }
    } catch {
      continue;
    }
  }

  return { done, discarded, saved, error };
}

function isHardGenerationFailure(error: string, statusCode?: number): boolean {
  if (statusCode !== undefined) {
    return statusCode >= 400 && statusCode < 500 && statusCode !== 408 && statusCode !== 409 && statusCode !== 429;
  }
  return /\b(?:400|401|403|404|405|410|422)\b/u.test(error);
}

/**
 * Sweep-gate decisions (#4705), exported pure so the regression suite pins the
 * state machine against refactors — recording an idle conclusion from a sweep
 * that didn't evaluate every chat is the dormant-scheduler regression class.
 */
export function shouldSkipAutonomousSweep(
  idleSweepGeneration: number | null,
  currentGeneration: number | null,
): boolean {
  return idleSweepGeneration !== null && currentGeneration !== null && currentGeneration === idleSweepGeneration;
}

/** Returns the generation to remember as "idle since", or null when the sweep proves nothing. */
export function concludeAutonomousSweep(args: {
  inconclusive: boolean;
  sawEligible: boolean;
  generation: number | null;
}): number | null {
  return !args.inconclusive && !args.sawEligible ? args.generation : null;
}

export function startServerAutonomousScheduler(app: FastifyInstance, multiplayer?: MultiplayerAutonomy) {
  const chats = createChatsStorage(app.db);
  const runningChats = new Set<string>();
  const failureBackoffByChat = new Map<string, AutonomousFailureBackoff>();
  let stopped = false;
  let polling = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleNext = (delayMs = SERVER_AUTONOMOUS_POLL_MS) => {
    if (stopped) return;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(() => {
      void poll();
    }, delayMs);
    pollTimer.unref?.();
  };

  const isChatOnFailureBackoff = (chatId: string) => {
    const backoff = failureBackoffByChat.get(chatId);
    if (!backoff) return false;
    if (Date.now() < backoff.nextAllowedAt) return true;
    return false;
  };

  const clearFailureBackoff = (chatId: string) => {
    failureBackoffByChat.delete(chatId);
  };

  const recordFailureBackoff = (chatId: string, error: string, statusCode?: number, cause?: unknown) => {
    const previous = failureBackoffByChat.get(chatId);
    const attempts = (previous?.attempts ?? 0) + 1;
    const hardFailure = isHardGenerationFailure(error, statusCode);
    const delayMs = hardFailure
      ? Math.min(AUTONOMOUS_FAILURE_MAX_BACKOFF_MS, AUTONOMOUS_HARD_FAILURE_BACKOFF_MS * attempts)
      : Math.min(
          AUTONOMOUS_FAILURE_MAX_BACKOFF_MS,
          AUTONOMOUS_FAILURE_BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1),
        );
    failureBackoffByChat.set(chatId, {
      attempts,
      nextAllowedAt: Date.now() + delayMs,
      lastError: error,
      hardFailure,
    });
    logger.warn(
      cause === undefined ? {} : { err: cause },
      "[autonomous-scheduler] Pausing retries for chat %s for %d seconds after %s failure: %s",
      chatId,
      Math.ceil(delayMs / 1000),
      hardFailure ? "hard" : "transient",
      error,
    );
  };

  // Listed in the top bar's Working list while the message is written (owner, Dec 13): only then, never while it is
  // planned, so its timing still feels like the character's own.
  const generateAutonomousMessage = async (...args: Parameters<typeof writeAutonomousMessage>): Promise<boolean> => {
    const chatId = args[0];
    const chatName = await chats
      .getById(chatId)
      .then((chat) => (typeof chat?.name === "string" && chat.name.trim() ? chat.name.trim() : undefined))
      .catch(() => undefined);
    return runAsBackgroundWork({ kind: "autonomous-message", label: chatName, chatId }, () =>
      writeAutonomousMessage(...args),
    );
  };

  const writeAutonomousMessage = async (
    chatId: string,
    characterId: string,
    schedule: WeekSchedule | null,
    chatMeta: Record<string, unknown>,
    claimedAt?: number,
    checkIntentKey?: string,
    followsStoryTime = false,
  ): Promise<boolean> => {
    const promptTimeZone = resolveConversationTimeZone(chatMeta);
    const promptNow = toZonedWallClockDate(new Date(), promptTimeZone);
    // A character exchange turn (#10835) is not a check-in: no check-in intent, cooldown or "away" wording.
    const exchangeTurn = isExchangeIntent(checkIntentKey);
    const { intent, onCooldown, disabled } = exchangeTurn
      ? { intent: undefined, onCooldown: false, disabled: false }
      : resolveAvailableIntent(chatId, characterId, schedule, chatMeta, promptNow);
    if (onCooldown || disabled) {
      clearGenerationInProgress(chatId, claimedAt);
      return false;
    }
    // Without a schedule only the check knows why this message is due; forwarding it records
    // the intent's cooldown, so a long-absence check-in is not repeated every poll (#7055).
    const autonomousIntentKey = intent ?? checkIntentKey ?? "";
    if (chatMeta.multiplayer) {
      try {
        if (!multiplayer || !(await multiplayer.canGenerate(chatId))) return false;
        const generated = await multiplayer.generate({
          chatId,
          characterId,
          autonomousIntentKey,
          userTimeZone: promptTimeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        if (generated) {
          clearFailureBackoff(chatId);
          await chats.markAutonomousUnread(chatId, { characterId });
        }
        return generated;
      } catch (error) {
        // Both direct and delayed dispatch use this branch. A declined claim is
        // normal, but a thrown storage/coordinator failure must not retry each poll.
        recordFailureBackoff(chatId, error instanceof Error ? error.message : String(error), undefined, error);
        return false;
      } finally {
        clearGenerationInProgress(chatId, claimedAt);
      }
    }
    const response = await app.inject({
      method: "POST",
      url: "/api/generate",
      headers: androidLocalAuthInjectHeaders(),
      payload: {
        chatId,
        connectionId: null,
        forCharacterId: characterId,
        streaming: false,
        userStatus: "idle",
        // A chat following a Roleplay's time doesn't tell the model you are away: you may be in that Roleplay (#10811).
        ...(followsStoryTime || exchangeTurn ? {} : { userActivity: "away or offline" }),
        autonomous: true,
        skipPresenceDelay: true,
        autonomousIntentKey,
        userTimeZone: promptTimeZone,
      },
    });

    if (response.statusCode === 409) {
      clearGenerationInProgress(chatId, claimedAt);
      return false;
    }

    if (response.statusCode !== 200) {
      clearGenerationInProgress(chatId, claimedAt);
      recordFailureBackoff(chatId, response.payload.slice(0, 300), response.statusCode);
      logger.warn(
        "[autonomous-scheduler] Generate failed for chat %s with status %d: %s",
        chatId,
        response.statusCode,
        response.payload.slice(0, 300),
      );
      return false;
    }

    const result = parseSsePayload(response.payload);
    if (result.error) {
      clearGenerationInProgress(chatId, claimedAt);
      recordFailureBackoff(chatId, result.error);
      logger.warn("[autonomous-scheduler] Generate failed for chat %s: %s", chatId, result.error);
      // A message saved before the failure is still new to the user.
      if (result.saved) await chats.markAutonomousUnread(chatId, { characterId });
      return false;
    }
    if (!result.done) {
      clearGenerationInProgress(chatId, claimedAt);
      logger.warn("[autonomous-scheduler] Generate ended without a done event for chat %s", chatId);
      return false;
    }

    // Nothing was saved, e.g. every responder was offline or out of today's check-ins.
    if (result.discarded || !result.saved) {
      clearGenerationInProgress(chatId, claimedAt);
      clearFailureBackoff(chatId);
      return false;
    }

    clearFailureBackoff(chatId);
    await chats.markAutonomousUnread(chatId, { characterId });
    return true;
  };

  // Runs after a busy delay on a per-chat timer so the poll loop isn't blocked.
  // Owns the runningChats slot until it finishes.
  const scheduleDelayedGeneration = (
    chatId: string,
    characterId: string,
    schedule: WeekSchedule | null,
    chatMeta: Record<string, unknown>,
    claimedAt: number | undefined,
    delayMs: number,
    checkedAt: number,
  ) => {
    const timer = setTimeout(() => {
      void (async () => {
        try {
          if (stopped) return;
          if (getRecentAutonomousClientPresence(chatId, RECENT_CLIENT_PRESENCE_MS)) {
            clearGenerationInProgress(chatId, claimedAt);
            return;
          }
          if (isChatOnFailureBackoff(chatId)) {
            clearGenerationInProgress(chatId, claimedAt);
            return;
          }
          // A turn in the followed Roleplay since the eligibility check is contact: skip this check-in (#10811).
          // Reload the chat: the link or the switch may have changed during the delay, in either direction.
          const current = await chats.getById(chatId);
          const currentMeta = current ? parseMetadata(current.metadata) : {};
          const source = current ? await resolveStoryClockSource(current, currentMeta, chats) : null;
          const followsStoryTime = source !== null;
          if (source && (await readFollowedChatUserContactAt(source, chats)) > checkedAt) {
            clearGenerationInProgress(chatId, claimedAt);
            return;
          }
          const generated = await generateAutonomousMessage(
            chatId,
            characterId,
            schedule,
            chatMeta,
            claimedAt,
            undefined,
            followsStoryTime,
          );
          if (generated) {
            logger.info("[autonomous-scheduler] Generated autonomous message for chat %s (after delay)", chatId);
            if (currentMeta.characterExchanges === true && !currentMeta.multiplayer) {
              await runExchangeReplies(chatId, characterId);
            }
          }
        } catch (err) {
          clearGenerationInProgress(chatId, claimedAt);
          logger.warn(err, "[autonomous-scheduler] Failed during delayed generation for chat %s", chatId);
        } finally {
          runningChats.delete(chatId);
        }
      })();
    }, delayMs);
    timer.unref?.();
  };

  // The replies of a Character Exchange (#10835): one character at a time answers the last speaker, as the browser
  // does, until nobody wants to or the exchange's reply cap is reached. Each hop rechecks that the browser hasn't
  // taken over and nothing else is generating.
  const runExchangeReplies = async (chatId: string, firstSpeakerId: string) => {
    const activeGenerations = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
    let lastSpeakerId = firstSpeakerId;
    for (let hop = 0; hop < EXCHANGE_MAX_REPLIES; hop++) {
      if (stopped || getRecentAutonomousClientPresence(chatId, RECENT_CLIENT_PRESENCE_MS)) return;
      if (activeGenerations?.has(chatId)) return;
      const response = await app.inject({
        method: "POST",
        url: "/api/conversation/autonomous/exchange",
        headers: androidLocalAuthInjectHeaders(),
        payload: { chatId, lastSpeakerCharId: lastSpeakerId },
      });
      if (response.statusCode !== 200) return;
      const exchange = JSON.parse(response.payload) as AutonomousCheckResult;
      const nextId = exchange.shouldTrigger ? exchange.characterIds?.[0] : null;
      if (!nextId) return;
      const current = await chats.getById(chatId);
      // The browser may have taken over while the exchange check ran.
      if (!current || stopped || getRecentAutonomousClientPresence(chatId, RECENT_CLIENT_PRESENCE_MS)) {
        clearGenerationInProgress(chatId, exchange.generationStartedAt);
        return;
      }
      const generated = await generateAutonomousMessage(
        chatId,
        nextId,
        null,
        parseMetadata(current.metadata),
        exchange.generationStartedAt,
        exchange.autonomousIntentKey ?? "exchange_reply",
      );
      if (!generated) return;
      lastSpeakerId = nextId;
    }
  };

  const evaluateChat = async (chat: RawChat) => {
    if (runningChats.has(chat.id)) return;
    if (isChatOnFailureBackoff(chat.id)) return;
    const activeGenerations = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
    if (activeGenerations?.has(chat.id)) return;

    const recentPresence = getRecentAutonomousClientPresence(chat.id, RECENT_CLIENT_PRESENCE_MS);
    if (recentPresence) return;

    runningChats.add(chat.id);
    let generationStartedAt: number | undefined;
    let handedOffToTimer = false;
    try {
      if (parseMetadata(chat.metadata).multiplayer && (!multiplayer || !(await multiplayer.canGenerate(chat.id)))) {
        return;
      }
      // A followed Roleplay turn after this moment cancels a delayed check-in (#10811).
      const checkedAt = Date.now();
      const checkResponse = await app.inject({
        method: "POST",
        url: "/api/conversation/autonomous/check",
        // Injected requests come from 127.0.0.1, which Android local auth does not trust on its own (#7475).
        headers: androidLocalAuthInjectHeaders(),
        payload: {
          chatId: chat.id,
          userStatus: "idle",
          maxFollowups: OFFLINE_MAX_FOLLOWUPS,
          source: "server",
        },
      });

      if (checkResponse.statusCode !== 200) {
        logger.warn(
          "[autonomous-scheduler] Eligibility check failed for chat %s with status %d",
          chat.id,
          checkResponse.statusCode,
        );
        return;
      }

      const result = JSON.parse(checkResponse.payload) as AutonomousCheckResult;
      generationStartedAt = result.generationStartedAt;
      const characterId = result.shouldTrigger ? result.characterIds?.[0] : null;
      if (!characterId) return;

      const presence = await chats.resolveConversationPresenceState(chat.id);
      const freshChat = await chats.getById(chat.id);
      if (!freshChat) return;
      const freshMeta = parseMetadata(freshChat.metadata);
      // Only a link that still resolves changes the wording; a deleted Roleplay falls back to real time (#10811).
      const followsStoryTime = (await resolveStoryClockSource(freshChat, freshMeta, chats)) !== null;
      const promptTimeZone = resolveConversationTimeZone(freshMeta);
      const nowInstant = new Date();
      const promptNow = toZonedWallClockDate(nowInstant, promptTimeZone);
      const freshSchedules = presence.schedules;
      const statusOverrides = presence.statusOverrides;
      const schedule = freshSchedules[characterId] ?? null;

      if (schedule && !isExchangeIntent(result.autonomousIntentKey)) {
        const { status } = getEffectiveCurrentStatus(
          schedule,
          statusOverrides[characterId],
          nowInstant,
          FREE_ACTIVITY,
          promptNow,
        );
        if (status === "offline") {
          clearGenerationInProgress(chat.id, generationStartedAt);
          return;
        }
        const delayMs = getBusyDelay(status, schedule);
        if (delayMs > 0) {
          handedOffToTimer = true;
          scheduleDelayedGeneration(chat.id, characterId, schedule, freshMeta, generationStartedAt, delayMs, checkedAt);
          return;
        }
      }

      const generated = await generateAutonomousMessage(
        chat.id,
        characterId,
        schedule,
        freshMeta,
        generationStartedAt,
        result.autonomousIntentKey,
        followsStoryTime,
      );
      if (generated) {
        logger.info("[autonomous-scheduler] Generated autonomous message for chat %s", chat.id);
        // A Grouped opener already holds the group in one message; anything else may get replies (#10835).
        const chainsReplies =
          freshMeta.characterExchanges === true && !freshMeta.multiplayer && result.chainExchangeReplies !== false;
        if (chainsReplies) await runExchangeReplies(chat.id, characterId);
      }
    } catch (err) {
      clearGenerationInProgress(chat.id, generationStartedAt);
      // One warning per failure: the backoff line carries the error, and the backoff itself spaces them out.
      recordFailureBackoff(chat.id, err instanceof Error ? err.message : String(err), undefined, err);
    } finally {
      if (!handedOffToTimer) runningChats.delete(chat.id);
    }
  };

  // Sweep gate (#4705): when a CONCLUSIVE sweep found no eligible chats and
  // the chats table hasn't been written since, skip the full list + metadata
  // parse. Any chats-table write (including enabling autonomous messages from
  // any device — all writes come through this server, and transaction
  // rollbacks bump the counter too) re-arms the sweep, so pickup stays within
  // one poll interval. When the store doesn't expose the counter, the gate
  // degrades to always sweeping.
  const readChatsWriteGeneration = (): number | null => {
    const fileStore = (app.db as { _fileStore?: { getTableWriteGeneration?: (table: string) => number } })._fileStore;
    const generation = fileStore?.getTableWriteGeneration?.("chats");
    return typeof generation === "number" ? generation : null;
  };
  let idleSweepGeneration: number | null = null;
  // When each enabled chat was last evaluated, so the concurrency cap takes turns through all of them.
  let lastEvaluatedAt = new Map<string, number>();

  const poll = async () => {
    if (stopped || polling) return;
    polling = true;
    try {
      // Capture BEFORE listing: a write that lands mid-sweep bumps the live
      // generation past this snapshot, so the next poll re-sweeps (safe side).
      const generation = readChatsWriteGeneration();
      if (shouldSkipAutonomousSweep(idleSweepGeneration, generation)) {
        return;
      }
      const eligibleChats = ((await chats.list()) as RawChat[]).filter(shouldConsiderChat);
      // Least recently evaluated first: the list is newest-first, so always starting
      // at its top let the same chats take every slot while the rest starved (#7055).
      // Rebuilt from this sweep so deleted or disabled chats are forgotten.
      lastEvaluatedAt = new Map(eligibleChats.map((chat) => [chat.id, lastEvaluatedAt.get(chat.id) ?? 0]));
      eligibleChats.sort((a, b) => lastEvaluatedAt.get(a.id)! - lastEvaluatedAt.get(b.id)!);
      let inconclusive = false;
      for (const chat of eligibleChats) {
        if (stopped) {
          inconclusive = true;
          break;
        }
        if (runningChats.size >= MAX_SERVER_AUTONOMOUS_CONCURRENT_EVALUATIONS) break;
        lastEvaluatedAt.set(chat.id, Date.now());
        void evaluateChat(chat);
      }
      // Only a sweep that saw EVERY chat may record the none-eligible
      // conclusion: delayed generations can finish through paths that never
      // write the chats table, so recording it from an inconclusive sweep
      // could leave the scheduler dormant with enabled chats (#4705).
      idleSweepGeneration = concludeAutonomousSweep({
        inconclusive,
        sawEligible: eligibleChats.length > 0,
        generation,
      });
    } catch (err) {
      // The poll repeats every few seconds; a lasting failure logs once a minute with a repeat count.
      logRateLimited("warn", "autonomous-scheduler:poll", err, "[autonomous-scheduler] Poll failed");
    } finally {
      polling = false;
      scheduleNext();
    }
  };

  const stop = () => {
    stopped = true;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
  };

  scheduleNext(SERVER_AUTONOMOUS_INITIAL_DELAY_MS);
  // A server that already listens takes no hook, so its caller stops the scheduler.
  if (!app.server?.listening) {
    app.addHook("onClose", async () => {
      stop();
    });
  }

  logger.info("[autonomous-scheduler] Server-side autonomous scheduler started");

  return { stop };
}
