// "Roleplay counts as time together" (#10811). A Conversation chat can follow the Roleplay or Game it is linked to, or
// the Roleplay a DM thread came from. This module answers "which chat does this Conversation follow?" and "when were you last there?".
// The second part of the feature (story date and time in the prompt) reads its clock through the same source.

/** Chat metadata key for the Connected Chats switch "Roleplay counts as time together". Off unless exactly `true`. */
export const FOLLOW_LINKED_STORY_TIME_KEY = "conversationFollowRoleplayTime";

type ChatLike = { mode?: string | null; connectedChatId?: string | null };

export type StoryClockSourceRow = {
  id: string;
  mode?: string | null;
  name?: string | null;
  lastMessageAt?: string | null;
};

export type StoryClockSource = {
  chatId: string;
  mode: "roleplay" | "game";
  name: string;
  /** "connected": the Connected Chats link. "dm-origin": the Roleplay a DM thread came from (clock only). */
  link: "connected" | "dm-origin";
  lastMessageAt: string | null;
};

function isStoryMode(mode: unknown): mode is "roleplay" | "game" {
  return mode === "roleplay" || mode === "game";
}

/** True when the switch is on and the chat has a link it could follow. Sync, for prompt wording. */
export function chatFollowsLinkedStoryTime(chat: ChatLike, meta: Record<string, unknown>): boolean {
  if (chat.mode !== "conversation" || meta[FOLLOW_LINKED_STORY_TIME_KEY] !== true) return false;
  return Boolean(chat.connectedChatId) || typeof meta.dmOriginChatId === "string";
}

/**
 * For a Roleplay's prompt: its linked Conversation follows this Roleplay's time, so that chat is in-world DMs with the
 * same characters, not an out-of-character one. `metadata` may be the stored JSON string.
 */
export function linkedConversationFollowsRoleplayTime(
  conversation: ChatLike & { metadata?: unknown },
  roleplayChatId: string,
): boolean {
  // The Connected Chats link wins over a DM origin, so the Conversation must link back to this Roleplay.
  if (conversation.connectedChatId !== roleplayChatId) return false;
  let meta: unknown = conversation.metadata;
  if (typeof meta === "string") {
    try {
      meta = JSON.parse(meta);
    } catch {
      return false;
    }
  }
  if (!meta || typeof meta !== "object") return false;
  return chatFollowsLinkedStoryTime(conversation, meta as Record<string, unknown>);
}

/**
 * The chat whose time this Conversation follows, or null. The Connected Chats link wins over a DM thread's origin.
 * A missing or deleted source, or one that is not a Roleplay or Game chat, means real time.
 */
export async function resolveStoryClockSource(
  chat: ChatLike,
  meta: Record<string, unknown>,
  store: { getById(id: string): Promise<StoryClockSourceRow | null | undefined> },
): Promise<StoryClockSource | null> {
  if (!chatFollowsLinkedStoryTime(chat, meta)) return null;
  const candidates: Array<{ id: string; link: StoryClockSource["link"] }> = [];
  if (chat.connectedChatId) candidates.push({ id: chat.connectedChatId, link: "connected" });
  if (typeof meta.dmOriginChatId === "string") candidates.push({ id: meta.dmOriginChatId, link: "dm-origin" });
  for (const candidate of candidates) {
    const row = await store.getById(candidate.id);
    if (!row || !isStoryMode(row.mode)) continue;
    return {
      chatId: row.id,
      mode: row.mode,
      name: row.name ?? "",
      link: candidate.link,
      lastMessageAt: row.lastMessageAt ?? null,
    };
  }
  return null;
}

// Contact in the followed chat, cached per source chat and keyed by its lastMessageAt. Autonomous checks run every
// 30-60 s and must not load a Roleplay's transcript each time (#5592); the lookups run again only after a message
// there was added, edited away or deleted, which moves lastMessageAt.
type ContactCacheEntry = {
  lastMessageAt: string | null;
  userContactAt?: number;
  lastContactByCharacter?: Record<string, string>;
};
const contactCache = new Map<string, ContactCacheEntry>();

function cacheEntryFor(source: StoryClockSource): ContactCacheEntry {
  const cached = contactCache.get(source.chatId);
  // A legacy row without lastMessageAt can't tell when it changed, so it is never served from the cache.
  if (cached && source.lastMessageAt !== null && cached.lastMessageAt === source.lastMessageAt) return cached;
  const fresh: ContactCacheEntry = { lastMessageAt: source.lastMessageAt };
  contactCache.set(source.chatId, fresh);
  return fresh;
}

/** When the user last wrote in the followed chat, in ms (0 when never). */
export async function readFollowedChatUserContactAt(
  source: StoryClockSource,
  store: { latestUserMessageAt(chatId: string): Promise<string | null> },
): Promise<number> {
  const entry = cacheEntryFor(source);
  if (entry.userContactAt === undefined) {
    const latest = await store.latestUserMessageAt(source.chatId);
    const parsed = latest ? Date.parse(latest) : NaN;
    entry.userContactAt = Number.isFinite(parsed) ? parsed : 0;
  }
  return entry.userContactAt;
}

/** Each character's latest message in the followed chat (ISO), for the presence card's Last contact. */
export async function readFollowedChatLastContact(
  source: StoryClockSource,
  store: { lastContactByCharacter(chatId: string): Promise<Record<string, string>> },
): Promise<Record<string, string>> {
  const entry = cacheEntryFor(source);
  if (!entry.lastContactByCharacter) entry.lastContactByCharacter = await store.lastContactByCharacter(source.chatId);
  return entry.lastContactByCharacter;
}

/** The later of two contact maps per character. ISO timestamps compare chronologically as text. */
export function mergeLastContact(
  own: Record<string, string>,
  followed: Record<string, string>,
  characterIds: readonly string[],
): Record<string, string> {
  const merged = { ...own };
  for (const characterId of characterIds) {
    const other = followed[characterId];
    if (other && (!merged[characterId] || other > merged[characterId]!)) merged[characterId] = other;
  }
  return merged;
}

/** Test seam. */
export function clearStoryClockContactCache(): void {
  contactCache.clear();
}
