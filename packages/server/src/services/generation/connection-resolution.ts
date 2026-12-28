// Resolve a chat's Model: its per-chat catalog pick, and the fallback when its Model cannot answer
import {
  DEFAULT_CONNECTION_MAX_CONTEXT,
  readChatDeletedModel,
  readChatFollowsMain,
  readChatModelOverride,
  type ChatModelOverride,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { asksPermission } from "../connections/provider-permission.js";
import type { createConnectionsStorage } from "../storage/connections.storage.js";
import { notifyGenerationFallback, type GenerationFallbackNotifier } from "./fallback-notification.js";

type ConnectionsStorage = ReturnType<typeof createConnectionsStorage>;
// A caller that cannot name the other methods (a narrow Pick) just gets no fallback.
type ChatConnectionStorage = Pick<ConnectionsStorage, "getWithKey"> &
  Partial<Pick<ConnectionsStorage, "getById" | "getFallbackForMain" | "getDefault" | "unavailableReason">>;

export { readChatDeletedModel, readChatFollowsMain, readChatModelOverride };

/** The fields a per-chat pick sets; everything else a saved Model tunes goes back to its neutral default. */
const NEUTRAL_TUNING = {
  defaultParameters: null,
  promptPresetId: null,
  enableCaching: "false",
  anthropicExtendedCacheTtl: "false",
  cachingAtDepth: 5,
  openrouterProvider: null,
  claudeFastMode: "false",
  maxStateTokens: null,
} as const;

/**
 * Run the override's model on the resolved Model's credentials and endpoint. Applies only to the Model the
 * override names, so a fallback Model is never changed. Limits come from the catalog (schema defaults when the
 * catalog has none); tuning is neutral, never taken from the saved Model it borrows the key from.
 */
export function applyChatModelOverride<T extends { id: string }>(conn: T, override: ChatModelOverride | null): T {
  if (!override || conn.id !== override.connectionId) return conn;
  return {
    ...conn,
    ...NEUTRAL_TUNING,
    name: override.name ?? override.model,
    model: override.model,
    maxContext: override.maxContext ?? DEFAULT_CONNECTION_MAX_CONTEXT,
    maxTokensOverride: override.maxTokensOverride ?? null,
  };
}

/**
 * Whether a phone holds the chat's Model back until the person allows its provider, so that a message nobody asked for
 * waits instead of failing at every check. A chat without a Model answers through the Main default.
 */
export async function chatWaitsForPermission(
  connections: Pick<ConnectionsStorage, "unavailableReason" | "getDefault" | "listRandomPool">,
  connectionId: string | null,
): Promise<boolean> {
  if (!asksPermission) return false;
  if (connectionId === "random") return (await connections.listRandomPool()).length === 0;
  if (!connectionId) return (await connections.getDefault()) === null;
  return (await connections.unavailableReason(connectionId))?.reason === "permission";
}

/**
 * `getWithKey` returns null for a Model that does not exist and for one that is blocked (under import review,
 * or its Connection is off, under review or a hosted one without a key). Either way generation goes through a
 * fallback and the user is told why: a blocked Model uses the main fallback, a missing one the Main default
 * (then the main fallback). With `override`, the chat's own Model runs the per-chat catalog pick. With
 * `followsMain` (the user chose "Use default"), a chat without a Model uses the Main default without a notice;
 * only a Main that cannot answer is reported.
 * #9126: a chat that stores no Model follows Main silently when it chose to or never had one; a chat the reference
 * sweep cleared is reported as deleted, naming the Model it lost (`deletedModel`).
 */
export async function resolveChatConnectionOrFallback(
  connections: ChatConnectionStorage,
  connectionId: string | null,
  onFallback: GenerationFallbackNotifier = notifyGenerationFallback,
  override: ChatModelOverride | null = null,
  followsMain = false,
  deletedModel: string | null = null,
): Promise<Awaited<ReturnType<ChatConnectionStorage["getWithKey"]>>> {
  // #9126: a chat whose Model was deleted is not following Main by choice; its notice is reported below.
  if (!connectionId && !deletedModel && connections.getDefault) {
    const main = await connections.getDefault();
    if (main) return resolveChatConnectionOrFallback(connections, main.id, onFallback, null, followsMain);
  }
  const connection = connectionId ? await connections.getWithKey(connectionId) : null;
  if (connection) return applyChatModelOverride(connection, override);
  if (!connections.getFallbackForMain || (connectionId && !connections.unavailableReason)) return null;
  // No id: the chat's Model was deleted (the reference sweep cleared it) or never set, and there is no row to ask
  // about, so the fallback alone answers. Only an id needs the connection store's look-up, called on the store
  // itself: it reads `this.getById`, and a detached call loses its receiver.
  const unavailable = connectionId
    ? await connections.unavailableReason!(connectionId)
    : deletedModel
      ? { reason: "deleted" as const, row: null }
      : null;
  // A Model that waits for the person's permission on a phone is asked about, not replaced.
  if (!unavailable || unavailable.reason === "permission") return null;

  let fallback = null;
  if (unavailable.reason === "deleted" && connections.getDefault) {
    const main = await connections.getDefault();
    if (main && main.id !== connectionId) fallback = await connections.getWithKey(main.id);
  }
  fallback ??= await connections.getFallbackForMain();
  if (!fallback) return null;
  logger.warn(
    "[generate] Connection %s is unavailable (%s); using fallback %s",
    connectionId,
    unavailable.reason,
    fallback.id,
  );
  try {
    await onFallback({
      category: "main",
      connectionId: fallback.id,
      connectionName: fallback.name?.trim() || fallback.id,
      model: fallback.model,
      reason: unavailable.reason,
      ...(connectionId ? { unavailableConnectionId: connectionId } : {}),
      ...(!connectionId && deletedModel ? { unavailableName: deletedModel } : {}),
      ...(unavailable.row
        ? {
            unavailableName:
              override?.name ?? override?.model ?? (unavailable.row.name?.trim() || unavailable.row.model),
            ...(unavailable.row.accountId ? { unavailableAccountId: unavailable.row.accountId } : {}),
          }
        : {}),
    });
  } catch (error) {
    logger.warn(error, "[generate] Failed to report main fallback activation");
  }
  return fallback;
}
