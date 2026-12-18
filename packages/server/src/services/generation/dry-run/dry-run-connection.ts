// The extension dry run (#10605): which connection it runs on. An extension may name one, Impersonate may have its
// own, and otherwise the chat's (or the Main fallback) answers, as for a real reply.
import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import type { DB } from "../../../db/connection.js";
import { logger } from "../../../lib/logger.js";
import { pickFromRandomPool } from "../../connections/random-pool.js";
import type { createChatsStorage } from "../../storage/chats.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import { readFeatureModelConnections } from "../../storage/feature-model-connections.js";
import { resolveBaseUrl } from "../connection-base-url.js";
import {
  applyChatModelOverride,
  readChatDeletedModel,
  readChatFollowsMain,
  readChatModelOverride,
  resolveChatConnectionOrFallback,
} from "../connection-resolution.js";
import type { GenerationFallbackNotifier } from "../fallback-notification.js";
import { createLocalSidecarGenerationConnection } from "../local-sidecar-generation-connection.js";
import { asNonEmptyString } from "../../../routes/generate/prompt-preset-selection.js";

type DryRunChat = NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>>;

/** A request the dry run turns down before building anything, with the status the route replies with. */
export type DryRunFailure = { status: 400 | 404 | 500; error: string };

export async function resolveDryRunConnection(
  db: DB,
  args: {
    chat: DryRunChat;
    body: Record<string, unknown>;
    impersonate: boolean;
    onFallback: GenerationFallbackNotifier;
  },
) {
  const { chat, body, impersonate } = args;
  const connections = createConnectionsStorage(db);
  const fail = (error: string): DryRunFailure => ({ status: 400, error });
  // Resolve connection (allow override; otherwise use chat connection)
  // Extensions may send connectionId like presetId (number or `{id}`); accept it.
  const impersonateConnectionOverride = impersonate
    ? asNonEmptyString(body.impersonateConnectionId) || (await readFeatureModelConnections(db)).impersonateConnectionId
    : null;
  const fallbackConnectionId = asNonEmptyString(body.connectionId) || ((chat.connectionId as string | null) ?? null);
  let connId = impersonateConnectionOverride || fallbackConnectionId;
  // Only a selection of the chat's own Model runs its catalog pick (decision 25): not a Random or impersonate pick.
  let runsChatModel = !impersonateConnectionOverride && fallbackConnectionId === chat.connectionId;

  if (connId === "random") {
    const pool = await connections.listRandomPool();
    if (!pool.length) return fail("No connections are marked for the random pool");
    const picked = pickFromRandomPool(pool);
    connId = picked.id;
  }

  const readConnection = async (connectionId: string) =>
    connectionId === LOCAL_SIDECAR_CONNECTION_ID
      ? createLocalSidecarGenerationConnection()
      : await connections.getWithKey(connectionId);

  let conn = connId ? await readConnection(connId) : null;
  if (!conn && impersonateConnectionOverride && connId === impersonateConnectionOverride && fallbackConnectionId) {
    logger.warn(
      "[dryRun] Impersonate connection override %s was not found; falling back to chat/request connection",
      impersonateConnectionOverride,
    );
    connId = fallbackConnectionId;
    runsChatModel = fallbackConnectionId === chat.connectionId;
    if (connId === "random") {
      const pool = await connections.listRandomPool();
      if (!pool.length) return fail("No connections are marked for the random pool");
      const picked = pickFromRandomPool(pool);
      connId = picked.id;
    }
    conn = connId ? await readConnection(connId) : null;
  }
  if (!conn) {
    conn = await resolveChatConnectionOrFallback(
      connections,
      connId || null,
      args.onFallback,
      null,
      !connId && readChatFollowsMain(chat),
      readChatDeletedModel(chat),
    );
    if (conn) connId = conn.id;
  }
  if (!conn) return fail(connId ? "API connection not found" : "No API connection configured for this chat");
  if (runsChatModel && connId === chat.connectionId) {
    conn = applyChatModelOverride(conn, readChatModelOverride(chat));
  }

  const baseUrl = resolveBaseUrl(conn);
  if (!baseUrl) return fail("No base URL configured for this connection");
  return { conn, connId, baseUrl, impersonateConnectionOverride };
}
