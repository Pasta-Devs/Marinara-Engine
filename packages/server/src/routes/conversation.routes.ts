import { resolveSceneBusyCharacterIds } from "../services/generation/scene-context-runtime.js";
// Routes: Conversation Mode Services
// Endpoints for schedule generation, status checking,
// autonomous message polling, and busy-delay responses.

import type { FastifyInstance, FastifyReply } from "fastify";
import { logger } from "../lib/logger.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createCharactersStorage, withCharacterUpdateQueue } from "../services/storage/characters.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createLLMProvider } from "../services/llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../services/llm/connection-fallback-provider.js";
import {
  CONVERSATION_SCHEDULE_DAYS,
  FREE_ACTIVITY,
  getScheduleLinksToPlanAround,
  isChatProvider,
  applyScheduleLinkEdits,
  findScheduleLinkGroups,
  hashScheduleDays,
  normalizeGroupChatMode,
  normalizeLinkStamps,
  normalizeScheduleLinks,
  normalizeSharedPlans,
  orderScheduleGeneration,
  resolveScheduleLinks,
  type ConversationSharedPlan,
  type ScheduleLinkCard,
} from "@marinara-engine/shared";
import { resolveBaseUrl } from "../services/generation/connection-base-url.js";
import { readJobFallback } from "../services/generation/job-fallback.js";
import { readFeatureModelConnections } from "../services/storage/feature-model-connections.js";
import type { CharacterData, ConversationStatusOverride } from "@marinara-engine/shared";
import {
  type LinkedSchedulePartner,
  type ScheduleGroupMember,
  type ScheduleGroupOutsider,
  type SharedPlanForPrompt,
  generateCharacterSchedule,
  generateScheduleGroupPlan,
  generateCharacterDaySchedule,
  generateScheduleRoutineSummary,
  ScheduleDraftError,
  CONVERSATION_STATUS_AVAILABILITY_RANK,
  getEffectiveCurrentStatus,
  scheduleNeedsRefresh,
  getMonday,
  getBusyDelay,
  type WeekSchedule,
  type CharacterSchedules,
  type WeekScheduleDraftMode,
} from "../services/conversation/schedule.service.js";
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
  recordAssistantActivity,
  recordAutonomousClientPresence,
  markGenerationInProgress,
  clearGenerationInProgress,
  initializeActivityFromMessages,
  checkExchangeOpener,
  exchangeRunsCapped,
  readExchangeRuns,
  type AutonomousCheckResult,
} from "../services/conversation/autonomous.service.js";
import { resolveActiveCharacterIds } from "./generate/generate-route-utils.js";
import { getActiveTurnGame } from "../services/turn-games/turn-game-runner.service.js";
import {
  chatFollowsLinkedStoryTime,
  mergeLastContact,
  readFollowedChatLastContact,
  readFollowedChatUserContactAt,
  resolveStoryClockSource,
} from "../services/conversation/story-clock.js";
import {
  normalizePromptTimeZone,
  resolveConversationTimeZone,
  toZonedWallClockDate,
} from "../services/conversation/timezone.js";
import {
  getIntentHint,
  isIntentOnCooldown,
  resolveIntent,
  type MessageIntent,
} from "../services/conversation/intent.service.js";
import { parseConversationStatusOverrides } from "../services/generation/conversation-context-utils.js";
import { notFound } from "../utils/not-found.js";
import { pickFromRandomPool } from "../services/connections/random-pool.js";

function hasSchedules(value: unknown): value is CharacterSchedules {
  return !!value && typeof value === "object" && Object.keys(value as Record<string, unknown>).length > 0;
}

/** The character card owns the schedule; chats only cache a resolved copy. */
function readCharacterSchedule(charData: CharacterData): WeekSchedule | undefined {
  const schedule = charData.extensions?.conversationSchedule;
  return schedule && typeof schedule === "object" ? (schedule as WeekSchedule) : undefined;
}

function parseWeekScheduleDraftMode(value: unknown): WeekScheduleDraftMode {
  return value === "adjust" || value === "vary" || value === "repair" || value === "rewrite" ? value : "rewrite";
}

function getScheduleGenerationError(error: unknown, fallback: string): string {
  if (error instanceof SyntaxError || (error instanceof ScheduleDraftError && error.cause instanceof SyntaxError))
    return "The model returned invalid schedule JSON. Try again or choose another model.";
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Schedule work belongs to the editor/request and stops when it disconnects. */
function scheduleRequestSignal(reply: FastifyReply): AbortSignal {
  const controller = new AbortController();
  const onClose = () => {
    if (!reply.raw.writableFinished) controller.abort(new Error("Schedule generation cancelled"));
    reply.raw.off("finish", onFinish);
  };
  const onFinish = () => reply.raw.off("close", onClose);
  reply.raw.once("close", onClose);
  reply.raw.once("finish", onFinish);
  return controller.signal;
}

type AutonomousUserStatus = "active" | "idle" | "dnd";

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

function normalizeAutonomousUserStatus(value: unknown): AutonomousUserStatus {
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

type SummaryEntry = { summary: string; keyDetails: string[] };
type CharacterMemoryEntry = { from?: string; summary?: string; createdAt?: string };
type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;

const SCHEDULE_CONTINUITY_MAX_CHARS = 6000;

async function resolveConversationScheduleConnection(connections: ConnectionsStorage, chatConnectionId: string | null) {
  if (chatConnectionId === "random") {
    const pool = await connections.listRandomPool();
    if (!pool.length) {
      return { conn: null, error: "No connections marked for the random pool" };
    }
    return { conn: pickFromRandomPool(pool) ?? null, error: null };
  }

  const connId = chatConnectionId ?? (await connections.getDefault())?.id;
  if (!connId) {
    return { conn: null, error: "No connection configured" };
  }

  const conn = await connections.getWithKey(connId);
  if (conn && !isChatProvider(conn.provider)) {
    return { conn: null, error: "Choose a language connection for schedule generation" };
  }
  return { conn, error: conn ? null : "The selected connection is unavailable. Choose another connection." };
}

function parseDateKeyMs(dateKey: string): number {
  const match = dateKey.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return 0;
  const [, day, month, year] = match;
  return new Date(Number(year), Number(month) - 1, Number(day)).getTime();
}

function coerceSummaryEntry(value: unknown): SummaryEntry | null {
  if (typeof value === "string") {
    const summary = value.trim();
    return summary ? { summary, keyDetails: [] } : null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const summary = typeof record.summary === "string" ? record.summary.trim() : "";
  const keyDetails = Array.isArray(record.keyDetails)
    ? record.keyDetails.filter((detail): detail is string => typeof detail === "string" && detail.trim().length > 0)
    : [];
  return summary || keyDetails.length > 0 ? { summary, keyDetails } : null;
}

function getRecentSummaryEntries(raw: unknown, limit: number): Array<{ key: string; entry: SummaryEntry }> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  return Object.entries(raw as Record<string, unknown>)
    .map(([key, value]) => ({ key, entry: coerceSummaryEntry(value), time: parseDateKeyMs(key) }))
    .filter((item): item is { key: string; entry: SummaryEntry; time: number } => !!item.entry)
    .sort((a, b) => b.time - a.time)
    .slice(0, limit)
    .map(({ key, entry }) => ({ key, entry }));
}

function limitText(value: string, maxChars: number): string {
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > maxChars ? `${trimmed.slice(0, maxChars - 1).trim()}…` : trimmed;
}

function formatSummaryEntry(label: string, entry: SummaryEntry): string[] {
  const lines = [`- ${label}: ${limitText(entry.summary, 700)}`];
  if (entry.keyDetails.length > 0) {
    lines.push(
      `  Key details: ${entry.keyDetails
        .slice(0, 8)
        .map((detail) => limitText(detail, 180))
        .join("; ")}`,
    );
  }
  return lines;
}

function summarizePreviousSchedule(schedule: WeekSchedule): string[] {
  return Object.entries(schedule.days)
    .slice(0, 7)
    .map(([day, blocks]) => {
      const activities = blocks
        .slice(0, 8)
        .map((block) => `${block.time} ${block.activity} (${block.status})`)
        .join("; ");
      return `- ${day}: ${activities}`;
    });
}

function buildScheduleContinuityContext(args: {
  meta: Record<string, unknown>;
  charData: CharacterData;
  existingSchedule: WeekSchedule;
}): string {
  const { meta, charData, existingSchedule } = args;
  const sections: string[] = [];

  sections.push(`<previous_schedule weekStart="${existingSchedule.weekStart}">`);
  sections.push(...summarizePreviousSchedule(existingSchedule));
  sections.push(`</previous_schedule>`);

  const weekSummaries = getRecentSummaryEntries(meta.weekSummaries, 2);
  if (weekSummaries.length > 0) {
    sections.push(``, `<recent_week_summaries>`);
    for (const { key, entry } of weekSummaries) {
      sections.push(...formatSummaryEntry(`Week of ${key}`, entry));
    }
    sections.push(`</recent_week_summaries>`);
  }

  const daySummaries = getRecentSummaryEntries(meta.daySummaries, 7);
  if (daySummaries.length > 0) {
    sections.push(``, `<recent_day_summaries>`);
    for (const { key, entry } of daySummaries) {
      sections.push(...formatSummaryEntry(key, entry));
    }
    sections.push(`</recent_day_summaries>`);
  }

  const rollingSummary = typeof meta.summary === "string" ? meta.summary.trim() : "";
  if (rollingSummary) {
    sections.push(``, `<rolling_chat_summary>`, limitText(rollingSummary, 1200), `</rolling_chat_summary>`);
  }

  const memories: CharacterMemoryEntry[] = Array.isArray(charData.extensions?.characterMemories)
    ? (charData.extensions.characterMemories as CharacterMemoryEntry[])
    : [];
  const previousScheduleStartMs = new Date(existingSchedule.weekStart).getTime();
  const recentMemories = memories
    .filter((memory) => typeof memory.summary === "string" && memory.summary.trim())
    .filter((memory) => {
      if (!Number.isFinite(previousScheduleStartMs) || !memory.createdAt) return true;
      const memoryTime = new Date(memory.createdAt).getTime();
      return !Number.isFinite(memoryTime) || memoryTime >= previousScheduleStartMs;
    })
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
    .slice(0, 8);
  if (recentMemories.length > 0) {
    sections.push(``, `<recent_character_memories>`);
    for (const memory of recentMemories) {
      const date = memory.createdAt ? memory.createdAt.slice(0, 10) : "unknown date";
      const from = memory.from ? ` from ${memory.from}` : "";
      sections.push(`- ${date}${from}: ${limitText(memory.summary ?? "", 350)}`);
    }
    sections.push(`</recent_character_memories>`);
  }

  return sections.join("\n").slice(0, SCHEDULE_CONTINUITY_MAX_CHARS);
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

export async function conversationRoutes(app: FastifyInstance) {
  const chats = createChatsStorage(app.db);
  const chars = createCharactersStorage(app.db);
  const connections = createConnectionsStorage(app.db);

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

  async function rememberConversationTimeZone(timeZone: string): Promise<number> {
    const allChats = await chats.list();
    let updatedChats = 0;
    for (const chat of allChats) {
      if (chat.mode !== "conversation") continue;
      const metadata = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
      if (normalizePromptTimeZone(metadata.conversationTimeZone) === timeZone) continue;
      await chats.patchMetadata(chat.id, { conversationTimeZone: timeZone }, { touchUpdatedAt: false });
      updatedChats += 1;
    }
    return updatedChats;
  }

  /** Which Model writes a schedule: the request's pick, else the Schedules job, else the chat's Model (null = Main). */
  async function pickScheduleConnectionId(requested: string | null | undefined, chatConnectionId: string | null) {
    return requested || (await readFeatureModelConnections(app.db)).scheduleConnectionId || chatConnectionId || null;
  }

  async function createConversationAgentProvider(
    conn: NonNullable<Awaited<ReturnType<typeof connections.getWithKey>>>,
    baseUrl: string,
  ) {
    // The Schedules job's own "If it fails" Model answers when it is set; unset, the agents fallback does.
    const featureModels = await readFeatureModelConnections(app.db);
    const fallbackConnection = featureModels.scheduleFallbackConnectionId
      ? await readJobFallback(connections, featureModels, "scheduleFallbackConnectionId", conn.id)
      : await connections.getFallbackForAgents();
    return withConnectionFallbackProvider({
      primary: createLLMProvider(
        conn.provider,
        baseUrl,
        conn.apiKey,
        conn.maxContext,
        conn.openrouterProvider,
        conn.maxTokensOverride,
        conn.claudeFastMode === "true",
        conn.treatAsLocalEndpoint === "true",
        conn.defaultParameters,
      ),
      primaryConnectionId: conn.id,
      fallbackConnection,
      fallbackBaseUrl: fallbackConnection ? resolveBaseUrl(fallbackConnection) : "",
      category: "agents",
    });
  }

  /**
   * `chatId` is optional: the Character Editor edits a character's schedule with
   * no chat open, in which case the default connection and the client-supplied
   * timezone stand in for the chat's.
   */
  async function resolveScheduleGenerationContext(
    chatId: string | undefined,
    characterId: string,
    connectionId?: unknown,
  ) {
    if (connectionId != null && (typeof connectionId !== "string" || !connectionId.trim())) {
      return { errorStatus: 400 as const, error: "connectionId must be a non-empty string" };
    }
    const chat = chatId ? await chats.getById(chatId) : null;
    if (chatId && !chat) return { errorStatus: 404 as const, error: "Chat not found" };
    if (chat && chat.mode !== "conversation") return { errorStatus: 400 as const, error: "Not a conversation chat" };

    const { conn, error: connectionError } = await resolveConversationScheduleConnection(
      connections,
      await pickScheduleConnectionId(
        typeof connectionId === "string" ? connectionId : null,
        chat?.connectionId ?? null,
      ),
    );
    if (!conn) return { errorStatus: 400 as const, error: connectionError ?? "No connection configured" };
    const baseUrl = resolveBaseUrl(conn);
    if (!baseUrl) return { errorStatus: 400 as const, error: "No base URL" };

    const charRow = await chars.getById(characterId, chatId);
    if (!charRow) return { errorStatus: 404 as const, error: "Character not found" };
    const charData = JSON.parse(charRow.data as string) as CharacterData;
    const provider = await createConversationAgentProvider(conn, baseUrl);
    return { chat, charData, provider, model: conn.model ?? "" };
  }

  /**
   * Cards that store schedule links: the main library plus `ids` from either library. A link is stored on one card
   * only, so the other side has to look at every card; rows without the key skip the JSON parse.
   */
  async function loadScheduleLinkCards(ids: readonly string[]): Promise<ScheduleLinkCard[]> {
    const cards: ScheduleLinkCard[] = [];
    // A link owner can sit in either library (a cast member moved to personas keeps its links).
    const rows = [...(await chars.listIncluding(ids)), ...(await chars.list({ library: "persona" }))];
    const seen = new Set<string>();
    for (const row of rows) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      if (typeof row.data !== "string" || !row.data.includes("conversationScheduleLinks")) continue;
      try {
        const data = JSON.parse(row.data) as CharacterData;
        const links = normalizeScheduleLinks(data.extensions?.conversationScheduleLinks, row.id);
        if (links.length > 0) cards.push({ id: row.id, links });
      } catch {
        // A card that does not parse has no links to offer.
      }
    }
    return cards;
  }

  /** What a linked character's days look like when it has no routine summary: the card summary, else the description. */
  function describeCharacterForPlan(data: CharacterData): string {
    const text = data.summary?.trim() || data.description?.trim() || "";
    return text.length > 400 ? `${text.slice(0, 400).trimEnd()}…` : text;
  }

  /** For each partner with blocks, the hash of the days this schedule was planned around. */
  function stampPartners(partners: readonly LinkedSchedulePartner[]): Record<string, string> {
    const stamps: Record<string, string> = {};
    for (const partner of partners) {
      const hash = partner.id ? hashScheduleDays(partner.schedule) : "";
      if (partner.id && hash) stamps[partner.id] = hash;
    }
    return stamps;
  }

  /** The shared plans `characterId` takes part in, with every member named, for the prompts. */
  function sharedPlansForPrompt(
    characterId: string,
    plans: readonly ConversationSharedPlan[] | undefined,
    nameOf: (id: string) => string | undefined,
  ): SharedPlanForPrompt[] {
    return (plans ?? [])
      .filter((plan) => plan.memberIds.includes(characterId))
      .map((plan) => ({
        days: plan.days,
        time: plan.time,
        activity: plan.activity,
        memberNames: plan.memberIds.map((id) => nameOf(id)).filter((name): name is string => !!name),
      }));
  }

  /** The linked characters a schedule is planned around; `scheduleFor` wins over the schedule on their card. */
  async function loadLinkedSchedulePartners(
    characterId: string,
    cards: readonly ScheduleLinkCard[],
    scheduleFor: (id: string) => WeekSchedule | undefined = () => undefined,
  ): Promise<LinkedSchedulePartner[]> {
    const partners: LinkedSchedulePartner[] = [];
    for (const link of getScheduleLinksToPlanAround(resolveScheduleLinks(characterId, cards))) {
      const row = await chars.getById(link.characterId);
      if (!row) continue;
      const data = JSON.parse(row.data as string) as CharacterData;
      // A stored schedule without a days map counts as none, so it can't break the follower's draft.
      const usable = (value: WeekSchedule | undefined) =>
        value && value.days && typeof value.days === "object" ? value : undefined;
      const schedule = usable(scheduleFor(link.characterId)) ?? usable(readCharacterSchedule(data));
      partners.push({
        id: link.characterId,
        name: data.name,
        relation: link.relation === "follows" ? "follows" : "together",
        notes: link.notes,
        routineSummary: schedule?.routineSummary,
        about: describeCharacterForPlan(data),
        schedule,
      });
    }
    return partners;
  }

  /**
   * Settle the shared plans of every linked group within `runIds`. A group whose plan request fails, or whose
   * reply doesn't parse, gets none: its members are then drafted one by one as before.
   */
  async function planScheduleGroups(
    runIds: readonly string[],
    cards: readonly ScheduleLinkCard[],
    plan: (members: ScheduleGroupMember[], outsiders: ScheduleGroupOutsider[]) => Promise<ConversationSharedPlan[]>,
    signal: AbortSignal,
  ): Promise<{ plans: ConversationSharedPlan[]; plannedIds: string[] }> {
    const all: ConversationSharedPlan[] = [];
    // Members of the groups whose plan request succeeded; a failed group keeps its saved plans.
    const plannedIds: string[] = [];
    for (const group of findScheduleLinkGroups(runIds, cards)) {
      if (signal.aborted) return { plans: all, plannedIds };
      try {
        const inGroup = new Set(group);
        const dataById = new Map<string, CharacterData>();
        const load = async (id: string) => {
          if (!dataById.has(id)) {
            const row = await chars.getById(id);
            if (row) dataById.set(id, JSON.parse(row.data as string) as CharacterData);
          }
          return dataById.get(id);
        };
        const members: ScheduleGroupMember[] = [];
        const outsiderIds = new Set<string>();
        for (const id of group) {
          const data = await load(id);
          if (!data) continue;
          const links: ScheduleGroupMember["links"] = [];
          for (const link of resolveScheduleLinks(id, cards)) {
            if (!inGroup.has(link.characterId)) {
              if (link.relation !== "leads") outsiderIds.add(link.characterId);
              continue;
            }
            const partner = await load(link.characterId);
            if (partner)
              links.push({ id: link.characterId, name: partner.name, relation: link.relation, notes: link.notes });
          }
          const schedule = readCharacterSchedule(data);
          members.push({
            id,
            name: data.name,
            summary: schedule?.routineSummary?.trim() || describeCharacterForPlan(data),
            links,
          });
        }
        const outsiders: ScheduleGroupOutsider[] = [];
        // A handful at most: they are context, and every one adds a week to the prompt.
        for (const id of [...outsiderIds].slice(0, 6)) {
          const data = await load(id);
          if (data) outsiders.push({ name: data.name, schedule: readCharacterSchedule(data) });
        }
        if (members.length < 2) continue;
        all.push(...(await plan(members, outsiders)));
        plannedIds.push(...members.map((member) => member.id));
      } catch (error) {
        if (signal.aborted) return { plans: all, plannedIds };
        logger.warn(
          error instanceof Error ? error : undefined,
          "[schedule] Group plan failed for %s; drafting them one by one",
          group.join(", "),
        );
      }
    }
    return { plans: all, plannedIds };
  }

  /**
   * Stamp every schedule of a run against the run's final schedules of the partners it plans around, and save the
   * ones that changed. Returns the saved schedules. A failed save keeps the old stamp: that member shows Out of date.
   */
  async function restampRunSchedules(
    run: Map<string, WeekSchedule>,
    cards: readonly ScheduleLinkCard[],
    signal: AbortSignal,
  ): Promise<Map<string, WeekSchedule>> {
    const saved = new Map<string, WeekSchedule>();
    for (const [charId, schedule] of run) {
      if (signal.aborted) break;
      const stamps = normalizeLinkStamps(schedule.linkStamps);
      // Only this run's changes: the rest is read again inside the queue, where newer stamps may already stand.
      const changedStamps: Record<string, string> = {};
      let changed = false;
      for (const { characterId: partnerId } of getScheduleLinksToPlanAround(resolveScheduleLinks(charId, cards))) {
        const partner = run.get(partnerId);
        const hash = partner ? hashScheduleDays(partner) : "";
        if (hash && hash !== stamps[partnerId]) {
          stamps[partnerId] = hash;
          changedStamps[partnerId] = hash;
          changed = true;
        }
      }
      if (!changed) continue;
      try {
        // Re-read inside the queue: a schedule saved since this run read it is newer, and is left alone.
        const restamped = await withCharacterUpdateQueue(charId, async () => {
          signal.throwIfAborted();
          const row = await chars.getById(charId);
          const current = row ? readCharacterSchedule(JSON.parse(row.data as string) as CharacterData) : undefined;
          if (
            !current ||
            current.weekStart !== schedule.weekStart ||
            hashScheduleDays(current) !== hashScheduleDays(schedule)
          ) {
            return null;
          }
          const next: WeekSchedule = {
            ...current,
            linkStamps: { ...normalizeLinkStamps(current.linkStamps), ...changedStamps },
          };
          await chars.update(
            charId,
            { extensions: { conversationSchedule: next } } as Partial<CharacterData>,
            undefined,
            {
              skipVersionSnapshot: true,
            },
          );
          return next;
        });
        if (!restamped) continue;
        saved.set(charId, restamped);
      } catch (error) {
        if (signal.aborted) break;
        logger.warn(error instanceof Error ? error : undefined, "[schedule] Re-stamping %s failed", charId);
      }
    }
    return saved;
  }

  function preserveDraftScheduleFields(schedule: WeekSchedule, existing?: WeekSchedule): WeekSchedule {
    if (!existing) return schedule;
    const merged: WeekSchedule = {
      ...schedule,
      inactivityThresholdMinutes: existing.inactivityThresholdMinutes,
      talkativeness: existing.talkativeness,
      routineSummary: null,
      routineSummaryGeneratedAt: null,
    };
    if (typeof existing.idleResponseDelayMinutes === "number")
      merged.idleResponseDelayMinutes = existing.idleResponseDelayMinutes;
    if (typeof existing.dndResponseDelayMinutes === "number")
      merged.dndResponseDelayMinutes = existing.dndResponseDelayMinutes;
    if (!merged.sharedPlans && Array.isArray(existing.sharedPlans) && existing.sharedPlans.length > 0) {
      merged.sharedPlans = existing.sharedPlans;
    }
    return preserveAutonomousScheduleControls(merged, existing);
  }

  function preserveAutonomousScheduleControls(schedule: WeekSchedule, existing: WeekSchedule): WeekSchedule {
    const merged: WeekSchedule = { ...schedule };
    if (typeof existing.autonomousDailyCapOverride === "number") {
      merged.autonomousDailyCapOverride = existing.autonomousDailyCapOverride;
    } else if (existing.autonomousDailyCapOverride === null) {
      merged.autonomousDailyCapOverride = null;
    }
    if (Array.isArray(existing.disabledAutonomousIntents)) {
      merged.disabledAutonomousIntents = existing.disabledAutonomousIntents;
    }
    return merged;
  }

  app.put<{
    Body: { timeZone?: unknown };
  }>("/schedule/timezone", async (req, reply) => {
    const timeZone = normalizePromptTimeZone(req.body.timeZone);
    if (!timeZone) return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    const updatedChats = await rememberConversationTimeZone(timeZone);
    return reply.send({ timeZone, updatedChats });
  });

  app.post<{
    Body: {
      chatId?: string;
      characterId: string;
      mode: "week" | "day";
      day?: string;
      schedule?: WeekSchedule;
      guidance?: string;
      dayGuidance?: string;
      draftMode?: string;
      timeZone?: unknown;
      connectionId?: string;
      debugMode?: boolean;
      /** The editor's draft links; they replace the ones saved on the card for this draft. */
      links?: unknown;
    };
  }>("/schedule/draft", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const { chatId, characterId, mode } = req.body;
    const guidance = typeof req.body.guidance === "string" ? req.body.guidance.trim() : "";
    const dayGuidance = typeof req.body.dayGuidance === "string" ? req.body.dayGuidance.trim() : "";
    const context = await resolveScheduleGenerationContext(chatId, characterId, req.body.connectionId);
    if ("error" in context) return reply.status(context.errorStatus ?? 400).send({ error: context.error });
    const requestedTimeZone = normalizePromptTimeZone(req.body.timeZone);
    if (req.body.timeZone != null && !requestedTimeZone) {
      return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    }
    if (requestedTimeZone) await rememberConversationTimeZone(requestedTimeZone);
    const contextMeta = context.chat
      ? typeof context.chat.metadata === "string"
        ? JSON.parse(context.chat.metadata)
        : (context.chat.metadata ?? {})
      : {};
    const scheduleTimeZone = requestedTimeZone ?? resolveConversationTimeZone(contextMeta);
    const scheduleNow = toZonedWallClockDate(new Date(), scheduleTimeZone);
    const { charData, provider, model } = context;

    try {
      let linkCards = await loadScheduleLinkCards([characterId]);
      if (req.body.links !== undefined) {
        // The editor's unsaved links (every pair, seen from this character) already shape this draft.
        linkCards = applyScheduleLinkEdits(characterId, linkCards, normalizeScheduleLinks(req.body.links, characterId));
      }
      const linkedSchedules = await loadLinkedSchedulePartners(characterId, linkCards);
      // The group's settled plans stay fixed in a one-character draft; names come from the partners loaded above.
      const names = new Map([
        [characterId, charData.name],
        ...linkedSchedules.map((p) => [p.id ?? "", p.name] as const),
      ]);
      const sharedPlans = sharedPlansForPrompt(characterId, req.body.schedule?.sharedPlans, (id) => names.get(id));
      if (mode === "day") {
        const day = typeof req.body.day === "string" ? req.body.day : "";
        if (!CONVERSATION_SCHEDULE_DAYS.includes(day)) return reply.status(400).send({ error: "Invalid schedule day" });
        if (!req.body.schedule) return reply.status(400).send({ error: "schedule is required for day regeneration" });
        const { blocks } = await generateCharacterDaySchedule(
          provider,
          model,
          charData.name,
          charData.description ?? "",
          charData.personality ?? "",
          day,
          req.body.schedule,
          guidance,
          dayGuidance,
          {
            timeZone: scheduleTimeZone,
            draftMode: req.body.draftMode === undefined ? "vary" : parseWeekScheduleDraftMode(req.body.draftMode),
            debugMode: req.body.debugMode === true,
            signal,
            linkedSchedules,
            sharedPlans,
          },
        );
        return reply.send({ day, blocks, weekStart: getMonday(scheduleNow).toISOString() });
      }

      const { schedule } = await generateCharacterSchedule(
        provider,
        model,
        charData.name,
        charData.description ?? "",
        charData.personality ?? "",
        guidance,
        req.body.schedule
          ? `Current draft schedule:\n${summarizePreviousSchedule(req.body.schedule).join("\n")}`
          : undefined,
        {
          draftMode: parseWeekScheduleDraftMode(req.body.draftMode),
          timeZone: scheduleTimeZone,
          debugMode: req.body.debugMode === true,
          signal,
          linkedSchedules,
          sharedPlans,
        },
      );
      const linkStamps = stampPartners(linkedSchedules);
      const fullSchedule = preserveDraftScheduleFields(
        {
          ...schedule,
          weekStart: getMonday(scheduleNow).toISOString(),
          ...(Object.keys(linkStamps).length > 0 ? { linkStamps } : {}),
        },
        req.body.schedule,
      );
      return reply.send({ schedule: fullSchedule });
    } catch (error) {
      if (signal.aborted) return;
      logger.error(error instanceof Error ? error : undefined, "[schedule] Draft generation failed");
      return reply.status(502).send({
        error: getScheduleGenerationError(error, "Schedule draft generation failed"),
        ...(error instanceof ScheduleDraftError ? { rawResponse: error.rawResponse } : {}),
      });
    }
  });

  app.post<{
    Body: {
      chatId?: string;
      characterId: string;
      schedule: WeekSchedule;
      guidance?: string;
      connectionId?: string;
      debugMode?: boolean;
    };
  }>("/schedule/summary", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const { chatId, characterId, schedule } = req.body;
    if (!schedule) return reply.status(400).send({ error: "schedule is required" });
    const guidance = typeof req.body.guidance === "string" ? req.body.guidance.trim() : "";
    const context = await resolveScheduleGenerationContext(chatId, characterId, req.body.connectionId);
    if ("error" in context) return reply.status(context.errorStatus ?? 400).send({ error: context.error });
    const { charData, provider, model } = context;
    try {
      const { summary } = await generateScheduleRoutineSummary(
        provider,
        model,
        charData.name,
        schedule,
        guidance,
        req.body.debugMode === true,
        signal,
      );
      return reply.send({ summary, generatedAt: new Date().toISOString() });
    } catch (error) {
      if (signal.aborted) return;
      logger.error(error instanceof Error ? error : undefined, "[schedule] Summary generation failed");
      return reply.status(502).send({ error: getScheduleGenerationError(error, "Schedule summary generation failed") });
    }
  });

  // POST /schedule/restamp: after a client drafted a run one character per request (the Character Schedule
  // Manager), stamp the run's schedules against each other, as /schedule/generate does at the end of its own run.
  app.post<{ Body: { characterIds?: unknown } }>("/schedule/restamp", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const characterIds = Array.isArray(req.body.characterIds)
      ? [...new Set(req.body.characterIds.filter((id): id is string => typeof id === "string" && !!id.trim()))]
      : [];
    if (characterIds.length === 0) return reply.status(400).send({ error: "characterIds is required" });
    const run = new Map<string, WeekSchedule>();
    for (const id of characterIds) {
      const row = await chars.getById(id);
      const schedule = row ? readCharacterSchedule(JSON.parse(row.data as string) as CharacterData) : undefined;
      if (schedule) run.set(id, schedule);
    }
    const saved = await restampRunSchedules(run, await loadScheduleLinkCards(characterIds), signal);
    if (signal.aborted) return;
    return reply.send({ restamped: [...saved.keys()] });
  });

  // POST /schedule/group-plan: the shared plans of the linked groups among `characterIds`, for a client that then
  // drafts them one request at a time (the Character Schedule Manager) and passes the plans to /schedule/generate.
  app.post<{
    Body: {
      chatId?: string;
      characterIds?: unknown;
      scheduleGenerationPreferences?: unknown;
      timeZone?: unknown;
      connectionId?: string;
      debugMode?: boolean;
    };
  }>("/schedule/group-plan", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const characterIds = Array.isArray(req.body.characterIds)
      ? [...new Set(req.body.characterIds.filter((id): id is string => typeof id === "string" && !!id.trim()))]
      : [];
    if (characterIds.length === 0) return reply.status(400).send({ error: "characterIds is required" });
    const prefs = req.body.scheduleGenerationPreferences;
    if (prefs != null && typeof prefs !== "string") {
      return reply.status(400).send({ error: "scheduleGenerationPreferences must be a string" });
    }
    const context = await resolveScheduleGenerationContext(req.body.chatId, characterIds[0]!, req.body.connectionId);
    if ("error" in context) return reply.status(context.errorStatus ?? 400).send({ error: context.error });
    const requestedTimeZone = normalizePromptTimeZone(req.body.timeZone);
    if (req.body.timeZone != null && !requestedTimeZone) {
      return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    }
    const contextMeta = context.chat
      ? typeof context.chat.metadata === "string"
        ? JSON.parse(context.chat.metadata)
        : (context.chat.metadata ?? {})
      : {};
    const scheduleTimeZone = requestedTimeZone ?? resolveConversationTimeZone(contextMeta);
    const { provider, model } = context;
    const linkCards = await loadScheduleLinkCards(characterIds);
    const { plans: sharedPlans, plannedIds } = await planScheduleGroups(
      characterIds,
      linkCards,
      async (members, outsiders) =>
        (
          await generateScheduleGroupPlan(provider, model, members, outsiders, {
            timeZone: scheduleTimeZone,
            debugMode: req.body.debugMode === true,
            signal,
            userSchedulePreferences: typeof prefs === "string" ? prefs.trim() : "",
          })
        ).sharedPlans,
      signal,
    );
    if (signal.aborted) return;
    return reply.send({ sharedPlans, plannedIds });
  });

  // POST /schedule/generate — Generate or refresh weekly schedules
  app.post<{
    Body: {
      chatId?: string;
      forceRefresh?: boolean;
      automatic?: boolean;
      characterIds?: string[];
      scheduleGenerationPreferences?: string;
      timeZone?: unknown;
      /** Plans a group-plan request already settled (the Manager drafts one character per request). */
      sharedPlans?: unknown;
      connectionId?: string;
      debugMode?: boolean;
    };
  }>("/schedule/generate", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const { chatId, forceRefresh } = req.body;
    // Runtime guard: TypeScript's Body type is compile-time only. If a client sends a non-string,
    // .trim() would throw and surface as a 500. Reject explicitly with 400 instead.
    const rawPrefs: unknown = req.body.scheduleGenerationPreferences;
    if (rawPrefs != null && typeof rawPrefs !== "string") {
      return reply.status(400).send({ error: "scheduleGenerationPreferences must be a string" });
    }
    const userSchedulePreferences = typeof rawPrefs === "string" ? rawPrefs.trim() : "";

    const chat = chatId ? await chats.getById(chatId) : null;
    if (chatId && !chat) return notFound(reply, "Chat not found");
    if (chat && chat.mode !== "conversation") return reply.status(400).send({ error: "Not a conversation chat" });
    const requestedTimeZone = normalizePromptTimeZone(req.body.timeZone);
    if (req.body.timeZone != null && !requestedTimeZone) {
      return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    }
    if (requestedTimeZone && chatId) await rememberConversationTimeZone(requestedTimeZone);

    // Resolve connection (need decrypted API key; "random" is a sentinel, not a persisted connection id)
    const { conn, error: connectionError } = await resolveConversationScheduleConnection(
      connections,
      await pickScheduleConnectionId(
        typeof req.body.connectionId === "string" ? req.body.connectionId : null,
        chat?.connectionId ?? null,
      ),
    );
    if (!conn) return reply.status(400).send({ error: connectionError ?? "No connection configured" });
    const baseUrl = resolveBaseUrl(conn);
    if (!baseUrl) return reply.status(400).send({ error: "No base URL" });
    const debugMode = req.body.debugMode === true;

    const meta = chat ? (typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {})) : {};
    if (requestedTimeZone) meta.conversationTimeZone = requestedTimeZone;
    const scheduleTimeZone = requestedTimeZone ?? resolveConversationTimeZone(meta);
    const nowInstant = new Date();
    const scheduleNow = toZonedWallClockDate(nowInstant, scheduleTimeZone);
    const existingSchedules: CharacterSchedules = hasSchedules(meta.characterSchedules) ? meta.characterSchedules : {};
    // Prefer client-supplied characterIds (avoids race condition with DB persistence)
    const characterIds: string[] =
      Array.isArray(req.body.characterIds) && req.body.characterIds.length > 0
        ? req.body.characterIds
        : typeof chat?.characterIds === "string"
          ? JSON.parse(chat.characterIds)
          : (chat?.characterIds ?? []);

    const provider = await createConversationAgentProvider(conn, baseUrl);
    const model = conn.model ?? "";
    const mondayStr = getMonday(scheduleNow).toISOString();

    const preserveTimingSettings = (schedule: WeekSchedule, existing?: WeekSchedule): WeekSchedule => {
      if (!existing) {
        return schedule;
      }
      const merged: WeekSchedule = {
        ...schedule,
        inactivityThresholdMinutes: existing.inactivityThresholdMinutes,
      };
      if (typeof existing.idleResponseDelayMinutes === "number") {
        merged.idleResponseDelayMinutes = existing.idleResponseDelayMinutes;
      }
      if (typeof existing.dndResponseDelayMinutes === "number") {
        merged.dndResponseDelayMinutes = existing.dndResponseDelayMinutes;
      }
      return preserveAutonomousScheduleControls(merged, existing);
    };

    const newSchedules: CharacterSchedules = { ...existingSchedules };
    const results: Record<string, { status: string; schedule?: WeekSchedule }> = {};
    // Leaders are drafted before their followers, and a linked character drafted earlier in this
    // run is planned around with its new schedule rather than the one on its card.
    const linkCards = await loadScheduleLinkCards(characterIds);
    const generatedThisRun = new Map<string, WeekSchedule>();
    const queue: Array<{ charId: string; charData: CharacterData; existing: WeekSchedule | undefined }> = [];

    for (const charId of orderScheduleGeneration(characterIds, linkCards)) {
      if (signal.aborted) return;
      // Load character data
      const charRow = await chars.getById(charId, chatId);
      if (!charRow) {
        results[charId] = { status: "not_found" };
        continue;
      }
      const charData = JSON.parse(charRow.data as string) as CharacterData;

      // The character owns its schedule; the chat map is only a cache, so a
      // legacy chat-only schedule still counts as existing.
      const existing = readCharacterSchedule(charData) ?? existingSchedules[charId];
      if (req.body.automatic === true && (!existing || charData.extensions?.conversationScheduleAutoRenew !== true)) {
        results[charId] = { status: "renewal_disabled" };
        continue;
      }
      if (existing && !forceRefresh && charData.extensions?.conversationScheduleAutoRenew !== true) {
        newSchedules[charId] = existing;
        results[charId] = { status: "renewal_disabled" };
        continue;
      }
      if (existing && !forceRefresh && !scheduleNeedsRefresh(existing, scheduleNow)) {
        newSchedules[charId] = existing;
        results[charId] =
          existingSchedules[charId] === existing ? { status: "fresh" } : { status: "shared", schedule: existing };
        continue;
      }

      // Skip built-in assistants — they don't need generated schedules
      if (charData.extensions?.isBuiltInAssistant) {
        results[charId] = { status: "skipped_assistant" };
        continue;
      }

      queue.push({ charId, charData, existing });
    }

    // Settle each linked group's shared plans first, so a group's times don't depend on who is drafted first.
    const runIds = queue.map((entry) => entry.charId);
    // The Manager sends every group's plans with each request: keep this run's before the plan cap applies.
    const runIdSet = new Set(runIds);
    const suppliedPlans =
      req.body.sharedPlans === undefined
        ? null
        : normalizeSharedPlans(
            Array.isArray(req.body.sharedPlans)
              ? req.body.sharedPlans.filter(
                  (plan: unknown) =>
                    !!plan &&
                    typeof plan === "object" &&
                    Array.isArray((plan as { memberIds?: unknown }).memberIds) &&
                    (plan as { memberIds: unknown[] }).memberIds.some(
                      (id) => typeof id === "string" && runIdSet.has(id),
                    ),
                )
              : req.body.sharedPlans,
          );
    const planned = suppliedPlans
      ? { plans: suppliedPlans, plannedIds: runIds }
      : await planScheduleGroups(
          runIds,
          linkCards,
          async (members, outsiders) =>
            (
              await generateScheduleGroupPlan(provider, model, members, outsiders, {
                timeZone: scheduleTimeZone,
                debugMode,
                signal,
                userSchedulePreferences,
              })
            ).sharedPlans,
          signal,
        );
    if (signal.aborted) return;
    const groupPlans = planned.plans;
    // A character whose linked group isn't part of this run (a lone redraft), or whose group's plan failed, keeps
    // the plans it saved with them.
    const plannedHere = new Set(planned.plannedIds);
    const savedPlansOf = new Map(queue.map((entry) => [entry.charId, entry.existing?.sharedPlans]));
    const plansOf = (id: string) =>
      plannedHere.has(id)
        ? groupPlans.filter((plan) => plan.memberIds.includes(id))
        : normalizeSharedPlans(savedPlansOf.get(id)).filter((plan) => plan.memberIds.includes(id));
    const namesById = new Map(queue.map((entry) => [entry.charId, entry.charData.name]));
    // Kept plans can name group members outside this run; the prompts need their names too.
    for (const { charId } of queue) {
      for (const plan of plansOf(charId)) {
        for (const memberId of plan.memberIds) {
          if (namesById.has(memberId)) continue;
          const row = await chars.getById(memberId);
          if (row) namesById.set(memberId, (JSON.parse(row.data as string) as CharacterData).name);
        }
      }
    }
    const nameOf = (id: string) => namesById.get(id);

    for (const { charId, charData, existing } of queue) {
      if (signal.aborted) return;
      try {
        logger.info("[schedule] Generating schedule for %s (%s)...", charData.name, charId);
        const recentContinuityContext = existing
          ? buildScheduleContinuityContext({ meta, charData, existingSchedule: existing })
          : undefined;
        const linkedSchedules = await loadLinkedSchedulePartners(charId, linkCards, (id) => generatedThisRun.get(id));
        const { schedule } = await generateCharacterSchedule(
          provider,
          model,
          charData.name,
          charData.description ?? "",
          charData.personality ?? "",
          userSchedulePreferences,
          recentContinuityContext,
          {
            timeZone: scheduleTimeZone,
            signal,
            debugMode,
            linkedSchedules,
            sharedPlans: sharedPlansForPrompt(charId, plansOf(charId), nameOf),
          },
        );
        signal.throwIfAborted();
        logger.info("[schedule] Generated schedule for %s, days: %s", charData.name, Object.keys(schedule.days ?? {}));

        const ownPlans = plansOf(charId);
        const linkStamps = stampPartners(linkedSchedules);
        const fullSchedule = preserveTimingSettings(
          {
            ...schedule,
            weekStart: mondayStr,
            ...(ownPlans.length > 0 ? { sharedPlans: ownPlans } : {}),
            ...(Object.keys(linkStamps).length > 0 ? { linkStamps } : {}),
          },
          existing,
        );
        newSchedules[charId] = fullSchedule;

        // Update character's conversationStatus to match current schedule
        const statusOverrides = parseConversationStatusOverrides(meta.conversationStatusOverrides);
        const { status } = getEffectiveCurrentStatus(
          fullSchedule,
          statusOverrides[charId],
          nowInstant,
          FREE_ACTIVITY,
          scheduleNow,
        );
        // The card used above is a chat projection. Persist runtime state only,
        // so scoped appearance/backstory never replace the authored base card.
        const extensions = {
          conversationStatus: status,
          conversationSchedule: fullSchedule,
        };
        // update() reads, then writes: on the queue, so a card save can't land in between and be lost. A request
        // cancelled while it waited there saves nothing.
        await withCharacterUpdateQueue(charId, () => {
          signal.throwIfAborted();
          return chars.update(charId, { extensions } as Partial<CharacterData>, undefined, {
            skipVersionSnapshot: true,
          });
        });

        // Only a saved schedule is planned around later in this run; a failed save leaves the card one.
        generatedThisRun.set(charId, fullSchedule);
        results[charId] = { status: "generated", schedule: fullSchedule };
      } catch (err) {
        if (signal.aborted) return;
        const msg = err instanceof Error ? err.message : "Schedule generation failed";
        logger.error(err instanceof Error ? err : undefined, "[schedule] ERROR for %s: %s", charData.name, msg);
        results[charId] = { status: `error: ${msg}` };
      }
    }

    // A member drafted before its Together partner was stamped against the partner's old week; the run's final
    // schedules are what they now share, so re-stamp them (no partner of this run shows as out of date).
    for (const [charId, restamped] of await restampRunSchedules(generatedThisRun, linkCards, signal)) {
      newSchedules[charId] = restamped;
      results[charId] = { status: "generated", schedule: restamped };
    }

    // Only save if we actually have schedules to persist (avoids overwriting real data with empty object)
    if (signal.aborted) return;
    if (Object.keys(newSchedules).length > 0) {
      const changedCharIds = Object.entries(results)
        .filter(([, result]) => result.status === "generated" || result.status === "shared")
        .map(([id]) => id);
      if (changedCharIds.length > 0) {
        if (chatId)
          await chats.patchMetadata(chatId, (current) => {
            const currentSchedules: CharacterSchedules = hasSchedules(current.characterSchedules)
              ? (current.characterSchedules as CharacterSchedules)
              : {};
            const mergedSchedules: CharacterSchedules = { ...currentSchedules };
            for (const id of changedCharIds) {
              mergedSchedules[id] = preserveTimingSettings(newSchedules[id]!, currentSchedules[id]);
            }
            return {
              conversationSchedulesEnabled: true,
              characterSchedules: mergedSchedules,
              scheduleWeekStart: mondayStr,
            };
          });
      }
      // Other chats pick the new schedule up on their next resolve, because it
      // now lives on the character card rather than in each chat's metadata.
    }

    return reply.send({ results, schedules: newSchedules });
  });

  // GET /status/:chatId — Get current status for all characters in a chat
  app.get<{
    Params: { chatId: string };
  }>("/status/:chatId", async (req, reply) => {
    const chat = await chats.getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const [presence, ownLastContact] = await Promise.all([
      chats.resolveConversationPresenceState(req.params.chatId),
      chats.lastContactByCharacter(req.params.chatId),
    ]);
    const { schedules, statusOverrides } = presence;
    const characterIds: string[] =
      typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : chat.characterIds;
    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    // "Follow roleplay time" (#10811): a character's messages in the followed Roleplay count as contact too.
    const storySource = await resolveStoryClockSource(chat, meta, chats);
    const lastContactMap = storySource
      ? mergeLastContact(ownLastContact, await readFollowedChatLastContact(storySource, chats), characterIds)
      : ownLastContact;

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

      // Sync the character's conversationStatus in the database
      await syncCardStatus(
        chars,
        charId,
        charData,
        { conversationStatus: status, conversationActivity: activity },
        (data) => data.extensions?.conversationStatus !== status || data.extensions?.conversationActivity !== activity,
      );

      statuses[charId] = { status, activity, schedule, override, lastContact: lastContactMap[charId] };
    }

    return reply.send({
      statuses,
      needsRefresh,
    });
  });

  // POST /activity/user — Record user activity (called on message send)
  app.post<{
    Body: { chatId: string; preserveGenerationInProgress?: boolean };
  }>("/activity/user", async (req, reply) => {
    recordUserActivity(req.body.chatId, {
      preserveGenerationInProgress: req.body.preserveGenerationInProgress === true,
    });
    return reply.send({ ok: true });
  });

  // POST /activity/assistant — Record assistant activity
  app.post<{
    Body: { chatId: string; characterId?: string };
  }>("/activity/assistant", async (req, reply) => {
    recordAssistantActivity(req.body.chatId, req.body.characterId);
    return reply.send({ ok: true });
  });

  // POST /activity/presence — Record connected client autonomous-poller presence
  app.post<{
    Body: { chatId: string; userStatus?: AutonomousUserStatus };
  }>("/activity/presence", async (req, reply) => {
    recordAutonomousClientPresence(req.body.chatId, normalizeAutonomousUserStatus(req.body.userStatus));
    return reply.send({ ok: true });
  });

  // POST /autonomous/check — Check if autonomous message should trigger
  app.post<{
    Body: { chatId: string; userStatus?: AutonomousUserStatus; maxFollowups?: number; source?: "client" | "server" };
  }>("/autonomous/check", async (req, reply) => {
    const { chatId } = req.body;
    const userStatus = normalizeAutonomousUserStatus(req.body.userStatus);
    if (req.body.source !== "server") {
      recordAutonomousClientPresence(chatId, userStatus);
    }
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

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
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "disabled", inactivityMs: 0 });
    }

    if (userStatus === "dnd") {
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "user_dnd", inactivityMs: 0 });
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

    // "Follow roleplay time" (#10811): your latest turn in the followed Roleplay or Game counts as contact. Only a row
    // read per check; the cached lookup reads that chat's messages again only after they change (#5592).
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
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "scene_active", inactivityMs: 0 });
    }

    // Turn-game guard (UNO, etc.): an autonomous message would seize the
    // chat's single generation lock and 409 the next bot-turn request,
    // stalling the game. Checked LAZILY at the trigger points below instead
    // of on every idle tick — the gameEngineState read loads the chat's
    // storage unit, and an idle check must stay storage-free (#5592).
    // Only observable difference: an idle check during an active game now
    // reports the ordinary not-due reason instead of "turn_game_active".
    const turnGameBlocks = async () => Boolean(await getActiveTurnGame(app.db, chatId));
    const turnGameActiveResponse = () =>
      reply.send({ shouldTrigger: false, characterIds: [], reason: "turn_game_active", inactivityMs: 0 });

    const result: AutonomousCheckResult = checkInsOn
      ? checkAutonomousMessaging(chatId, filteredSchedules, isGroup, {
          maxFollowups: req.body.maxFollowups,
          statusOverrides,
          actualNow: nowInstant,
          scheduleNow: promptNow,
          sharedCadence,
        })
      : { shouldTrigger: false, characterIds: [], reason: "none", inactivityMs: 0 };
    if (result.reason === "generation_in_progress") return reply.send(result);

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
        return reply.send({ ...result, characterIds: [characterId], generationStartedAt, ...evaluation.intent });
      }
      if (blockedReason) return reply.send(blockedAutonomousResponse(blockedReason));
    }

    const longAbsence = checkInsOn
      ? resolveLongAbsenceCandidate(chatId, filteredSchedules, statusOverrides, meta, nowInstant, promptNow)
      : null;
    if (longAbsence) {
      if ("blockedReason" in longAbsence) return reply.send(blockedAutonomousResponse(longAbsence.blockedReason));
      if (await turnGameBlocks()) return turnGameActiveResponse();
      const state = getActivityState(chatId);
      const generationStartedAt = markGenerationInProgress(chatId);
      return reply.send({
        shouldTrigger: true,
        characterIds: [longAbsence.characterId],
        reason: "user_inactivity",
        inactivityMs: state?.lastUserMessageAt ? Date.now() - getEffectiveLastUserContactAt(state) : 0,
        generationStartedAt,
        ...longAbsence.intent,
      });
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
            return reply.send({
              shouldTrigger: true,
              characterIds: [catchUpCharacterId],
              reason: "user_inactivity",
              inactivityMs: 0,
              generationStartedAt,
              ...evaluation.intent,
            });
          }
          if (blockedReason) return reply.send(blockedAutonomousResponse(blockedReason));
        }
      }
    }

    // No check-in is due: maybe the characters start something among themselves (#10835).
    if (exchangesOn) {
      if (exchangeRunsCapped(meta)) return reply.send({ ...result, reason: "exchange_cap" });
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
        if (opener.reason === "generation_in_progress") return reply.send(opener);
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
          if (!openerId) return reply.send(blockedAutonomousResponse("daily_budget_exhausted"));
          const generationStartedAt = markGenerationInProgress(chatId);
          return reply.send({
            ...opener,
            characterIds: [openerId],
            generationStartedAt,
            autonomousIntentKey: "exchange_opener",
            // Grouped: the one request already holds several speakers, so no reply chain follows it.
            chainExchangeReplies: normalizeGroupChatMode(meta.groupChatMode) === "individual",
          });
        }
      }
    }

    return reply.send(result);
  });

  // POST /autonomous/clear-in-progress — Clear a claimed autonomous generation marker
  app.post<{
    Body: { chatId: string; startedAt?: number };
  }>("/autonomous/clear-in-progress", async (req, reply) => {
    const startedAt =
      typeof req.body.startedAt === "number" && Number.isFinite(req.body.startedAt) ? req.body.startedAt : undefined;
    clearGenerationInProgress(req.body.chatId, startedAt);
    return reply.send({ ok: true });
  });

  // POST /busy-delay — Calculate response delay based on character status
  app.post<{
    Body: { chatId: string; characterId: string };
  }>("/busy-delay", async (req, reply) => {
    const { chatId, characterId } = req.body;
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const { schedules, statusOverrides } = await chats.resolveConversationPresenceState(chatId);
    const schedule = schedules[characterId];
    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    const now = new Date();
    const scheduleNow = toZonedWallClockDate(now, resolveConversationTimeZone(meta));

    if (!schedule) {
      const { status, activity } = getEffectiveCurrentStatus(null, statusOverrides[characterId], now, "", scheduleNow);
      return reply.send({ delayMs: getBusyDelay(status), status, activity });
    }

    const { status, activity } = getEffectiveCurrentStatus(
      schedule,
      statusOverrides[characterId],
      now,
      FREE_ACTIVITY,
      scheduleNow,
    );
    const delayMs = getBusyDelay(status, schedule);

    return reply.send({ delayMs, status, activity });
  });

  // POST /autonomous/exchange — Check if another character wants to reply in a group chat
  app.post<{
    /** afterUserMessage: the chain after the user's own message in an Individual group (#10936). */
    Body: { chatId: string; lastSpeakerCharId: string; afterUserMessage?: boolean };
  }>("/autonomous/exchange", async (req, reply) => {
    const { chatId, lastSpeakerCharId } = req.body;
    const afterUserMessage = req.body.afterUserMessage === true;
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    const characterIds: string[] =
      typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : chat.characterIds;

    // Only relevant for group chats
    if (characterIds.length < 2) {
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "not_group", inactivityMs: 0 });
    }

    // Respect the characterExchanges toggle
    if (!meta.characterExchanges) {
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "exchanges_disabled", inactivityMs: 0 });
    }
    if (afterUserMessage) {
      // Grouped already lets the characters talk to each other inside the one reply to the user.
      if (normalizeGroupChatMode(meta.groupChatMode) !== "individual") {
        return reply.send({ shouldTrigger: false, characterIds: [], reason: "grouped", inactivityMs: 0 });
      }
    } else if (meta.autonomousMessages !== true) {
      // Replies after a check-in or an opener are autonomous messages: none once check-ins are off (#10936).
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "disabled", inactivityMs: 0 });
    }
    if (meta.sceneStatus === "active") {
      return reply.send({ shouldTrigger: false, characterIds: [], reason: "scene_active", inactivityMs: 0 });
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
      return reply.send({
        ...result,
        characterIds: [result.characterIds[0]!],
        generationStartedAt,
        autonomousIntentKey: "exchange_after_user",
      });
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
        return reply.send({
          shouldTrigger: false,
          characterIds: [],
          reason: "daily_budget_exhausted",
          inactivityMs: 0,
        });
      }
      const generationStartedAt = markGenerationInProgress(chatId);
      return reply.send({
        ...result,
        characterIds: [allowedCharacterId],
        generationStartedAt,
        autonomousIntentKey: "exchange_reply",
      });
    }
    return reply.send(result);
  });
}
