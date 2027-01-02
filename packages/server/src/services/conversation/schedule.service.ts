// Conversation: Schedule Service
// Generates and manages weekly schedules for characters in Conversation mode.
// Schedules are stored in chat metadata and drive the status system.

import type { BaseLLMProvider, ChatMessage } from "../llm/base-provider.js";
import { fitSystemPrompt } from "./prompt-window.js";
import { z } from "zod";
import { logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import {
  CONVERSATION_SCHEDULE_DAYS,
  getAdjacentScheduleBlocks,
  getCurrentStatus,
  getEffectiveCurrentStatus,
  MAX_SHARED_PLANS,
  normalizeSharedPlans,
  type CharacterSchedules,
  type ConversationSharedPlan,
  type ConversationPresenceStatus,
  type DaySchedule,
  type ScheduleBlock,
  type WeekSchedule,
} from "@marinara-engine/shared";

// The schedule/override status-derivation helpers and their schedule types now
// live in @marinara-engine/shared so the client presence dots derive status the
// same way the server does. Re-export them here so existing server imports from
// "./schedule.service.js" keep resolving unchanged.
export { getAdjacentScheduleBlocks as getAdjacentBlocks, getCurrentStatus, getEffectiveCurrentStatus };
export type { CharacterSchedules, ScheduleBlock, WeekSchedule };

// Constants

const DAYS = CONVERSATION_SCHEDULE_DAYS;
const ROUTINE_SUMMARY_DEFAULT_MAX_TOKENS = 8192;

export type WeekScheduleDraftMode = "rewrite" | "adjust" | "vary" | "repair";

/** A linked character whose schedule the drafted character's schedule should line up with. */
export type LinkedSchedulePartner = {
  /** The partner's character id, when known; used to stamp the schedule planned around it. */
  id?: string;
  name: string;
  /** `together`: both plan around each other. `follows`: the drafted character fits around this one. */
  relation: "together" | "follows";
  notes: string[];
  routineSummary?: string | null;
  /** The card's summary or description, for a partner without a routine summary. */
  about?: string;
  schedule?: WeekSchedule;
};

export type WeekScheduleDraftOptions = {
  draftMode?: WeekScheduleDraftMode;
  timeZone?: string;
  debugMode?: boolean;
  signal?: AbortSignal;
  /** Linked characters to plan around; their schedules are context and never change here. */
  linkedSchedules?: LinkedSchedulePartner[];
  /** Activities already settled with the character's linked group; the draft puts each in as listed. */
  sharedPlans?: SharedPlanForPrompt[];
};

/** A shared plan with its members named, as the prompts show it. */
export type SharedPlanForPrompt = { days: string[]; time: string; activity: string; memberNames: string[] };

/** One member of a linked group whose shared plans are being settled. */
export type ScheduleGroupMember = {
  id: string;
  name: string;
  /** What the member's days look like: routine summary, card summary or description. */
  summary: string;
  /** Links to other group members; `id` is the partner's character id. */
  links: Array<{ id: string; name: string; relation: "together" | "follows" | "leads"; notes: string[] }>;
};

/** A linked character outside the group, whose saved week the plans have to fit around. */
export type ScheduleGroupOutsider = { name: string; schedule?: WeekSchedule };

/** Keep failed model output available for manual repair without saving it. */
export class ScheduleDraftError extends Error {
  constructor(
    public rawResponse: string,
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : "Invalid schedule", { cause });
  }
}

const STATUS_KEYWORDS: Record<string, ConversationPresenceStatus> = {
  sleep: "offline",
  sleeping: "offline",
  nap: "offline",
  napping: "offline",
  rest: "offline",
  resting: "offline",
  work: "dnd",
  working: "dnd",
  class: "dnd",
  classes: "dnd",
  school: "dnd",
  studying: "dnd",
  study: "dnd",
  meeting: "dnd",
  training: "dnd",
  exercise: "dnd",
  gym: "dnd",
  busy: "dnd",
  commute: "idle",
  commuting: "idle",
  driving: "idle",
  travel: "idle",
  traveling: "idle",
  shower: "idle",
  showering: "idle",
  cooking: "idle",
  eating: "idle",
  meal: "idle",
};

function summarizeDayForPrompt(schedule: WeekSchedule, day: string): string {
  const blocks = schedule.days[day] ?? [];
  const summary = blocks.map((block) => `${block.time} ${block.status ?? "online"} ${block.activity}`).join("; ");
  return `${day}: ${summary || "unscheduled"}`;
}

/** For a block like 22:00-02:00 that ends after midnight, its start and end; one ending at 00:00 stays on its day. */
function overnightRange(time: string): { start: string; end: string } | null {
  const match = /^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(time.trim());
  if (!match) return null;
  const minutes = (value: string) => Number(value.split(":")[0]) * 60 + Number(value.split(":")[1]);
  const start = minutes(match[1]!);
  const end = minutes(match[2]!);
  return end > 0 && end < start ? { start: match[1]!, end: match[2]! } : null;
}

/** One day of a linked schedule, with the blocks from the night before that run into it. */
function summarizeLinkedDayForPrompt(schedule: WeekSchedule, day: string): string[] {
  const index = DAYS.indexOf(day as (typeof DAYS)[number]);
  const previousDay = DAYS[(index + DAYS.length - 1) % DAYS.length]!;
  // Only the part after midnight belongs to this day.
  const overnight = (schedule.days[previousDay] ?? []).flatMap((block) => {
    const range = overnightRange(block.time);
    return range
      ? [`00:00-${range.end} ${block.status ?? "online"} ${block.activity} (from ${previousDay} ${range.start})`]
      : [];
  });
  const lines = [summarizeDayForPrompt(schedule, day)];
  if (index >= 0 && overnight.length > 0) lines.unshift(`${day} after midnight: ${overnight.join("; ")}`);
  return lines;
}

function summarizeWeekForPrompt(schedule: WeekSchedule): string[] {
  return DAYS.map((day) => summarizeDayForPrompt(schedule, day));
}

function summarizeScheduleExcept(schedule: WeekSchedule, excludedDay: string): string[] {
  return DAYS.filter((day) => day !== excludedDay).map((day) => summarizeDayForPrompt(schedule, day));
}

/** The prompt lines for linked characters: who they are to the drafted character and their blocks. */
function buildLinkedSchedulesPrompt(characterName: string, partners: LinkedSchedulePartner[], day?: string): string[] {
  if (partners.length === 0) return [];
  const lines = [
    `Shared time with linked characters:`,
    `${characterName} shares parts of daily life with the characters below. Only ${characterName}'s schedule is being written; theirs stay exactly as listed.`,
    `Put the activities they share (meals, shifts, patrols, dates, commutes, evenings in) in the same time ranges on the same days as in their schedules.`,
    `Never place a shared activity while the other character is offline or busy with something that rules it out. Activities they do not share can differ.`,
    `Days and times named under "What they share" are fixed plans: keep every one, even when the linked character has no schedule yet, and let them outrank ${characterName}'s usual routine.`,
    `When a shared activity already sits in a linked character's schedule (team training, a patrol, a meal), use that exact time range, even if it is also shared with someone else.`,
    `A shared activity that runs past midnight continues from 00:00 on the next day.`,
  ];
  for (const partner of partners) {
    lines.push(
      ``,
      partner.relation === "follows"
        ? `- ${partner.name}: ${characterName} fits around ${partner.name}'s schedule; ${partner.name}'s never changes for ${characterName}.`
        : `- ${partner.name}: they plan their days together; line up what they share.`,
    );
    if (partner.notes.length > 0) lines.push(`What they share: ${partner.notes.join("; ")}`);
    if (partner.routineSummary?.trim()) lines.push(`Routine: ${partner.routineSummary.trim()}`);
    else if (partner.about?.trim()) lines.push(`About: ${partner.about.trim()}`);
    if (!partner.schedule) {
      lines.push(
        partner.notes.length > 0
          ? `No schedule yet. Place what they share at the days and times named above.`
          : `No schedule yet.`,
      );
      continue;
    }
    if (day) lines.push(...summarizeLinkedDayForPrompt(partner.schedule, day));
    else lines.push(...summarizeWeekForPrompt(partner.schedule));
  }
  return [...lines, ``];
}

/** What `buildLinkedSchedulesPrompt` takes from the linked characters' cards. */
function linkedTexts(partners: LinkedSchedulePartner[] = []): string[] {
  return partners.map((partner) => partner.routineSummary?.trim() || partner.about?.trim() || "");
}

function buildSharedPlansPrompt(characterName: string, plans: SharedPlanForPrompt[], day?: string): string[] {
  const relevant = day ? plans.filter((plan) => plan.days.includes(day)) : plans;
  if (relevant.length === 0) return [];
  return [
    `Plans already settled with the group:`,
    `${characterName} and the characters named below agreed on these activities. Put each one in exactly as listed: same days, same time range, same activity. Plan the rest of the day around them.`,
    ...relevant.map(
      (plan) => `- ${day ?? plan.days.join(", ")} ${plan.time}: ${plan.activity} (with ${plan.memberNames.join(", ")})`,
    ),
    ``,
  ];
}

function summarizeBlocks(blocks: DaySchedule): string[] {
  return blocks.length > 0
    ? blocks.map((block) => `- ${block.time} ${block.status ?? "online"} ${block.activity}`)
    : ["- unscheduled"];
}

function getWeekDraftModeInstructions(draftMode: WeekScheduleDraftMode, scope = "week"): string[] {
  if (draftMode === "adjust") {
    return [
      `Draft action: Adjust current ${scope}.`,
      `Use the current draft as the base routine. Preserve most daily structure unless the user's guidance conflicts with it.`,
      `Make targeted changes that clearly satisfy the guidance without rewriting unrelated days for novelty.`,
    ];
  }
  if (draftMode === "vary") {
    return [
      `Draft action: Vary current ${scope}.`,
      `Use the current draft as context, but make the new ${scope} visibly different.`,
      `Change time ranges, activities, and status mix while keeping the routine plausible for the character.`,
    ];
  }
  if (draftMode === "repair") {
    return [
      `Draft action: Repair current ${scope}.`,
      `Treat the current draft as the source of truth. Minimize creative changes.`,
      `Fix incomplete 24-hour coverage, invalid ranges, obvious status/activity mismatches, overlaps, and gaps.`,
      `Only change activities or timing when needed to make the schedule valid and coherent.`,
    ];
  }
  return [
    `Draft action: Rewrite ${scope}.`,
    `Create a fresh full-${scope} schedule based on the character and any user guidance.`,
  ];
}

function getWeekScheduleTemperature(draftMode: WeekScheduleDraftMode): number {
  if (draftMode === "repair") return 0.45;
  if (draftMode === "adjust") return 0.7;
  if (draftMode === "vary") return 0.9;
  return 0.8;
}

// Schedule Generation

/**
 * Generate a weekly schedule for a character using the LLM.
 */
export async function generateCharacterSchedule(
  provider: BaseLLMProvider,
  model: string,
  characterName: string,
  characterDescription: string,
  characterPersonality: string,
  userSchedulePreferences?: string,
  recentContinuityContext?: string,
  options: WeekScheduleDraftOptions = {},
): Promise<{ schedule: Omit<WeekSchedule, "weekStart">; raw: string }> {
  const draftMode = options.draftMode ?? "rewrite";
  const wholePrompt = [
    `You are a schedule generator. Create a realistic weekly schedule for a character based on their personality and description.`,
    ``,
    `Character: ${characterName}`,
    `Description: ${characterDescription}`,
    `Personality: ${characterPersonality}`,
    ...(options.timeZone ? [`Schedule timezone: ${options.timeZone}`] : []),
    ``,
    ...getWeekDraftModeInstructions(draftMode),
    ``,
    ...(recentContinuityContext?.trim()
      ? [
          `Recent continuity:`,
          `This is not the first schedule for this character. Use the following recent memories, summaries, and previous routine to update the new week.`,
          `If recent events changed the character's job, school, health, relationship status, location, obligations, sleep pattern, or priorities, reflect those changes in the schedule.`,
          `If the continuity does not imply a durable routine change, preserve the character's established lifestyle.`,
          `<recent_continuity>`,
          recentContinuityContext.trim(),
          `</recent_continuity>`,
          ``,
        ]
      : []),
    ...buildLinkedSchedulesPrompt(characterName, options.linkedSchedules ?? []),
    ...buildSharedPlansPrompt(characterName, options.sharedPlans ?? []),
    ...(userSchedulePreferences?.trim()
      ? [
          `User preferences:`,
          `The person using this app has provided the following scheduling guidance.`,
          `Honor these preferences even when they would override typical patterns for this character:`,
          userSchedulePreferences.trim(),
          ``,
        ]
      : []),
    `Generate a schedule for each day of the week (Monday through Sunday).`,
    `Each day should have time blocks covering the full 24 hours.`,
    `The schedule should be realistic and consistent with the character's lifestyle.`,
    ``,
    `Each time block must include a "status" field indicating the character's availability:`,
    `- "online": awake and available (free time, socializing, casual activities)`,
    `- "idle": semi-available (eating, commuting, showering, cooking)`,
    `- "dnd": busy / do not disturb (working, studying, training, in a meeting, focused tasks)`,
    `- "offline": unavailable (sleeping, passed out, unconscious, dead to the world)`,
    ``,
    `Also assess the character's talkativeness on a scale of 0-100:`,
    `- 0-20: Very introverted, rarely initiates conversation`,
    `- 21-40: Quiet, only messages when they have something to say`,
    `- 41-60: Average, checks in now and then`,
    `- 61-80: Social, likes to chat frequently`,
    `- 81-100: Very chatty, always wants to talk`,
    ``,
    `And estimate how long (in minutes) this character would wait before messaging someone who hasn't replied:`,
    `- Very patient characters: 180-360 minutes`,
    `- Average characters: 60-180 minutes`,
    `- Impatient/chatty characters: 15-60 minutes`,
    ``,
    `RESPOND IN EXACTLY THIS JSON FORMAT (no markdown, no code blocks, just raw JSON).`,
    `Include ALL 7 days (Monday through Sunday), each with time blocks covering the full 24 hours.`,
    `Example for one day:`,
    `{`,
    `  "talkativeness": 65,`,
    `  "inactivityThresholdMinutes": 45,`,
    `  "days": {`,
    `    "Monday": [`,
    `      { "time": "00:00-07:00", "activity": "sleeping", "status": "offline" },`,
    `      { "time": "07:00-08:00", "activity": "morning routine", "status": "idle" },`,
    `      { "time": "08:00-12:00", "activity": "working", "status": "dnd" },`,
    `      { "time": "12:00-13:00", "activity": "lunch break", "status": "idle" },`,
    `      { "time": "13:00-17:00", "activity": "working", "status": "dnd" },`,
    `      { "time": "17:00-19:00", "activity": "free time", "status": "online" },`,
    `      { "time": "19:00-20:00", "activity": "dinner", "status": "idle" },`,
    `      { "time": "20:00-23:00", "activity": "relaxing", "status": "online" },`,
    `      { "time": "23:00-00:00", "activity": "getting ready for bed", "status": "idle" }`,
    `    ]`,
    `  }`,
    `}`,
    `Follow this exact structure for all 7 days. Do NOT use ellipsis, comments, or placeholders.`,
  ].join("\n");

  const scheduleMaxTokens = provider.maxTokensOverrideValue ?? 8192;
  const request: ChatMessage = { role: "user", content: "Generate the schedule now." };
  const systemPrompt = fitSystemPrompt(
    wholePrompt,
    [
      characterDescription,
      characterPersonality,
      recentContinuityContext?.trim() ?? "",
      ...linkedTexts(options.linkedSchedules),
    ].map((text) => ({ text })),
    [request],
    { maxContext: provider.maxContextValue ?? undefined, maxTokens: scheduleMaxTokens },
  );
  logDebugOverride(
    options.debugMode === true || isDebugAgentsEnabled(),
    "[schedule] %s / %s system:\n%s\nUser: Generate the schedule now.",
    characterName,
    model,
    systemPrompt,
  );
  const result = await provider.chatComplete([{ role: "system", content: systemPrompt }, request], {
    model,
    temperature: getWeekScheduleTemperature(draftMode),
    maxTokens: scheduleMaxTokens,
    signal: options.signal,
  });

  const content = result.content ?? "";
  try {
    return { schedule: parseScheduleResponse(content), raw: content };
  } catch (error) {
    throw new ScheduleDraftError(content, error);
  }
}

export async function generateCharacterDaySchedule(
  provider: BaseLLMProvider,
  model: string,
  characterName: string,
  characterDescription: string,
  characterPersonality: string,
  day: string,
  currentSchedule: WeekSchedule,
  userSchedulePreferences?: string,
  daySchedulePreferences?: string,
  options: WeekScheduleDraftOptions = {},
): Promise<{ blocks: DaySchedule; raw: string }> {
  const draftMode = options.draftMode ?? "vary";
  const globalGuidance = userSchedulePreferences?.trim() ?? "";
  const dayGuidance = daySchedulePreferences?.trim() ?? "";
  const wholePrompt = [
    `You are a schedule editor. Replace exactly one day of a fictional character's weekly routine.`,
    ``,
    `Character: ${characterName}`,
    `Description: ${characterDescription}`,
    `Personality: ${characterPersonality}`,
    ...(options.timeZone ? [`Schedule timezone: ${options.timeZone}`] : []),
    ``,
    `Requested day to replace: ${day}`,
    ...getWeekDraftModeInstructions(draftMode, "day"),
    ...(globalGuidance ? [``, `Global routine guidance:`, globalGuidance] : []),
    ...(dayGuidance ? [``, `Specific ${day} guidance:`, dayGuidance] : []),
    ``,
    `Current ${day}:`,
    ...summarizeBlocks(currentSchedule.days[day] ?? []),
    ``,
    `Other days are consistency context only. Do not regenerate them:`,
    ...summarizeScheduleExcept(currentSchedule, day),
    ``,
    ...buildLinkedSchedulesPrompt(characterName, options.linkedSchedules ?? [], day),
    ...buildSharedPlansPrompt(characterName, options.sharedPlans ?? [], day),
    `If there is specific ${day} guidance, prioritize it over the global guidance.`,
    `Return only JSON in this exact shape:`,
    `{ "blocks": [ { "time": "00:00-07:00", "activity": "sleeping", "status": "offline" } ] }`,
    `The blocks must cover the full 24 hours for ${day}.`,
    `Valid statuses are "online", "idle", "dnd", and "offline".`,
    `Do not include markdown, comments, explanations, or extra keys.`,
  ].join("\n");

  const userPrompt = dayGuidance ? `Apply this ${day} guidance: ${dayGuidance}` : `${draftMode} ${day}.`;
  const maxTokens = Math.min(provider.maxTokensOverrideValue ?? 4096, 4096);
  const systemPrompt = fitSystemPrompt(
    wholePrompt,
    [characterDescription, characterPersonality, ...linkedTexts(options.linkedSchedules)].map((text) => ({ text })),
    [{ role: "user", content: userPrompt }],
    { maxContext: provider.maxContextValue ?? undefined, maxTokens },
  );
  logDebugOverride(
    options.debugMode === true || isDebugAgentsEnabled(),
    "[schedule] %s / %s / %s system:\n%s\nUser: %s",
    characterName,
    model,
    day,
    systemPrompt,
    userPrompt,
  );
  const result = await provider.chatComplete(
    [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: userPrompt,
      },
    ],
    {
      model,
      temperature: getWeekScheduleTemperature(draftMode),
      maxTokens,
      signal: options.signal,
    },
  );

  const content = result.content ?? "";
  try {
    return { blocks: parseDayScheduleResponse(content), raw: content };
  } catch (error) {
    throw new ScheduleDraftError(content, error);
  }
}

export async function generateScheduleRoutineSummary(
  provider: BaseLLMProvider,
  model: string,
  characterName: string,
  schedule: WeekSchedule,
  userSchedulePreferences?: string,
  debugMode = false,
  signal?: AbortSignal,
): Promise<{ summary: string; raw: string }> {
  const systemPrompt = [
    `You summarize a fictional character's weekly autonomous conversation routine.`,
    `Write one vivid but concise sentence, maximum 45 words.`,
    `Focus on availability patterns, busy periods, offline periods, and when the character seems open.`,
    `Do not explain app mechanics. Do not mention JSON, schedules, or the user.`,
    `Do not invent lore beyond the routine. Output plain text only.`,
    ``,
    `Character: ${characterName}`,
    ...(userSchedulePreferences?.trim() ? [``, `User guidance:`, userSchedulePreferences.trim()] : []),
    ``,
    `Routine:`,
    ...summarizeWeekForPrompt(schedule),
  ].join("\n");

  logDebugOverride(
    debugMode || isDebugAgentsEnabled(),
    "[schedule] %s / %s summary system:\n%s\nUser: Summarize the routine.",
    characterName,
    model,
    systemPrompt,
  );
  const result = await provider.chatComplete(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: "Summarize the routine." },
    ],
    {
      model,
      temperature: 0.55,
      maxTokens: provider.maxTokensOverrideValue ?? ROUTINE_SUMMARY_DEFAULT_MAX_TOKENS,
      reasoningEffort: "low",
      signal,
    },
  );
  const summary = (result.content ?? "")
    .replace(/^```(?:text)?/i, "")
    .replace(/```$/i, "")
    .trim();
  if (!summary) throw new Error("Routine summary was empty");
  return { summary: summary.slice(0, 360), raw: result.content ?? "" };
}

/**
 * Parse the LLM's schedule response into a structured format.
 */
const generatedBlocksSchema = z
  .array(
    z.object({
      time: z
        .string()
        .trim()
        .regex(/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/),
      activity: z.string().trim().min(1),
      status: z.string().optional(),
    }),
  )
  .min(1)
  .refine((blocks) => {
    // Sorted HH:mm ranges must form one complete ring, including overnight blocks.
    const ranges = blocks.map(({ time }) => time.split("-")).sort(([a], [b]) => a!.localeCompare(b!));
    return (
      new Set(ranges.map(([start]) => start)).size === ranges.length &&
      ranges.every(([, end], index) => end === ranges[(index + 1) % ranges.length]![0])
    );
  });

/**
 * The first call of a group run: settle the activities a linked group shares (training, meals, patrols)
 * before any member's week is drafted, so the group's times don't depend on who is drafted first.
 * Returns valid plans only. A reply that doesn't parse throws, so the caller treats the group as not planned.
 */
export async function generateScheduleGroupPlan(
  provider: BaseLLMProvider,
  model: string,
  members: ScheduleGroupMember[],
  outsiders: ScheduleGroupOutsider[],
  options: { timeZone?: string; debugMode?: boolean; signal?: AbortSignal; userSchedulePreferences?: string } = {},
): Promise<{ sharedPlans: ConversationSharedPlan[]; raw: string }> {
  const lines = [
    `You plan the shared week of a group of fictional characters whose schedules are linked.`,
    `Decide only the recurring activities two or more of them do together (training, meals, shifts, patrols, commutes, evenings in, dates). Do not plan anything a character does alone.`,
    `Each character's own week is written afterwards around these plans, so pick times that suit everyone taking part.`,
    `Where one character follows another, the one being followed sets the time and the follower adapts.`,
    `Days and times named under "What they share" are fixed: keep them as given.`,
    `Never put a shared activity while an outside character listed at the end is offline or busy with something that rules it out.`,
    ...(options.timeZone ? [`Schedule timezone: ${options.timeZone}`] : []),
    ``,
    `Characters:`,
  ];
  // Labels are unique even when two members share a name, so each plan maps back to the right ids.
  // A suffixed label is bumped until free, so a member literally named "Alex (2)" never collides with it.
  const labelOf = new Map<string, string>();
  const takenLabels = new Set<string>();
  for (const member of members) {
    const name = member.name.trim();
    let label = name;
    for (let count = 2; takenLabels.has(label.toLowerCase()); count += 1) label = `${name} (${count})`;
    takenLabels.add(label.toLowerCase());
    labelOf.set(member.id, label);
  }
  for (const member of members) {
    const memberLabel = labelOf.get(member.id)!;
    lines.push(``, `- ${memberLabel}`);
    if (member.summary.trim()) lines.push(`About: ${member.summary.trim()}`);
    for (const link of member.links) {
      // A partner goes by its label, found by id, so two members with one name stay apart.
      const partner = labelOf.get(link.id) ?? link.name;
      const relation =
        link.relation === "follows"
          ? `follows ${partner} (fits around ${partner})`
          : link.relation === "leads"
            ? `is followed by ${partner}`
            : `plans together with ${partner}`;
      lines.push(
        `  ${memberLabel} ${relation}${link.notes.length > 0 ? `. What they share: ${link.notes.join("; ")}` : ""}`,
      );
    }
  }
  const scheduled = outsiders.filter((outsider) => outsider.schedule);
  if (scheduled.length > 0) {
    lines.push(``, `Linked characters outside the group (their weeks are fixed):`);
    for (const outsider of scheduled) lines.push(`- ${outsider.name}`, ...summarizeWeekForPrompt(outsider.schedule!));
  }
  if (options.userSchedulePreferences?.trim()) {
    lines.push(``, `User preferences (honor them):`, options.userSchedulePreferences.trim());
  }
  lines.push(
    ``,
    `RESPOND IN EXACTLY THIS JSON FORMAT (no markdown, no code blocks, just raw JSON), with at most ${MAX_SHARED_PLANS} plans:`,
    `{ "sharedPlans": [ { "days": ["Monday", "Tuesday"], "time": "07:00-08:00", "activity": "team training", "members": ["Name A", "Name B"] } ] }`,
    `Use the exact character names above, 24-hour "HH:MM-HH:MM" times, and full English day names. An empty list is fine when they share nothing regular.`,
  );
  const maxTokens = provider.maxTokensOverrideValue ?? 4096;
  const request: ChatMessage = { role: "user", content: "Plan the shared week now." };
  const systemPrompt = fitSystemPrompt(
    lines.join("\n"),
    members.map((member) => ({ text: member.summary.trim() })),
    [request],
    { maxContext: provider.maxContextValue ?? undefined, maxTokens },
  );
  logDebugOverride(
    options.debugMode === true || isDebugAgentsEnabled(),
    "[schedule] group plan / %s system:\n%s\nUser: Plan the shared week now.",
    model,
    systemPrompt,
  );
  const result = await provider.chatComplete([{ role: "system", content: systemPrompt }, request], {
    model,
    temperature: 0.7,
    maxTokens,
    signal: options.signal,
  });
  const content = result.content ?? "";
  const idByName = new Map(members.map((member) => [labelOf.get(member.id)!.toLowerCase(), member.id]));
  try {
    const parsed = parseRepairedJson<{ sharedPlans?: unknown }>(content);
    // A reply without the array is a failed plan, so the group keeps its saved plans; an empty array is a real answer.
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.sharedPlans)) {
      throw new Error("The group plan reply has no sharedPlans list");
    }
    const plans = parsed.sharedPlans;
    const withIds = plans.map((plan) => {
      if (!plan || typeof plan !== "object") return plan;
      const record = plan as Record<string, unknown>;
      const names = Array.isArray(record.members) ? record.members : [];
      return {
        ...record,
        memberIds: names
          .map((name) => (typeof name === "string" ? idByName.get(name.trim().toLowerCase()) : undefined))
          .filter((id): id is string => !!id),
      };
    });
    return { sharedPlans: normalizeSharedPlans(withIds, new Set(members.map((member) => member.id))), raw: content };
  } catch {
    // Unreadable is a failed plan, not an empty one: the caller keeps the group's saved plans.
    throw new Error("The group plan reply could not be read");
  }
}

function parseGeneratedBlocks(value: unknown, day: string): DaySchedule {
  const parsed = generatedBlocksSchema.safeParse(value);
  if (!parsed.success)
    throw new Error(`The model returned an empty or invalid schedule for ${day}. Please regenerate it.`);
  return parsed.data.map(({ time, activity, status }) => ({
    time,
    activity,
    status:
      status === "online" || status === "idle" || status === "dnd" || status === "offline"
        ? status
        : inferStatusFromActivity(activity),
  }));
}

function parseScheduleResponse(content: string): Omit<WeekSchedule, "weekStart"> {
  const data = parseRepairedJson<{
    talkativeness?: number;
    inactivityThresholdMinutes?: number;
    days?: Record<string, Array<{ time: string; activity: string; status?: string }>>;
  }>(content);

  const days: Record<string, DaySchedule> = {};
  for (const day of DAYS) {
    days[day] = parseGeneratedBlocks(data?.days?.[day], day);
  }

  return {
    days,
    talkativeness: Math.max(0, Math.min(100, data.talkativeness ?? 50)),
    inactivityThresholdMinutes: Math.max(15, Math.min(360, data.inactivityThresholdMinutes ?? 120)),
  };
}

function extractJsonObject(content: string): string {
  let jsonStr = content.trim();
  const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (jsonMatch) jsonStr = jsonMatch[1]!.trim();
  const braceStart = jsonStr.indexOf("{");
  const braceEnd = jsonStr.lastIndexOf("}");
  if (braceStart !== -1 && braceEnd !== -1) {
    jsonStr = jsonStr.slice(braceStart, braceEnd + 1);
  }
  return jsonStr
    .replace(/\/\/[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/,\s*([\]\}])/g, "$1")
    .replace(/\.{3,}[^"}\]\n]*/g, "")
    .replace(/\n\s*\n/g, "\n");
}

function parseRepairedJson<T>(content: string): T {
  const jsonStr = extractJsonObject(content);
  try {
    return JSON.parse(jsonStr) as T;
  } catch (firstError) {
    const repairedLines = jsonStr.split("\n").filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^[{}\[\],]/.test(trimmed)) return true;
      if (/^"/.test(trimmed)) return true;
      if (/^\d/.test(trimmed)) return true;
      if (/^[}\]]/.test(trimmed)) return true;
      return false;
    });
    const repairedStr = repairedLines.join("\n").replace(/,\s*([\]\}])/g, "$1");
    try {
      return JSON.parse(repairedStr) as T;
    } catch {
      throw firstError;
    }
  }
}

function parseDayScheduleResponse(content: string): DaySchedule {
  const data = parseRepairedJson<{
    blocks?: Array<{ time?: string; activity?: string; status?: string }>;
  }>(content);
  return parseGeneratedBlocks(data?.blocks, "the requested day");
}

/**
 * Infer a conversation status from an activity description.
 */
function inferStatusFromActivity(activity: string): ConversationPresenceStatus {
  const lower = activity.toLowerCase();
  for (const [keyword, status] of Object.entries(STATUS_KEYWORDS)) {
    if (lower.includes(keyword)) return status;
  }
  // Default: if it's a leisure/free activity, the character is online
  return "online";
}

// Status Derivation
// getCurrentStatus / getActiveStatusOverride / getEffectiveCurrentStatus moved to
// @marinara-engine/shared (utils/conversation-presence) — imported + re-exported above.

/**
 * Get a human-readable summary of today's schedule for a character.
 */
export function getTodaySchedule(schedule: WeekSchedule, now: Date = new Date()): string {
  const dayName = DAYS[(now.getDay() + 6) % 7]!;
  const daySchedule = schedule.days[dayName];
  if (!daySchedule || daySchedule.length === 0) return "";
  return daySchedule.map((b) => `${b.time}: ${b.activity}`).join(", ");
}

/**
 * Check if a schedule needs regeneration (older than 7 days from current Monday).
 */
export function scheduleNeedsRefresh(schedule: WeekSchedule, now: Date = new Date()): boolean {
  const weekStart = new Date(schedule.weekStart);
  const currentMonday = getMonday(now);
  return currentMonday.getTime() > weekStart.getTime();
}

/**
 * Get the Monday of the current week at 00:00.
 */
export function getMonday(date: Date = new Date()): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Statuses from most to least available. It sets the presence delay and who sends a catch-up reply. */
export const CONVERSATION_STATUS_AVAILABILITY_RANK: Record<ConversationPresenceStatus, number> = {
  online: 0,
  idle: 1,
  dnd: 2,
  offline: 3,
};

/**
 * Calculate a delay in milliseconds for a "busy" character's response.
 * Returns 0 for online characters, 2-5 minutes for busy characters.
 */
function getConfiguredResponseDelayMinutes(
  status: ConversationPresenceStatus,
  schedule?: Pick<WeekSchedule, "idleResponseDelayMinutes" | "dndResponseDelayMinutes">,
): number | null {
  const rawValue =
    status === "idle"
      ? schedule?.idleResponseDelayMinutes
      : status === "dnd"
        ? schedule?.dndResponseDelayMinutes
        : null;
  if (typeof rawValue !== "number" || !Number.isFinite(rawValue)) {
    return null;
  }
  return Math.max(0, Math.min(120, rawValue));
}

function getConfiguredResponseDelay(
  status: ConversationPresenceStatus,
  schedule?: Pick<WeekSchedule, "idleResponseDelayMinutes" | "dndResponseDelayMinutes">,
): number {
  const overrideMinutes = getConfiguredResponseDelayMinutes(status, schedule);
  if (overrideMinutes !== null) {
    return overrideMinutes * 60 * 1000;
  }

  switch (status) {
    case "online":
      return 0;
    case "idle":
      return (60 + Math.random() * 120) * 1000; // 1-3 minutes
    case "dnd":
      return (120 + Math.random() * 180) * 1000; // 2-5 minutes
    case "offline":
      return 0; // Shouldn't respond at all when offline
  }
}

export function getBusyDelay(
  status: ConversationPresenceStatus,
  schedule?: Pick<WeekSchedule, "idleResponseDelayMinutes" | "dndResponseDelayMinutes">,
): number {
  return getConfiguredResponseDelay(status, schedule);
}

/**
 * Delegates to getConfiguredResponseDelay; currently identical to getBusyDelay
 * (no direct-message-specific shortening).
 */
export function getDirectMessageDelay(
  status: ConversationPresenceStatus,
  schedule?: Pick<WeekSchedule, "idleResponseDelayMinutes" | "dndResponseDelayMinutes">,
): number {
  return getConfiguredResponseDelay(status, schedule);
}

/**
 * Delay when the user @mentions a character. A delay set in the schedule's Advanced timing applies as it does to any
 * reply (#10808). Otherwise the mention acts as an urgent ping: idle characters respond almost immediately,
 * DND characters respond faster (but not instantly — they're still busy).
 * Offline characters still won't respond (handled elsewhere).
 */
export function getMentionDelay(
  status: ConversationPresenceStatus,
  schedule?: Pick<WeekSchedule, "idleResponseDelayMinutes" | "dndResponseDelayMinutes">,
): number {
  const overrideMinutes = getConfiguredResponseDelayMinutes(status, schedule);
  if (overrideMinutes !== null) return overrideMinutes * 60 * 1000;
  switch (status) {
    case "online":
      return 0;
    case "idle":
      return (5 + Math.random() * 10) * 1000; // 5-15 seconds
    case "dnd":
      return (30 + Math.random() * 60) * 1000; // 30-90 seconds
    case "offline":
      return 0;
  }
}

export function blockDurationMinutes(block: ScheduleBlock): number {
  const [startStr, endStr] = block.time.split("-");
  if (!startStr || !endStr) return 0;
  const [sh, sm] = startStr.split(":").map(Number);
  const [eh, em] = endStr.split(":").map(Number);
  const start = (sh ?? 0) * 60 + (sm ?? 0);
  const end = (eh ?? 0) * 60 + (em ?? 0);
  return end > start ? end - start : 1440 - start + end;
}
