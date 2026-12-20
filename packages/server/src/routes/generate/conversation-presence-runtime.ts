import { FREE_ACTIVITY, applyContextMessageLimitWithPins, normalizeTextForMatch } from "@marinara-engine/shared";
import type { ConversationStatusOverride } from "@marinara-engine/shared";

import type { DB } from "../../db/connection.js";
import { dailyCapForCharacter, getAutonomousDailyBudget } from "../../services/conversation/autonomous.service.js";
import {
  CONVERSATION_STATUS_AVAILABILITY_RANK,
  getDirectMessageDelay,
  getEffectiveCurrentStatus,
  getMentionDelay,
  getTodaySchedule,
  type WeekSchedule,
} from "../../services/conversation/schedule.service.js";
import type { GenerationPromptMessage } from "../../services/generation/prompt-message-scope.js";
import { getActiveTurnGame } from "../../services/turn-games/turn-game-runner.service.js";
import { resolveSceneBusyCharacterIds } from "../../services/generation/scene-context-runtime.js";
import { withoutRealSchedule } from "./conversation-context-block.js";
import { isMessageHiddenFromAI, parseExtra } from "./generate-route-utils.js";

export type ConversationPromptCharacterInfo = {
  charId: string;
  /** Base character-card name, retained for matching historical mentions. */
  name: string;
  /** Conversation-only name used in generated group speaker prefixes and UI events. */
  displayName: string;
  status: string;
  activity: string;
  /** The status was set by hand (`/status`, the presence card), not by the schedule. */
  manualStatus: boolean;
  /** The activity was set by hand too; a status set by hand with no activity shows the schedule's. */
  manualActivity: boolean;
  todaySchedule: string;
  /** Conversation schedule talkativeness (0–100), used by Smart group response selection. */
  talkativeness: number;
};

export type ConversationResponderDelay = {
  delayMs: number;
  status: string;
};

export function orderConversationRespondersByDelay(
  characterIds: string[],
  delays: ReadonlyMap<string, ConversationResponderDelay>,
): string[] {
  return characterIds
    .map((characterId, index) => ({ characterId, index, delayMs: delays.get(characterId)?.delayMs ?? 0 }))
    .sort((left, right) => left.delayMs - right.delayMs || left.index - right.index)
    .map(({ characterId }) => characterId);
}

export function remainingConversationPresenceDelay(delayMs: number, startedAt: number, now = Date.now()): number {
  return Math.max(0, delayMs - Math.max(0, now - startedAt));
}

type ConversationPresenceChatsStore = {
  getById(id: string): Promise<{ characterIds: unknown; metadata: unknown } | null | undefined>;
  patchMetadata(
    chatId: string,
    updater: (current: Record<string, unknown>) => Record<string, unknown>,
    options?: { touchUpdatedAt?: boolean },
  ): Promise<unknown>;
  listMessages(chatId: string): Promise<any[]>;
  /** Marks the user message offline characters left unanswered, for Get reply now (#10980). */
  updateMessageExtra?(id: string, partial: Record<string, unknown>): Promise<unknown>;
  resolveConversationPresenceState(chatId: string): Promise<{
    schedules: Record<string, WeekSchedule>;
    statusOverrides: Record<string, ConversationStatusOverride>;
  }>;
};

type ConversationPresenceCharactersStore = {
  getById(id: string): Promise<{ data?: unknown } | null>;
};

export async function resolveConversationPresenceRuntime(args: {
  db: DB;
  chatId: string;
  chatMeta: Record<string, unknown>;
  characterIds: string[];
  chars: ConversationPresenceCharactersStore;
  chats: ConversationPresenceChatsStore;
  actualNow?: Date;
  promptNow: Date;
  forCharacterId?: string | null;
  /** A Grouped Character Exchange opener (#10835): everyone may talk, this character goes first. */
  groupExchangeOpenerId?: string | null;
  mentionedCharacterNames?: string[] | null;
  shouldAccountAutonomousGeneration: boolean;
  /** An autonomous turn outside the daily limit: the chain after the user's own message (#10936). */
  skipDailyBudget?: boolean;
  regenerateMessageId?: string | null;
  impersonate?: boolean;
  skipPresenceDelay?: boolean;
  /** The user message this turn saved, which an offline drop marks for Get reply now (#10980). */
  turnUserMessageId?: string | null;
  /** Get reply now and texts from a Roleplay: offline characters answer too, without the wait (#10980). */
  presenceBypass?: "reply-now" | "story" | null;
  /** The chat is on its Roleplay's time: the real schedule neither delays a reply nor holds it back (#11182). */
  onStoryTime?: boolean;
  /** Reply now and Reply all end this generation's wait early (#10413). */
  presenceSkips?: ConversationPresenceSkips;
  deferPresenceDelayToResponders?: boolean;
  supportsHiddenFromAI: boolean;
  contextMessageLimit: number | null | undefined;
  /** Chat setting "Drop in steps of" for the message limit. */
  historyDropStep?: number;
  chatMessages: any[];
  finalMessages: GenerationPromptMessage[];
  abortSignal: AbortSignal;
  writeSse: (payload: unknown) => void;
  endSse: () => void;
  mapChatHistoryMessageForPrompt: (message: any, latestUserMessageId?: string) => Promise<GenerationPromptMessage>;
  resolveHistoryMessageMacros: (messages: GenerationPromptMessage[]) => GenerationPromptMessage[];
}): Promise<{
  ended: boolean;
  aborted: boolean;
  convoCharInfo: ConversationPromptCharacterInfo[];
  convoCharNames: string[];
  charNameList: string;
  isGroup: boolean;
  respondingCharacterIds: string[];
  responderDelays: Record<string, ConversationResponderDelay>;
  mentionResponderDelays?: Record<string, ConversationResponderDelay>;
  presenceDelayStartedAt: number;
  chatMessages: any[];
  finalMessages: GenerationPromptMessage[];
}> {
  // Resolve from the character cards rather than trusting `args.chatMeta`, whose
  // cached copies can predate a schedule or presence override set from another
  // chat or from the Character Editor moments ago.
  const presence = await args.chats.resolveConversationPresenceState(args.chatId);
  const schedules = presence.schedules;
  const statusOverrides = presence.statusOverrides;
  const scheduledCharInfo = await resolveConversationPromptCharacters({
    characterIds: args.characterIds,
    chars: args.chars,
    schedules,
    statusOverrides,
    actualNow: args.actualNow ?? new Date(),
    promptNow: args.promptNow,
  });

  persistConversationPresenceState(args.chats, args.chatId, scheduledCharInfo);
  const convoCharInfo = args.onStoryTime ? scheduledCharInfo.map(withoutRealSchedule) : scheduledCharInfo;

  const convoCharNames = convoCharInfo.map((character) => character.displayName);
  const charNameList = convoCharNames.length ? convoCharNames.join(", ") : "the character";
  const manualTargetCharId =
    typeof args.forCharacterId === "string" && args.characterIds.includes(args.forCharacterId)
      ? args.forCharacterId
      : null;
  const requestedMentionNames = new Set(
    (args.mentionedCharacterNames ?? []).map((name) => normalizeTextForMatch(name)),
  );
  const scopedConvoCharInfo = manualTargetCharId
    ? convoCharInfo.filter((character) => character.charId === manualTargetCharId)
    : requestedMentionNames.size > 0
      ? convoCharInfo.filter(
          (character) =>
            requestedMentionNames.has(normalizeTextForMatch(character.name)) ||
            requestedMentionNames.has(normalizeTextForMatch(character.displayName)),
        )
      : convoCharInfo;
  let respondingConvoCharInfo = scopedConvoCharInfo.length > 0 ? scopedConvoCharInfo : convoCharInfo;

  const budget = getAutonomousDailyBudget(args.chatMeta);
  const withinAutonomousBudget = (character: { charId: string }) =>
    !args.shouldAccountAutonomousGeneration ||
    args.skipDailyBudget ||
    args.regenerateMessageId ||
    args.impersonate ||
    (budget.counts[character.charId] ?? 0) < dailyCapForCharacter(schedules[character.charId], args.chatMeta);
  if (
    args.shouldAccountAutonomousGeneration &&
    !args.skipDailyBudget &&
    !args.regenerateMessageId &&
    !args.impersonate
  ) {
    respondingConvoCharInfo = respondingConvoCharInfo.filter(withinAutonomousBudget);

    if (respondingConvoCharInfo.length === 0) {
      args.writeSse({ type: "done" });
      args.endSse();
      return buildPresenceResult({
        ended: true,
        convoCharInfo,
        convoCharNames,
        charNameList,
        respondingCharacterIds: [],
        args,
      });
    }
  }

  const requestedResponders = respondingConvoCharInfo;
  const sceneBusyCharIds = new Set(
    await resolveSceneBusyCharacterIds(args.chats, args.chatId, args.chatMeta, {
      userReply: !args.shouldAccountAutonomousGeneration,
    }),
  );
  const seatedGameCharIds = await resolveSeatedTurnGameCharacterIds(args.db, args.chatId);
  const effectiveStatus = (character: { charId: string; status: string }): string =>
    sceneBusyCharIds.has(character.charId)
      ? "offline"
      : seatedGameCharIds.has(character.charId)
        ? "online"
        : character.status;

  // Get reply now and texts from a Roleplay answer whatever the status says, the schedule's or one set by hand
  // (#10980). Only a character inside a Scene still can't.
  const answersDespiteSchedule = !!args.presenceBypass;
  const canAnswer = (character: ConversationPromptCharacterInfo) =>
    answersDespiteSchedule ? !sceneBusyCharIds.has(character.charId) : effectiveStatus(character) !== "offline";
  if (!args.regenerateMessageId && !args.impersonate) {
    respondingConvoCharInfo = respondingConvoCharInfo.filter(canAnswer);
  }
  // A Grouped exchange opener (#10835): busy characters don't join a casual exchange, and the opener goes first.
  const groupExchangeOpenerId = args.groupExchangeOpenerId;
  if (groupExchangeOpenerId) {
    respondingConvoCharInfo = respondingConvoCharInfo
      .filter((character) => effectiveStatus(character) !== "dnd")
      .sort((a, b) => Number(b.charId === groupExchangeOpenerId) - Number(a.charId === groupExchangeOpenerId));
    // The opener gone, or nobody left to talk with: end quietly instead of saving an exchange someone else starts or
    // one speaker has alone. Exchange turns skip the presence wait, so nothing removes responders after this.
    if (
      respondingConvoCharInfo.length < 2 ||
      !respondingConvoCharInfo.some((character) => character.charId === groupExchangeOpenerId)
    ) {
      args.writeSse({ type: "done" });
      args.endSse();
      return buildPresenceResult({
        ended: true,
        convoCharInfo,
        convoCharNames,
        charNameList,
        respondingCharacterIds: [],
        args,
      });
    }
  }
  // A conversation with no character at all is answered as a plain assistant: there is nobody whose presence
  // could hold the reply back, and ending here sent the player nothing at all.
  if (
    requestedResponders.length > 0 &&
    respondingConvoCharInfo.length === 0 &&
    !args.regenerateMessageId &&
    !args.impersonate
  ) {
    const sceneNames = requestedResponders
      .filter((character) => sceneBusyCharIds.has(character.charId))
      .map((character) => character.displayName);
    const offlineCharacters = requestedResponders.filter((character) => !sceneBusyCharIds.has(character.charId));
    const offlineNames = offlineCharacters.map((character) => character.displayName);
    if (sceneNames.length) args.writeSse({ type: "offline", reason: "scene_busy", characters: sceneNames });
    if (offlineNames.length) {
      // The user's message stays unanswered: mark it, so the chat offers Get reply now under it until a reply comes,
      // after a reload too (#10980). The mark goes on this turn's own message; a turn that sent none (a text from a
      // Roleplay) answers the trailing one. The event names the mark only once it is saved, so a failed write leaves
      // the toast.
      const trailing = args.chatMessages.at(-1);
      const candidateId =
        args.turnUserMessageId ?? (trailing?.role === "user" && typeof trailing.id === "string" ? trailing.id : null);
      const characterIds = offlineCharacters.map((character) => character.charId);
      let unansweredMessageId: string | null = null;
      if (candidateId && args.chats.updateMessageExtra) {
        try {
          await args.chats.updateMessageExtra(candidateId, { presenceUnanswered: characterIds });
          unansweredMessageId = candidateId;
        } catch {
          unansweredMessageId = null;
        }
      }
      args.writeSse({
        type: "offline",
        characters: offlineNames,
        ...(unansweredMessageId && { characterIds, unansweredMessageId }),
      });
    }
    // A user message nobody can answer: say so instead of ending the stream silently.
    if (convoCharInfo.length === 0 && args.chatMessages.at(-1)?.role === "user")
      args.writeSse({
        type: "error",
        data: "This chat has no character. Add a character before sending a message.",
      });
    args.writeSse({ type: "done" });
    args.endSse();
    return buildPresenceResult({
      ended: true,
      convoCharInfo,
      convoCharNames,
      charNameList,
      respondingCharacterIds: [],
      args,
    });
  }
  let respondingConvoCharNames = respondingConvoCharInfo.map((character) => character.displayName);
  let respondingCharacterIds = respondingConvoCharInfo.map((character) => character.charId);
  const presenceDelayStartedAt = Date.now();
  let responderDelays: Record<string, ConversationResponderDelay> = {};

  let chatMessages = args.chatMessages;
  let finalMessages = args.finalMessages;
  if (!args.regenerateMessageId && !args.impersonate && !args.skipPresenceDelay && !answersDespiteSchedule) {
    const hasMentions = requestedMentionNames.size > 0 || !!manualTargetCharId;
    const rank: Record<string, number> = CONVERSATION_STATUS_AVAILABILITY_RANK;
    const worstStatus = respondingConvoCharInfo.reduce((worst, character) => {
      const cStatus = effectiveStatus(character);
      return (rank[cStatus] ?? 0) > (rank[worst] ?? 0) ? cStatus : worst;
    }, "online");
    // Both delays follow the character's own Advanced timing when it is set (#10808).
    const responderDelay = (character: { charId: string; status: string }) => {
      const status = effectiveStatus(character) as "online" | "idle" | "dnd" | "offline";
      const schedule = schedules[character.charId];
      return hasMentions ? getMentionDelay(status, schedule) : getDirectMessageDelay(status, schedule);
    };
    if (args.deferPresenceDelayToResponders) {
      responderDelays = Object.fromEntries(
        respondingConvoCharInfo.map((character) => [
          character.charId,
          { delayMs: responderDelay(character), status: effectiveStatus(character) },
        ]),
      );
    }
    const delayMs = args.deferPresenceDelayToResponders
      ? 0
      : respondingConvoCharInfo.reduce((maxDelay, character) => Math.max(maxDelay, responderDelay(character)), 0);

    if (delayMs > 0) {
      args.writeSse({
        type: "delayed",
        characters: respondingConvoCharNames,
        characterIds: respondingConvoCharInfo.map((character) => character.charId),
        characterStatuses: Object.fromEntries(
          respondingConvoCharInfo.map((character) => [character.charId, character.status]),
        ),
        status: worstStatus,
        delayMs,
      });
      await waitForConversationPresenceDelay(
        delayMs,
        args.abortSignal,
        args.presenceSkips && { skips: args.presenceSkips, characterIds: respondingCharacterIds },
      );
      if (args.abortSignal.aborted) {
        return buildPresenceResult({
          ended: false,
          aborted: true,
          convoCharInfo,
          convoCharNames,
          charNameList,
          respondingCharacterIds,
          args,
          chatMessages,
          finalMessages,
        });
      }

      const delayedResponderNames = respondingConvoCharNames;
      const currentSceneParticipants = new Set(
        await resolveSceneBusyCharacterIds(args.chats, args.chatId, undefined, {
          userReply: !args.shouldAccountAutonomousGeneration,
        }),
      );
      respondingConvoCharInfo = respondingConvoCharInfo.filter(
        (character) => !currentSceneParticipants.has(character.charId),
      );
      respondingCharacterIds = respondingConvoCharInfo.map((character) => character.charId);
      respondingConvoCharNames = respondingConvoCharInfo.map((character) => character.displayName);
      if (respondingCharacterIds.length === 0) {
        args.writeSse({ type: "offline", reason: "scene_busy", characters: delayedResponderNames });
        args.writeSse({ type: "done" });
        args.endSse();
        return buildPresenceResult({
          ended: true,
          convoCharInfo,
          convoCharNames,
          charNameList,
          respondingCharacterIds,
          args,
        });
      }

      const refreshed = await args.chats.listMessages(args.chatId);
      const rStartIdx = findLatestConversationStartIndex(refreshed);
      const rScoped = rStartIdx > 0 ? refreshed.slice(rStartIdx) : refreshed;
      chatMessages = args.supportsHiddenFromAI ? rScoped.filter((message) => !isMessageHiddenFromAI(message)) : rScoped;
      if (args.contextMessageLimit && args.contextMessageLimit > 0 && chatMessages.length > args.contextMessageLimit) {
        chatMessages = applyContextMessageLimitWithPins(
          chatMessages,
          args.contextMessageLimit,
          undefined,
          args.historyDropStep,
        );
      }
      finalMessages = [];
      const latestUserMessageId = [...chatMessages].reverse().find((message) => message.role === "user")?.id;
      for (const message of chatMessages) {
        finalMessages.push(await args.mapChatHistoryMessageForPrompt(message, latestUserMessageId));
      }
      finalMessages = args.resolveHistoryMessageMacros(finalMessages);
    }
    if (!args.deferPresenceDelayToResponders) {
      args.writeSse({ type: "typing", characters: respondingConvoCharNames });
    }
  }

  if (args.regenerateMessageId) {
    args.writeSse({ type: "typing", characters: convoCharNames });
  }

  return {
    ...buildPresenceResult({
      ended: false,
      convoCharInfo,
      convoCharNames,
      charNameList,
      respondingCharacterIds,
      responderDelays,
      presenceDelayStartedAt,
      args,
      chatMessages,
      finalMessages,
    }),
    // A targeted first reply may invite another eligible group member afterwards.
    mentionResponderDelays: Object.fromEntries(
      convoCharInfo
        .filter((character) => withinAutonomousBudget(character) && effectiveStatus(character) !== "offline")
        .map((character) => {
          const status = effectiveStatus(character) as "online" | "idle" | "dnd";
          return [
            character.charId,
            { status, delayMs: args.skipPresenceDelay ? 0 : getMentionDelay(status, schedules[character.charId]) },
          ];
        }),
    ),
  };
}

/**
 * The characters' status, activity and schedule as a send would read them, without saving the presence state a send
 * saves. For prompt previews (Inspect).
 */
export async function resolveConversationPromptCharactersForPreview(args: {
  chatId: string;
  characterIds: string[];
  chars: ConversationPresenceCharactersStore;
  chats: Pick<ConversationPresenceChatsStore, "resolveConversationPresenceState">;
  promptNow: Date;
}): Promise<ConversationPromptCharacterInfo[]> {
  const presence = await args.chats.resolveConversationPresenceState(args.chatId);
  return resolveConversationPromptCharacters({
    characterIds: args.characterIds,
    chars: args.chars,
    schedules: presence.schedules,
    statusOverrides: presence.statusOverrides,
    actualNow: new Date(),
    promptNow: args.promptNow,
  });
}

export async function resolveConversationPromptCharacters(args: {
  characterIds: string[];
  chars: ConversationPresenceCharactersStore;
  schedules: Record<string, WeekSchedule>;
  statusOverrides: Record<string, ConversationStatusOverride>;
  actualNow: Date;
  promptNow: Date;
}): Promise<ConversationPromptCharacterInfo[]> {
  const convoCharInfo: ConversationPromptCharacterInfo[] = [];
  for (const cid of args.characterIds) {
    const charRow = await args.chars.getById(cid);
    if (!charRow) continue;

    let data: unknown = charRow.data;
    if (typeof charRow.data === "string") {
      try {
        data = JSON.parse(charRow.data);
      } catch {
        data = null;
      }
    }
    const override = args.statusOverrides[cid];
    const fallback = getEffectiveCurrentStatus(undefined, override, args.actualNow, "", args.promptNow);
    let status = fallback.status;
    let activity = fallback.activity;
    let manualStatus = !!fallback.override;
    let manualActivity = typeof fallback.override?.activity === "string";
    let todaySchedule = "";
    let talkativeness = 50;
    const schedule = args.schedules[cid];
    if (schedule) {
      const derived = getEffectiveCurrentStatus(schedule, override, args.actualNow, FREE_ACTIVITY, args.promptNow);
      status = derived.status;
      activity = derived.activity;
      manualStatus = !!derived.override;
      manualActivity = typeof derived.override?.activity === "string";
      todaySchedule = getTodaySchedule(schedule, args.promptNow);
      talkativeness = schedule.talkativeness;
    }
    const characterData = data as { name?: string; extensions?: Record<string, unknown> } | null;
    const name = characterData?.name?.trim() || "Unknown";
    const convoDisplayName =
      typeof characterData?.extensions?.convoDisplayName === "string"
        ? characterData.extensions.convoDisplayName.trim()
        : "";
    convoCharInfo.push({
      charId: cid,
      name,
      displayName: convoDisplayName || name,
      status,
      activity,
      manualStatus,
      manualActivity,
      todaySchedule,
      talkativeness,
    });
  }
  return convoCharInfo;
}

function persistConversationPresenceState(
  chats: ConversationPresenceChatsStore,
  chatId: string,
  convoCharInfo: ConversationPromptCharacterInfo[],
): void {
  if (convoCharInfo.length === 0) return;
  void chats
    .patchMetadata(
      chatId,
      (current) => ({
        conversationCharacterStatuses: {
          ...(current.conversationCharacterStatuses ?? {}),
          ...Object.fromEntries(
            convoCharInfo.map((character) => [
              character.charId,
              { status: character.status, activity: character.activity },
            ]),
          ),
        },
      }),
      { touchUpdatedAt: false },
    )
    .catch(() => {});
}

async function resolveSeatedTurnGameCharacterIds(db: DB, chatId: string): Promise<Set<string>> {
  const activeGameForSchedule = await getActiveTurnGame(db, chatId);
  const seatOrder = activeGameForSchedule?.state?.seatOrder;
  return Array.isArray(seatOrder)
    ? new Set(seatOrder.filter((value: unknown): value is string => typeof value === "string"))
    : new Set<string>();
}

/**
 * Reply now and Reply all (#10413): they end a running generation's presence waits early instead of cancelling it, so
 * the characters still waiting keep their replies. Reply now ends the waits that include its character, Reply all
 * every wait.
 */
export class ConversationPresenceSkips {
  private all = false;
  private readonly characterIds = new Set<string>();
  private readonly listeners = new Set<() => void>();

  /** Ends the waits of `characterId`, or every wait when it is null. */
  skip(characterId: string | null): void {
    if (characterId) this.characterIds.add(characterId);
    else this.all = true;
    for (const listener of [...this.listeners]) listener();
  }

  skips(characterIds: readonly string[]): boolean {
    return this.all || characterIds.some((id) => this.characterIds.has(id));
  }

  /** Calls `listener` on each skip until the returned function is called. */
  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/** Waits `delayMs`, or less when the generation is aborted or a skip covers one of `skip.characterIds`. */
export async function waitForConversationPresenceDelay(
  delayMs: number,
  abortSignal: AbortSignal,
  skip?: { skips: ConversationPresenceSkips; characterIds: readonly string[] },
): Promise<void> {
  if (abortSignal.aborted || skip?.skips.skips(skip.characterIds)) return;
  await new Promise<void>((resolve) => {
    let unwatch = () => {};
    const done = () => {
      clearTimeout(timeout);
      abortSignal.removeEventListener("abort", done);
      unwatch();
      resolve();
    };
    const timeout = setTimeout(done, delayMs);
    abortSignal.addEventListener("abort", done, { once: true });
    if (skip) unwatch = skip.skips.watch(() => skip.skips.skips(skip.characterIds) && done());
  });
}

function findLatestConversationStartIndex(messages: any[]): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    const extra = parseExtra(messages[i]!.extra);
    if (extra.isConversationStart) return i;
  }
  return 0;
}

function buildPresenceResult(args: {
  ended: boolean;
  aborted?: boolean;
  convoCharInfo: ConversationPromptCharacterInfo[];
  convoCharNames: string[];
  charNameList: string;
  respondingCharacterIds: string[];
  responderDelays?: Record<string, ConversationResponderDelay>;
  presenceDelayStartedAt?: number;
  args: { chatMessages: any[]; finalMessages: GenerationPromptMessage[] };
  chatMessages?: any[];
  finalMessages?: GenerationPromptMessage[];
}) {
  return {
    ended: args.ended,
    aborted: args.aborted === true,
    convoCharInfo: args.convoCharInfo,
    convoCharNames: args.convoCharNames,
    charNameList: args.charNameList,
    isGroup: args.convoCharNames.length > 1,
    respondingCharacterIds: args.respondingCharacterIds,
    responderDelays: args.responderDelays ?? {},
    presenceDelayStartedAt: args.presenceDelayStartedAt ?? Date.now(),
    chatMessages: args.chatMessages ?? args.args.chatMessages,
    finalMessages: args.finalMessages ?? args.args.finalMessages,
  };
}
