// Conversation: Autonomous Messaging Service
// Tracks user inactivity per chat and determines when characters
// should send autonomous messages. Also handles character-to-character
// exchanges in group chats.

import { FREE_ACTIVITY, type ConversationStatusOverride } from "@marinara-engine/shared";
import { getEffectiveCurrentStatus, type WeekSchedule } from "./schedule.service.js";

// Types

export interface AutonomousCheckResult {
  /** Whether an autonomous message should be triggered */
  shouldTrigger: boolean;
  /** Which character(s) should send a message */
  characterIds: string[];
  /** Why this was triggered */
  reason:
    | "user_inactivity"
    | "user_reaction"
    | "character_exchange"
    | "none"
    | "generation_in_progress"
    | "daily_budget_exhausted"
    | "intent_cooldown"
    | "exchange_cap";
  /** How long the user has been inactive (ms) */
  inactivityMs: number;
  /** Timestamp when a generation claim started, if one was created */
  generationStartedAt?: number;
}

export type AutonomousClientPresenceStatus = "active" | "idle" | "dnd";

/** Auto-reset generationInProgress after this many ms (5 minutes) */
const GENERATION_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * A lone user reaction (no text after it) lets the first autonomous response fire
 * after this fraction of the character's normal quiet threshold — snappier than
 * plain silence, since the user actively engaged…
 */
const REACTION_GATE_FRACTION = 0.34;
/** …but never sooner than this, so a character never reacts within a few seconds. */
const REACTION_MIN_GATE_MS = 30 * 1000;

export interface ChatActivityState {
  /** Timestamp of the last user message */
  lastUserMessageAt: number;
  /** Timestamp of the last assistant message */
  lastAssistantMessageAt: number;
  /** Timestamp of the last lone user reaction (an emoji reaction with no text after it). */
  lastUserReactionAt?: number;
  /** Per-character autonomous message tracking: count sent + timestamp of last autonomous msg */
  autonomousMessages: Map<string, { count: number; lastSentAt: number }>;
  /** Timestamp when generation started, or null if not in progress */
  generationInProgressSince: number | null;
  /**
   * Role of the chat's last message ("user"/"assistant"/other), maintained so
   * repeat autonomous checks can answer "did the user speak last?" without
   * reading the transcript — an unconditional read would load the chat's
   * whole storage unit on every 30s poll (#5592). Seeded from the
   * transcript once, then kept live by the record* calls on the send paths.
   */
  lastMessageRole?: string | null;
  /** Last status reported by a connected client autonomous poller. */
  clientPresence?: { status: AutonomousClientPresenceStatus; updatedAt: number };
  /**
   * When the user last wrote in the Roleplay or Game this Conversation follows ("Follow roleplay time", #10811).
   * Counts as contact for inactivity and follow-ups. Kept apart from lastUserMessageAt, which only this chat's own
   * messages move, so a Roleplay turn never looks like an unanswered DM here.
   */
  followedChatUserContactAt?: number;
  /** Character exchange replies saved since the last other message (#10835); capped per exchange. */
  exchangeReplyCount?: number;
}

/**
 * Character exchange limits (#10835). An exchange is one opener plus its replies.
 * ponytail: fixed numbers; make them chat settings if people ask for longer or more frequent exchanges.
 */
/** Exchanges you haven't seen before they pause; opening the chat lets them go on. */
export const EXCHANGE_UNSEEN_CAP = 2;
/** Exchanges since your last message in the chat, read or not; only writing there lets them go on. */
export const EXCHANGE_SINCE_USER_MESSAGE_CAP = 6;
/** Replies in one exchange after its opening message (Individual groups). */
export const EXCHANGE_MAX_REPLIES = 3;

function readExchangeRunCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function readExchangeRuns(chatMeta: Record<string, unknown>): { unseen: number; sinceUserMessage: number } {
  return {
    unseen: readExchangeRunCount(chatMeta.autonomousExchangeRunsUnseen),
    sinceUserMessage: readExchangeRunCount(chatMeta.autonomousExchangeRunsSinceUserMessage),
  };
}

export function exchangeRunsCapped(chatMeta: Record<string, unknown>): boolean {
  const runs = readExchangeRuns(chatMeta);
  return runs.unseen >= EXCHANGE_UNSEEN_CAP || runs.sinceUserMessage >= EXCHANGE_SINCE_USER_MESSAGE_CAP;
}

/** Metadata patch for a saved exchange opener: one more exchange you haven't seen and haven't answered. */
export function buildExchangeOpenerPatch(chatMeta: Record<string, unknown>): Record<string, number> {
  const runs = readExchangeRuns(chatMeta);
  return {
    autonomousExchangeRunsUnseen: runs.unseen + 1,
    autonomousExchangeRunsSinceUserMessage: runs.sinceUserMessage + 1,
  };
}

/** Counts a saved autonomous message toward the current exchange: replies add up, anything else starts over. */
export function recordAutonomousExchangeTurn(chatId: string, isExchangeReply: boolean): void {
  const state = activityStates.get(chatId);
  if (!state) return;
  state.exchangeReplyCount = isExchangeReply ? (state.exchangeReplyCount ?? 0) + 1 : 0;
}

export type DailyBudgetMeta = {
  date: string;
  counts: Record<string, number>;
};

// In-memory activity tracker
// Keyed by chatId. This is intentionally in-memory since it's just timing state.
const activityStates = new Map<string, ChatActivityState>();

/** The latest contact with the user: in this chat, or in the chat it follows (#10811). */
export function getEffectiveLastUserContactAt(state: ChatActivityState | undefined): number {
  if (!state) return 0;
  return Math.max(state.lastUserMessageAt, state.followedChatUserContactAt ?? 0);
}

/** Sets (or clears, with 0) the followed chat's latest user message for a chat that already has activity state. */
export function setFollowedChatUserContact(chatId: string, contactAt: number): void {
  const state = activityStates.get(chatId);
  if (!state) return;
  if (contactAt > 0) state.followedChatUserContactAt = contactAt;
  else delete state.followedChatUserContactAt;
}

export function getActivityState(chatId: string): ChatActivityState | undefined {
  return activityStates.get(chatId);
}

function toScheduleDateKey(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readDailyBudgetMeta(value: unknown): DailyBudgetMeta | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.date !== "string" || !record.counts || typeof record.counts !== "object") return null;

  const counts: Record<string, number> = {};
  for (const [characterId, count] of Object.entries(record.counts as Record<string, unknown>)) {
    if (typeof count === "number" && Number.isFinite(count) && count > 0) {
      counts[characterId] = Math.floor(count);
    }
  }

  return { date: record.date, counts };
}

export function getAutonomousDailyBudget(chatMeta: Record<string, unknown>, now: Date = new Date()): DailyBudgetMeta {
  const today = toScheduleDateKey(now);
  const budget = readDailyBudgetMeta(chatMeta.autonomousDailyBudget);
  return budget?.date === today ? budget : { date: today, counts: {} };
}

function readAutonomousDailyCapOverride(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(1, Math.floor(value));
}

/** Only these fields set the cap, so a scheduleless character can pass its card talkativeness. */
type DailyCapSchedule = Pick<WeekSchedule, "talkativeness" | "autonomousDailyCapOverride">;

export function dailyCapForCharacter(
  schedule: DailyCapSchedule | undefined,
  chatMeta?: Record<string, unknown>,
): number {
  const chatCap = chatMeta ? readAutonomousDailyCapOverride(chatMeta.autonomousDailyCapOverride) : null;
  const characterCap = readAutonomousDailyCapOverride(schedule?.autonomousDailyCapOverride);
  if (chatCap != null && characterCap != null) return Math.min(chatCap, characterCap);
  if (characterCap != null) return characterCap;
  if (chatCap != null) return chatCap;

  const talkativeness = schedule?.talkativeness ?? 50;
  if (talkativeness >= 80) return 8;
  if (talkativeness >= 60) return 6;
  if (talkativeness >= 40) return 5;
  if (talkativeness >= 20) return 3;
  return 2;
}

/** Individual-mode groups share one daily check-in count across their characters (#3887). */
export function sharesAutonomousDailyBudget(chatMeta: Record<string, unknown>): boolean {
  return chatMeta.groupChatMode === "individual";
}

export function isAutonomousDailyBudgetExhausted(
  characterId: string,
  schedule: DailyCapSchedule | undefined,
  chatMeta: Record<string, unknown>,
  now: Date = new Date(),
): boolean {
  const budget = getAutonomousDailyBudget(chatMeta, now);
  const checkInCount = sharesAutonomousDailyBudget(chatMeta)
    ? Object.values(budget.counts).reduce((total, count) => total + count, 0)
    : (budget.counts[characterId] ?? 0);
  return checkInCount >= dailyCapForCharacter(schedule, chatMeta);
}

export function buildAutonomousDailyBudgetPatch(
  chatMeta: Record<string, unknown>,
  characterId: string,
  now: Date = new Date(),
): { autonomousDailyBudget: DailyBudgetMeta } {
  const budget = getAutonomousDailyBudget(chatMeta, now);
  return {
    autonomousDailyBudget: {
      date: budget.date,
      counts: {
        ...budget.counts,
        [characterId]: (budget.counts[characterId] ?? 0) + 1,
      },
    },
  };
}

/**
 * Record that the user sent a message in a chat.
 */
export function recordUserActivity(
  chatId: string,
  opts: { preserveGenerationInProgress?: boolean; occurredAt?: number } = {},
): void {
  const now =
    typeof opts.occurredAt === "number" && Number.isFinite(opts.occurredAt)
      ? Math.min(Date.now(), opts.occurredAt)
      : Date.now();
  const existing = activityStates.get(chatId);
  if (existing) {
    existing.lastUserMessageAt = now;
    existing.lastMessageRole = "user";
    existing.autonomousMessages.clear(); // Reset — user is active again
    existing.exchangeReplyCount = 0;
    if (!opts.preserveGenerationInProgress) {
      existing.generationInProgressSince = null;
    }
  } else {
    activityStates.set(chatId, {
      lastUserMessageAt: now,
      lastAssistantMessageAt: 0,
      lastMessageRole: "user",
      autonomousMessages: new Map(),
      generationInProgressSince: null,
    });
  }
}

/**
 * Record that the user reacted to a message (an emoji reaction). Tracked separately
 * from messages so a lone reaction can nudge the autonomous cadence a little sooner
 * than plain silence, WITHOUT counting as a full user message (which would reset
 * follow-up state and clear the un-needy escalation).
 */
export function recordUserReaction(chatId: string): void {
  const now = Date.now();
  const existing = activityStates.get(chatId);
  if (existing) {
    existing.lastUserReactionAt = now;
  } else {
    activityStates.set(chatId, {
      lastUserMessageAt: 0,
      lastAssistantMessageAt: 0,
      lastUserReactionAt: now,
      autonomousMessages: new Map(),
      generationInProgressSince: null,
    });
  }
}

/**
 * Record that an assistant message was sent (either user-triggered or autonomous).
 */
export function recordAssistantActivity(chatId: string, characterId?: string, messageTimestampMs?: number): void {
  const existing = activityStates.get(chatId);
  if (existing) {
    const now = Date.now();
    existing.lastAssistantMessageAt = now;
    // Ordering guard for lastMessageRole: the record call runs a few awaits
    // AFTER the assistant row persisted, and a user message can land in that
    // window — its record already set the role. When the caller can supply
    // the assistant MESSAGE's timestamp, an older-than-the-user's message
    // must not steal the role back; callers without a message (generic
    // activity pings) keep last-writer-wins.
    if (messageTimestampMs === undefined || messageTimestampMs >= existing.lastUserMessageAt) {
      existing.lastMessageRole = "assistant";
    }
    if (characterId) {
      const stored = existing.autonomousMessages.get(characterId);
      // A followed Roleplay turn after the last check-in ended that chain (#10811): count from zero again.
      const prev = stored && stored.lastSentAt >= (existing.followedChatUserContactAt ?? 0) ? stored : undefined;
      existing.autonomousMessages.set(characterId, {
        count: (prev?.count ?? 0) + 1,
        lastSentAt: now,
      });
    }
    existing.generationInProgressSince = null;
  }
}

/**
 * Mark that an autonomous generation is in progress for a chat.
 */
export function markGenerationInProgress(chatId: string): number {
  const now = Date.now();
  const state = activityStates.get(chatId);
  if (state) {
    state.generationInProgressSince = now;
  } else {
    activityStates.set(chatId, {
      lastUserMessageAt: 0,
      lastAssistantMessageAt: 0,
      autonomousMessages: new Map(),
      generationInProgressSince: now,
    });
  }
  return now;
}

/**
 * Clear a generation-in-progress marker. If `startedAt` is supplied, only
 * clear the marker that this caller created.
 */
export function clearGenerationInProgress(chatId: string, startedAt?: number): void {
  const state = activityStates.get(chatId);
  if (!state) return;
  if (startedAt != null && state.generationInProgressSince !== startedAt) return;
  state.generationInProgressSince = null;
}

/**
 * Initialize activity state from DB messages if not already tracked in memory.
 * This handles server restarts and fresh page loads — we look at the most recent
 * messages to reconstruct timing state so autonomous messaging can resume.
 */
/**
 * A Roleplay DM's context row (#10820) stands for the user's Roleplay turn the DM answered, as the user row it
 * replaced did, so a restart rebuilds the same activity for the DM chat.
 */
function isUserActivityRow(message: { role: string; extra?: unknown }): boolean {
  if (message.role === "user") return true;
  if (message.role !== "system" || message.extra == null) return false;
  let extra: unknown = message.extra;
  if (typeof extra === "string") {
    try {
      extra = JSON.parse(extra);
    } catch {
      return false;
    }
  }
  const context = (extra as { roleplayDmContext?: unknown } | null)?.roleplayDmContext;
  return typeof context === "object" && context !== null;
}

export function initializeActivityFromMessages(
  chatId: string,
  messages: Array<{ role: string; createdAt?: string; characterId?: string | null; extra?: unknown }>,
): void {
  // A PARTIAL state routinely exists before the seed runs:
  // recordAutonomousClientPresence creates a zeroed one at the top of the
  // same request. Bailing on mere existence would let the seed latch with
  // the transcript timestamps and lastMessageRole never populated (the
  // pre-#5592 code tolerated this because the catch-up branch re-read the
  // transcript each tick; it no longer does). Merge instead: fill only the
  // fields live activity has not already set, so real recorded activity is
  // never overwritten by transcript-derived values.
  const existing = activityStates.get(chatId);
  if (existing && (existing.lastUserMessageAt > 0 || existing.lastAssistantMessageAt > 0)) return;
  if (messages.length === 0) return;

  let lastUserAt = 0;
  let lastAssistantAt = 0;

  // Scan messages in reverse to find timestamps efficiently
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]!;
    const ts = msg.createdAt ? new Date(msg.createdAt).getTime() : 0;
    if (isUserActivityRow(msg) && !lastUserAt) lastUserAt = ts;
    if (msg.role === "assistant" && !lastAssistantAt) lastAssistantAt = ts;
    if (lastUserAt && lastAssistantAt) break;
  }

  if (!lastUserAt) return; // No user messages — can't initialize

  const lastMessage = messages[messages.length - 1]!;
  const lastMessageRole = isUserActivityRow(lastMessage) ? "user" : (lastMessage.role ?? null);
  if (existing) {
    existing.lastUserMessageAt = lastUserAt;
    existing.lastAssistantMessageAt = lastAssistantAt;
    existing.lastMessageRole ??= lastMessageRole;
    return;
  }
  activityStates.set(chatId, {
    lastUserMessageAt: lastUserAt,
    lastAssistantMessageAt: lastAssistantAt,
    lastMessageRole,
    autonomousMessages: new Map(),
    generationInProgressSince: null,
  });
}

export function recordAutonomousClientPresence(
  chatId: string,
  status: AutonomousClientPresenceStatus = "active",
): void {
  const now = Date.now();
  const state = activityStates.get(chatId);
  if (state) {
    state.clientPresence = { status, updatedAt: now };
    return;
  }

  activityStates.set(chatId, {
    lastUserMessageAt: 0,
    lastAssistantMessageAt: 0,
    autonomousMessages: new Map(),
    generationInProgressSince: null,
    clientPresence: { status, updatedAt: now },
  });
}

export function getRecentAutonomousClientPresence(chatId: string, maxAgeMs: number) {
  const presence = activityStates.get(chatId)?.clientPresence;
  if (!presence) return null;
  if (Date.now() - presence.updatedAt > maxAgeMs) return null;
  return presence;
}

/**
 * Check whether any character in a chat should send an autonomous message.
 */
export function checkAutonomousMessaging(
  chatId: string,
  characterSchedules: Record<string, WeekSchedule>,
  isGroupChat: boolean,
  opts: {
    maxFollowups?: number;
    statusOverrides?: Record<string, ConversationStatusOverride>;
    actualNow?: Date;
    scheduleNow?: Date;
    /**
     * Pace the whole chat like one character: once anyone checks in, the next
     * check-in waits the doubled follow-up time, and anyone whose own first wait
     * has passed may take it. Used where the daily limit is shared, so it is not
     * spent in one burst (#7055).
     */
    sharedCadence?: boolean;
  } = {},
): AutonomousCheckResult {
  const noTrigger: AutonomousCheckResult = {
    shouldTrigger: false,
    characterIds: [],
    reason: "none",
    inactivityMs: 0,
  };

  const state = activityStates.get(chatId);
  if (!state) return noTrigger;

  // Auto-reset stuck generation flag after timeout
  if (state.generationInProgressSince) {
    if (Date.now() - state.generationInProgressSince > GENERATION_TIMEOUT_MS) {
      state.generationInProgressSince = null;
    } else {
      return { ...noTrigger, reason: "generation_in_progress" };
    }
  }

  const now = Date.now();
  const lastReactionAt = state.lastUserReactionAt ?? 0;
  // A lone reaction (no text after it) is the latest user action when it's newer
  // than the last user message. It opens a shorter gate for the FIRST autonomous
  // response and never accelerates follow-ups, so characters stay un-needy.
  // Contact in a followed Roleplay counts as contact here (#10811); only this chat's own messages make one.
  const lastContactAt = getEffectiveLastUserContactAt(state);
  const followedContactAt = state.followedChatUserContactAt ?? 0;
  const hasLoneReaction = lastReactionAt > lastContactAt;
  const inactivityMs = state.lastUserMessageAt > 0 ? now - lastContactAt : 0;
  const timeSinceReaction = hasLoneReaction ? now - lastReactionAt : Infinity;

  // Nothing to act on — the user has neither messaged nor reacted
  if (state.lastUserMessageAt === 0 && !hasLoneReaction) return noTrigger;

  // Check each character for inactivity threshold
  const eligibleCharacters: Array<{ id: string; priority: number; reactionDriven: boolean }> = [];
  // Shared cadence: characters whose own first wait has passed may take a turn once one is due.
  const readyForSharedTurn: typeof eligibleCharacters = [];

  // Maximum autonomous follow-ups before a character stops messaging
  const maxFollowups = Math.max(1, Math.min(3, Math.floor(opts.maxFollowups ?? 3)));
  const actualNow = opts.actualNow ?? new Date();
  const scheduleNow = opts.scheduleNow ?? actualNow;

  let chatSentCount = 0;
  let chatLastSentAt = 0;
  if (opts.sharedCadence) {
    for (const sent of state.autonomousMessages.values()) {
      // A Roleplay turn after a check-in ends that chain, as a message here does.
      if (sent.lastSentAt < followedContactAt) continue;
      chatSentCount += sent.count;
      chatLastSentAt = Math.max(chatLastSentAt, sent.lastSentAt);
    }
  }

  for (const [charId, schedule] of Object.entries(characterSchedules)) {
    const { status } = getEffectiveCurrentStatus(
      schedule,
      opts.statusOverrides?.[charId],
      actualNow,
      FREE_ACTIVITY,
      scheduleNow,
    );

    // Can't send if offline or sleeping
    if (status === "offline") continue;

    // Base inactivity threshold
    const baseThresholdMs =
      status === "dnd"
        ? schedule.inactivityThresholdMinutes * 60 * 1000 * 3 // 3x threshold when busy
        : schedule.inactivityThresholdMinutes * 60 * 1000;

    const storedAutonomous = state.autonomousMessages.get(charId);
    // A Roleplay turn after this character's last check-in ends its follow-up chain (#10811).
    const prevAutonomous =
      storedAutonomous && storedAutonomous.lastSentAt >= followedContactAt ? storedAutonomous : undefined;
    const ownSentCount = prevAutonomous?.count ?? 0;
    const sentCount = opts.sharedCadence ? chatSentCount : ownSentCount;
    const lastSentAt = opts.sharedCadence ? chatLastSentAt : (prevAutonomous?.lastSentAt ?? 0);

    // Cap follow-ups — don't spam the user endlessly
    if (sentCount >= maxFollowups) continue;

    if (sentCount === 0) {
      // First autonomous message. Normally gated by inactivity since the user's
      // last message; a lone reaction opens a shorter, reaction-specific gate (a
      // fraction of the threshold, floored so it's never near-instant).
      const reactionGateMs = Math.min(
        baseThresholdMs,
        Math.max(REACTION_MIN_GATE_MS, Math.round(baseThresholdMs * REACTION_GATE_FRACTION)),
      );
      const inactivityEligible = state.lastUserMessageAt > 0 && inactivityMs >= baseThresholdMs;
      const reactionEligible = hasLoneReaction && timeSinceReaction >= reactionGateMs;
      if (inactivityEligible || reactionEligible) {
        const reactionDriven = reactionEligible && !inactivityEligible;
        eligibleCharacters.push({
          id: charId,
          priority: schedule.talkativeness + (status === "online" ? 20 : 0) + (reactionDriven ? 15 : 0),
          reactionDriven,
        });
      }
    } else {
      // Follow-up messages — measure from the last autonomous message, with escalating cooldown
      // Each follow-up doubles the cooldown: 2x, 4x base threshold. Reactions do NOT
      // accelerate follow-ups (keeps characters un-needy after the first reach-out).
      const cooldownMultiplier = Math.pow(2, sentCount);
      const followUpThresholdMs = baseThresholdMs * cooldownMultiplier;
      const timeSinceLastAutonomous = now - lastSentAt;

      const candidate = {
        id: charId,
        priority: schedule.talkativeness + (status === "online" ? 20 : 0) - ownSentCount * 10, // Lower priority for repeat messages
        reactionDriven: false,
      };
      if (timeSinceLastAutonomous >= followUpThresholdMs) eligibleCharacters.push(candidate);
      else if (opts.sharedCadence && state.lastUserMessageAt > 0 && inactivityMs >= baseThresholdMs) {
        readyForSharedTurn.push(candidate);
      }
    }
  }

  if (eligibleCharacters.length === 0) return noTrigger;
  // The chattiest character sets the shared pace; it doesn't get every turn (#7055).
  eligibleCharacters.push(...readyForSharedTurn);

  // Sort by priority (highest first)
  eligibleCharacters.sort((a, b) => b.priority - a.priority);

  const top = eligibleCharacters[0]!;
  const reason: AutonomousCheckResult["reason"] = top.reactionDriven ? "user_reaction" : "user_inactivity";

  if (isGroupChat) {
    return {
      shouldTrigger: true,
      characterIds: eligibleCharacters.map((candidate) => candidate.id),
      reason,
      inactivityMs,
    };
  }

  // In DMs, only one character
  return { shouldTrigger: true, characterIds: [top.id], reason, inactivityMs };
}

/**
 * For group chats: check if characters should chat with each other.
 * Asked after a check-in or an exchange turn saved a message, to see if another
 * character wants to respond to what was just said (at most EXCHANGE_MAX_REPLIES per exchange, #10835).
 * Who answers is drawn weighted by Talkativeness; that character then rolls against it. The first reply after the
 * user's own message skips the roll, so the chain doesn't depend on luck (#10936).
 */
export function checkCharacterExchange(
  chatId: string,
  lastSpeakerCharId: string,
  characterSchedules: Record<string, WeekSchedule>,
  statusOverrides: Record<string, ConversationStatusOverride> = {},
  now: Date = new Date(),
  scheduleNow: Date = now,
  /** afterUserMessage: the chain after the user's own message (#10936), which needs no quiet time first. */
  opts: { afterUserMessage?: boolean; random?: () => number } = {},
): AutonomousCheckResult {
  const noTrigger: AutonomousCheckResult = {
    shouldTrigger: false,
    characterIds: [],
    reason: "none",
    inactivityMs: 0,
  };
  const random = opts.random ?? Math.random;

  const state = activityStates.get(chatId);
  if (!state) return noTrigger;
  if (state.generationInProgressSince) {
    if (Date.now() - state.generationInProgressSince > GENERATION_TIMEOUT_MS) {
      state.generationInProgressSince = null;
    } else {
      return { ...noTrigger, reason: "generation_in_progress" };
    }
  }

  // After a check-in, only once the user has been inactive for at least 30 seconds. The chain after the user's own
  // message starts right after the answers to it.
  const inactivityMs = Date.now() - state.lastUserMessageAt;
  if (!opts.afterUserMessage && inactivityMs < 30_000) return noTrigger;
  if ((state.exchangeReplyCount ?? 0) >= EXCHANGE_MAX_REPLIES) return { ...noTrigger, reason: "exchange_cap" };

  const eligible: Array<{ id: string; weight: number }> = [];

  for (const [charId, schedule] of Object.entries(characterSchedules)) {
    if (charId === lastSpeakerCharId) continue;

    const { status } = getEffectiveCurrentStatus(schedule, statusOverrides[charId], now, FREE_ACTIVITY, scheduleNow);
    if (status === "offline") continue;
    if (status === "dnd") continue; // Busy characters don't join casual exchanges

    // Talkativeness 0 never jumps in.
    if (schedule.talkativeness > 0) eligible.push({ id: charId, weight: schedule.talkativeness });
  }

  if (eligible.length === 0) return noTrigger;

  // Order by a draw weighted by Talkativeness (exponential keys, sampling without replacement), so a character with
  // talkativeness 80 is picked first eight times as often as one with 10.
  const ordered = eligible
    .map((entry) => ({ ...entry, key: -Math.log(1 - random()) / entry.weight }))
    .sort((a, b) => a.key - b.key);
  const candidate = ordered[0]!;
  // The picked character then rolls: talkativeness 80 answers 80% of the time. Not the first reply after the user's
  // own message, which always comes.
  const firstAfterUser = opts.afterUserMessage === true && (state.exchangeReplyCount ?? 0) === 0;
  if (!firstAfterUser && random() * 100 > candidate.weight) return noTrigger;

  return {
    shouldTrigger: true,
    characterIds: ordered.map((entry) => entry.id),
    reason: "character_exchange",
    inactivityMs,
  };
}

/**
 * For group chats with Character Exchanges on (#10835): should a character start a conversation with the others?
 * Only asked while check-ins are on too (#10936), but not a check-in itself. Due once the chat has been quiet (any message, or a turn in a followed Roleplay) for the
 * character's check-in threshold, times one more for each exchange since the user last wrote, so openers slow down
 * while nobody answers them. Only characters who are due are weighed, by Talkativeness. The caller handles the
 * exchange caps, the daily limit and paused or scene-busy characters.
 */
export function checkExchangeOpener(
  chatId: string,
  characterSchedules: Record<string, WeekSchedule>,
  opts: {
    statusOverrides?: Record<string, ConversationStatusOverride>;
    actualNow?: Date;
    scheduleNow?: Date;
    exchangesSinceUserMessage?: number;
    random?: () => number;
  } = {},
): AutonomousCheckResult {
  const noTrigger: AutonomousCheckResult = {
    shouldTrigger: false,
    characterIds: [],
    reason: "none",
    inactivityMs: 0,
  };

  const state = activityStates.get(chatId);
  // Only after the user has written in this chat once, as with check-ins.
  if (!state || state.lastUserMessageAt === 0) return noTrigger;
  if (state.generationInProgressSince) {
    if (Date.now() - state.generationInProgressSince > GENERATION_TIMEOUT_MS) {
      state.generationInProgressSince = null;
    } else {
      return { ...noTrigger, reason: "generation_in_progress" };
    }
  }

  const now = Date.now();
  const inactivityMs = now - state.lastUserMessageAt;
  if (inactivityMs < 30_000) return noTrigger;
  // Contact in a followed Roleplay counts as activity, so openers wait while the user plays there (#10811).
  const lastActivityAt = Math.max(getEffectiveLastUserContactAt(state), state.lastAssistantMessageAt);
  const quietMs = now - lastActivityAt;
  const slowdown = 1 + Math.max(0, Math.floor(opts.exchangesSinceUserMessage ?? 0));
  const actualNow = opts.actualNow ?? new Date();
  const scheduleNow = opts.scheduleNow ?? actualNow;

  const due: Array<{ id: string; weight: number }> = [];
  // An opener needs someone to talk to: at least one other character who is around, due or not.
  let available = 0;
  for (const [charId, schedule] of Object.entries(characterSchedules)) {
    const { status } = getEffectiveCurrentStatus(
      schedule,
      opts.statusOverrides?.[charId],
      actualNow,
      "free time",
      scheduleNow,
    );
    if (status === "offline" || status === "dnd") continue;
    available++;
    // 0 means this character never messages unprompted.
    if (!(schedule.inactivityThresholdMinutes > 0) || !(schedule.talkativeness > 0)) continue;
    if (quietMs < schedule.inactivityThresholdMinutes * 60 * 1000 * slowdown) continue;
    due.push({ id: charId, weight: schedule.talkativeness });
  }
  if (due.length === 0 || available < 2) return noTrigger;

  // Weighted order by Talkativeness: the first is the opener, the rest are fallbacks if the limit stops it.
  const random = opts.random ?? Math.random;
  const ordered: string[] = [];
  const pool = [...due];
  while (pool.length > 0) {
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = random() * total;
    let index = pool.findIndex((entry) => (roll -= entry.weight) < 0);
    if (index < 0) index = pool.length - 1;
    ordered.push(pool[index]!.id);
    pool.splice(index, 1);
  }

  return { shouldTrigger: true, characterIds: ordered, reason: "character_exchange", inactivityMs };
}

/**
 * Clean up activity state for a chat (when chat is deleted or closed).
 */
export function clearChatActivity(chatId: string): void {
  activityStates.delete(chatId);
}
