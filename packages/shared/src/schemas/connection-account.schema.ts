import { z } from "zod";
import { apiProviderSchema, connectionIconSchema, connectionModelIdSchema } from "./connection.schema.js";
import { partialInput } from "../utils/zod-input.js";
import type { ConnectionBilling } from "../constants/model-lists.js";
import type { ConnectionBalanceSource } from "../constants/connection-balance.js";
import { isChatProvider } from "../constants/providers.js";

// One account may hold BOTH chat and image/media Models sharing one key,
// so `provider` is the credential vendor/service and nothing here assumes a single Model type.
const accountFields = {
  baseUrl: z.string().url().or(z.literal("")).default(""),
  apiKey: z.string().default(""),
  /** NanoGPT: the usage-only management token. LinkAPI: the dashboard access token for the account balance. */
  managementToken: z.string().default(""),
  /** LinkAPI: the dashboard user id, sent as `New-Api-User` with the access token. Digits only; "" clears it. */
  balanceUserId: z
    .string()
    .trim()
    .regex(/^\d{0,20}$/)
    .default(""),
  showUsageWidget: z.boolean().default(false),
  showUsageFiveHour: z.boolean().default(true),
  showUsageWeekly: z.boolean().default(true),
  treatAsLocalEndpoint: z.boolean().default(false),
  enabled: z.boolean().default(true),
  maxRequestsPerMinute: z.number().int().min(1).max(600).nullable().default(null),
  maxParallelJobs: z.number().int().min(1).max(16).nullable().default(null),
  /** Picture choice; any change clears the uploaded image (upload goes through `POST /:id/image`). */
  icon: connectionIconSchema.default(null),
};

export const createConnectionAccountSchema = z.object({
  name: z.string().min(1).max(200),
  provider: apiProviderSchema,
  ...accountFields,
});

/** `provider` is immutable after create, so it is not part of the update shape. */
export const updateConnectionAccountSchema = partialInput(
  z.object({ name: z.string().min(1).max(200), ...accountFields }),
);

/** `PUT /connection-accounts/:id/usage-keys/:upstream`: link a Connection of the upstream, or a usage-only key. */
export const connectionUsageKeySchema = z.union([
  z.object({ accountId: z.string().trim().min(1).max(200) }).strict(),
  z.object({ key: z.string().trim().min(1).max(1000) }).strict(),
]);

export type CreateConnectionAccountInput = z.infer<typeof createConnectionAccountSchema>;
export type UpdateConnectionAccountInput = z.infer<typeof updateConnectionAccountSchema>;

export type ConnectionAccountState = "ok" | "off" | "needs_key";

/** Account as the list endpoint returns it: secrets masked. */
export interface ConnectionAccountListItem {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  hasApiKey: boolean;
  /** A key was saved, and this iPhone cannot read it: the person has to enter it again. Left out everywhere else. */
  keyLost?: true;
  apiKeyLast4: string;
  hasManagementToken: boolean;
  /** LinkAPI: the dashboard user id for the account balance ("" when not set). */
  balanceUserId: string;
  showUsageWidget: boolean;
  showUsageFiveHour: boolean;
  showUsageWeekly: boolean;
  treatAsLocalEndpoint: boolean;
  /**
   * The server can answer with whatever model it has loaded (a local or self-hosted engine, or the Grok CLI), so a
   * chat Model of this Connection may leave its model empty: the "Default" model. Its requests send no model id.
   */
  loadedModel: boolean;
  enabled: boolean;
  maxRequestsPerMinute: number | null;
  maxParallelJobs: number | null;
  /** Picture: `icon` (brand/letters) or an uploaded `imagePath`; both null = the service logo. */
  icon: string | null;
  imagePath: string | null;
  /** The Connections folder the account card sits in; null = the folder of its first Model (cards from before #10799). */
  folderId: string | null;
  /** When the card's folder was chosen (#10799); null on cards that never had one chosen. */
  folderSetAt: string | null;
  /** "plan" for plan services (Arli, subscriptions), "free" for Horde/Pollinations, else null. */
  billing: ConnectionBilling;
  /** Where this Connection's own balance comes from, or null. */
  balanceSource: ConnectionBalanceSource | null;
  /** Per "via X" upstream: a linked Connection, or whether a usage-only key is saved. Keys never leave the server. */
  usageKeys: Record<string, { accountId?: string; hasKey: boolean }>;
  profileImportReviewRequired: boolean;
  modelCount: number;
  state: ConnectionAccountState;
  /**
   * Its server gave no answer to the last model list fetch, since `since`: `not_found` (the address does not
   * resolve, such as an expired tunnel), `refused`, `timeout` or `unreachable`. Absent once a fetch succeeds.
   */
  unreachable?: { reason: "not_found" | "refused" | "timeout" | "unreachable"; since: string };
  createdAt: string;
  updatedAt: string;
}

/**
 * A chat row with no model id is its account's catalog anchor, not a model of its own, unless the account's server
 * answers with the model it has loaded (`loadedModel`): then it is that Connection's Default model. Lists skip anchors.
 */
export function isAccountCatalogAnchor(
  row: { provider?: string | null; model?: string | null },
  loadedModel: boolean,
): boolean {
  return isChatProvider(row.provider ?? "") && !row.model?.trim() && !loadedModel;
}

/**
 * The folder an account card sits in (#10799): its own folder, else the folder of its first Model by sort order (cards
 * whose folder was never chosen). A card moved to "no folder" has `folderSetAt`, so a Model filed apart can't pull it. New and moved-in Models take this folder, so the card never follows a stray Model.
 * `rows` are the Models the card lists: without catalog anchors (`isAccountCatalogAnchor`), as the panel shows them.
 */
export function connectionAccountFolder(
  account: { folderId?: string | null; folderSetAt?: string | null },
  rows: readonly { id: string; folderId?: string | null; sortOrder?: number | null }[],
): string | null {
  if (account.folderId || account.folderSetAt) return account.folderId ?? null;
  const rank = (value: number | null | undefined) => (Number.isFinite(value) ? value! : Number.MAX_SAFE_INTEGER);
  return (
    [...rows].sort((a, b) => rank(a.sortOrder) - rank(b.sortOrder) || a.id.localeCompare(b.id))[0]?.folderId ?? null
  );
}

/**
 * A chat's model choice. Without `model`: the saved Model `connectionId` as it is. With `model`: a catalog model
 * run on that Model's Connection for this chat only. No row is created; the chat keeps
 * the catalog limits, and every other setting is the neutral default.
 */
export const chatModelChoiceSchema = z.object({
  connectionId: z.string().trim().min(1).max(200),
  model: connectionModelIdSchema.optional(),
  name: z.string().trim().min(1).max(200).optional(),
  maxContext: z.number().int().min(1).optional(),
  maxTokensOverride: z.number().int().min(1).optional(),
});
export type ChatModelChoice = z.infer<typeof chatModelChoiceSchema>;

/** The body of a chat's model pick: a choice, or `connectionId: null` to drop the chat's own pick and follow Main. */
export const chatModelPickSchema = z.union([chatModelChoiceSchema, z.object({ connectionId: z.null() }).strict()]);
export type ChatModelPick = z.infer<typeof chatModelPickSchema>;

/** Chat metadata keys: the current per-chat catalog pick, and the chat's last two choices (newest first). */
export const CHAT_MODEL_OVERRIDE_KEY = "modelOverride";
export const CHAT_RECENT_MODELS_KEY = "recentModels";
export const CHAT_RECENT_MODELS_LIMIT = 2;
/** Set when the user chose "Use default": the chat has no Model of its own and answers through Main, silently. */
export const CHAT_FOLLOWS_MAIN_KEY = "followsMainModel";
/**
 * #9126: set (with the Model's name) when the reference sweep cleared a chat's Model because that Model was deleted.
 * It tells a chat whose Model is gone from one that never had a Model, which are otherwise identical (no
 * connectionId, no follows-Main choice). A clean "Use default" PATCH clears it.
 */
export const CHAT_MODEL_DELETED_KEY = "deletedModel";

export type ChatModelOverride = ChatModelChoice & { model: string };

function chatMetadataRecord(metadata: unknown): Record<string, unknown> {
  if (metadata && typeof metadata === "object") return metadata as Record<string, unknown>;
  if (typeof metadata !== "string" || !metadata) return {};
  try {
    const parsed = JSON.parse(metadata) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * The chat's catalog pick, only while it still belongs to the chat's Model: any other way of setting the chat's
 * Model (a preset, an import that changed the id) leaves a stale pick that is
 * ignored.
 */
export function readChatModelOverride(chat: {
  connectionId?: string | null;
  metadata?: unknown;
}): ChatModelOverride | null {
  const parsed = chatModelChoiceSchema.safeParse(chatMetadataRecord(chat.metadata)[CHAT_MODEL_OVERRIDE_KEY]);
  if (!parsed.success || !parsed.data.model || parsed.data.connectionId !== chat.connectionId) return null;
  return parsed.data as ChatModelOverride;
}

/** The chat's last choices, newest first; malformed entries are dropped. */
export function readChatRecentModels(chat: { metadata?: unknown }): ChatModelChoice[] {
  const stored = chatMetadataRecord(chat.metadata)[CHAT_RECENT_MODELS_KEY];
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((entry) => {
    const parsed = chatModelChoiceSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/** The chat follows the Main default by choice, not because its Model was deleted. */
export function readChatFollowsMain(chat: { connectionId?: string | null; metadata?: unknown }): boolean {
  return !chat.connectionId && chatMetadataRecord(chat.metadata)[CHAT_FOLLOWS_MAIN_KEY] === true;
}

/**
 * #9126: the Model that was deleted out from under this chat, or null. Only a chat with no Model of its own can carry
 * one: the marker is only read while `connectionId` is empty.
 */
export function readChatDeletedModel(chat: { connectionId?: string | null; metadata?: unknown }): string | null {
  if (chat.connectionId) return null;
  const stored = chatMetadataRecord(chat.metadata)[CHAT_MODEL_DELETED_KEY];
  const name = typeof stored === "string" ? stored.trim() : "";
  return name || null;
}

/**
 * An automatic Connection name with the key's last 4 ("OpenAI · …a1b2"), for when another Connection of the same
 * provider exists. Short keys would be mostly revealed, so they add nothing.
 */
export function withKeyTail(label: string, apiKey: string | null | undefined): string {
  const key = apiKey?.trim() ?? "";
  return key.length >= 8 ? `${label} · …${key.slice(-4)}` : label;
}
