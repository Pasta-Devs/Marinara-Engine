import { toStraightQuotes } from "../utils/quote-format.js";

export const ROLEPLAY_COMMAND_KEYS = [
  "illustrate",
  "video",
  "document",
  "html",
  "sound",
  "music",
  "notes",
  "memory",
  "roll",
  "combat",
  "dm",
  "interrupt",
  "whisper",
  "mask",
  "gallery",
] as const;

export type RoleplayCommandKey = (typeof ROLEPLAY_COMMAND_KEYS)[number];
export type RoleplayCommandToggles = Partial<Record<RoleplayCommandKey, boolean>>;
export type RoleplayCommandAudience = "all" | "narrator";

/**
 * Personal notes and reminders. `character` is only honored for the Merged group narrator, who keeps notes for the
 * characters it voices; the owner it names is resolved once into the activity's `noteOwner`.
 */
export type RoleplayPrivateCommand =
  | { type: "notes"; content: string; character?: string }
  | { type: "dismiss_notes"; character?: string }
  | { type: "memory"; id: string; content: string; character?: string }
  | { type: "dismiss_memory"; id: string; character?: string };

/**
 * The owner of a Merged narrator's own notes when they name no character. Read as the selected Narrator character's
 * notes whenever one is set, so the notepad follows the narrator role rather than a card.
 */
export const ROLEPLAY_NARRATOR_NOTES_OWNER = "__narrator_notes__";

export interface RoleplayDocument {
  type: string;
  title: string;
  content: string;
}

export type RoleplayCommand =
  | RoleplayPrivateCommand
  | { type: "illustrate"; subject: string; characters?: string[] }
  | { type: "video"; subject: string; motion?: string; characters?: string[] }
  | { type: "document"; documentType: string; title: string; content: string }
  | { type: "html"; prompt: string }
  | { type: "sound"; description: string }
  | { type: "music"; mood: string }
  | {
      type: "roll";
      notation: string;
      reason: string;
      character?: string;
      attribute?: string;
      modifier?: number;
      dc?: number;
    }
  | { type: "combat" }
  | { type: "dm"; character: string; message: string; to?: "private" }
  | { type: "whisper"; character: string; text: string }
  /** `show` stands in the message's text; `truth` is what it hides. `known`: the names of characters who know it. */
  | { type: "mask"; show: string; truth: string; known?: string[] }
  | { type: "interrupt"; part: string }
  /** A picture already in a character's Gallery, named by the id the prompt listed it under (#10889). */
  | { type: "gallery"; id: string };

export interface RoleplayWhisperRecipient {
  id: string;
  kind: "character" | "persona";
}

export interface RoleplayCommandActivity {
  command: RoleplayCommand;
  /** Original command text, kept separate from the user's editable context. */
  raw: string;
  deleted?: boolean;
  error?: string;
  result?: string;
  /** Saved presentation choices belong to this command occurrence and message swipe. */
  documentStyle?: number;
  contentOffset?: number;
  /** Adjacent text before the inline command, or after it when contentOffset is zero. */
  contentAnchor?: string;
  /** Where the result was first placed, kept when an edit moves it so that restoring that text finds it again. */
  originalContentOffset?: number;
  originalContentAnchor?: string;
  /** Resolve once so a rename cannot redirect a saved secret. */
  whisperRecipient?: RoleplayWhisperRecipient;
  /** The characters a mask's `known` names, resolved once as a whisper's recipient is. */
  maskKnownBy?: string[];
  /**
   * Who a Merged narrator's notes or reminder belong to: a character id, or ROLEPLAY_NARRATOR_NOTES_OWNER. Unset means
   * the message's own character (or the user, on a user message).
   */
  noteOwner?: string;
  /** What an html command made: the markup for the player, and the plain text the narrator keeps in later turns. */
  artifact?: { html: string; memory: string };
  /** Where a dm command's message landed, written once it is posted: the Conversation chat, the message, the sender. */
  dm?: {
    chatId: string;
    messageId: string;
    characterName: string;
    characterId?: string | null;
    /** It went to a private chat, or to this group chat. Neither: a linked one-to-one chat, or sent before #11157. */
    private?: boolean;
    groupName?: string;
  };
  /** Exact before/after text makes interruption reversible without overwriting later edits. */
  interruption?: {
    targetMessageId: string;
    targetSwipeIndex: number;
    targetSwipeId?: string;
    originalContent: string;
    interruptedContent: string;
    restored?: boolean;
  };
}

/** Read current records, or reconstruct editable context from older message extras. */
export function getRoleplayCommandActivity(extra: Record<string, unknown>): RoleplayCommandActivity[] {
  if (Array.isArray(extra.roleplayCommandActivity)) {
    return extra.roleplayCommandActivity.filter(
      (item): item is RoleplayCommandActivity =>
        item &&
        typeof item.raw === "string" &&
        item.command &&
        [...ROLEPLAY_COMMAND_KEYS, "dismiss_notes", "dismiss_memory"].includes(item.command.type),
    );
  }
  const activity: RoleplayCommandActivity[] = [];
  if (Array.isArray(extra.roleplayPrivateCommands)) {
    for (const command of extra.roleplayPrivateCommands) {
      if (command && ["notes", "dismiss_notes", "memory", "dismiss_memory"].includes(command.type))
        activity.push({ command, raw: JSON.stringify(command) });
    }
  }
  if (Array.isArray(extra.roleplayDocuments)) {
    for (const document of extra.roleplayDocuments) {
      if (document && typeof document.title === "string" && typeof document.content === "string") {
        const command = {
          type: "document" as const,
          documentType: document.type,
          title: document.title,
          content: document.content,
        };
        activity.push({ command, raw: JSON.stringify(command) });
      }
    }
  }
  return activity;
}

/** A private command with the owner its activity saved, if any (see RoleplayCommandActivity.noteOwner). */
export type OwnedRoleplayPrivateCommand = RoleplayPrivateCommand & { owner?: string };

export function getRoleplayPrivateCommands(extra: Record<string, unknown>): OwnedRoleplayPrivateCommand[] {
  return getRoleplayCommandActivity(extra).flatMap(
    ({ command, deleted, error, noteOwner }): OwnedRoleplayPrivateCommand[] => {
      if (error) return [];
      const owner = typeof noteOwner === "string" && noteOwner ? { owner: noteOwner } : {};
      let current: RoleplayPrivateCommand;
      if (command.type === "notes") current = deleted ? { type: "dismiss_notes" } : command;
      else if (command.type === "memory") current = deleted ? { type: "dismiss_memory", id: command.id } : command;
      else if (command.type === "dismiss_notes" || command.type === "dismiss_memory") current = command;
      else return [];
      return [{ ...current, ...owner }];
    },
  );
}

export function getRoleplayDocuments(extra: Record<string, unknown>): RoleplayDocument[] {
  return getRoleplayCommandActivity(extra).flatMap(({ command, deleted, error }) =>
    !deleted &&
    !error &&
    command.type === "document" &&
    typeof command.title === "string" &&
    typeof command.content === "string"
      ? [{ type: command.documentType, title: command.title, content: command.content }]
      : [],
  );
}

export function getRoleplayArtifacts(extra: Record<string, unknown>) {
  return getRoleplayCommandActivity(extra).flatMap((activity, index) =>
    !activity.deleted &&
    !activity.error &&
    activity.command.type === "html" &&
    typeof activity.artifact?.html === "string" &&
    typeof activity.artifact.memory === "string"
      ? [{ activity, index, artifact: activity.artifact }]
      : [],
  );
}

/**
 * An influence a Roleplay reply used, saved on that reply (`extra.connectedInfluences`): a swipe of the reply replays
 * it instead of losing it, later turns remember it, and the reply shows where it came from (#10825).
 */
/**
 * A Roleplay row that shows what the linked Conversation passed on, in the story where it happened (#10825). The row
 * is hidden from the model: the reply that uses the influence gets it in its prompt and keeps it in its history.
 */
export interface RoleplayStoryInfluence {
  influenceId: string;
  sourceChatId: string;
  sourceChatName: string | null;
  sourceMessageId: string | null;
  characterId: string | null;
  characterName: string | null;
  /** The source chat's cast when it was passed on: the chats that may read the card (#10961). */
  participantIds?: string[];
}

/** A saved id list as its own key, or nothing when the card predates it. */
function withIds<K extends string>(key: K, value: unknown): Partial<Record<K, string[]>> {
  if (!Array.isArray(value)) return {};
  return { [key]: value.filter((id): id is string => typeof id === "string" && !!id) } as Partial<Record<K, string[]>>;
}

export function getRoleplayStoryInfluence(extra: Record<string, unknown>): RoleplayStoryInfluence | null {
  const item = extra.roleplayStoryInfluence;
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  if (typeof record.influenceId !== "string" || typeof record.sourceChatId !== "string") return null;
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
  return {
    influenceId: record.influenceId,
    sourceChatId: record.sourceChatId,
    sourceChatName: text(record.sourceChatName),
    sourceMessageId: text(record.sourceMessageId),
    characterId: text(record.characterId),
    characterName: text(record.characterName),
    ...withIds("participantIds", record.participantIds),
  };
}

/**
 * A Roleplay row for a text the player sent with /dm (#10937). Its content is the text in the narrator's bracket form,
 * so the story's next turn reads it in history; the client shows it as a card that opens the chat it went to.
 */
export interface RoleplayPersonaDm {
  chatId: string;
  messageId: string;
  characterId: string | null;
  characterName: string;
  /** Sent to a 1:1 "DM with <name>" chat rather than the linked Conversation. */
  private: boolean;
  /** A text to everyone: the chat's cast when it was sent (#10961). */
  recipientIds?: string[];
}

export function getRoleplayPersonaDm(extra: Record<string, unknown>): RoleplayPersonaDm | null {
  const item = extra.roleplayPersonaDm;
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  if (typeof record.chatId !== "string" || typeof record.messageId !== "string") return null;
  if (typeof record.characterName !== "string" || !record.characterName.trim()) return null;
  return {
    chatId: record.chatId,
    messageId: record.messageId,
    characterId: typeof record.characterId === "string" && record.characterId ? record.characterId : null,
    characterName: record.characterName,
    private: record.private === true,
    ...withIds("recipientIds", record.recipientIds),
  };
}

/**
 * A Roleplay row for the reply to a player's /dm (#10961): the character's first answer in the chat the text went to,
 * back in the story as a "Text from <name>" card, so the narrator reads the real reply instead of inventing one.
 */
export interface RoleplayDmReply {
  /** The chat the reply was written in. */
  chatId: string;
  /** The reply there. */
  messageId: string;
  /** The player's text it answers, in the same chat. */
  personaDmMessageId: string;
  characterId: string | null;
  characterName: string;
  private: boolean;
  /** A Merged group's reply: the chat's cast when it was written. */
  participantIds?: string[];
}

export function getRoleplayDmReply(extra: Record<string, unknown>): RoleplayDmReply | null {
  const item = extra.roleplayDmReply;
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  if (
    typeof record.chatId !== "string" ||
    typeof record.messageId !== "string" ||
    typeof record.personaDmMessageId !== "string"
  )
    return null;
  if (typeof record.characterName !== "string" || !record.characterName.trim()) return null;
  return {
    chatId: record.chatId,
    messageId: record.messageId,
    personaDmMessageId: record.personaDmMessageId,
    characterId: typeof record.characterId === "string" && record.characterId ? record.characterId : null,
    characterName: record.characterName,
    private: record.private === true,
    ...withIds("participantIds", record.participantIds),
  };
}

/** The narrator's history text for a player's /dm, the same bracket form the character DMs use. */
export function formatRoleplayPersonaDmText(personaName: string, characterName: string, message: string): string {
  return `[Text message from ${personaName} to ${characterName}]\n${message}\n[End of text message]`;
}

/** The narrator's history text for a reply to a player's /dm (#10961). */
export function formatRoleplayDmReplyText(characterName: string, personaName: string, message: string): string {
  return `[Text message from ${characterName} to ${personaName}]\n${message}\n[End of text message]`;
}

/**
 * Who a /dm story row (or its reply) is from and to, as its first line saved them; null for other text. Pass the name
 * the card already knows (its character), so a name with " to " in it splits in the right place.
 */
export function readRoleplayTextEnvelope(
  content: string,
  known: { from?: string | null; to?: string | null } = {},
): { from: string; to: string } | null {
  const line = content.split("\n", 1)[0] ?? "";
  const prefix = "[Text message from ";
  if (!line.startsWith(prefix) || !line.endsWith("]")) return null;
  const inner = line.slice(prefix.length, -1);
  if (known.to && inner.endsWith(` to ${known.to}`)) {
    return { from: inner.slice(0, inner.length - known.to.length - 4), to: known.to };
  }
  if (known.from && inner.startsWith(`${known.from} to `)) {
    return { from: known.from, to: inner.slice(known.from.length + 4) };
  }
  const split = inner.lastIndexOf(" to ");
  return split > 0 ? { from: inner.slice(0, split), to: inner.slice(split + 4) } : null;
}

/** The text a /dm story row (or its reply) holds, without the bracket lines around it. */
export function readRoleplayPersonaDmText(content: string): string {
  const lines = content.split("\n");
  return lines.length >= 3 && /^\[Text message from .+\]$/u.test(lines[0]!) && lines.at(-1) === "[End of text message]"
    ? lines.slice(1, -1).join("\n")
    : content;
}

/**
 * Marks a Roleplay row that holds text messages from the story (`/dm`, its reply, the texts of a DM chat): a system row
 * Advanced Memory reads as story. Rows saved before #11157 don't have it, so their finished scenes aren't summarized
 * again.
 */
export const STORY_TEXT_ROW_EXTRA = { storyText: true } as const;

export function isStoryTextRow(extra: Record<string, unknown>): boolean {
  return extra.storyText === true;
}

/**
 * A Roleplay row with what was written in one of the story's DM chats since the last turn (#11157), shown as a "Texts
 * with Raven" card. Its content is a snapshot in the same bracket form as a single text.
 */
export interface RoleplayChatTexts {
  chatId: string;
  chatName: string | null;
  /** A "DM with <name>" chat rather than the linked Conversation. */
  private: boolean;
  /** The one character in the chat; null for a group. */
  characterId: string | null;
  characterName: string | null;
  /** When the last text it covers was written; a later row starts after it. */
  through: string | null;
}

export type RoleplayChatTextsExtra = typeof STORY_TEXT_ROW_EXTRA & { roleplayChatTexts: RoleplayChatTexts };

export function getRoleplayChatTexts(extra: Record<string, unknown>): RoleplayChatTexts | null {
  const item = extra.roleplayChatTexts;
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  if (typeof record.chatId !== "string") return null;
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
  return {
    chatId: record.chatId,
    chatName: text(record.chatName),
    private: record.private === true,
    characterId: text(record.characterId),
    characterName: text(record.characterName),
    through: text(record.through),
  };
}

const CHAT_TEXTS_END = "[End of text messages]";

/**
 * A chat's name in a history label. The seeded "Clean HTML (Outgoing Prompt)" regex runs on history, so a name it would
 * take for a tag, such as `<Night Owls>`, loses its angle brackets; any other name stays as it is.
 */
export function chatNameForHistory(name: string): string {
  return /<[/!]?[A-Za-z]/.test(name) ? name.replace(/[<>]/g, "") : name;
}

/** The narrator's history text for the texts of a DM chat. `lines` are already `[Speaker]: text`. */
export function formatRoleplayChatTexts(args: {
  personaName: string;
  characterName: string | null;
  chatName: string | null;
  lines: string[];
  /** Older new texts the row doesn't repeat. */
  leftOut: number;
}): string {
  const where = args.characterName
    ? `between ${args.personaName} and ${args.characterName}`
    : args.chatName
      ? `in the group chat "${chatNameForHistory(args.chatName)}"`
      : "in the group chat";
  return [
    `[Text messages ${where}]`,
    ...(args.leftOut > 0 ? [`(${args.leftOut} earlier left out)`] : []),
    ...args.lines,
    CHAT_TEXTS_END,
  ].join("\n");
}

/** The texts a DM chat's row holds, without the bracket lines around them and with plain `Speaker: text` lines. */
export function readRoleplayChatTexts(content: string): string {
  const lines = content.split("\n");
  const inner = lines[0]?.startsWith("[Text messages ") && lines.at(-1) === CHAT_TEXTS_END ? lines.slice(1, -1) : lines;
  return inner.map((line) => line.replace(/^\[([^\]]+)\]: /u, "$1: ")).join("\n");
}

/** A pending row from `ooc_influences` queued for the linked chat's next reply. */
export interface PendingInfluence {
  id: string;
  sourceChatId: string;
  targetChatId: string;
  content: string;
  anchorMessageId: string | null;
  consumed: string;
  createdAt: string;
}

export interface RoleplayConnectedInfluence {
  id: string;
  content: string;
  /** The linked Conversation it came from; null when it came from somewhere else, such as a package. */
  sourceChatId: string | null;
  sourceChatName: string | null;
  /** The Conversation message that sent it. */
  anchorMessageId: string | null;
  /** Who sent that message, as named when the influence was used. */
  characterName: string | null;
  /** Worded as in-world text messages when it was used, not as an out-of-character note. */
  inWorld: boolean;
  /** It came from a private chat, or from this group chat. Neither: a linked one-to-one chat, or used before #11182. */
  private?: boolean;
  groupName?: string;
}

const optionalText = (value: unknown) => (typeof value === "string" && value.length > 0 ? value : null);

export function getRoleplayConnectedInfluences(extra: Record<string, unknown>): RoleplayConnectedInfluence[] {
  if (!Array.isArray(extra.connectedInfluences)) return [];
  return extra.connectedInfluences.flatMap((item): RoleplayConnectedInfluence[] =>
    item && typeof item.id === "string" && typeof item.content === "string" && item.content.trim()
      ? [
          {
            id: item.id,
            content: item.content,
            sourceChatId: optionalText(item.sourceChatId),
            sourceChatName: optionalText(item.sourceChatName),
            anchorMessageId: optionalText(item.anchorMessageId),
            characterName: optionalText(item.characterName),
            inWorld: item.inWorld === true,
            ...(item.private === true ? { private: true } : {}),
            ...(optionalText(item.groupName) ? { groupName: item.groupName } : {}),
          },
        ]
      : [],
  );
}

/** An influence a Conversation message sent to its linked Roleplay (`extra.sentInfluences`), for its card. */
export interface ConversationSentInfluence {
  influenceId: string;
  targetChatId: string;
  targetChatName: string | null;
  content: string;
}

export function getConversationSentInfluences(extra: Record<string, unknown>): ConversationSentInfluence[] {
  if (!Array.isArray(extra.sentInfluences)) return [];
  return extra.sentInfluences.flatMap((item): ConversationSentInfluence[] =>
    item &&
    typeof item.influenceId === "string" &&
    typeof item.targetChatId === "string" &&
    typeof item.content === "string"
      ? [
          {
            influenceId: item.influenceId,
            targetChatId: item.targetChatId,
            targetChatName: optionalText(item.targetChatName),
            content: item.content,
          },
        ]
      : [],
  );
}

/** Direct messages this reply sent, as posted: the card shows them and the narrator's history remembers them. */
export function getRoleplayDirectMessages(extra: Record<string, unknown>) {
  return getRoleplayCommandActivity(extra).flatMap((activity, index) => {
    const { command, dm } = activity;
    return !activity.deleted &&
      !activity.error &&
      command.type === "dm" &&
      typeof command.message === "string" &&
      command.message.trim().length > 0 &&
      dm &&
      typeof dm.chatId === "string" &&
      dm.chatId.length > 0 &&
      typeof dm.messageId === "string" &&
      typeof dm.characterName === "string"
      ? [{ activity, index, command, dm }]
      : [];
  });
}

export function getRoleplayWhispers(extra: Record<string, unknown>) {
  return getRoleplayCommandActivity(extra).flatMap((activity, index) => {
    const { command, whisperRecipient: recipient } = activity;
    return !activity.deleted &&
      !activity.error &&
      command.type === "whisper" &&
      typeof command.character === "string" &&
      typeof command.text === "string" &&
      command.text.length > 0 &&
      command.text.length <= 16_000 &&
      recipient &&
      typeof recipient.id === "string" &&
      recipient.id.length > 0 &&
      (recipient.kind === "character" || recipient.kind === "persona")
      ? [{ activity, index, command, recipient }]
      : [];
  });
}

/** A message's masks that still count, by their place in its command activity. */
function getRoleplayMasks(activity: readonly RoleplayCommandActivity[]) {
  return activity.flatMap((item, index) =>
    !item.deleted &&
    !item.error &&
    item.command.type === "mask" &&
    typeof item.command.show === "string" &&
    item.command.show.length > 0 &&
    typeof item.command.truth === "string" &&
    item.command.truth.length > 0
      ? [{ activity: item, index, command: item.command }]
      : [],
  );
}

/** Two letters on either side of a phrase's edge: "man" is no phrase inside "woman". Only for scripts that space words. */
const INSIDE_WORD = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]{2}/u;

export type RoleplayMask = ReturnType<typeof getRoleplayMasks>[number] & { start: number; end: number };

/**
 * Where each mask's phrase stands in `text`, in reading order: at its saved place, else at the nearest same phrase no
 * other mask holds. A mask whose phrase is gone is left out. Of two masks on one place, the newer one has it.
 */
export function placeRoleplayMasks(text: string, activity: readonly RoleplayCommandActivity[]): RoleplayMask[] {
  const masks = getRoleplayMasks(activity);
  if (!masks.length) return [];
  const plain = toStraightQuotes(text);
  const placed: RoleplayMask[] = [];
  const free = (start: number, end: number) => !placed.some((other) => start < other.end && end > other.start);
  const waiting = masks.reverse().filter((mask) => {
    const phrase = toStraightQuotes(mask.command.show);
    let start = resolveRoleplayCommandContentOffset(text, mask.activity) ?? -1;
    // A generated reply's places are found by the trimmed text before them.
    while (start >= 0 && !plain.startsWith(phrase, start) && /\s/u.test(plain.charAt(start))) start++;
    const end = start + phrase.length;
    if (start < 0 || !plain.startsWith(phrase, start) || !free(start, end)) return true;
    placed.push({ ...mask, start, end });
    return false;
  });
  for (const mask of waiting) {
    const phrase = toStraightQuotes(mask.command.show);
    const near = resolveRoleplayCommandContentOffset(text, mask.activity) ?? mask.activity.contentOffset ?? 0;
    let best = -1;
    for (let at = plain.indexOf(phrase); at >= 0; at = plain.indexOf(phrase, at + 1)) {
      const end = at + phrase.length;
      const inWord =
        INSIDE_WORD.test(plain.slice(Math.max(0, at - 1), at + 1)) || INSIDE_WORD.test(plain.slice(end - 1, end + 1));
      if (inWord || !free(at, end)) continue;
      if (best < 0 || Math.abs(at - near) < Math.abs(best - near)) best = at;
    }
    if (best >= 0) placed.push({ ...mask, start: best, end: best + phrase.length });
  }
  return placed.sort((a, b) => a.start - b.start);
}

/** Save each mask where its phrase now stands in `text`, and remove the ones whose phrase is gone. */
export function settleRoleplayMasks(
  text: string,
  activity: readonly RoleplayCommandActivity[],
): RoleplayCommandActivity[] {
  const starts = new Map(placeRoleplayMasks(text, activity).map((mask) => [mask.index, mask.start]));
  const removed = new Set(getRoleplayMasks(activity).flatMap(({ index }) => (starts.has(index) ? [] : [index])));
  return activity.map((item, index) => {
    // Kept as a deleted record: pictures and other results name their command by its place in this list.
    if (removed.has(index)) return { ...item, deleted: true };
    const start = starts.get(index);
    if (start === undefined || resolveRoleplayCommandContentOffset(text, item) === start) return item;
    const { originalContentOffset: _offset, originalContentAnchor: _anchor, ...rest } = item;
    return {
      ...rest,
      contentOffset: start,
      contentAnchor: start === 0 ? text.slice(0, 80) : text.slice(Math.max(0, start - 80), start),
    };
  });
}

/** Where a saved offset and anchor place an inline result in this text, or null when they no longer do. */
function resolveContentOffset(text: string, expected: unknown, savedAnchor: unknown, search: boolean): number | null {
  if (
    typeof expected !== "number" ||
    !Number.isSafeInteger(expected) ||
    expected < 0 ||
    typeof savedAnchor !== "string" ||
    !savedAnchor
  )
    return null;
  // Saving an edit can change the quote style without moving any text.
  const anchor = toStraightQuotes(savedAnchor);
  const plain = toStraightQuotes(text);
  const current =
    expected === 0 ? plain.slice(0, anchor.length) : plain.slice(Math.max(0, expected - anchor.length), expected);
  if (expected <= plain.length && current === anchor) return expected;
  if (!search) return null;
  const index = plain.indexOf(anchor);
  return index >= 0 && index === plain.lastIndexOf(anchor) ? index + (expected === 0 ? 0 : anchor.length) : null;
}

/**
 * A saved anchor still in its place wins over one found elsewhere in the text, and the original place wins over a
 * later one.
 */
function resolveRoleplayCommandContentOffset(
  text: string,
  item: RoleplayCommandActivity,
  search = true,
): number | null {
  const resolve = (searching: boolean) =>
    resolveContentOffset(text, item.originalContentOffset, item.originalContentAnchor, searching) ??
    resolveContentOffset(text, item.contentOffset, item.contentAnchor, searching);
  return resolve(false) ?? (search ? resolve(true) : null);
}

/** Keep an inline result near its original text after edits; ambiguous anchors fall back to the end. */
export function getRoleplayCommandContentOffset(text: string, item: RoleplayCommandActivity): number {
  return resolveRoleplayCommandContentOffset(text, item) ?? text.length;
}

/**
 * Move inline results whose saved text an edit changed. Text before or after the changed part keeps them in
 * place; inside it, they follow unchanged text right before or after them that appears once. Results the new
 * text still places, or that the old text did not, stay as they are, so they show where they did before.
 */
export function reanchorRoleplayCommandActivity(
  before: string,
  after: string,
  activity: readonly RoleplayCommandActivity[],
): RoleplayCommandActivity[] {
  const [left, right] = [toStraightQuotes(before), toStraightQuotes(after)];
  let start = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) start++;
  let end = 0;
  while (
    end < left.length - start &&
    end < right.length - start &&
    left[left.length - 1 - end] === right[right.length - 1 - end]
  )
    end++;
  const once = (text: string, part: string) => {
    const index = part ? text.indexOf(part) : -1;
    return index >= 0 && index === text.lastIndexOf(part) ? index : -1;
  };
  const moveOnce = (part: string) => (once(left, part) >= 0 ? once(right, part) : -1);
  return activity.map((item) => {
    if (typeof item.contentOffset !== "number" || resolveRoleplayCommandContentOffset(after, item, false) !== null)
      return item;
    const offset = resolveRoleplayCommandContentOffset(before, item);
    if (offset === null) return item;
    // Unchanged text before or after the result places it exactly; elsewhere, a match of its anchor comes first.
    let moved = offset <= start ? offset : offset >= before.length - end ? after.length - (before.length - offset) : -1;
    if (moved < 0 && resolveRoleplayCommandContentOffset(after, item) !== null) return item;
    for (const size of [80, 40, 20]) {
      if (moved >= 0) break;
      const prior = left.slice(Math.max(0, offset - size), offset);
      const priorIndex = moveOnce(prior);
      moved = priorIndex >= 0 ? priorIndex + prior.length : moveOnce(left.slice(offset, offset + size));
    }
    if (moved < 0) return item;
    return {
      ...item,
      contentOffset: moved,
      contentAnchor: moved === 0 ? after.slice(0, 80) : after.slice(Math.max(0, moved - 80), moved),
      originalContentOffset: item.originalContentOffset ?? item.contentOffset,
      originalContentAnchor: item.originalContentAnchor ?? item.contentAnchor,
    };
  });
}

export const ROLEPLAY_COMMAND_NOTICE_DISPLAY_MODES = ["show", "collapse", "hide"] as const;
export type RoleplayCommandNoticeDisplay = (typeof ROLEPLAY_COMMAND_NOTICE_DISPLAY_MODES)[number];

export function getRoleplayCommandNoticeDisplay(
  metadata: Record<string, unknown> | null | undefined,
): RoleplayCommandNoticeDisplay {
  const value = metadata?.roleplayCommandNoticeDisplay;
  return value === "collapse" || value === "hide" ? value : "show";
}

/** How a masked phrase looks in the message: as any other text, or marked so that its truth can be opened. */
export const ROLEPLAY_MASK_DISPLAY_MODES = ["hidden", "spoiler"] as const;
export type RoleplayMaskDisplay = (typeof ROLEPLAY_MASK_DISPLAY_MODES)[number];

export function getRoleplayMaskDisplay(metadata: Record<string, unknown> | null | undefined): RoleplayMaskDisplay {
  return metadata?.roleplayMaskDisplay === "spoiler" ? "spoiler" : "hidden";
}

/** Where a [sound] cue's clip comes from. The library is searched first in both. */
export const ROLEPLAY_SOUND_SOURCES = ["library_then_generate", "library"] as const;
export type RoleplaySoundSource = (typeof ROLEPLAY_SOUND_SOURCES)[number];

export function getRoleplaySoundSource(metadata: Record<string, unknown> | null | undefined): RoleplaySoundSource {
  return metadata?.roleplaySoundSource === "library" ? "library" : "library_then_generate";
}

export interface RoleplayCommandNoticeVisibility {
  /** Indices into `activity` that should render as command notice boxes. */
  noticeIndices: number[];
  /** Whether `noticeIndices` should be grouped inside a single expandable wrapper. */
  collapsed: boolean;
  /** Whether the collapsed wrapper should start expanded (e.g. a failed private tag). */
  startExpanded: boolean;
}

export function getRoleplayCommandNoticeVisibility(
  activity: readonly RoleplayCommandActivity[],
  display: RoleplayCommandNoticeDisplay,
): RoleplayCommandNoticeVisibility {
  const noticeIndices: number[] = [];
  for (let index = 0; index < activity.length; index++) {
    const item = activity[index];
    if (!item) continue;
    // A whisper has its own card, and nothing on screen may tell that a mask was used.
    if ((item.command.type === "whisper" || item.command.type === "mask") && !item.error) continue;
    if (display === "hide" && !item.error) continue;
    noticeIndices.push(index);
  }
  const collapsed = display === "collapse" && noticeIndices.length > 1;
  const startExpanded =
    collapsed &&
    noticeIndices.some((index) => {
      const item = activity[index];
      return !!item?.error && ["whisper", "notes", "mask"].includes(item.command.type);
    });
  return { noticeIndices, collapsed, startExpanded };
}

export function roleplayCommandsEnabled(metadata: Record<string, unknown>): boolean {
  // Preserve an existing explicit DM opt-in. New chats have no enabled commands.
  return (
    metadata.roleplayCommandsEnabled === true ||
    (metadata.roleplayCommandsEnabled === undefined && metadata.roleplayDmCommandsEnabled === true)
  );
}

export function isRoleplayCommandEnabled(metadata: Record<string, unknown>, key: RoleplayCommandKey): boolean {
  if (!roleplayCommandsEnabled(metadata)) return false;
  const toggles = metadata.roleplayCommandToggles;
  if (toggles && typeof toggles === "object" && !Array.isArray(toggles)) {
    const value = (toggles as Record<string, unknown>)[key];
    if (typeof value === "boolean") return value;
  }
  return key === "dm" && metadata.roleplayDmCommandsEnabled === true;
}

/** A narrator-only command needs an unambiguous, current participant as its caller. */
export function isRoleplayCommandAllowed(
  metadata: Record<string, unknown>,
  key: RoleplayCommandKey,
  characterId: string | null | undefined,
): boolean {
  if (!isRoleplayCommandEnabled(metadata, key)) return false;
  if (
    (key === "roll" && metadata.roleplayRollAudience === "narrator") ||
    (key === "combat" && metadata.roleplayCombatAudience === "narrator") ||
    (key === "document" && metadata.roleplayDocumentAudience === "narrator") ||
    (key === "whisper" && metadata.roleplayWhisperAudience === "narrator") ||
    (key === "mask" && metadata.roleplayMaskAudience === "narrator")
  ) {
    if (!characterId || characterId !== metadata.roleplayCommandNarratorId) return false;
  }
  if (key === "music" && metadata.enableAgents !== true) return false;
  if (key === "illustrate" || key === "combat" || key === "music") {
    return (
      Array.isArray(metadata.activeAgentIds) &&
      metadata.activeAgentIds.includes(key === "illustrate" ? "illustrator" : key === "music" ? "spotify" : "combat")
    );
  }
  return true;
}
