import { normalizeTextForMatch, type WrapFormat } from "@marinara-engine/shared";

import {
  getExchangeIntentHint,
  getIntentHint,
  isExchangeIntent,
  isMessageIntent,
} from "../../services/conversation/intent.service.js";
import {
  formatZonedConversationDate,
  formatZonedConversationTime,
  getZonedWeekdayName,
} from "../../services/conversation/timezone.js";
import { wrapContent } from "../../services/prompt/format-engine.js";
import type { OwnStoryLines, StoryTime } from "./conversation-connected-context.js";

type ConversationContextCharacter = {
  charId?: string;
  name: string;
  displayName?: string;
  status: string;
  activity: string;
  /** Set by hand rather than by the schedule: a text from a Roleplay keeps it (#10980). */
  manualStatus?: boolean;
  /** The activity was set by hand too, rather than taken from the schedule. */
  manualActivity?: boolean;
  todaySchedule?: string | null;
};

type PromptRoleMessage = {
  role: string;
};

/**
 * A character as they are on a Roleplay's time: without what the real clock's schedule says. A status or an activity set
 * by hand stays.
 */
export function withoutRealSchedule<T extends ConversationContextCharacter>(character: T): T {
  return {
    ...character,
    todaySchedule: "",
    ...(!character.manualStatus && { status: "online" }),
    ...(!character.manualActivity && { activity: "" }),
  };
}

export function buildConversationCurrentContextBlock(args: {
  nowInstant: Date;
  promptTimeZone?: string;
  convoCharInfo: ConversationContextCharacter[];
  finalMessages: PromptRoleMessage[];
  personaName: string;
  userMessage?: string | null;
  userStatus?: string | null;
  userActivity?: string | null;
  mentionedCharacterNames?: string[] | null;
  autonomousIntentKey?: unknown;
  /** "Roleplay counts as time together" is on (#10811): autonomous turns don't call the user quiet or away. */
  followsStoryTime?: boolean;
  /**
   * Answering despite the schedule (#10980). `reply-now`: each offline character in `respondingCharacterIds` checked
   * their phone anyway. `story`: a text from a Roleplay, answered on the story's time, so the real-time schedule and
   * the status it sets stay out.
   */
  presenceBypass?: "reply-now" | "story" | null;
  /**
   * A text from a story is being answered (#11157): its time is the time now, so the real clock, the schedule and the
   * status it sets stay out.
   */
  storyTime?: StoryTime | null;
  /**
   * Each character's own thoughts and goal in the story (#11202). Only a prompt that one character alone gets shows
   * them: the block a group shares never does.
   */
  ownStoryLines?: OwnStoryLines | null;
  respondingCharacterIds?: readonly string[] | null;
  /** Character receiving this prompt in Individual group mode. */
  primaryCharacterId?: string | null;
  /** @deprecated Group behavior is derived from convoCharInfo. Kept for caller compatibility. */
  isGroup?: boolean;
  /** @deprecated Conversation mode no longer has a separate early-group mode. */
  earlyGroupMode?: string;
  wrapFormat: WrapFormat;
}): string {
  const timeStr = formatZonedConversationTime(args.nowInstant, args.promptTimeZone);
  const dateStr = formatZonedConversationDate(args.nowInstant, args.promptTimeZone);
  const dayName = getZonedWeekdayName(args.nowInstant, args.promptTimeZone);

  const convoCharInfo =
    args.presenceBypass === "story" || args.storyTime
      ? args.convoCharInfo.map(withoutRealSchedule)
      : args.convoCharInfo;
  const scheduleLines: string[] = [];
  for (const character of convoCharInfo) {
    if (character.todaySchedule) {
      const prefix =
        convoCharInfo.length > 1
          ? `${character.name}'s schedule today (${dayName}): `
          : `Your schedule today (${dayName}): `;
      scheduleLines.push(prefix + character.todaySchedule);
    }
  }

  const statusLines = buildConversationStatusLines(convoCharInfo, args.primaryCharacterId);
  // A story text keeps only a status set by hand, so an Offline left here was set by hand: say why they answer.
  const checkedPhoneLines = args.presenceBypass
    ? buildCheckedPhoneLines(convoCharInfo, args.respondingCharacterIds ?? [], args.primaryCharacterId)
    : [];

  const userStatusLabels: Record<string, string> = {
    active: "online",
    idle: "idle / away from the computer",
    dnd: "do not disturb",
  };
  const autonomousIntentKey = typeof args.autonomousIntentKey === "string" ? args.autonomousIntentKey : "";
  // Following a Roleplay's time, an autonomous turn leaves out the user's status: "idle / away" would read as
  // absence while you may be playing that Roleplay (#10811).
  // A character exchange (#10835) is not about the user, so their status stays out of it too.
  const shouldIncludeUserStatus =
    args.userStatus !== "invisible" &&
    !(args.followsStoryTime && autonomousIntentKey) &&
    !isExchangeIntent(autonomousIntentKey);
  const userStatusLabel = userStatusLabels[args.userStatus ?? "active"] ?? "online";
  const userActivity = args.userActivity?.replace(/\s+/g, " ").trim().slice(0, 120) ?? "";
  const userStatusLine = userActivity ? `${userStatusLabel} - ${userActivity}` : userStatusLabel;

  const mentionLine = buildMentionLine({
    mentionedCharacterNames: args.mentionedCharacterNames,
    convoCharInfo: args.convoCharInfo,
    personaName: args.personaName,
  });

  const latestVisiblePromptTurn = [...args.finalMessages]
    .reverse()
    .find((message) => message.role === "user" || message.role === "assistant");
  const proactiveTurnLine =
    latestVisiblePromptTurn?.role === "assistant" && !args.userMessage?.trim()
      ? `No new message from ${args.personaName} was sent in this request; this is a proactive/autonomous turn. Do not write ${args.personaName}'s side of the conversation.`
      : null;
  // Good night, a meal break or a busy stretch come from the real schedule: on the story's time they are a check-in.
  const intentHint = isMessageIntent(autonomousIntentKey)
    ? getIntentHint(
        args.storyTime && autonomousIntentKey !== "long_absence_check_in" ? "check_in" : autonomousIntentKey,
        { followsStoryTime: args.followsStoryTime || !!args.storyTime },
      )
    : isExchangeIntent(autonomousIntentKey)
      ? getExchangeIntentHint(autonomousIntentKey)
      : "";

  const onlyReaderId = args.primaryCharacterId ?? (convoCharInfo.length === 1 ? convoCharInfo[0]!.charId : null);
  const contextLines = [
    ...statusLines,
    ...checkedPhoneLines,
    ...((onlyReaderId && args.ownStoryLines?.get(onlyReaderId)) || []),
    ...(shouldIncludeUserStatus ? [`${args.personaName}'s status: ${userStatusLine}.`] : []),
    ...(proactiveTurnLine ? [proactiveTurnLine] : []),
    ...(mentionLine ? [mentionLine] : []),
    ...(intentHint ? [`What prompted this message: ${intentHint}`] : []),
    ...scheduleLines,
    // A text in a story is answered on the story's time, which this clock is not (#10980).
    ...(args.storyTime
      ? [buildStoryTimeLine(args.storyTime)]
      : args.presenceBypass === "story"
        ? []
        : [`The current time and date: ${timeStr}, ${dayName} ${dateStr}.`]),
  ];

  return wrapContent(contextLines.join("\n"), "Context", args.wrapFormat);
}

/** Message timestamps stay real (stamping story time on each was declined, #10814), so the line says not to use them. */
function buildStoryTimeLine(storyTime: StoryTime): string {
  return [
    storyTime.now
      ? `It is now ${storyTime.now} in the roleplay, so that is the time for everyone in this chat.`
      : `The time now is the time in the roleplay, as its recent messages show it.`,
    `The clock times on messages here are not story time: don't mention them or judge the time of day by them.`,
  ].join(" ");
}

function buildConversationStatusLines(
  convoCharInfo: ConversationContextCharacter[],
  primaryCharacterId?: string | null,
): string[] {
  const statusLabels: Record<string, string> = {
    online: "online",
    idle: "idle / away",
    dnd: "busy / do not disturb",
    offline: "offline",
  };
  const buildCharStatus = (character: ConversationContextCharacter) => {
    const label = statusLabels[character.status] ?? "online";
    return character.activity ? `${label} (${character.activity})` : label;
  };
  const promptName = (character: ConversationContextCharacter) => character.displayName?.trim() || character.name;
  const primaryCharacter = primaryCharacterId
    ? convoCharInfo.find((character) => character.charId === primaryCharacterId)
    : null;

  if (!primaryCharacter || convoCharInfo.length === 1) {
    const statusLine =
      convoCharInfo.length === 1
        ? buildCharStatus(convoCharInfo[0]!)
        : convoCharInfo.map((character) => `${character.name}: ${buildCharStatus(character)}`).join("; ");
    return [`Your current status: ${statusLine}.`];
  }

  return [
    `Your current status: ${promptName(primaryCharacter)}: ${buildCharStatus(primaryCharacter)}.`,
    ...convoCharInfo
      .filter((character) => character !== primaryCharacter)
      .map((character) => `${promptName(character)}'s status: ${buildCharStatus(character)}.`),
  ];
}

/** Get reply now, or a story text, reaching an offline character (#10980): they answer, so the prompt says why. */
function buildCheckedPhoneLines(
  convoCharInfo: ConversationContextCharacter[],
  respondingCharacterIds: readonly string[],
  primaryCharacterId?: string | null,
): string[] {
  return convoCharInfo
    .filter((character) => character.status === "offline" && respondingCharacterIds.includes(character.charId ?? ""))
    .map((character) => {
      const activity = character.activity ? ` (${character.activity})` : "";
      const isYou = convoCharInfo.length === 1 || character.charId === primaryCharacterId;
      return isYou
        ? `You were offline${activity}, but you checked your phone anyway and are answering now.`
        : `${character.displayName?.trim() || character.name} was offline${activity}, but checked their phone anyway and is answering now.`;
    });
}

export function replaceConversationContextBlockForTarget(
  content: string,
  sharedContextBlock: string,
  targetContextBlock: string,
): string {
  if (!sharedContextBlock || sharedContextBlock === targetContextBlock || !content.includes(sharedContextBlock)) {
    return content;
  }
  return content.split(sharedContextBlock).join(targetContextBlock);
}

function buildMentionLine(args: {
  mentionedCharacterNames?: string[] | null;
  convoCharInfo: ConversationContextCharacter[];
  personaName: string;
}): string | null {
  const mentionedNames = (args.mentionedCharacterNames ?? []).filter((name) =>
    args.convoCharInfo.some((character) => normalizeTextForMatch(character.name) === normalizeTextForMatch(name)),
  );
  if (mentionedNames.length === 0) return null;

  if (args.convoCharInfo.length === 1) {
    return `${args.personaName} @mentioned you directly — treat this as an urgent ping that demands your attention even if you are busy or away.`;
  }

  return `${args.personaName} @mentioned: ${mentionedNames.join(", ")} — this is an urgent ping directed at ${
    mentionedNames.length === 1 ? "that person" : "those people"
  } specifically. The mentioned character(s) should feel compelled to respond promptly even if busy or away.`;
}
