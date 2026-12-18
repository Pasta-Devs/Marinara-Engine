// Routes: Conversation Mode Services
// Endpoints for schedule generation, status checking,
// autonomous message polling, and busy-delay responses.

import type { FastifyInstance, FastifyReply } from "fastify";
import {
  recordUserActivity,
  recordAssistantActivity,
  recordAutonomousClientPresence,
  clearGenerationInProgress,
} from "../services/conversation/autonomous.service.js";
import { normalizePromptTimeZone } from "../services/conversation/timezone.js";
import {
  createScheduleGeneration,
  type ScheduleAnswer,
  type ScheduleDraftBody,
  type ScheduleGenerateBody,
  type ScheduleGroupPlanBody,
  type ScheduleSummaryBody,
} from "../services/conversation/schedule-generation.js";
import {
  createConversationPresence,
  normalizeAutonomousUserStatus,
  type AutonomousCheckBody,
  type AutonomousExchangeBody,
  type AutonomousUserStatus,
} from "../services/conversation/conversation-presence.js";
import { notFound } from "../utils/not-found.js";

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

/** Sends a schedule service's answer; a cancelled request gets nothing, as its client has gone. */
function sendScheduleAnswer(reply: FastifyReply, answer: ScheduleAnswer) {
  if (!answer) return;
  return reply.status(answer.status).send(answer.body);
}

/** The characterIds a request names, each once, as strings that aren't blank. */
function requestedCharacterIds(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === "string" && !!id.trim()))]
    : [];
}

export async function conversationRoutes(app: FastifyInstance) {
  const schedules = createScheduleGeneration(app.db);
  const presence = createConversationPresence(app.db);

  app.put<{
    Body: { timeZone?: unknown };
  }>("/schedule/timezone", async (req, reply) => {
    const timeZone = normalizePromptTimeZone(req.body.timeZone);
    if (!timeZone) return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    const updatedChats = await schedules.rememberConversationTimeZone(timeZone);
    return reply.send({ timeZone, updatedChats });
  });

  app.post<{ Body: ScheduleDraftBody }>("/schedule/draft", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const { chatId, characterId } = req.body;
    const context = await schedules.resolveScheduleGenerationContext(chatId, characterId, req.body.connectionId);
    if ("error" in context) return reply.status(context.errorStatus ?? 400).send({ error: context.error });
    const requestedTimeZone = normalizePromptTimeZone(req.body.timeZone);
    if (req.body.timeZone != null && !requestedTimeZone) {
      return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    }
    return sendScheduleAnswer(reply, await schedules.draftSchedule(context, req.body, requestedTimeZone, signal));
  });

  app.post<{ Body: ScheduleSummaryBody }>("/schedule/summary", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const { chatId, characterId, schedule } = req.body;
    if (!schedule) return reply.status(400).send({ error: "schedule is required" });
    const context = await schedules.resolveScheduleGenerationContext(chatId, characterId, req.body.connectionId);
    if ("error" in context) return reply.status(context.errorStatus ?? 400).send({ error: context.error });
    return sendScheduleAnswer(reply, await schedules.summarizeSchedule(context, req.body, signal));
  });

  // POST /schedule/restamp: after a client drafted a run one character per request (the Character Schedule
  // Manager), stamp the run's schedules against each other, as /schedule/generate does at the end of its own run.
  app.post<{ Body: { characterIds?: unknown } }>("/schedule/restamp", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const characterIds = requestedCharacterIds(req.body.characterIds);
    if (characterIds.length === 0) return reply.status(400).send({ error: "characterIds is required" });
    const saved = await schedules.restampSchedules(characterIds, signal);
    if (signal.aborted) return;
    return reply.send({ restamped: [...saved.keys()] });
  });

  // POST /schedule/group-plan: the shared plans of the linked groups among `characterIds`, for a client that then
  // drafts them one request at a time (the Character Schedule Manager) and passes the plans to /schedule/generate.
  app.post<{ Body: ScheduleGroupPlanBody }>("/schedule/group-plan", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    const characterIds = requestedCharacterIds(req.body.characterIds);
    if (characterIds.length === 0) return reply.status(400).send({ error: "characterIds is required" });
    const prefs = req.body.scheduleGenerationPreferences;
    if (prefs != null && typeof prefs !== "string") {
      return reply.status(400).send({ error: "scheduleGenerationPreferences must be a string" });
    }
    const context = await schedules.resolveScheduleGenerationContext(
      req.body.chatId,
      characterIds[0]!,
      req.body.connectionId,
    );
    if ("error" in context) return reply.status(context.errorStatus ?? 400).send({ error: context.error });
    const requestedTimeZone = normalizePromptTimeZone(req.body.timeZone);
    if (req.body.timeZone != null && !requestedTimeZone) {
      return reply.status(400).send({ error: "timeZone must be a valid IANA timezone" });
    }
    const planned = await schedules.planGroupsForRequest(context, characterIds, req.body, requestedTimeZone, signal);
    if (signal.aborted) return;
    return reply.send(planned);
  });

  // POST /schedule/generate — Generate or refresh weekly schedules
  app.post<{ Body: ScheduleGenerateBody }>("/schedule/generate", async (req, reply) => {
    const signal = scheduleRequestSignal(reply);
    // Runtime guard: TypeScript's Body type is compile-time only. If a client sends a non-string,
    // .trim() would throw and surface as a 500. Reject explicitly with 400 instead.
    const rawPrefs: unknown = req.body.scheduleGenerationPreferences;
    if (rawPrefs != null && typeof rawPrefs !== "string") {
      return reply.status(400).send({ error: "scheduleGenerationPreferences must be a string" });
    }
    return sendScheduleAnswer(reply, await schedules.generateSchedules(req.body, signal));
  });

  // GET /status/:chatId — Get current status for all characters in a chat
  app.get<{
    Params: { chatId: string };
  }>("/status/:chatId", async (req, reply) => {
    const answer = await presence.conversationStatuses(req.params.chatId);
    if (!answer) return notFound(reply, "Chat not found");
    return reply.send(answer);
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
  app.post<{ Body: AutonomousCheckBody }>("/autonomous/check", async (req, reply) => {
    const answer = await presence.checkAutonomous(req.body);
    if (!answer) return notFound(reply, "Chat not found");
    return reply.send(answer);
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
    const answer = await presence.busyDelay(req.body);
    if (!answer) return notFound(reply, "Chat not found");
    return reply.send(answer);
  });

  // POST /autonomous/exchange — Check if another character wants to reply in a group chat
  app.post<{ Body: AutonomousExchangeBody }>("/autonomous/exchange", async (req, reply) => {
    const answer = await presence.checkExchange(req.body);
    if (!answer) return notFound(reply, "Chat not found");
    return reply.send(answer);
  });
}
