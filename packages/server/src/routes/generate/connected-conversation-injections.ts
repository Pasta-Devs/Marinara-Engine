import {
  getRoleplayConnectedInfluences,
  type ChatMode,
  type RoleplayConnectedInfluence,
} from "@marinara-engine/shared";

import { roleplayLinkIsInWorld } from "../../services/conversation/roleplay-dm-thread.js";
import { stripConversationPromptTimestamps } from "../../services/conversation/transcript-sanitize.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isMessageHiddenFromAI } from "./generate-route-utils.js";

type PromptMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  [key: string]: unknown;
};

type InfluenceRow = { id: string; content?: unknown; sourceChatId?: unknown; anchorMessageId?: unknown };

type ConnectedConversationStore = {
  listPendingInfluences(chatId: string): Promise<InfluenceRow[]>;
  markInfluenceConsumed(id: string, targetChatId?: string): Promise<unknown>;
  listNotes(chatId: string): Promise<Array<{ content?: unknown }>>;
  getById(chatId: string): Promise<{
    mode?: string | null;
    name?: string | null;
    connectedChatId?: string | null;
    metadata?: unknown;
  } | null>;
  listMessages(
    chatId: string,
  ): Promise<Array<{ id: string; role?: unknown; characterId?: unknown; content?: unknown; extra?: unknown }>>;
};

/**
 * How this generation treats influences. `queue`: use the pending ones; the caller saves them on the reply and marks
 * them used once it is saved. `replay`: a swipe or regenerate uses the ones saved on the reply it replaces and
 * never takes new ones from the queue. `preview`: Peek shows the pending ones and leaves them queued. `none`: no
 * influences (impersonate, continue). A Game chat keeps its old behaviour: it uses and marks the queue at once.
 */
export type ConnectedInfluenceMode = "queue" | "replay" | "preview" | "none";

/** The messages that led to an influence, shown with it for the one turn that uses it. */
const INFLUENCE_EXCERPT_MESSAGES = 4;
const INFLUENCE_EXCERPT_CHARS = 300;
const INFLUENCES_WITH_EXCERPTS = 3;

/**
 * Splices the block as a positioned `injection` message right before the last user turn, so it sits after history
 * and right before what was just said without mutating the `<last_message>` history turn (#10825, #10870).
 * Keeping `contextKind: "injection"` leaves history re-wrapping (`reassignHistoryLastMessageWrapper`) strictly on
 * `contextKind: "history"` turns, so `<story_texts>` stays outside `<last_message>` as its own Peek Prompt section,
 * and using `role: "user"` keeps it out of the leading system prompt on turn 1 while merging cleanly in place.
 */
function injectBeforeLastUser(messages: PromptMessage[], content: string): void {
  const lastUserIdx = messages.map((m) => m.role).lastIndexOf("user");
  if (lastUserIdx >= 0) {
    messages.splice(lastUserIdx, 0, { role: "user", content, contextKind: "injection" });
  } else {
    messages.push({ role: "system", content, contextKind: "injection" });
  }
}

export async function injectConnectedConversationPromptBlocks(args: {
  chatMode: ChatMode;
  connectedChatId: unknown;
  isSceneChat: boolean;
  chatId: string;
  chats: ConnectedConversationStore;
  finalMessages: PromptMessage[];
  influenceMode?: ConnectedInfluenceMode;
  /** The reply a `replay` replaces: its extra holds the influences it used. */
  replayExtra?: Record<string, unknown> | null;
  personaName?: string;
  characterName?: (characterId: string) => Promise<string | null>;
  /** Peek: show what the reply would get, and never mark anything used, whatever the mode. */
  readOnly?: boolean;
}): Promise<{ influences: RoleplayConnectedInfluence[]; consume: () => Promise<void> }> {
  const { chatMode, connectedChatId, isSceneChat, chatId, chats, finalMessages } = args;
  const mode = args.influenceMode ?? "queue";
  let influences: RoleplayConnectedInfluence[] = [];
  let consume = async () => {};
  // In-world (#10825): the linked Conversation is text messages between the story's characters, so what comes from it
  // is worded as texts, not as out-of-character notes, and the fourth-wall <ooc> channel is not offered.
  let inWorld = false;
  let linkedName = "the linked chat";
  const persona = args.personaName ?? "the user";
  // A Roleplay regenerate replays what the replaced reply used even after the link was removed.
  const replayWithoutLink = chatMode === "roleplay" && mode === "replay" && !connectedChatId;
  if ((chatMode === "roleplay" || chatMode === "game") && (connectedChatId || replayWithoutLink) && !isSceneChat) {
    const linked = connectedChatId ? await chats.getById(connectedChatId as string) : null;
    const linkedConversation = linked?.mode === "conversation" ? (connectedChatId as string) : null;
    if (linked?.name) linkedName = linked.name;
    const self = chatMode === "roleplay" && linkedConversation ? await chats.getById(chatId) : null;
    inWorld =
      !!self &&
      !!linked &&
      roleplayLinkIsInWorld(
        // This chat is the Roleplay linked to connectedChatId; its row only adds its own switches.
        { id: chatId, mode: "roleplay", connectedChatId: connectedChatId as string, metadata: self.metadata },
        { ...linked, id: connectedChatId as string },
      );
    const nameOf = async (characterId: unknown) =>
      typeof characterId === "string" && args.characterName ? await args.characterName(characterId) : null;
    // Only an influence from the linked Conversation, anchored on one of its messages, gets that message's context.
    const sourceRows = new Map<string, Awaited<ReturnType<ConnectedConversationStore["listMessages"]>>>();
    const rowsOf = async (sourceChatId: string) => {
      if (!sourceRows.has(sourceChatId)) sourceRows.set(sourceChatId, await chats.listMessages(sourceChatId));
      return sourceRows.get(sourceChatId)!;
    };
    const fromLinked = (sourceChatId: unknown, anchorMessageId: unknown) =>
      !!linkedConversation && sourceChatId === linkedConversation && typeof anchorMessageId === "string";

    let rows: RoleplayConnectedInfluence[] = [];
    if (chatMode === "game" || mode === "queue" || mode === "preview") {
      const queued = await chats.listPendingInfluences(chatId);
      for (const row of queued) {
        const content = stripConversationPromptTimestamps(String(row.content ?? ""));
        if (!content) continue;
        const linkedRow = fromLinked(row.sourceChatId, row.anchorMessageId);
        const anchor = linkedRow
          ? (await rowsOf(row.sourceChatId as string)).find((message) => message.id === row.anchorMessageId)
          : undefined;
        rows.push({
          id: row.id,
          content,
          sourceChatId: anchor ? (row.sourceChatId as string) : null,
          sourceChatName: anchor ? (linked?.name ?? null) : null,
          anchorMessageId: anchor ? anchor.id : null,
          characterName: anchor ? await nameOf(anchor.characterId) : null,
          inWorld,
        });
      }
      if (args.readOnly || mode === "preview") {
        // Peek leaves the queue as it is.
      } else if (chatMode === "game") {
        for (const row of queued) await chats.markInfluenceConsumed(row.id, chatId);
      } else if (mode === "queue") {
        const ids = queued.map((row) => row.id);
        consume = async () => {
          for (const id of ids) await chats.markInfluenceConsumed(id, chatId);
        };
      }
    } else if (mode === "replay") {
      rows = getRoleplayConnectedInfluences(args.replayExtra ?? {});
      if (replayWithoutLink && rows.length > 0) {
        // No link to ask any more: the swipe keeps the wording and name the replaced reply saved.
        inWorld = rows.some((row) => row.inWorld);
        linkedName = rows.find((row) => row.sourceChatName)?.sourceChatName ?? linkedName;
      }
    }
    if (chatMode === "roleplay") influences = rows;

    if (rows.length > 0) {
      // The newest few carry the messages that led to them; this turn only, so they never go stale.
      const withExcerpts = new Set(rows.slice(-INFLUENCES_WITH_EXCERPTS).map((row) => row.id));
      const influenceLines: string[] = [];
      for (const row of rows) {
        influenceLines.push(`- ${row.content}`);
        if (chatMode !== "roleplay" || !withExcerpts.has(row.id) || !fromLinked(row.sourceChatId, row.anchorMessageId))
          continue;
        const messages = await rowsOf(row.sourceChatId as string);
        const at = messages.findIndex((message) => message.id === row.anchorMessageId);
        if (at < 0) continue;
        // A reply thread to this Roleplay's DM starts at that DM: older texts are another conversation. Look back
        // until the DM or until the excerpt is full; hidden rows don't count toward either.
        const shown = (message: (typeof messages)[number]) =>
          (message.role === "user" || message.role === "assistant") && !isMessageHiddenFromAI(message);
        let threadStart = 0;
        for (let index = at, seen = 0; index >= 0 && seen < INFLUENCE_EXCERPT_MESSAGES; index--) {
          const extra = parseJsonRecord(messages[index]!.extra);
          if (
            parseJsonRecord(extra.roleplayDmOrigin).sourceChatId === chatId ||
            parseJsonRecord(extra.roleplayDmContext).sourceChatId === chatId
          ) {
            threadStart = index;
            break;
          }
          if (shown(messages[index]!)) seen++;
        }
        const excerpt: string[] = [];
        for (const message of messages
          .slice(threadStart, at + 1)
          .filter(shown)
          .slice(-INFLUENCE_EXCERPT_MESSAGES)) {
          const body = stripConversationPromptTimestamps(String(message.content ?? "")).trim();
          if (!body) continue;
          const speaker =
            message.role === "user"
              ? (args.personaName ?? "User")
              : ((await nameOf(message.characterId)) ?? "Character");
          const clipped = body.length > INFLUENCE_EXCERPT_CHARS ? `${body.slice(0, INFLUENCE_EXCERPT_CHARS)}…` : body;
          excerpt.push(`    [${speaker}]: ${clipped.replace(/\s*\n\s*/g, " ")}`);
        }
        if (excerpt.length > 0)
          influenceLines.push(
            `  The ${inWorld ? "texts" : "messages"} that led to it, for context only (not new events):`,
            ...excerpt,
          );
      }

      injectBeforeLastUser(
        finalMessages,
        (inWorld
          ? [
              `<story_texts>`,
              `These came up in ${persona}'s text messages with the characters ("${linkedName}"). They happened in the story: the characters who sent or got them know them. Let them shape what happens next. A character only quotes a text when they would look at their phone.`,
              ...influenceLines,
              `</story_texts>`,
            ]
          : [
              `<ooc_influences>`,
              chatMode === "game"
                ? `The following out-of-character notes come from a connected conversation. They represent things the players discussed or decided outside the game. Use them to steer the next scene, NPC reactions, objectives, or world state when appropriate — don't mention them explicitly as "OOC" in the narrative.`
                : `The following out-of-character notes come from a connected conversation. They represent things the players discussed or decided outside of the roleplay. Weave them naturally into the story — don't mention them explicitly as "OOC" in the narrative.`,
              ...influenceLines,
              `</ooc_influences>`,
            ]
        ).join("\n"),
      );
    }
  }

  if ((chatMode === "roleplay" || chatMode === "game") && connectedChatId && !isSceneChat) {
    const persistentNotes = await chats.listNotes(chatId);
    if (persistentNotes.length > 0) {
      const noteLines = persistentNotes
        .map((n) => stripConversationPromptTimestamps(String(n.content ?? "")))
        .filter((content) => content.length > 0)
        .map((content) => `- ${content}`);

      if (noteLines.length > 0) {
        const noteBlock = (
          inWorld
            ? [
                `<story_notes>`,
                `Lasting facts from ${persona}'s text messages with the characters ("${linkedName}"). They stay true going forward, and the characters involved know them. Use them naturally; don't call them notes.`,
                ...noteLines,
                `</story_notes>`,
              ]
            : [
                `<conversation_notes>`,
                chatMode === "game"
                  ? `Durable notes from a connected conversation. These persist across every turn until the user clears them and represent things the players have established as ongoing truth — character knowledge, world facts, recurring dynamics. Use them to inform NPC behavior, world state, and scene framing — don't reference them explicitly as "notes" in the narrative.`
                  : `Durable notes from a connected conversation. These persist across every turn until the user clears them and represent things the character has been told to durably remember about themselves, the user, or the world. Use them to inform behavior, knowledge, and reactions naturally — don't reference them explicitly as "notes" in the narrative.`,
                ...noteLines,
                `</conversation_notes>`,
              ]
        ).join("\n");

        injectBeforeLastUser(finalMessages, noteBlock);
      }
    }
  }

  if (chatMode === "roleplay" && connectedChatId && !isSceneChat) {
    const convChat = await chats.getById(connectedChatId as string);
    // An in-world link is DMs between the characters, so the fourth-wall <ooc> channel doesn't fit (#10811, #10825).
    // The <ooc> extraction stays; without the instruction the model doesn't use it.
    if (convChat && convChat.mode === "conversation" && !inWorld) {
      const oocInstruction = [
        `<ooc_instruction>`,
        `You have a connected out-of-character conversation: "${convChat.name}".`,
        `If a character wants to break the fourth wall and comment on something happening in the roleplay, post a reaction, or chat casually with the user "outside" the story, they can use an <ooc> tag:`,
        `<ooc>casual comment or reaction about what just happened in the RP</ooc>`,
        ``,
        `The <ooc> text is stripped from the roleplay response and posted as a message in the conversation chat.`,
        `Use this very sparingly — only when a character would genuinely want to comment out-of-character. Most RP responses should NOT include <ooc> tags.`,
        `</ooc_instruction>`,
      ].join("\n");

      const firstSysIdx = finalMessages.findIndex((m) => m.role === "system");
      if (firstSysIdx >= 0) {
        finalMessages.splice(firstSysIdx + 1, 0, { role: "system", content: oocInstruction });
      } else {
        finalMessages.unshift({ role: "system", content: oocInstruction });
      }
    }
  }

  return { influences, consume };
}
