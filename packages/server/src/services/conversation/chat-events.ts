// What happened in a story, as another chat's prompt reads it (#10961). The linked Conversation, private "DM with X"
// chats and Peek read a Roleplay through these lines, so each says who did what: the narrator's reply with the texts
// it sent embedded, and the cards for what crossed between the chats ("You texted", "From your texts with").
//
// Who may see a crossed-over event: only a chat where one of its characters sent or got it. A card
// whose other end is the reader itself is left out, since the reader has that as its own message. Story narration is
// visible to every chat tied to the story.
import {
  getConversationSentInfluences,
  getRoleplayChatTexts,
  getRoleplayDmReply,
  getRoleplayPersonaDm,
  getRoleplayStoryInfluence,
  normalizeTextForMatch,
  parseGroupedSpeakerSegments,
  readRoleplayPersonaDmText,
  readRoleplayTextEnvelope,
  stripLeadingMessageTimestamps,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";

import { conversationPromptHistoryContent } from "../../routes/generate/conversation-prompt-formatting.js";
import { getMessageHiddenFromAICharacterIds, isMessageHiddenFromAI } from "../generation/message-history.js";
import { parseExtra } from "../generation/prompt-attachments.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { parseChatCharacterIdsForDm } from "../generation/roleplay-dm-utils.js";

/** One line of another chat's history. `speaker` null: an event sentence, not something someone said. */
export type ChatEvent = { messageId: string | null; speaker: string | null; text: string };

export type ChatEventReader = {
  /** The chat whose prompt reads the lines. */
  chatId: string;
  /** Its characters: who can know a crossed-over event. */
  characterIds: ReadonlySet<string>;
  /** Their names, for texts saved before they carried the sender's id. */
  characterNames?: ReadonlySet<string>;
};

export type ChatInfo = { name: string | null; characterIds: string[] };

type Row = { id?: unknown; role?: unknown; characterId?: unknown; content?: unknown; extra?: unknown };

export type RoleplayEventContext = {
  reader: ChatEventReader;
  personaName: string;
  characterName: (characterId: string) => string | null | Promise<string | null>;
  chatInfo: (chatId: string) => Promise<ChatInfo | null>;
};

/** A message's share of the window; an embedded text adds its own share. */
export const CHAT_EVENT_MESSAGE_CHARS = 500;
export const CHAT_EVENT_TEXT_CHARS = 300;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** A cached `ChatInfo` lookup over a chats store. */
export function chatInfoLookup(getChat: (id: string) => Promise<{ name?: unknown; characterIds?: unknown } | null>) {
  const cache = new Map<string, Promise<ChatInfo | null>>();
  return (chatId: string): Promise<ChatInfo | null> => {
    let found = cache.get(chatId);
    if (!found) {
      found = getChat(chatId).then((chat) =>
        chat
          ? {
              name: typeof chat.name === "string" && chat.name.trim() ? chat.name : null,
              characterIds: parseChatCharacterIdsForDm(chat.characterIds),
            }
          : null,
      );
      cache.set(chatId, found);
    }
    return found;
  };
}

/** True when the reader may see this row at all: not hidden from the AI, nor from any of its characters. */
export function readerMaySee(row: Row, reader: ChatEventReader, options: { ignoreHiddenFromAI?: boolean } = {}) {
  if (!options.ignoreHiddenFromAI && isMessageHiddenFromAI(row)) return false;
  return !getMessageHiddenFromAICharacterIds(row).some((id) => reader.characterIds.has(id));
}

/**
 * True when one of the reader's characters took part: by id, or for older rows without one, by name. A row with ids
 * never matches by name, so two characters called Alex don't see each other's texts.
 */
function tookPart(reader: ChatEventReader, characterIds: Array<string | null | undefined>, names: string[] = []) {
  const ids = characterIds.filter((id): id is string => !!id);
  if (ids.length > 0) return ids.some((id) => reader.characterIds.has(id));
  return names.some((name) => reader.characterNames?.has(name) ?? false);
}

/** The event a Roleplay row is for the reader, or null when the reader doesn't see it. */
export async function roleplayRowEvent(row: Row, ctx: RoleplayEventContext): Promise<ChatEvent | null> {
  const { reader } = ctx;
  const messageId = typeof row.id === "string" ? row.id : null;
  const extra = parseExtra(row.extra) as Record<string, unknown>;

  // The texts of one of its DM chats (#11157): that chat has them as its own messages, and other chats learn of them
  // through awareness, which knows who was there.
  if (getRoleplayChatTexts(extra)) return null;

  // The reply to the player's /dm, passed back to the story (#10961): "Text from …".
  const dmReply = getRoleplayDmReply(extra);
  if (dmReply) {
    if (dmReply.chatId === reader.chatId || !readerMaySee(row, reader)) return null;
    const source = await ctx.chatInfo(dmReply.chatId);
    // A Merged group's reply is everyone's: the ones in that chat when it was written.
    const senders = dmReply.characterId ? [dmReply.characterId] : (dmReply.participantIds ?? []);
    if (!tookPart(reader, senders)) return null;
    const where = dmReply.private ? " privately" : source?.name ? ` in "${source.name}"` : "";
    const content = String(row.content ?? "");
    const text = readRoleplayPersonaDmText(content).trim();
    const persona = readRoleplayTextEnvelope(content, { from: dmReply.characterName })?.to ?? ctx.personaName;
    return {
      messageId,
      speaker: null,
      text: `${dmReply.characterName} texted back ${persona}${where}: "${clip(text, CHAT_EVENT_MESSAGE_CHARS)}"`,
    };
  }

  // The player's /dm (#10937): "You texted …".
  const personaDm = getRoleplayPersonaDm(extra);
  if (personaDm) {
    if (personaDm.chatId === reader.chatId || !readerMaySee(row, reader)) return null;
    const target = await ctx.chatInfo(personaDm.chatId);
    // Texted to everyone in a chat: the cast it had then. A card from before that list names nobody, so no other
    // chat learns it: the chat's cast now may hold someone who joined later.
    const recipients = personaDm.characterId ? [personaDm.characterId] : (personaDm.recipientIds ?? []);
    if (!tookPart(reader, recipients)) return null;
    const where = personaDm.private ? " privately" : target?.name ? ` in "${target.name}"` : "";
    const content = String(row.content ?? "");
    const text = readRoleplayPersonaDmText(content).trim();
    const persona = readRoleplayTextEnvelope(content, { to: personaDm.characterName })?.from ?? ctx.personaName;
    return {
      messageId,
      speaker: null,
      text: `${persona} texted ${personaDm.characterName}${where}: "${clip(text, CHAT_EVENT_MESSAGE_CHARS)}"`,
    };
  }

  // What a Conversation passed on with <influence> (#10825): "From your texts with …". The card is hidden from the
  // Roleplay's own prompt (the reply that used it carries it), not from other readers.
  const influence = getRoleplayStoryInfluence(extra);
  if (influence) {
    // Hidden on purpose (Hide from AI), it stays hidden from other readers too.
    if (
      influence.sourceChatId === reader.chatId ||
      !readerMaySee(row, reader, { ignoreHiddenFromAI: extra.visibilityManual !== true })
    )
      return null;
    const source = await ctx.chatInfo(influence.sourceChatId);
    // The cast of the chat it came from when it was passed on. A card from before that list reaches no other chat.
    if (!tookPart(reader, influence.participantIds ?? [])) return null;
    const chatName = source?.name ?? influence.sourceChatName;
    const who = influence.characterName ?? chatName ?? "a chat";
    const where = chatName && chatName !== who ? ` in "${chatName}"` : "";
    const content = String(row.content ?? "").trim();
    return {
      messageId,
      speaker: null,
      text: `From ${ctx.personaName}'s texts with ${who}${where}: ${clip(content, CHAT_EVENT_MESSAGE_CHARS)}`,
    };
  }

  if (!readerMaySee(row, reader)) return null;
  if (row.role === "user") {
    const text = conversationPromptHistoryContent(row, "roleplay").trim();
    return text ? { messageId, speaker: ctx.personaName, text: clip(text, CHAT_EVENT_MESSAGE_CHARS) } : null;
  }

  // The narrator's reply, with the texts it sent embedded where they were sent, for the characters who sent them. A
  // text that went to the reader is its own message there. The influences the reply used are shown as their cards.
  // Narration (documents included) and each text are clipped on their own, so nothing cuts the texts afterwards.
  const text = conversationPromptHistoryContent(row, "roleplay", {
    keepDm: (dm) => dm.chatId !== reader.chatId && tookPart(reader, [dm.characterId], [dm.characterName]),
    keepInfluence: () => false,
    dmMaxChars: CHAT_EVENT_TEXT_CHARS,
    narrationMaxChars: CHAT_EVENT_MESSAGE_CHARS,
  }).trim();
  if (!text) return null;
  const speakerId = messageSpeakerId(row);
  const speaker = speakerId ? ((await ctx.characterName(speakerId)) ?? "Character") : NARRATOR_SPEAKER_NAME;
  return { messageId, speaker, text };
}

/** The reader's events from the newest `limit` Roleplay rows it sees, oldest first. */
export async function roleplayEvents(rows: Row[], ctx: RoleplayEventContext, limit: number): Promise<ChatEvent[]> {
  const events: ChatEvent[] = [];
  for (let index = rows.length - 1; index >= 0 && events.length < limit; index--) {
    const event = await roleplayRowEvent(rows[index]!, ctx);
    if (event) events.unshift(event);
  }
  return events;
}

/** One prompt line: `[Speaker]: text` for something said, `(text)` for an event. */
export function formatChatEventLine(event: ChatEvent, safe: (value: string) => string = (value) => value): string {
  return event.speaker ? `[${safe(event.speaker)}]: ${safe(event.text)}` : `(${safe(event.text)})`;
}

/** The reader for a Conversation row: its id, cast and their names. */
export async function chatEventReaderOf(
  chat: { id: string; characterIds?: unknown },
  characterName: (characterId: string) => string | null | Promise<string | null>,
): Promise<ChatEventReader> {
  const ids = parseChatCharacterIdsForDm(chat.characterIds);
  const names = new Set<string>();
  for (const id of ids) {
    const name = await characterName(id);
    if (name) names.add(name);
  }
  return { chatId: chat.id, characterIds: new Set(ids), characterNames: names };
}

export type ConversationEventContext = {
  /** The persona of the chat the row belongs to. */
  personaName: string;
  characterName: (characterId: string) => string | null | Promise<string | null>;
  /** The names of that chat's characters: a Merged group reply is split by them. */
  memberNames: readonly string[];
};

/**
 * The events a Conversation row is, for another chat's awareness (#10961): a Merged group reply one line per speaker,
 * the "From <roleplay>" card as what it is rather than a nameless system row, and what a reply passed on.
 */
export async function conversationRowEvents(row: Row, ctx: ConversationEventContext): Promise<ChatEvent[]> {
  const messageId = typeof row.id === "string" ? row.id : null;
  const extra = parseExtra(row.extra) as Record<string, unknown>;
  const content = stripLeadingMessageTimestamps(String(row.content ?? "")).trim();
  // A "From <roleplay>" copy from before #10820 is a user row: it is the story's, not something the persona said.
  if (row.role === "user" && typeof extra.roleplayDmSourceChatId === "string") {
    return content ? [{ messageId, speaker: null, text: `From the roleplay: ${content}` }] : [];
  }
  if (row.role === "user") return content ? [{ messageId, speaker: ctx.personaName, text: content }] : [];

  if (row.role === "system" || row.role === "narrator") {
    const context = parseJsonRecord(extra.roleplayDmContext);
    if (Object.keys(context).length > 0) {
      const story = typeof context.sourceChatName === "string" && context.sourceChatName.trim();
      return content
        ? [{ messageId, speaker: null, text: `From the roleplay${story ? ` "${story}"` : ""}: ${content}` }]
        : [];
    }
    if (!content) return [];
    return [
      row.role === "narrator"
        ? { messageId, speaker: "Narrator", text: content }
        : { messageId, speaker: null, text: content },
    ];
  }

  const author =
    typeof row.characterId === "string" && row.characterId ? await ctx.characterName(row.characterId) : null;
  const events: ChatEvent[] = [];
  if (content) {
    const known = new Set(ctx.memberNames.map((name) => normalizeTextForMatch(name)));
    if (author) known.add(normalizeTextForMatch(author));
    const groups = parseGroupedSpeakerSegments(content, known, author);
    const bySpeaker = groups?.filter((group) => group.lines.some((line) => line.trim())) ?? [];
    if (bySpeaker.length > 1 || (bySpeaker.length === 1 && bySpeaker[0]!.speaker && bySpeaker[0]!.speaker !== author)) {
      for (const group of bySpeaker)
        events.push({
          messageId,
          speaker: group.speaker ?? author ?? "Character",
          text: group.lines.join("\n").trim(),
        });
    } else {
      events.push({ messageId, speaker: author ?? "Character", text: content });
    }
  }
  for (const influence of getConversationSentInfluences(extra)) {
    const where = influence.targetChatName ? `"${influence.targetChatName}"` : "the roleplay";
    events.push({ messageId, speaker: null, text: `Passed to ${where}: ${influence.content}` });
  }
  return events;
}
