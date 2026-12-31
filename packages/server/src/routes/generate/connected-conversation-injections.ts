import {
  getRoleplayConnectedInfluences,
  getRoleplayDmReply,
  getRoleplayPersonaDm,
  normalizeGroupChatMode,
  type ChatMode,
  type RoleplayConnectedInfluence,
} from "@marinara-engine/shared";

import { linkedTextBudget, newestLinesWithin, type PromptWindow } from "../../services/conversation/prompt-window.js";
import { roleplayLinkIsInWorld } from "../../services/conversation/roleplay-dm-thread.js";
import { storyLinkOf } from "../../services/conversation/story-link.js";
import { stripConversationPromptTimestamps } from "../../services/conversation/transcript-sanitize.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { getMessageHiddenFromAICharacterIds, isMessageHiddenFromAI } from "./generate-route-utils.js";
import { parseChatCharacterIdsForDm } from "../../services/generation/roleplay-dm-utils.js";

type PromptMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  [key: string]: unknown;
};

type InfluenceRow = { id: string; content?: unknown; sourceChatId?: unknown; anchorMessageId?: unknown };

type ConnectedConversationStore = {
  listPendingInfluences(chatId: string): Promise<InfluenceRow[]>;
  markInfluenceConsumed(id: string, targetChatId?: string): Promise<unknown>;
  listNotes(chatId: string): Promise<Array<{ content?: unknown; sourceChatId?: unknown }>>;
  getById(chatId: string): Promise<{
    mode?: string | null;
    name?: string | null;
    connectedChatId?: string | null;
    characterIds?: unknown;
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
  /** A multiplayer room's generation: no connected-chat context at all, linked or private. */
  inRoom?: boolean;
  /** The reply a regenerate replaces: the pending-text hint reads the story up to it, as the reply's prompt does. */
  regenerateMessageId?: string | null;
  /** Of the model this prompt is for. When the other chat's text is too long for it, its oldest lines are left out. */
  window?: PromptWindow;
}): Promise<{ influences: RoleplayConnectedInfluence[]; consume: () => Promise<void> }> {
  const { chatMode, connectedChatId, isSceneChat, chatId, chats, finalMessages } = args;
  const mode = args.influenceMode ?? "queue";
  let influences: RoleplayConnectedInfluence[] = [];
  let consume = async () => {};
  if (args.inRoom) return { influences, consume };
  // In-world (#10825): the linked Conversation is text messages between the story's characters, so what comes from it
  // is worded as texts, not as out-of-character notes, and the fourth-wall <ooc> channel is not offered.
  let inWorld = false;
  let linkedName: string | null = null;
  let linkedConversation: string | null = null;
  const persona = args.personaName ?? "the user";
  /** ` ("GalChat", "DM with Raven")`: the chats texts came from, the linked chat for those that don't say. */
  const chatNamesNote = (names: Array<string | null>) => {
    const unique = [
      ...new Set(names.map((name) => name ?? linkedName ?? (linkedConversation ? "the linked chat" : null))),
    ].filter((name): name is string => !!name);
    return unique.length > 0 ? ` (${unique.map((name) => `"${name}"`).join(", ")})` : "";
  };
  // A Roleplay regenerate replays what the replaced reply used even after the link was removed.
  const replayWithoutLink = chatMode === "roleplay" && mode === "replay" && !connectedChatId;
  // A Roleplay reads its queue with or without a link: private "DM with X" chats it opened pass things on too (#10961).
  if ((chatMode === "roleplay" || (chatMode === "game" && connectedChatId)) && !isSceneChat) {
    const linked = connectedChatId ? await chats.getById(connectedChatId as string) : null;
    linkedConversation = linked?.mode === "conversation" ? (connectedChatId as string) : null;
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
    const sourceChats = new Map<string, Awaited<ReturnType<ConnectedConversationStore["getById"]>>>();
    const chatOf = async (id: string) => {
      if (!sourceChats.has(id)) sourceChats.set(id, await chats.getById(id));
      return sourceChats.get(id)!;
    };
    // A private DM chat this Roleplay opened: what it passes on is always texts in the story.
    const isPrivateStoryChat = async (sourceChatId: unknown) =>
      typeof sourceChatId === "string" &&
      sourceChatId !== linkedConversation &&
      storyLinkOf(await chatOf(sourceChatId))?.kind === "private" &&
      storyLinkOf(await chatOf(sourceChatId))?.storyChatId === chatId;
    // Only an influence from the linked Conversation or a private DM chat, anchored on one of its messages, gets that
    // message's context.
    const sourceRows = new Map<string, Awaited<ReturnType<ConnectedConversationStore["listMessages"]>>>();
    const rowsOf = async (sourceChatId: string) => {
      if (!sourceRows.has(sourceChatId)) sourceRows.set(sourceChatId, await chats.listMessages(sourceChatId));
      return sourceRows.get(sourceChatId)!;
    };
    const fromStoryChat = async (sourceChatId: unknown, anchorMessageId: unknown) =>
      typeof anchorMessageId === "string" &&
      ((!!linkedConversation && sourceChatId === linkedConversation) || (await isPrivateStoryChat(sourceChatId)));

    let rows: RoleplayConnectedInfluence[] = [];
    if (chatMode === "game" || mode === "queue" || mode === "preview") {
      const queued = await chats.listPendingInfluences(chatId);
      for (const row of queued) {
        const content = stripConversationPromptTimestamps(String(row.content ?? ""));
        if (!content) continue;
        const storyRow = await fromStoryChat(row.sourceChatId, row.anchorMessageId);
        const anchor = storyRow
          ? (await rowsOf(row.sourceChatId as string)).find((message) => message.id === row.anchorMessageId)
          : undefined;
        const source = anchor ? await chatOf(row.sourceChatId as string) : null;
        const isPrivate = await isPrivateStoryChat(row.sourceChatId);
        const isGroup = parseChatCharacterIdsForDm(source?.characterIds).length > 1;
        // A Merged group chat replies as a whole, so its line names the chat, like its card in the story (#10961).
        const merged =
          isGroup && normalizeGroupChatMode(parseJsonRecord(source?.metadata).groupChatMode) !== "individual";
        const groupName = isGroup && !isPrivate ? source?.name?.trim() : "";
        rows.push({
          id: row.id,
          content,
          sourceChatId: anchor ? (row.sourceChatId as string) : null,
          sourceChatName: source?.name ?? null,
          anchorMessageId: anchor ? anchor.id : null,
          characterName: anchor && !merged ? await nameOf(anchor.characterId) : null,
          inWorld: inWorld || isPrivate,
          ...(anchor && isPrivate ? { private: true } : {}),
          ...(groupName ? { groupName } : {}),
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
      const excerptBudget = linkedTextBudget(finalMessages, args.window ?? {}) / withExcerpts.size;
      let storyCast: Set<string> | null = null;
      const linesFor = async (group: RoleplayConnectedInfluence[]) => {
        const influenceLines: string[] = [];
        for (const row of group) {
          influenceLines.push(`- ${row.content}`);
          if (
            chatMode !== "roleplay" ||
            // The story's own texts are in its history (#11157); only an out-of-character chat needs the excerpt.
            row.inWorld ||
            !withExcerpts.has(row.id) ||
            !(await fromStoryChat(row.sourceChatId, row.anchorMessageId))
          )
            continue;
          const messages = await rowsOf(row.sourceChatId as string);
          const at = messages.findIndex((message) => message.id === row.anchorMessageId);
          if (at < 0) continue;
          // A reply thread to this Roleplay's DM starts at that DM: older texts are another conversation. Look back
          // until the DM or until the excerpt is full; hidden rows don't count toward either. A row hidden from one of
          // the story's characters is hidden here too: the narrator writes for all of them.
          storyCast ??= new Set(parseChatCharacterIdsForDm((await chats.getById(chatId))?.characterIds));
          const cast = storyCast;
          const shown = (message: (typeof messages)[number]) =>
            (message.role === "user" || message.role === "assistant") &&
            !isMessageHiddenFromAI(message) &&
            !getMessageHiddenFromAICharacterIds(message).some((id) => cast.has(id));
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
            excerpt.push(`    [${speaker}]: ${body.replace(/\s*\n\s*/g, " ")}`);
          }
          if (excerpt.length > 0)
            influenceLines.push(
              `  The messages that led to it, for context only (not new events):`,
              ...newestLinesWithin(excerpt, excerptBudget),
            );
        }
        return influenceLines;
      };

      // Texts from the story's chats (the in-world link, private DM chats) and out-of-character notes from an
      // out-of-world link each keep their own wording.
      const storyRows = rows.filter((row) => row.inWorld);
      const oocRows = rows.filter((row) => !row.inWorld);
      if (storyRows.length > 0) {
        injectBeforeLastUser(
          finalMessages,
          [
            `<story_texts>`,
            `These came up in ${persona}'s text messages with the characters${chatNamesNote(storyRows.map((row) => row.sourceChatName))}. They happened in the story: the characters who sent or got them know them. Let them shape what happens next. A character only quotes a text when they would look at their phone.`,
            ...(await linesFor(storyRows)),
            `</story_texts>`,
          ].join("\n"),
        );
      }
      if (oocRows.length > 0) {
        injectBeforeLastUser(
          finalMessages,
          [
            `<ooc_influences>`,
            chatMode === "game"
              ? `The following out-of-character notes come from a connected conversation. They represent things the players discussed or decided outside the game. Use them to steer the next scene, NPC reactions, objectives, or world state when appropriate — don't mention them explicitly as "OOC" in the narrative.`
              : `The following out-of-character notes come from a connected conversation. They represent things the players discussed or decided outside of the roleplay. Weave them naturally into the story — don't mention them explicitly as "OOC" in the narrative.`,
            ...(await linesFor(oocRows)),
            `</ooc_influences>`,
          ].join("\n"),
        );
      }
    }
  }

  // Notes from the linked chat, and for a Roleplay from the private DM chats it opened (#10961).
  if ((chatMode === "roleplay" || (chatMode === "game" && connectedChatId)) && !isSceneChat) {
    const persistentNotes = await chats.listNotes(chatId);
    if (persistentNotes.length > 0) {
      const allNotes = persistentNotes
        .map((n) => ({
          content: stripConversationPromptTimestamps(String(n.content ?? "")),
          sourceChatId: typeof n.sourceChatId === "string" ? n.sourceChatId : null,
        }))
        .filter((note) => note.content.length > 0);
      const kept = newestLinesWithin(
        allNotes.map((note) => note.content),
        linkedTextBudget(finalMessages, args.window ?? {}),
      );
      const newest = allNotes.slice(allNotes.length - kept.length);
      const notes = newest.map((note, index) => ({ ...note, content: kept[index]! }));
      // A note from a private DM chat is always texts in the story; one from the linked chat follows its link.
      const privateNote = async (note: { sourceChatId: string | null }) =>
        chatMode === "roleplay" &&
        !!note.sourceChatId &&
        note.sourceChatId !== linkedConversation &&
        storyLinkOf(await chats.getById(note.sourceChatId))?.storyChatId === chatId;
      const storyNotes: string[] = [];
      const storyNoteChats: Array<string | null> = [];
      const oocNotes: string[] = [];
      for (const note of notes) {
        if (inWorld || (await privateNote(note))) {
          storyNotes.push(`- ${note.content}`);
          storyNoteChats.push(
            note.sourceChatId && note.sourceChatId !== linkedConversation
              ? ((await chats.getById(note.sourceChatId))?.name ?? null)
              : null,
          );
        } else oocNotes.push(`- ${note.content}`);
      }

      if (storyNotes.length > 0) {
        injectBeforeLastUser(
          finalMessages,
          [
            `<story_notes>`,
            `Lasting facts from ${persona}'s text messages with the characters${chatNamesNote(storyNoteChats)}. They stay true going forward, and the characters involved know them. Use them naturally; don't call them notes.`,
            ...storyNotes,
            `</story_notes>`,
          ].join("\n"),
        );
      }
      if (oocNotes.length > 0) {
        injectBeforeLastUser(
          finalMessages,
          [
            `<conversation_notes>`,
            chatMode === "game"
              ? `Durable notes from a connected conversation. These persist across every turn until the user clears them and represent things the players have established as ongoing truth — character knowledge, world facts, recurring dynamics. Use them to inform NPC behavior, world state, and scene framing — don't reference them explicitly as "notes" in the narrative.`
              : `Durable notes from a connected conversation. These persist across every turn until the user clears them and represent things the character has been told to durably remember about themselves, the user, or the world. Use them to inform behavior, knowledge, and reactions naturally — don't reference them explicitly as "notes" in the narrative.`,
            ...oocNotes,
            `</conversation_notes>`,
          ].join("\n"),
        );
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

  // The player's /dm that hasn't been answered (#10961): without this the narrator wrote the reply itself. The hint
  // expires two story replies after the text and sits in the tail injection, so dropping it never moves the cached
  // prompt prefix.
  if (chatMode === "roleplay" && !isSceneChat) {
    const rows = await chats.listMessages(chatId);
    const replacedAt = args.regenerateMessageId ? rows.findIndex((row) => row.id === args.regenerateMessageId) : -1;
    const pending = pendingPersonaTexts(replacedAt >= 0 ? rows.slice(0, replacedAt) : rows);
    if (pending.length > 0) {
      injectBeforeLastUser(
        finalMessages,
        [
          `<pending_texts>`,
          ...pending.map(
            (name) =>
              `${persona} texted ${name}, who hasn't answered yet. Don't write that reply; it arrives as its own text message once ${name} answers.`,
          ),
          `</pending_texts>`,
        ].join("\n"),
      );
    }
  }

  return { influences, consume };
}

/** Story replies after a /dm during which the narrator is told the reply is still pending. */
export const PENDING_TEXT_REPLIES = 2;

/** Who the player's recent unanswered texts went to, oldest first. */
export function pendingPersonaTexts(rows: Array<{ role?: unknown; extra?: unknown }>): string[] {
  const answered = new Set<string>();
  for (const row of rows) {
    const reply = getRoleplayDmReply(parseJsonRecord(row.extra));
    if (reply) answered.add(reply.personaDmMessageId);
  }
  // From the newest row back: once two story replies follow, every older text has expired.
  const names: string[] = [];
  let storyReplies = 0;
  for (let index = rows.length - 1; index >= 0 && storyReplies < PENDING_TEXT_REPLIES; index--) {
    const row = rows[index]!;
    if (row.role === "assistant") {
      storyReplies++;
      continue;
    }
    const extra = parseJsonRecord(row.extra);
    const text = getRoleplayPersonaDm(extra);
    if (
      text &&
      extra.roleplayPersonaDmAnswered !== true &&
      !answered.has(text.messageId) &&
      !names.includes(text.characterName)
    )
      names.unshift(text.characterName);
  }
  return names;
}
