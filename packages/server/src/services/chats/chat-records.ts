// Chat rows as the chat routes read and answer them: stored JSON columns, response shapes and the chat list.
import { maskChatMetadataSecrets } from "../../utils/stored-secrets.js";
import type { GameNpc } from "@marinara-engine/shared";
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

/** `before` must match the stored `updatedAt` form (ISO, UTC), since pages compare the strings. */
export function chatListQueryError(query: { limit?: string; before?: string; view?: string }): string | null {
  if (query.limit !== undefined && !/^[1-9]\d{0,5}$/.test(query.limit)) return "limit must be a whole number from 1";
  if (query.view !== undefined && query.view !== "list") return "view must be list";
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
