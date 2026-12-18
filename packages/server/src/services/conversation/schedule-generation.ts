// The work behind the schedule routes: the connection and character a draft is written with, drafting a week or a
// day, the routine summary, linked groups' shared plans, re-stamping, and generating a chat's schedules.
import {
  CONVERSATION_SCHEDULE_DAYS,
  isChatProvider,
  applyScheduleLinkEdits,
  normalizeScheduleLinks,
  normalizeSharedPlans,
  orderScheduleGeneration,
  type CharacterData,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage, withCharacterUpdateQueue } from "../storage/characters.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { readFeatureModelConnections } from "../storage/feature-model-connections.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../llm/connection-fallback-provider.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
import { readJobFallback } from "../generation/job-fallback.js";
import { parseConversationStatusOverrides } from "../generation/conversation-context-utils.js";
import { pickFromRandomPool } from "../connections/random-pool.js";
import {
  generateCharacterSchedule,
  generateScheduleGroupPlan,
  generateCharacterDaySchedule,
  generateScheduleRoutineSummary,
  ScheduleDraftError,
  getEffectiveCurrentStatus,
  scheduleNeedsRefresh,
  getMonday,
  type WeekSchedule,
  type CharacterSchedules,
  type WeekScheduleDraftMode,
} from "./schedule.service.js";
import { normalizePromptTimeZone, resolveConversationTimeZone, toZonedWallClockDate } from "./timezone.js";
import { buildScheduleContinuityContext, summarizePreviousSchedule } from "./schedule-continuity.js";
import {
  hasSchedules,
  loadLinkedSchedulePartners,
  loadScheduleLinkCards,
  planScheduleGroups,
  readCharacterSchedule,
  restampRunSchedules,
  sharedPlansForPrompt,
  stampPartners,
} from "./schedule-cards.js";
import { FREE_ACTIVITY } from "@marinara-engine/shared";

function parseWeekScheduleDraftMode(value: unknown): WeekScheduleDraftMode {
  return value === "adjust" || value === "vary" || value === "repair" || value === "rewrite" ? value : "rewrite";
}

function getScheduleGenerationError(error: unknown, fallback: string): string {
  if (error instanceof SyntaxError || (error instanceof ScheduleDraftError && error.cause instanceof SyntaxError))
    return "The model returned invalid schedule JSON. Try again or choose another model.";
  return error instanceof Error && error.message ? error.message : fallback;
}

type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;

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

/** What a schedule request answers: the status and the body its route sends, or nothing once it was cancelled. */
export type ScheduleAnswer = { status: number; body: unknown } | undefined;

export interface ScheduleDraftBody {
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
}

export interface ScheduleSummaryBody {
  chatId?: string;
  characterId: string;
  schedule: WeekSchedule;
  guidance?: string;
  connectionId?: string;
  debugMode?: boolean;
}

export interface ScheduleGroupPlanBody {
  chatId?: string;
  characterIds?: unknown;
  scheduleGenerationPreferences?: unknown;
  timeZone?: unknown;
  connectionId?: string;
  debugMode?: boolean;
}

export interface ScheduleGenerateBody {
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
}

export function createScheduleGeneration(db: DB) {
  const chats = createChatsStorage(db);
  const chars = createCharactersStorage(db);
  const connections = createConnectionsStorage(db);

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
    return requested || (await readFeatureModelConnections(db)).scheduleConnectionId || chatConnectionId || null;
  }

  async function createConversationAgentProvider(
    conn: NonNullable<Awaited<ReturnType<typeof connections.getWithKey>>>,
    baseUrl: string,
  ) {
    // The Schedules job's own "If it fails" Model answers when it is set; unset, the agents fallback does.
    const featureModels = await readFeatureModelConnections(db);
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

  type ScheduleContext = Extract<
    Awaited<ReturnType<typeof resolveScheduleGenerationContext>>,
    { charData: CharacterData }
  >;

  /** Drafts the editor's week, or one day of it, without saving it to the card. */
  async function draftSchedule(
    context: ScheduleContext,
    body: ScheduleDraftBody,
    requestedTimeZone: string | undefined,
    signal: AbortSignal,
  ): Promise<ScheduleAnswer> {
    const { characterId, mode } = body;
    const guidance = typeof body.guidance === "string" ? body.guidance.trim() : "";
    const dayGuidance = typeof body.dayGuidance === "string" ? body.dayGuidance.trim() : "";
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
      let linkCards = await loadScheduleLinkCards(chars, [characterId]);
      if (body.links !== undefined) {
        // The editor's unsaved links (every pair, seen from this character) already shape this draft.
        linkCards = applyScheduleLinkEdits(characterId, linkCards, normalizeScheduleLinks(body.links, characterId));
      }
      const linkedSchedules = await loadLinkedSchedulePartners(chars, characterId, linkCards);
      // The group's settled plans stay fixed in a one-character draft; names come from the partners loaded above.
      const names = new Map([
        [characterId, charData.name],
        ...linkedSchedules.map((p) => [p.id ?? "", p.name] as const),
      ]);
      const sharedPlans = sharedPlansForPrompt(characterId, body.schedule?.sharedPlans, (id) => names.get(id));
      if (mode === "day") {
        const day = typeof body.day === "string" ? body.day : "";
        if (!CONVERSATION_SCHEDULE_DAYS.includes(day)) return { status: 400, body: { error: "Invalid schedule day" } };
        if (!body.schedule) return { status: 400, body: { error: "schedule is required for day regeneration" } };
        const { blocks } = await generateCharacterDaySchedule(
          provider,
          model,
          charData.name,
          charData.description ?? "",
          charData.personality ?? "",
          day,
          body.schedule,
          guidance,
          dayGuidance,
          {
            timeZone: scheduleTimeZone,
            draftMode: body.draftMode === undefined ? "vary" : parseWeekScheduleDraftMode(body.draftMode),
            debugMode: body.debugMode === true,
            signal,
            linkedSchedules,
            sharedPlans,
          },
        );
        return { status: 200, body: { day, blocks, weekStart: getMonday(scheduleNow).toISOString() } };
      }

      const { schedule } = await generateCharacterSchedule(
        provider,
        model,
        charData.name,
        charData.description ?? "",
        charData.personality ?? "",
        guidance,
        body.schedule ? `Current draft schedule:\n${summarizePreviousSchedule(body.schedule).join("\n")}` : undefined,
        {
          draftMode: parseWeekScheduleDraftMode(body.draftMode),
          timeZone: scheduleTimeZone,
          debugMode: body.debugMode === true,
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
        body.schedule,
      );
      return { status: 200, body: { schedule: fullSchedule } };
    } catch (error) {
      if (signal.aborted) return;
      logger.error(error instanceof Error ? error : undefined, "[schedule] Draft generation failed");
      return {
        status: 502,
        body: {
          error: getScheduleGenerationError(error, "Schedule draft generation failed"),
          ...(error instanceof ScheduleDraftError ? { rawResponse: error.rawResponse } : {}),
        },
      };
    }
  }

  /** The routine summary of a schedule. */
  async function summarizeSchedule(
    context: ScheduleContext,
    body: ScheduleSummaryBody,
    signal: AbortSignal,
  ): Promise<ScheduleAnswer> {
    const { schedule } = body;
    const guidance = typeof body.guidance === "string" ? body.guidance.trim() : "";
    const { charData, provider, model } = context;
    try {
      const { summary } = await generateScheduleRoutineSummary(
        provider,
        model,
        charData.name,
        schedule,
        guidance,
        body.debugMode === true,
        signal,
      );
      return { status: 200, body: { summary, generatedAt: new Date().toISOString() } };
    } catch (error) {
      if (signal.aborted) return;
      logger.error(error instanceof Error ? error : undefined, "[schedule] Summary generation failed");
      return { status: 502, body: { error: getScheduleGenerationError(error, "Schedule summary generation failed") } };
    }
  }

  /** The shared plans of the linked groups among `characterIds`. */
  async function planGroupsForRequest(
    context: ScheduleContext,
    characterIds: string[],
    body: ScheduleGroupPlanBody,
    requestedTimeZone: string | undefined,
    signal: AbortSignal,
  ) {
    const prefs = body.scheduleGenerationPreferences;
    const contextMeta = context.chat
      ? typeof context.chat.metadata === "string"
        ? JSON.parse(context.chat.metadata)
        : (context.chat.metadata ?? {})
      : {};
    const scheduleTimeZone = requestedTimeZone ?? resolveConversationTimeZone(contextMeta);
    const { provider, model } = context;
    const linkCards = await loadScheduleLinkCards(chars, characterIds);
    const { plans: sharedPlans, plannedIds } = await planScheduleGroups(
      chars,
      characterIds,
      linkCards,
      async (members, outsiders) =>
        (
          await generateScheduleGroupPlan(provider, model, members, outsiders, {
            timeZone: scheduleTimeZone,
            debugMode: body.debugMode === true,
            signal,
            userSchedulePreferences: typeof prefs === "string" ? prefs.trim() : "",
          })
        ).sharedPlans,
      signal,
    );
    return { sharedPlans, plannedIds };
  }

  /** Re-stamp the saved schedules of `characterIds` against each other; returns the ones saved. */
  async function restampSchedules(characterIds: string[], signal: AbortSignal) {
    const run = new Map<string, WeekSchedule>();
    for (const id of characterIds) {
      const row = await chars.getById(id);
      const schedule = row ? readCharacterSchedule(JSON.parse(row.data as string) as CharacterData) : undefined;
      if (schedule) run.set(id, schedule);
    }
    return restampRunSchedules(chars, run, await loadScheduleLinkCards(chars, characterIds), signal);
  }

  /** Generates or refreshes the week's schedules of a chat's characters, saving each to its card. */
  async function generateSchedules(body: ScheduleGenerateBody, signal: AbortSignal): Promise<ScheduleAnswer> {
    const { chatId, forceRefresh } = body;
    const rawPrefs: unknown = body.scheduleGenerationPreferences;
    const userSchedulePreferences = typeof rawPrefs === "string" ? rawPrefs.trim() : "";

    const chat = chatId ? await chats.getById(chatId) : null;
    if (chatId && !chat) return { status: 404, body: { error: "Chat not found" } };
    if (chat && chat.mode !== "conversation") return { status: 400, body: { error: "Not a conversation chat" } };
    const requestedTimeZone = normalizePromptTimeZone(body.timeZone);
    if (body.timeZone != null && !requestedTimeZone) {
      return { status: 400, body: { error: "timeZone must be a valid IANA timezone" } };
    }
    if (requestedTimeZone && chatId) await rememberConversationTimeZone(requestedTimeZone);

    // Resolve connection (need decrypted API key; "random" is a sentinel, not a persisted connection id)
    const { conn, error: connectionError } = await resolveConversationScheduleConnection(
      connections,
      await pickScheduleConnectionId(
        typeof body.connectionId === "string" ? body.connectionId : null,
        chat?.connectionId ?? null,
      ),
    );
    if (!conn) return { status: 400, body: { error: connectionError ?? "No connection configured" } };
    const baseUrl = resolveBaseUrl(conn);
    if (!baseUrl) return { status: 400, body: { error: "No base URL" } };
    const debugMode = body.debugMode === true;

    const meta = chat ? (typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {})) : {};
    if (requestedTimeZone) meta.conversationTimeZone = requestedTimeZone;
    const scheduleTimeZone = requestedTimeZone ?? resolveConversationTimeZone(meta);
    const nowInstant = new Date();
    const scheduleNow = toZonedWallClockDate(nowInstant, scheduleTimeZone);
    const existingSchedules: CharacterSchedules = hasSchedules(meta.characterSchedules) ? meta.characterSchedules : {};
    // Prefer client-supplied characterIds (avoids race condition with DB persistence)
    const characterIds: string[] =
      Array.isArray(body.characterIds) && body.characterIds.length > 0
        ? body.characterIds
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
    const linkCards = await loadScheduleLinkCards(chars, characterIds);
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
      if (body.automatic === true && (!existing || charData.extensions?.conversationScheduleAutoRenew !== true)) {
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
      body.sharedPlans === undefined
        ? null
        : normalizeSharedPlans(
            Array.isArray(body.sharedPlans)
              ? body.sharedPlans.filter(
                  (plan: unknown) =>
                    !!plan &&
                    typeof plan === "object" &&
                    Array.isArray((plan as { memberIds?: unknown }).memberIds) &&
                    (plan as { memberIds: unknown[] }).memberIds.some(
                      (id) => typeof id === "string" && runIdSet.has(id),
                    ),
                )
              : body.sharedPlans,
          );
    const planned = suppliedPlans
      ? { plans: suppliedPlans, plannedIds: runIds }
      : await planScheduleGroups(
          chars,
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
        const linkedSchedules = await loadLinkedSchedulePartners(chars, charId, linkCards, (id) =>
          generatedThisRun.get(id),
        );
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
    for (const [charId, restamped] of await restampRunSchedules(chars, generatedThisRun, linkCards, signal)) {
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

    return { status: 200, body: { results, schedules: newSchedules } };
  }

  return {
    rememberConversationTimeZone,
    resolveScheduleGenerationContext,
    draftSchedule,
    summarizeSchedule,
    planGroupsForRequest,
    restampSchedules,
    generateSchedules,
  };
}
