// The work behind the presence and autonomous-message routes: who is online, whether a check-in or a Character
// Exchange is due and who sends it, and how long a busy character takes to answer.
import { normalizeGroupChatMode, type CharacterData, type ConversationStatusOverride } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage, withCharacterUpdateQueue } from "../storage/characters.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { chatWaitsForPermission } from "../generation/connection-resolution.js";
import { resolveSceneBusyCharacterIds } from "../generation/scene-context-runtime.js";
import { resolveActiveCharacterIds } from "../../routes/generate/generate-route-utils.js";
import { getActiveTurnGame } from "../turn-games/turn-game-runner.service.js";
import {
  CONVERSATION_STATUS_AVAILABILITY_RANK,
  getEffectiveCurrentStatus,
  scheduleNeedsRefresh,
  getMonday,
  getBusyDelay,
  type WeekSchedule,
  type CharacterSchedules,
} from "./schedule.service.js";
import {
  buildAutonomousDailyBudgetPatch,
  checkAutonomousMessaging,
  checkCharacterExchange,
  getActivityState,
  getAutonomousDailyBudget,
  getEffectiveLastUserContactAt,
  setFollowedChatUserContact,
  isAutonomousDailyBudgetExhausted,
  sharesAutonomousDailyBudget,
  recordUserActivity,
  recordAutonomousClientPresence,
  markGenerationInProgress,
  initializeActivityFromMessages,
  checkExchangeOpener,
  exchangeRunsCapped,
  readExchangeRuns,
  type AutonomousCheckResult,
} from "./autonomous.service.js";
import {
  chatFollowsLinkedStoryTime,
  mergeLastContact,
  readFollowedChatLastContact,
  readFollowedChatUserContactAt,
  resolveStoryClockSource,
} from "./story-clock.js";
import { readConversationStoryTime } from "./story-time.js";
import { resolveConversationTimeZone, toZonedWallClockDate } from "./timezone.js";
import { getIntentHint, isIntentOnCooldown, resolveIntent, type MessageIntent } from "./intent.service.js";
import { hasSchedules, readCharacterSchedule } from "./schedule-cards.js";
import { FREE_ACTIVITY } from "@marinara-engine/shared";

export type AutonomousUserStatus = "active" | "idle" | "dnd";

type AutonomousIntentPayload = {
  autonomousIntent?: string;
  autonomousIntentPrompt?: string;
  autonomousIntentKey?: MessageIntent;
  onCooldown: boolean;
};

type AutonomousCandidateEvaluation =
  { ok: true; intent: AutonomousIntentPayload } | { ok: false; reason: "daily_budget_exhausted" | "intent_cooldown" };

/**
 * Chats whose in-memory activity state has been seeded from the transcript
 * this process (#5592). Latched even when the transcript could not seed
 * a state (e.g. no user messages yet) — live recordUserActivity covers those
 * from the first real message — so a repeat autonomous check NEVER re-reads
 * the transcript, keeping idle checks free of lazy-table queries.
 */
const seededAutonomousActivityChats = new Set<string>();
/** In-flight transcript seeds, so concurrent checks share one read and a failed read is retried. */
const autonomousActivitySeeds = new Map<string, Promise<void>>();

export function normalizeAutonomousUserStatus(value: unknown): AutonomousUserStatus {
  return value === "idle" || value === "dnd" ? value : "active";
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function getCharacterCardTalkativeness(data: unknown): number {
  let parsed: CharacterData | null = null;
  if (typeof data === "string") {
    try {
      parsed = JSON.parse(data) as CharacterData;
    } catch {
      return 50;
    }
  } else if (data && typeof data === "object") {
    parsed = data as CharacterData;
  }

  const raw = parsed?.extensions?.talkativeness;
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return 50;
  return clampPercent(value <= 1 ? Math.round(value * 100) : Math.round(value));
}

function getSchedulelessInactivityThresholdMinutes(talkativeness: number, userStatus: AutonomousUserStatus): number {
  const chatty = clampPercent(talkativeness) / 100;
  const minMinutes = userStatus === "idle" ? 10 : 30;
  const maxMinutes = userStatus === "idle" ? 180 : 360;
  return Math.round(maxMinutes - (maxMinutes - minMinutes) * chatty);
}

function createSchedulelessAutonomySchedule(talkativeness: number, userStatus: AutonomousUserStatus): WeekSchedule {
  return {
    weekStart: getMonday().toISOString(),
    days: {},
    inactivityThresholdMinutes: getSchedulelessInactivityThresholdMinutes(talkativeness, userStatus),
    talkativeness,
  };
}

function resolveAutonomousIntentPayload(
  chatId: string,
  characterId: string,
  schedule: WeekSchedule | undefined,
  meta: Record<string, unknown>,
  now = new Date(),
): AutonomousIntentPayload {
  if (!schedule) return { onCooldown: false };
  const state = getActivityState(chatId);
  // Contact in a followed Roleplay counts, so a long-absence check-in waits while you play there (#10811).
  const msSinceUserLastSpoke = state?.lastUserMessageAt ? Date.now() - getEffectiveLastUserContactAt(state) : 0;
  const hadUnansweredUserMessage = state ? state.lastUserMessageAt > state.lastAssistantMessageAt : false;
  const intent = resolveIntent(schedule, msSinceUserLastSpoke, hadUnansweredUserMessage, now);
  // A shared-limit group checks in after a long absence once, not once per character (#7055).
  const cooldownIds =
    intent === "long_absence_check_in" && sharesAutonomousDailyBudget(meta)
      ? Object.keys((meta.intentCooldowns as object | undefined) ?? {})
      : [characterId];
  return {
    autonomousIntent: getIntentHint(intent),
    autonomousIntentPrompt: `What prompted this message: ${getIntentHint(intent)}`,
    autonomousIntentKey: intent,
    onCooldown: cooldownIds.some((id) => isIntentOnCooldown(meta, id, intent)),
  };
}

function evaluateAutonomousCandidate(
  chatId: string,
  characterId: string,
  schedule: WeekSchedule | undefined,
  meta: Record<string, unknown>,
  now = new Date(),
): AutonomousCandidateEvaluation {
  if (isAutonomousDailyBudgetExhausted(characterId, schedule, meta)) {
    return { ok: false, reason: "daily_budget_exhausted" };
  }

  const intent = resolveAutonomousIntentPayload(chatId, characterId, schedule, meta, now);
  if (intent.onCooldown) return { ok: false, reason: "intent_cooldown" };

  return { ok: true, intent };
}

function blockedAutonomousResponse(reason: "daily_budget_exhausted" | "intent_cooldown") {
  return { shouldTrigger: false, characterIds: [], reason, inactivityMs: 0 };
}

function resolveLongAbsenceCandidate(
  chatId: string,
  schedules: CharacterSchedules,
  statusOverrides: Record<string, ConversationStatusOverride>,
  meta: Record<string, unknown>,
  now = new Date(),
  scheduleNow = now,
):
  | { characterId: string; intent: AutonomousIntentPayload }
  | { blockedReason: "daily_budget_exhausted" | "intent_cooldown" }
  | null {
  const state = getActivityState(chatId);
  if (!state?.lastUserMessageAt || state.lastUserMessageAt > state.lastAssistantMessageAt) return null;

  const candidates = Object.entries(schedules)
    .filter(([characterId, schedule]) => {
      const { status } = getEffectiveCurrentStatus(
        schedule,
        statusOverrides[characterId],
        now,
        FREE_ACTIVITY,
        scheduleNow,
      );
      return status !== "offline";
    })
    .sort(([, a], [, b]) => b.talkativeness - a.talkativeness);

  let blockedReason: "daily_budget_exhausted" | "intent_cooldown" | null = null;
  for (const [characterId, schedule] of candidates) {
    const intent = resolveAutonomousIntentPayload(chatId, characterId, schedule, meta, scheduleNow);
    if (intent.autonomousIntentKey !== "long_absence_check_in") continue;

    if (isAutonomousDailyBudgetExhausted(characterId, schedule, meta)) {
      blockedReason = blockedReason ?? "daily_budget_exhausted";
      continue;
    }

    if (intent.onCooldown) {
      blockedReason = blockedReason ?? "intent_cooldown";
      continue;
    }

    return { characterId, intent };
  }

  return blockedReason ? { blockedReason } : null;
}

/**
 * Write a card's live status keys on its update queue (#10160), so a card save that lands between the read and the
 * write isn't overwritten. `seen` is the copy the caller already read: when it needs no write, the poll skips the
 * queue. Inside, the card is read again and `needsWrite` decides on the fresh copy.
 */
async function syncCardStatus(
  chars: ReturnType<typeof createCharactersStorage>,
  charId: string,
  seen: CharacterData | null,
  patch: Record<string, unknown>,
  needsWrite: (data: CharacterData) => boolean,
): Promise<void> {
  if (!seen || !needsWrite(seen)) return;
  await withCharacterUpdateQueue(charId, async () => {
    const row = await chars.getById(charId);
    if (!row) return;
    const data = JSON.parse(row.data as string) as CharacterData;
    if (!needsWrite(data)) return;
    const extensions = { ...(data.extensions ?? {}), ...patch };
    await chars.update(charId, { extensions } as Partial<CharacterData>, undefined, { skipVersionSnapshot: true });
  });
}

export interface AutonomousCheckBody {
  chatId: string;
  userStatus?: AutonomousUserStatus;
  maxFollowups?: number;
  source?: "client" | "server";
}

export interface AutonomousExchangeBody {
  chatId: string;
  lastSpeakerCharId: string;
  /** afterUserMessage: the chain after the user's own message in an Individual group (#10936). */
  afterUserMessage?: boolean;
}

export function createConversationPresence(db: DB) {
  const chats = createChatsStorage(db);
  const connections = createConnectionsStorage(db);
  const chars = createCharactersStorage(db);
  const gameStates = createGameStateStorage(db);

  /** Characters without a schedule (or with schedules off) are paced by their card talkativeness. */
  async function withSchedulelessAutonomySchedules(
    characterIds: string[],
    schedules: CharacterSchedules,
    userStatus: AutonomousUserStatus,
  ): Promise<CharacterSchedules> {
    const autonomySchedules: CharacterSchedules = { ...schedules };
    for (const cid of characterIds) {
      if (autonomySchedules[cid]) continue;
      const charRow = await chars.getById(cid);
      autonomySchedules[cid] = createSchedulelessAutonomySchedule(
        getCharacterCardTalkativeness(charRow?.data),
        userStatus,
      );
    }
    return autonomySchedules;
  }

  /** Every character's status in a chat, or null when there is no such chat. */
  async function conversationStatuses(chatId: string) {
    const chat = await chats.getById(chatId);
    if (!chat) return null;

    const [presence, ownLastContact] = await Promise.all([
      chats.resolveConversationPresenceState(chatId),
      chats.lastContactByCharacter(chatId),
    ]);
    const { schedules, statusOverrides } = presence;
    const characterIds: string[] =
      typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : chat.characterIds;
    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    // "Time together" (#10811): a character's messages in it count as contact too.
    const storySource = await resolveStoryClockSource(chat, meta, chats);
    const lastContactMap = storySource
      ? mergeLastContact(ownLastContact, await readFollowedChatLastContact(storySource, chats), characterIds)
      : ownLastContact;

    // Only the clock next to the name needs it: who is online doesn't wait for a Roleplay that can't be read.
    const storyTime = await readConversationStoryTime({ chat, chatMeta: meta, chats, gameStates }).catch((error) => {
      logger.warn(error, "[conversation/status] Could not read the Roleplay's time for chat %s", chat.id);
      return null;
    });

    const now = new Date();
    const scheduleNow = toZonedWallClockDate(now, resolveConversationTimeZone(meta));
    const statuses: Record<
      string,
      { status: string; activity: string; schedule?: WeekSchedule; override?: object; lastContact?: string }
    > = {};
    let needsRefresh = false;

    for (const charId of characterIds) {
      const charRow = await chars.getById(charId);
      const charData = charRow ? (JSON.parse(charRow.data as string) as CharacterData) : null;
      const schedule = schedules[charId];
      if (!schedule) {
        const { status, activity, override } = getEffectiveCurrentStatus(
          null,
          statusOverrides[charId],
          now,
          "",
          scheduleNow,
        );
        // The card's status is global. Only reset it when the character truly
        // has no schedule — if it has one and this chat simply has schedules
        // switched off, writing here would clear presence in every other chat.
        await syncCardStatus(
          chars,
          charId,
          charData,
          { conversationStatus: status, conversationActivity: activity },
          (data) =>
            !readCharacterSchedule(data) &&
            (data.extensions?.conversationStatus !== status || data.extensions?.conversationActivity !== activity),
        );
        statuses[charId] = { status, activity, override, lastContact: lastContactMap[charId] };
        continue;
      }
      const { status, activity, override } = getEffectiveCurrentStatus(
        schedule,
        statusOverrides[charId],
        now,
        FREE_ACTIVITY,
        scheduleNow,
      );
      if (scheduleNeedsRefresh(schedule, scheduleNow) && charData?.extensions?.conversationScheduleAutoRenew === true) {
        needsRefresh = true;
      }

      await syncCardStatus(
        chars,
        charId,
        charData,
        { conversationStatus: status, conversationActivity: activity },
        (data) => data.extensions?.conversationStatus !== status || data.extensions?.conversationActivity !== activity,
      );

      statuses[charId] = { status, activity, schedule, override, lastContact: lastContactMap[charId] };
    }

    return {
      statuses,
      needsRefresh,
      storyTime,
    };
  }

  /** Whether an autonomous message is due and who sends it, or null when there is no such chat. */
  async function checkAutonomous(body: AutonomousCheckBody) {
    const { chatId } = body;
    const userStatus = normalizeAutonomousUserStatus(body.userStatus);
    if (body.source !== "server") {
      recordAutonomousClientPresence(chatId, userStatus);
    }
    const chat = await chats.getById(chatId);
    if (!chat) return null;

    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    const promptTimeZone = resolveConversationTimeZone(meta);
    const nowInstant = new Date();
    const promptNow = toZonedWallClockDate(nowInstant, promptTimeZone);

    const characterIds: string[] =
      typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : chat.characterIds;
    const checkInsOn = meta.autonomousMessages === true;
    // Character Exchanges start on their own only while check-ins are on too: both are autonomous messages (#10936).
    // Not in shared rooms, which generate for one character at a time.
    const exchangesOn = checkInsOn && meta.characterExchanges === true && !meta.multiplayer && characterIds.length > 1;
    if (!checkInsOn) {
      return { shouldTrigger: false, characterIds: [], reason: "disabled", inactivityMs: 0 };
    }

    if (userStatus === "dnd") {
      return { shouldTrigger: false, characterIds: [], reason: "user_dnd", inactivityMs: 0 };
    }
    if (await chatWaitsForPermission(connections, chat.connectionId)) {
      return { shouldTrigger: false, characterIds: [], reason: "provider_permission", inactivityMs: 0 };
    }

    const { schedules, statusOverrides } = await chats.resolveConversationPresenceState(chatId);
    const isGroup = characterIds.length > 1;
    const sharedCadence = isGroup && sharesAutonomousDailyBudget(meta);
    const hasRoutineSchedules = hasSchedules(schedules);

    const autonomySchedules = await withSchedulelessAutonomySchedules(characterIds, schedules, userStatus);

    // Shared-room eligibility must not mutate private character cards.
    for (const cid of meta.multiplayer ? [] : characterIds) {
      const schedule = schedules[cid];
      if (!schedule) continue;
      const { status } = getEffectiveCurrentStatus(
        schedule,
        statusOverrides[cid],
        nowInstant,
        FREE_ACTIVITY,
        promptNow,
      );
      const charRow = await chars.getById(cid);
      if (!charRow) continue;
      await syncCardStatus(
        chars,
        cid,
        JSON.parse(charRow.data as string) as CharacterData,
        { conversationStatus: status },
        (data) => data.extensions?.conversationStatus !== status,
      );
    }

    // Initialize activity state from DB once per process (handles server
    // restart / fresh load). Gated so REPEAT idle checks make NO lazy-table
    // queries (#5592): an unconditional transcript read here would load
    // and LRU-touch every scheduled chat's whole storage unit on every 30s
    // poll, churning the Termux eviction cap and out-competing the chat the
    // user is actually looking at. After the seed, the in-memory activity
    // tracker answers everything this route needs, and an evicted unit stays
    // on disk until a message is genuinely due.
    if (!seededAutonomousActivityChats.has(chatId)) {
      // One in-flight seed per chat: latching BEFORE the read would let a
      // concurrent check proceed unseeded (and a rejected read would latch
      // the chat with no state until restart). Concurrent checks await the
      // same promise; the latch lands only after the seed succeeds.
      let seeding = autonomousActivitySeeds.get(chatId);
      if (!seeding) {
        seeding = (async () => {
          const seedMessages = await chats.listMessages(chatId);
          initializeActivityFromMessages(
            chatId,
            seedMessages as Array<{ role: string; createdAt?: string; characterId?: string | null }>,
          );
          seededAutonomousActivityChats.add(chatId);
        })();
        autonomousActivitySeeds.set(chatId, seeding);
        // The .finally chain is a DERIVED promise: when the seed rejects, it
        // rejects too, and leaving it unhandled would trip the process-level
        // unhandledRejection exit. The route still awaits (and surfaces) the
        // original rejection below.
        void seeding.finally(() => autonomousActivitySeeds.delete(chatId)).catch(() => undefined);
      }
      await seeding;
    }

    // Shared-room activity belongs to accepted host actions, not any viewer's
    // local idle timer. Reconcile after the transcript seed without clearing a
    // concurrently held generation marker or moving the activity clock back.
    if (meta.multiplayer && typeof meta.multiplayer === "object") {
      const activityAt = Date.parse(String(meta.multiplayer.lastActivityAt ?? ""));
      if (Number.isFinite(activityAt) && activityAt > (getActivityState(chatId)?.lastUserMessageAt ?? 0)) {
        recordUserActivity(chatId, { occurredAt: activityAt, preserveGenerationInProgress: true });
      }
    }

    // "Time together" (#10811): your latest turn there or in the followed Game counts as contact. Only
    // a row read per check; the cached lookup reads that chat's messages again only after they change (#5592).
    // ponytail: a client that delays its own request after this check (presence delay, minutes) is not rechecked, so a
    // Roleplay turn inside that window can still let one check-in through. The server's busy-delay timer rechecks;
    // move the recheck into /api/generate for autonomous requests if that window shows up in use.
    if (chatFollowsLinkedStoryTime(chat, meta)) {
      const storySource = await resolveStoryClockSource(chat, meta, chats);
      setFollowedChatUserContact(chatId, storySource ? await readFollowedChatUserContactAt(storySource, chats) : 0);
    } else {
      setFollowedChatUserContact(chatId, 0);
    }

    // Filter out characters busy in an active scene
    const sceneBusyCharIds = meta.multiplayer ? [] : await resolveSceneBusyCharacterIds(chats, chatId, meta);
    const filteredSchedules = { ...autonomySchedules };
    for (const busyId of sceneBusyCharIds) {
      delete filteredSchedules[busyId];
    }

    // Also skip autonomous check entirely if this chat IS an active scene
    if (meta.sceneStatus === "active") {
      return { shouldTrigger: false, characterIds: [], reason: "scene_active", inactivityMs: 0 };
    }

    // Turn-game guard (UNO, etc.): an autonomous message would seize the chat's single generation
    // lock and 409 the next bot-turn request, stalling the game. Checked LAZILY at the trigger
    // points below instead of on every idle tick — the gameEngineState read loads the chat's
    // storage unit, and an idle check must stay storage-free (#5592).
    const turnGameBlocks = async () => Boolean(await getActiveTurnGame(db, chatId));
    const turnGameActiveResponse = () => ({
      shouldTrigger: false,
      characterIds: [],
      reason: "turn_game_active",
      inactivityMs: 0,
    });

    const result: AutonomousCheckResult = checkInsOn
      ? checkAutonomousMessaging(chatId, filteredSchedules, isGroup, {
          maxFollowups: body.maxFollowups,
          statusOverrides,
          actualNow: nowInstant,
          scheduleNow: promptNow,
          sharedCadence,
        })
      : { shouldTrigger: false, characterIds: [], reason: "none", inactivityMs: 0 };
    if (result.reason === "generation_in_progress") return result;

    if (result.shouldTrigger) {
      if (await turnGameBlocks()) return turnGameActiveResponse();
      let blockedReason: "daily_budget_exhausted" | "intent_cooldown" | null = null;
      // With a shared limit, whoever has checked in least today goes first.
      const todayCounts = getAutonomousDailyBudget(meta).counts;
      const candidateIds = sharedCadence
        ? [...result.characterIds].sort((a, b) => (todayCounts[a] ?? 0) - (todayCounts[b] ?? 0))
        : result.characterIds;
      for (const characterId of candidateIds) {
        const evaluation = evaluateAutonomousCandidate(
          chatId,
          characterId,
          autonomySchedules[characterId],
          meta,
          promptNow,
        );
        if (!evaluation.ok) {
          blockedReason = blockedReason ?? evaluation.reason;
          continue;
        }
        const generationStartedAt = markGenerationInProgress(chatId);
        return { ...result, characterIds: [characterId], generationStartedAt, ...evaluation.intent };
      }
      if (blockedReason) return blockedAutonomousResponse(blockedReason);
    }

    const longAbsence = checkInsOn
      ? resolveLongAbsenceCandidate(chatId, filteredSchedules, statusOverrides, meta, nowInstant, promptNow)
      : null;
    if (longAbsence) {
      if ("blockedReason" in longAbsence) return blockedAutonomousResponse(longAbsence.blockedReason);
      if (await turnGameBlocks()) return turnGameActiveResponse();
      const state = getActivityState(chatId);
      const generationStartedAt = markGenerationInProgress(chatId);
      return {
        shouldTrigger: true,
        characterIds: [longAbsence.characterId],
        reason: "user_inactivity",
        inactivityMs: state?.lastUserMessageAt ? Date.now() - getEffectiveLastUserContactAt(state) : 0,
        generationStartedAt,
        ...longAbsence.intent,
      };
    }

    // Offline catch-up: if any character is now online and last messages are from user
    // This catches the case where user sent messages while character was offline.
    // Now that they're online, trigger a catch-up generation.
    if (checkInsOn && hasRoutineSchedules) {
      const catchUpCandidates = characterIds.flatMap((cid) => {
        if (sceneBusyCharIds.includes(cid)) return [];
        const schedule = autonomySchedules[cid];
        const { status } = getEffectiveCurrentStatus(
          schedule,
          statusOverrides[cid],
          nowInstant,
          FREE_ACTIVITY,
          promptNow,
        );
        return status === "offline" ? [] : [{ cid, rank: CONVERSATION_STATUS_AVAILABILITY_RANK[status] }];
      });
      // Try the most available character first, so a busy one is not chosen over a free one (#10109).
      // The sort is stable, so card order only breaks ties.
      const onlineCharIds = catchUpCandidates.sort((a, b) => a.rank - b.rank).map(({ cid }) => cid);

      // The tracker's lastMessageRole substitutes for reading the transcript
      // (#5592): seeded from the last message once, then kept live by
      // the send paths. A trailing narrator/system message recorded only in
      // the transcript can differ, but the catch-up reply is still sensible
      // in that corner and the idle path stays storage-free.
      if (onlineCharIds.length > 0) {
        if (getActivityState(chatId)?.lastMessageRole === "user") {
          if (await turnGameBlocks()) return turnGameActiveResponse();
          let blockedReason: "daily_budget_exhausted" | "intent_cooldown" | null = null;
          for (const catchUpCharacterId of onlineCharIds) {
            const evaluation = evaluateAutonomousCandidate(
              chatId,
              catchUpCharacterId,
              autonomySchedules[catchUpCharacterId],
              meta,
              promptNow,
            );
            if (!evaluation.ok) {
              blockedReason = blockedReason ?? evaluation.reason;
              continue;
            }
            const generationStartedAt = markGenerationInProgress(chatId);
            return {
              shouldTrigger: true,
              characterIds: [catchUpCharacterId],
              reason: "user_inactivity",
              inactivityMs: 0,
              generationStartedAt,
              ...evaluation.intent,
            };
          }
          if (blockedReason) return blockedAutonomousResponse(blockedReason);
        }
      }
    }

    // No check-in is due: maybe the characters start something among themselves (#10835).
    if (exchangesOn) {
      if (exchangeRunsCapped(meta)) return { ...result, reason: "exchange_cap" };
      // Paused members and characters busy in a scene neither open nor count as company.
      const activeIds = new Set(resolveActiveCharacterIds(characterIds, meta, { allowEmpty: true }));
      const openerSchedules = Object.fromEntries(
        Object.entries(filteredSchedules).filter(([characterId]) => activeIds.has(characterId)),
      );
      if (Object.keys(openerSchedules).length >= 2) {
        const opener = checkExchangeOpener(chatId, openerSchedules, {
          statusOverrides,
          actualNow: nowInstant,
          scheduleNow: promptNow,
          exchangesSinceUserMessage: readExchangeRuns(meta).sinceUserMessage,
        });
        if (opener.reason === "generation_in_progress") return opener;
        if (opener.shouldTrigger) {
          if (await turnGameBlocks()) return turnGameActiveResponse();
          // With a shared limit, an opener never takes the day's last check-in (#7055), as exchange replies don't.
          const openerId = opener.characterIds.find(
            (characterId) =>
              !isAutonomousDailyBudgetExhausted(
                characterId,
                autonomySchedules[characterId],
                sharesAutonomousDailyBudget(meta)
                  ? { ...meta, ...buildAutonomousDailyBudgetPatch(meta, characterId) }
                  : meta,
              ),
          );
          if (!openerId) return blockedAutonomousResponse("daily_budget_exhausted");
          const generationStartedAt = markGenerationInProgress(chatId);
          return {
            ...opener,
            characterIds: [openerId],
            generationStartedAt,
            autonomousIntentKey: "exchange_opener",
            // Grouped: the one request already holds several speakers, so no reply chain follows it.
            chainExchangeReplies: normalizeGroupChatMode(meta.groupChatMode) === "individual",
          };
        }
      }
    }

    return result;
  }

  /** How long a character takes to answer, by its status, or null when there is no such chat. */
  async function busyDelay(body: { chatId: string; characterId: string }) {
    const { chatId, characterId } = body;
    const chat = await chats.getById(chatId);
    if (!chat) return null;

    const { schedules, statusOverrides } = await chats.resolveConversationPresenceState(chatId);
    const schedule = schedules[characterId];
    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    const now = new Date();
    const scheduleNow = toZonedWallClockDate(now, resolveConversationTimeZone(meta));

    if (!schedule) {
      const { status, activity } = getEffectiveCurrentStatus(null, statusOverrides[characterId], now, "", scheduleNow);
      return { delayMs: getBusyDelay(status), status, activity };
    }

    const { status, activity } = getEffectiveCurrentStatus(
      schedule,
      statusOverrides[characterId],
      now,
      FREE_ACTIVITY,
      scheduleNow,
    );
    const delayMs = getBusyDelay(status, schedule);

    return { delayMs, status, activity };
  }

  /** Whether another character replies in a group chat, or null when there is no such chat. */
  async function checkExchange(body: AutonomousExchangeBody) {
    const { chatId, lastSpeakerCharId } = body;
    const afterUserMessage = body.afterUserMessage === true;
    const chat = await chats.getById(chatId);
    if (!chat) return null;

    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    const characterIds: string[] =
      typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : chat.characterIds;

    // Only relevant for group chats
    if (characterIds.length < 2) {
      return { shouldTrigger: false, characterIds: [], reason: "not_group", inactivityMs: 0 };
    }

    if (!meta.characterExchanges) {
      return { shouldTrigger: false, characterIds: [], reason: "exchanges_disabled", inactivityMs: 0 };
    }
    if (afterUserMessage) {
      // Grouped already lets the characters talk to each other inside the one reply to the user.
      if (normalizeGroupChatMode(meta.groupChatMode) !== "individual") {
        return { shouldTrigger: false, characterIds: [], reason: "grouped", inactivityMs: 0 };
      }
    } else if (meta.autonomousMessages !== true) {
      // Replies after a check-in or an opener are autonomous messages: none once check-ins are off (#10936).
      return { shouldTrigger: false, characterIds: [], reason: "disabled", inactivityMs: 0 };
    }
    if (meta.sceneStatus === "active") {
      return { shouldTrigger: false, characterIds: [], reason: "scene_active", inactivityMs: 0 };
    }
    if (await chatWaitsForPermission(connections, chat.connectionId)) {
      return { shouldTrigger: false, characterIds: [], reason: "provider_permission", inactivityMs: 0 };
    }

    const { schedules, statusOverrides } = await chats.resolveConversationPresenceState(chatId);
    // Exchanges only read status and talkativeness, so the user status here does not matter.
    const autonomySchedules = await withSchedulelessAutonomySchedules(characterIds, schedules, "idle");
    const now = new Date();
    const scheduleNow = toZonedWallClockDate(now, resolveConversationTimeZone(meta));
    const sceneBusyCharIds = await resolveSceneBusyCharacterIds(chats, chatId, meta);
    const filteredSchedules = { ...autonomySchedules };
    for (const busyId of sceneBusyCharIds) {
      delete filteredSchedules[busyId];
    }
    // Paused members don't answer, as for the opener.
    const activeIds = new Set(resolveActiveCharacterIds(characterIds, meta, { allowEmpty: true }));
    for (const id of Object.keys(filteredSchedules)) {
      if (!activeIds.has(id)) delete filteredSchedules[id];
    }
    const messages = await chats.listMessages(chatId);
    initializeActivityFromMessages(
      chatId,
      messages as Array<{ role: string; createdAt?: string; characterId?: string | null }>,
    );

    const result = checkCharacterExchange(
      chatId,
      lastSpeakerCharId,
      filteredSchedules,
      statusOverrides,
      now,
      scheduleNow,
      { afterUserMessage },
    );
    if (result.shouldTrigger && afterUserMessage) {
      // The user is in the chat, so this chain uses no daily limit; the reply cap bounds it.
      const generationStartedAt = markGenerationInProgress(chatId);
      return {
        ...result,
        characterIds: [result.characterIds[0]!],
        generationStartedAt,
        autonomousIntentKey: "exchange_after_user",
      };
    }
    if (result.shouldTrigger) {
      // With a shared limit, a reply never takes the day's last check-in, so a
      // check-in and its exchanges cannot spend the whole day at once (#7055).
      const allowedCharacterId = result.characterIds.find(
        (characterId) =>
          !isAutonomousDailyBudgetExhausted(
            characterId,
            autonomySchedules[characterId],
            sharesAutonomousDailyBudget(meta)
              ? { ...meta, ...buildAutonomousDailyBudgetPatch(meta, characterId) }
              : meta,
          ),
      );
      if (!allowedCharacterId) {
        return {
          shouldTrigger: false,
          characterIds: [],
          reason: "daily_budget_exhausted",
          inactivityMs: 0,
        };
      }
      const generationStartedAt = markGenerationInProgress(chatId);
      return {
        ...result,
        characterIds: [allowedCharacterId],
        generationStartedAt,
        autonomousIntentKey: "exchange_reply",
      };
    }
    return result;
  }

  return { conversationStatuses, checkAutonomous, busyDelay, checkExchange };
}
