// The texts of a story's DM chats, back in the story (#11157). When the player takes a Roleplay turn, what was written
// since the last one in its in-world linked Conversation and in the private DM chats it opened becomes one saved row
// per chat, before the player's message. It is story history like any other row, so later turns, summaries and memories
// read it too.
//
// A row is a snapshot: later edits, deletes and swipes in the DM chat don't change it.
import {
  STORY_TEXT_ROW_EXTRA,
  formatRoleplayChatTexts,
  getRoleplayChatTexts,
  getRoleplayDmReply,
  type RoleplayChatTexts,
  type RoleplayChatTextsExtra,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import { appendSentMediaNotes, appendUserMediaNotes } from "../../routes/generate/conversation-prompt-formatting.js";
import { readPersonaSnapshotName } from "../../routes/generate/generate-route-utils.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { parseExtra, type PromptAttachment } from "../generation/prompt-attachments.js";
import { parseChatCharacterIdsForDm } from "../generation/roleplay-dm-utils.js";
import { conversationRowEvents, formatChatEventLine, readerMaySee } from "./chat-events.js";
import { readStoryLoop, roleplayLinkIsInWorld } from "./roleplay-dm-thread.js";
import { storyLinkOf } from "./story-link.js";

/** The newest messages one row carries, as many as the Conversation reads of its Roleplay. */
export const STORY_TEXTS_MAX_MESSAGES = 20;
export const STORY_TEXTS_MESSAGE_CHARS = 500;
/** Roleplay metadata: per DM chat, when the last message already carried (or looked at) was written. */
const CURSORS_KEY = "storyTextCursors";

type ChatRow = {
  id: string;
  mode?: string | null;
  name?: string | null;
  connectedChatId?: string | null;
  characterIds?: unknown;
  metadata?: unknown;
  createdAt?: string;
};
type MessageRow = {
  id: string;
  role?: unknown;
  characterId?: unknown;
  content?: unknown;
  extra?: unknown;
  createdAt: string;
};

export type StoryTextsStore = {
  getById(chatId: string): Promise<ChatRow | null>;
  list(): Promise<ChatRow[]>;
  listMessages(chatId: string): Promise<MessageRow[]>;
};

export type StoryTextsRow = { content: string; extra: RoleplayChatTextsExtra };

/** The chats whose messages are texts in this story: its in-world linked Conversation and the private DM chats it opened. */
async function storyTextChats(roleplay: ChatRow, chats: StoryTextsStore): Promise<ChatRow[]> {
  const linked = roleplay.connectedChatId ? await chats.getById(roleplay.connectedChatId) : null;
  const privateChats = (await chats.list()).filter((chat) => {
    const link = storyLinkOf(chat);
    return link?.kind === "private" && link.storyChatId === roleplay.id;
  });
  return [...(linked && roleplayLinkIsInWorld(roleplay, linked) ? [linked] : []), ...privateChats];
}

/** When the story's last reply was written, or when the story began. */
function lastReplyAt(roleplay: ChatRow, rows: MessageRow[]): string {
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index]!;
    if (row.role === "assistant" || row.role === "narrator") return row.createdAt;
  }
  return roleplay.createdAt ?? "";
}

/** Per DM chat, when the last text on a saved card was written. */
function carriedThrough(rows: MessageRow[]): Map<string, string> {
  const through = new Map<string, string>();
  for (const row of rows) {
    const texts = getRoleplayChatTexts(parseExtra(row.extra) as Record<string, unknown>);
    if (texts?.through && texts.through > (through.get(texts.chatId) ?? "")) through.set(texts.chatId, texts.through);
  }
  return through;
}

/** The replies that have a "Text from" card in the story, also when the mark on the reply itself was never saved. */
function cardedReplies(rows: MessageRow[]): Set<string> {
  return new Set(
    rows.flatMap((row) => getRoleplayDmReply(parseExtra(row.extra) as Record<string, unknown>)?.messageId ?? []),
  );
}

/** A text the story already holds: the narrator's DM, the player's /dm, or a reply with its own "Text from" card. */
function isAlreadyInStory(message: MessageRow, roleplayId: string, carded: ReadonlySet<string>): boolean {
  const extra = parseExtra(message.extra) as Record<string, unknown>;
  return (
    carded.has(message.id) ||
    parseJsonRecord(extra.roleplayDmOrigin).sourceChatId === roleplayId ||
    parseJsonRecord(extra.roleplayDmReplyCard).chatId === roleplayId
  );
}

/**
 * The rows this turn adds to the Roleplay, oldest chat activity first, and the cursors to save with them. Reads only,
 * so a prompt preview can show the rows without saving anything.
 */
export async function collectStoryTexts(args: {
  roleplay: ChatRow;
  chats: StoryTextsStore;
  characterName: (characterId: string) => Promise<string | null>;
  /** The Roleplay's persona, for texts that don't carry their own. */
  personaName: () => Promise<string>;
}): Promise<{
  rows: StoryTextsRow[];
  cursors: Record<string, string>;
  /** Where a chat that has no saved cursor yet begins. */
  starts: Record<string, string>;
}> {
  const { roleplay, chats, characterName } = args;
  const saved = parseJsonRecord(parseJsonRecord(roleplay.metadata)[CURSORS_KEY]);
  // Only chats that are the story's now keep a cursor: one whose link was out of character for a while starts afresh,
  // so what was said meanwhile never enters the story.
  const cursors: Record<string, string> = {};
  const starts: Record<string, string> = {};
  const found: Array<{ at: string; row: StoryTextsRow }> = [];
  const storyCast = new Set(parseChatCharacterIdsForDm(roleplay.characterIds));
  const storyRows = await chats.listMessages(roleplay.id);
  const carried = carriedThrough(storyRows);
  const carded = cardedReplies(storyRows);
  let personaName: string | null = null;

  for (const chat of await storyTextChats(roleplay, chats)) {
    const messages = await chats.listMessages(chat.id);
    const last = messages.at(-1);
    const cursor = saved[chat.id];
    // The first time, only what is newer than the story's last reply: an old chat doesn't flood the story.
    const start = typeof cursor === "string" ? cursor : lastReplyAt(roleplay, storyRows);
    if (typeof cursor !== "string") starts[chat.id] = start;
    cursors[chat.id] = start;
    if (!last) continue;
    // A card whose cursor never got saved (a crash, a failed write) still counts, so no text is added twice.
    const through = carried.get(chat.id) ?? "";
    const since = through > start ? through : start;
    const { inStory, pendingFrom } = readStoryLoop({
      messages,
      roleplayChatId: roleplay.id,
      roleplayMessages: storyRows,
    });
    // A last round that isn't the story's yet stays unseen: a reply still to come may pass it on, with the player's
    // message it answers.
    const seen = pendingFrom === null ? last.createdAt : (messages[pendingFrom - 1]?.createdAt ?? "");
    const until = seen > since ? seen : since;
    cursors[chat.id] = until;
    const fresh = messages.filter((message, index) => {
      const extra = parseExtra(message.extra) as Record<string, unknown>;
      return (
        message.createdAt > since &&
        // Only the exchange around a text from the story or something passed on; other talk stays in its chat.
        inStory[index] &&
        (message.role === "user" || message.role === "assistant") &&
        extra.commandOnly !== true &&
        !isAlreadyInStory(message, roleplay.id, carded) &&
        // Hidden from one of the story's characters, it stays out: the story is written for all of them.
        readerMaySee(message, { chatId: roleplay.id, characterIds: storyCast })
      );
    });
    if (fresh.length === 0) continue;

    const castIds = parseChatCharacterIdsForDm(chat.characterIds);
    const memberNames = (await Promise.all(castIds.map(characterName))).filter((name): name is string => !!name);
    personaName ??= await args.personaName();
    const spoken: string[][] = [];
    for (const message of fresh) {
      let room = STORY_TEXTS_MESSAGE_CHARS;
      const extra = parseExtra(message.extra) as Record<string, unknown>;
      const attachments = Array.isArray(extra.attachments) ? (extra.attachments as PromptAttachment[]) : undefined;
      const sender = readPersonaSnapshotName(extra) ?? personaName;
      // A row in the Roleplay has no author, so a macro left in a text would turn into whoever replies there.
      const author =
        message.role === "assistant" && typeof message.characterId === "string"
          ? await characterName(message.characterId)
          : null;
      const charName = author ?? (memberNames.length === 1 ? memberNames[0]! : null);
      const text = String(message.content ?? "")
        .replace(/\{\{user\}\}/gi, () => sender)
        .replace(/\{\{char\}\}/gi, (macro) => charName ?? macro);
      const content =
        message.role === "user"
          ? appendUserMediaNotes(text, attachments, sender)
          : appendSentMediaNotes(text, attachments, attachments, memberNames);
      const events = await conversationRowEvents(
        { ...message, content },
        { personaName: sender, characterName, memberNames },
      );
      const lines = events
        // What someone said; a card for something passed on is not a text.
        .filter((event) => event.speaker !== null)
        // The limit is per message, also when several characters speak in it.
        .flatMap((event) => {
          if (room <= 0) return [];
          const text = event.text.length > room ? `${event.text.slice(0, room)}…` : event.text;
          room -= event.text.length;
          return [formatChatEventLine({ ...event, text })];
        });
      if (lines.length > 0) spoken.push(lines);
    }
    if (spoken.length === 0) continue;

    const isPrivate = storyLinkOf(chat)?.kind === "private";
    const name = chat.name?.trim() || null;
    const texts: RoleplayChatTexts = {
      chatId: chat.id,
      chatName: name,
      private: isPrivate,
      // A 1:1 chat is "Texts with Raven", a group "Texts in GalChat".
      characterId: castIds.length === 1 ? castIds[0]! : null,
      characterName: castIds.length === 1 ? (memberNames[0] ?? null) : null,
      through: until,
    };
    found.push({
      at: last.createdAt,
      row: {
        content: formatRoleplayChatTexts({
          personaName,
          characterName: texts.characterName,
          chatName: name,
          lines: spoken.slice(-STORY_TEXTS_MAX_MESSAGES).flat(),
          leftOut: Math.max(0, spoken.length - STORY_TEXTS_MAX_MESSAGES),
        }),
        extra: { ...STORY_TEXT_ROW_EXTRA, roleplayChatTexts: texts },
      },
    });
  }
  found.sort((a, b) => a.at.localeCompare(b.at));
  return { rows: found.map(({ row }) => row), cursors, starts };
}

/**
 * Saves this turn's texts in the Roleplay and returns the new rows. Runs before the player's message is saved. What
 * can't be saved is logged and comes with the next turn.
 */
export async function carryStoryTexts<Saved>(args: {
  roleplayId: string;
  /** Retrying the last turn: its texts wait for the next one, so only remember where each chat begins. */
  defer?: boolean;
  chats: StoryTextsStore & {
    createMessage(input: {
      chatId: string;
      role: "system";
      characterId: null;
      content: string;
      extra: Record<string, unknown>;
    }): Promise<Saved | null>;
    patchMetadata(
      id: string,
      patch: (fresh: Record<string, unknown>) => Record<string, unknown>,
      opts: { touchUpdatedAt: boolean },
    ): Promise<unknown>;
  };
  characterName: (characterId: string) => Promise<string | null>;
  personaName: () => Promise<string>;
}): Promise<Saved[]> {
  const roleplay = await args.chats.getById(args.roleplayId);
  if (!roleplay || roleplay.mode !== "roleplay") return [];
  const { rows, cursors, starts } = await collectStoryTexts({ ...args, roleplay });
  const created: Saved[] = [];
  let known = parseJsonRecord(parseJsonRecord(roleplay.metadata)[CURSORS_KEY]);
  const saveCursors = async (next: Record<string, unknown>) => {
    const ids = new Set([...Object.keys(known), ...Object.keys(next)]);
    if (![...ids].some((id) => known[id] !== next[id])) return;
    await args.chats.patchMetadata(
      roleplay.id,
      (fresh) => {
        // A cursor someone moved meanwhile (the link became part of the story just now) stays.
        const moved = Object.entries(parseJsonRecord(fresh[CURSORS_KEY])).filter(([id, at]) => at !== known[id]);
        return { [CURSORS_KEY]: { ...next, ...Object.fromEntries(moved) } };
      },
      { touchUpdatedAt: false },
    );
    known = next;
  };
  try {
    // A chat's beginning is saved before anything can go wrong: this turn's reply would move it past these texts.
    if (args.defer || rows.length > 0) await saveCursors({ ...known, ...starts });
    if (args.defer) return created;
    for (const row of rows) {
      const message = await args.chats.createMessage({
        chatId: roleplay.id,
        role: "system",
        characterId: null,
        content: row.content,
        extra: { ...row.extra },
      });
      if (message) created.push(message);
    }
    await saveCursors(cursors);
  } catch (error) {
    logger.warn(error, "[story-texts] Could not save all new DM texts in Roleplay %s", roleplay.id);
  }
  return created;
}

/**
 * A link becomes part of the story: what was said before that stays out of it. Without this, texts written while the
 * link was out of character would come in at the next turn. `before` and `after` are the two linked chats.
 */
export async function startStoryTexts(args: {
  before: readonly [ChatRow, ChatRow];
  after: readonly [ChatRow, ChatRow];
  chats: {
    listMessages(chatId: string): Promise<MessageRow[]>;
    patchMetadata(
      id: string,
      patch: (fresh: Record<string, unknown>) => Record<string, unknown>,
      opts: { touchUpdatedAt: boolean },
    ): Promise<unknown>;
  };
}): Promise<void> {
  const isStory = ([a, b]: readonly [ChatRow, ChatRow]) => roleplayLinkIsInWorld(a, b) || roleplayLinkIsInWorld(b, a);
  if (isStory(args.before) || !isStory(args.after)) return;
  const [roleplay, conversation] =
    args.after[0].mode === "roleplay" ? args.after : ([args.after[1], args.after[0]] as const);
  // Already a private chat of this story: its texts were part of it before, so none of them are left out.
  const link = storyLinkOf(args.before.find((chat) => chat.id === conversation.id));
  if (link?.kind === "private" && link.storyChatId === roleplay.id) return;
  const last = (await args.chats.listMessages(conversation.id)).at(-1);
  if (!last) return;
  await args.chats.patchMetadata(
    roleplay.id,
    (fresh) => ({ [CURSORS_KEY]: { ...parseJsonRecord(fresh[CURSORS_KEY]), [conversation.id]: last.createdAt } }),
    { touchUpdatedAt: false },
  );
}
