// Chat rows as the chat routes read and answer them: stored JSON columns, response shapes and the chat list.
import { maskChatMetadataSecrets } from "../../utils/stored-secrets.js";
import { BUILT_IN_AGENT_MANIFESTS, chatModeSchema, type GameNpc } from "@marinara-engine/shared";
import type { createChatsStorage } from "../storage/chats.storage.js";
import { sanitizeGameNpcAvatarUrls } from "../game/npc-avatar-utils.js";
import { isRecord } from "../../utils/large-json.js";

export type ChatsStorage = ReturnType<typeof createChatsStorage>;

export function parseSnapshotJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function parseChatMetadata(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return isRecord(raw) ? raw : {};
}

export function isUsableTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(new Date(value).getTime());
}

function sanitizeChatGameNpcAvatars<T extends { metadata?: unknown }>(chat: T): T {
  const metadata = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
  if (!metadata || typeof metadata !== "object") return chat;
  const gameNpcs = Array.isArray((metadata as Record<string, unknown>).gameNpcs)
    ? ((metadata as Record<string, unknown>).gameNpcs as GameNpc[])
    : null;
  if (!gameNpcs) return chat;
  const sanitizedNpcs = sanitizeGameNpcAvatarUrls(gameNpcs);
  if (sanitizedNpcs === gameNpcs) return chat;
  const sanitizedMetadata = { ...(metadata as Record<string, unknown>), gameNpcs: sanitizedNpcs };
  return {
    ...chat,
    metadata: typeof chat.metadata === "string" ? JSON.stringify(sanitizedMetadata) : sanitizedMetadata,
  };
}

/** Convert storage-encoded chat JSON columns to the shared public Chat shape. */
export function normalizeChatForResponse<T extends { metadata?: unknown; characterIds?: unknown }>(chat: T) {
  return sanitizeChatGameNpcAvatars({
    ...chat,
    characterIds: resolveChatCharacterIds(chat.characterIds),
    personaCharacterId: (chat as T & { personaCharacterId?: string | null }).personaCharacterId ?? null,
    // Saved keys and the Discord webhook stay on the server: responses say only that one is saved.
    metadata: maskChatMetadataSecrets(parseChatMetadata(chat.metadata)),
  });
}

/**
 * Metadata keys the app's chat list (`GET /chats?view=list`) leaves out (#10579). Each can run to hundreds of KB on
 * a long chat (one chat's summaries were 609 KB of a 755 KB list), and the app refetches its list after ordinary
 * actions. Plain `GET /chats` keeps complete metadata (#8486), and `GET /chats/:id` returns them too.
 */
export const CHAT_LIST_OMITTED_METADATA_KEYS = [
  "summaryEntries",
  "summary",
  "archivedCharacterSnapshots",
  "spatialSharedWorldLink",
] as const;

export function omitChatListMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const listed = { ...metadata };
  for (const key of CHAT_LIST_OMITTED_METADATA_KEYS) delete listed[key];
  return listed;
}

export type ChatListQuery = { limit?: string; before?: string; view?: string; mode?: string };

/** `before` must match the stored `updatedAt` form (ISO, UTC), since pages compare the strings. */
export function chatListQueryError(query: ChatListQuery): string | null {
  if (query.limit !== undefined && !/^[1-9]\d{0,5}$/.test(query.limit)) return "limit must be a whole number from 1";
  if (query.view !== undefined && query.view !== "list") return "view must be list";
  // A repeated `mode` parses as an array: one comma-separated value is the only form.
  const { mode } = query;
  if (
    mode !== undefined &&
    (typeof mode !== "string" || !mode.split(",").every((each) => chatModeSchema.safeParse(each).success))
  ) {
    return "mode must list conversation, roleplay or game";
  }
  const { before } = query;
  if (before !== undefined && (Number.isNaN(Date.parse(before)) || new Date(before).toISOString() !== before)) {
    return "before must be an ISO timestamp";
  }
  return null;
}

/**
 * One page of the chat list, newest activity first. `before` is the `updatedAt` of the last chat
 * on the previous page. A page never splits chats that share one `updatedAt` (bulk imports do), so
 * the next page cannot skip them; such a page can run past `limit`.
 */
export function pageChatList<T extends { updatedAt: string }>(
  chats: T[],
  query: { limit?: string; before?: string },
): T[] {
  const limit = Number.parseInt(query.limit ?? "", 10);
  const before = query.before;
  const older = before ? chats.filter((chat) => chat.updatedAt < before) : chats;
  if (!(limit > 0) || older.length <= limit) return older;
  let end = limit;
  while (end < older.length && older[end]!.updatedAt === older[end - 1]!.updatedAt) end++;
  return older.slice(0, end);
}

/** `GET /chats?mode=roleplay,game`: only chats in these modes, in the list's order. No `mode` keeps every chat. */
export function filterChatModes<T extends { mode: string }>(chats: T[], mode: string | undefined): T[] {
  if (mode === undefined) return chats;
  const modes = new Set(mode.split(","));
  return chats.filter((chat) => modes.has(chat.mode));
}

export const CHAT_COUNT_GROUPS = ["mode", "package", "character"] as const;
export type ChatCountGroup = (typeof CHAT_COUNT_GROUPS)[number];

export function isChatCountGroup(value: unknown): value is ChatCountGroup {
  return CHAT_COUNT_GROUPS.includes(value as ChatCountGroup);
}

/**
 * How many listed chats fall in each group, for screens that only need a number (`GET /chats/counts`): per chat
 * mode, per cast member, or per agent package a chat runs. A chat counts for a package only with agents on, and once
 * however many of the package's agents it runs; an agent no package owns counts under its own id.
 */
export function countChats(
  chats: Array<{ mode: string; characterIds?: unknown; metadata?: unknown }>,
  by: ChatCountGroup,
): Record<string, number> {
  const counts = new Map<string, number>();
  const add = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
  const packageByAgent = new Map(
    by === "package"
      ? BUILT_IN_AGENT_MANIFESTS.flatMap((agent) => (agent.packageId ? [[agent.id, agent.packageId] as const] : []))
      : [],
  );
  for (const chat of chats) {
    if (by === "mode") {
      add(chat.mode);
    } else if (by === "character") {
      for (const id of new Set(resolveChatCharacterIds(chat.characterIds))) add(id);
    } else {
      const metadata = parseChatMetadata(chat.metadata);
      if (metadata.enableAgents !== true || !Array.isArray(metadata.activeAgentIds)) continue;
      const packageIds = new Set(
        metadata.activeAgentIds
          .filter((id): id is string => typeof id === "string")
          .map((id) => packageByAgent.get(id) ?? id),
      );
      for (const id of packageIds) add(id);
    }
  }
  return Object.fromEntries(counts);
}

export function resolveChatCharacterIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

type EntryStateOverrides = Record<string, { ephemeral?: number | null; enabled?: boolean }>;

export function resolveEntryStateOverrides(value: unknown): EntryStateOverrides | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;

  const overrides: EntryStateOverrides = {};
  for (const [entryId, override] of Object.entries(value)) {
    if (typeof override !== "object" || override === null || Array.isArray(override)) return undefined;
    const { ephemeral, enabled } = override as Record<string, unknown>;
    if (ephemeral !== undefined && ephemeral !== null && typeof ephemeral !== "number") return undefined;
    if (enabled !== undefined && typeof enabled !== "boolean") return undefined;
    overrides[entryId] = {
      ...(ephemeral !== undefined ? { ephemeral } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
    };
  }

  return overrides;
}

/** Mari's continuity snapshot is prompt-only (her run reads it from storage; the client never does). It was
 *  ~30 % of a long Mari thread's bytes on every load, so the message list leaves it out. Storage is unchanged. */
export function withoutPromptOnlyExtra<T extends { extra?: unknown }>(rows: T[]): T[] {
  return rows.map((row) => {
    const raw = row.extra;
    if (typeof raw === "string" && !raw.includes('"mariWorkspaceContinuity"')) return row;
    let extra: unknown = raw;
    if (typeof raw === "string") {
      try {
        extra = JSON.parse(raw);
      } catch {
        return row;
      }
    }
    if (!extra || typeof extra !== "object" || !("mariWorkspaceContinuity" in extra)) return row;
    const { mariWorkspaceContinuity: _promptOnly, ...rest } = extra as Record<string, unknown>;
    return { ...row, extra: typeof raw === "string" ? JSON.stringify(rest) : rest };
  });
}
