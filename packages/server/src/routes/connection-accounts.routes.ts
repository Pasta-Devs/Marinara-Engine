// Routes: Connection accounts (shared credentials for several Models)
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  connectionModelIdSchema,
  createConnectionAccountSchema,
  createConnectionSchema,
  generativeAudioSourceSchema,
  parsePinnedModels,
  rankModelMatch,
  updateConnectionAccountSchema,
  type CreateConnectionAccountInput,
  connectionBalanceSource,
  connectionUsageKeySchema,
  OUTSIDE_READS_SETTINGS_KEY,
  upstreamBalanceSource,
  withKeyTail,
} from "@marinara-engine/shared";
import {
  accountBlocksRows,
  accountLabel,
  accountSiblingKey,
  createConnectionAccountsStorage,
  pickLimits,
  readUsageKeys,
  requestEndpoint,
  toAccountListItem,
  accountAllowsLoadedModel,
  type ConnectionAccountRow,
} from "../services/storage/connection-accounts.storage.js";
import { isProviderRefused } from "../services/connections/provider-permission.js";
import { catalogOf, createConnectionsStorage } from "../services/storage/connections.storage.js";
import { saveConnectionImage } from "./connections.routes.js";
import { resetMemoryRecallVectorizerCache } from "../services/memory-recall-embedding.js";
import { decryptConnectionKey, withCleanKeys } from "../utils/crypto.js";
import { modelKeepReason } from "../services/connections/model-stars.js";
import { apiConnections, connectionAccounts } from "../db/schema/index.js";
import { eq } from "../db/file-query.js";
import { logger } from "../lib/logger.js";
import {
  BalanceError,
  fetchConnectionBalance,
  fetchUpstreamBalance,
  forgetConnectionBalance,
  readConnectionBalance,
} from "../services/connections/balance.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { notFound } from "../utils/not-found.js";
import { unreachableOf } from "../services/connections/reachability.js";

const createAccountBodySchema = createConnectionAccountSchema.partial({ name: true }).extend({
  /** First Model under the new account. Empty keeps the picker open for the client. */
  model: z.string().trim().max(500).default(""),
  maxContext: z.number().int().min(1).optional(),
  /**
   * A Music & Sound Effects account's service. Its first Model starts on it: a Model whose service changes later
   * leaves the account, since the account's key belongs to the old service.
   */
  audioGenerationSource: generativeAudioSourceSchema.optional(),
});

const forModelBodySchema = z.object({
  // "" is the Default model: no model id is sent, so a local engine answers with the model it has loaded.
  model: connectionModelIdSchema.or(z.literal("")),
  name: z.string().trim().min(1).max(200).optional(),
  maxContext: z.number().int().min(1).optional(),
  maxTokensOverride: z.number().int().min(1).optional(),
});

const splitBodySchema = z.object({
  connectionId: z.string().min(1),
  name: z.string().trim().min(1).max(200),
});

const catalogQuerySchema = z.object({
  q: z.string().trim().max(200).default(""),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

// ponytail: an in-process queue per key; one server process owns the store. A shared lock if that ever changes.
const queues = new Map<string, Promise<unknown>>();
function oneAtATime<T>(key: string, run: () => Promise<T>): Promise<T> {
  const next = (queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(run);
  queues.set(key, next);
  void next
    .catch(() => undefined)
    .finally(() => {
      if (queues.get(key) === next) queues.delete(key);
    });
  return next;
}

export async function connectionAccountsRoutes(app: FastifyInstance) {
  const accounts = createConnectionAccountsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const appSettings = createAppSettingsStorage(app.db);

  async function modelCounts(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const row of await app.db.select().from(apiConnections)) {
      if (row.accountId) counts.set(row.accountId, (counts.get(row.accountId) ?? 0) + 1);
    }
    return counts;
  }

  async function listItem(account: ConnectionAccountRow) {
    return toAccountListItem(account, (await accounts.linkedRows(account.id)).length);
  }

  // Masked list: keys never leave the server.
  app.get("/", async () => {
    const [rows, counts] = await Promise.all([accounts.list(), modelCounts()]);
    return rows
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((account) => {
        const item = toAccountListItem(account, counts.get(account.id) ?? 0);
        // The server gave no answer to its last model list fetch (address gone, refused, timed out).
        const unreachable = unreachableOf(account.id, account.baseUrl);
        return unreachable ? { ...item, unreachable: { reason: unreachable.reason, since: unreachable.since } } : item;
      });
  });

  // Search the saved model lists of enabled accounts. Never calls a provider.
  app.get("/catalog-search", async (req) => {
    const { q, limit } = catalogQuerySchema.parse(req.query);
    // Ranked before the cut: starred, saved, then prefix matches, then the rest.
    const ranked: Array<{ rank: number; hit: { accountId: string; provider: string; model: string; name: string } }> =
      [];
    const rows = await app.db.select().from(apiConnections);
    for (const account of (await accounts.list()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      if (accountBlocksRows(account)) continue;
      const linked = rows.filter((row) => row.accountId === account.id);
      const source = [...linked]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .find((row) => catalogOf(row, account));
      const catalog = source ? catalogOf(source, account) : null;
      const starred = new Set(linked.flatMap((row) => parsePinnedModels(row.pinnedModels)));
      const saved = new Set(linked.map((row) => row.model));
      for (const model of catalog?.models ?? []) {
        const rank = rankModelMatch(q, model, { starred: starred.has(model.id), saved: saved.has(model.id) });
        if (rank >= 0)
          ranked.push({
            rank,
            hit: { accountId: account.id, provider: source!.provider, model: model.id, name: model.name },
          });
      }
    }
    // Array sort is stable: within a rank, accounts keep their age order and models their catalog order.
    return ranked
      .sort((a, b) => a.rank - b.rank)
      .slice(0, limit)
      .map(({ hit }) => hit);
  });

  // Create the account and its first Model together (the add flow).
  app.post("/", async (req, reply) => {
    const { model, maxContext, audioGenerationSource, ...input } = withCleanKeys(
      createAccountBodySchema.parse(req.body),
    );
    // An automatic name is told apart from another Connection of the same service by the key's end.
    const keyless = !input.apiKey;
    const label = accountLabel(input, keyless);
    const sibling =
      !input.name &&
      (await accounts.list()).some(
        (account) =>
          accountSiblingKey(account, !decryptConnectionKey(account.apiKeyEncrypted)) ===
          accountSiblingKey(input, keyless),
      );
    const name = input.name ?? (sibling ? withKeyTail(label, input.apiKey) : label);
    const created = await app.db.transaction(async () => {
      const account = await accounts.create({ ...input, name });
      const row = await connections.create(
        createConnectionSchema.parse({
          // Without a model, a server that answers with its loaded model starts with its Default model.
          name: model || (accountAllowsLoadedModel(account) ? "Default" : account.name),
          provider: input.provider,
          baseUrl: account.baseUrl,
          model,
          accountId: account.id,
          // The add flow takes the size from the model list: the app-open refresh may still correct it.
          ...(maxContext !== undefined ? { maxContext, maxContextSource: "catalog" } : {}),
          ...(input.provider === "audio_generation" && audioGenerationSource ? { audioGenerationSource } : {}),
        }),
      );
      return { account, connectionId: row?.id ?? null };
    });
    reply.status(201);
    return { account: await listItem(created.account), connectionId: created.connectionId };
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const input = withCleanKeys(updateConnectionAccountSchema.parse(req.body));
    const before = input.apiKey ? await accounts.getById(req.params.id) : null;
    const oldKey = before ? decryptConnectionKey(before.apiKeyEncrypted) : "";
    const updated = await accounts.update(req.params.id, input);
    if (!updated) return notFound(reply, "Connection not found");
    forgetConnectionBalance(updated.id);
    if (input.apiKey !== undefined || input.baseUrl !== undefined) resetMemoryRecallVectorizerCache();
    // A new key: name the other Connections that still hold the old one, so the client can offer to update them.
    const sameKey =
      oldKey && oldKey !== input.apiKey
        ? (await accounts.list())
            .filter((other) => other.id !== updated.id && decryptConnectionKey(other.apiKeyEncrypted) === oldKey)
            .map((other) => ({ id: other.id, name: other.name }))
        : [];
    return { ...(await listItem(updated)), ...(sameKey.length ? { sameKeyAccounts: sameKey } : {}) };
  });

  /** A Connection's own balance read: its key and address, kept 5 minutes. Null when it has no balance source. */
  function ownBalance(account: ConnectionAccountRow, refresh: boolean) {
    const apiKey = decryptConnectionKey(account.apiKeyEncrypted);
    const creds = {
      provider: account.provider,
      baseUrl: account.baseUrl,
      apiKey,
      balanceToken: decryptConnectionKey(account.managementTokenEncrypted),
      balanceUserId: account.balanceUserId,
    };
    if (accountBlocksRows(account) || !connectionBalanceSource({ ...account, apiKey })) return null;
    if (isProviderRefused(requestEndpoint(account))) return null;
    return readConnectionBalance(account.id, refresh, () => fetchConnectionBalance(creds));
  }

  /** Balance reads go out only after the user said yes to outside reads. */
  const readsAllowed = async () => (await appSettings.get(OUTSIDE_READS_SETTINGS_KEY)) === "on";

  async function sendBalance(reply: FastifyReply, id: string, read: () => Promise<unknown> | null) {
    try {
      return (await read()) ?? { balance: null };
    } catch (err) {
      logger.warn("[connections] Balance check failed for %s: %s", id, err instanceof Error ? err.message : err);
      return reply.status(502).send({ error: err instanceof BalanceError ? err.message : "The balance check failed" });
    }
  }

  // What is left on the account, for services with a balance endpoint; `{ balance: null }` for the rest.
  app.get<{ Params: { id: string }; Querystring: { refresh?: string } }>("/:id/balance", async (req, reply) => {
    const account = await accounts.getById(req.params.id);
    if (!account) return notFound(reply, "Connection not found");
    if (!(await readsAllowed())) return { balance: null };
    return sendBalance(reply, account.id, () => ownBalance(account, req.query.refresh === "true"));
  });

  // A "via X" upstream's balance: through the linked Connection of that upstream, or the usage-only key, which
  // goes only to the upstream's own fixed address.
  app.get<{ Params: { id: string; upstream: string }; Querystring: { refresh?: string } }>(
    "/:id/usage-keys/:upstream/balance",
    async (req, reply) => {
      const account = await accounts.getById(req.params.id);
      if (!account) return notFound(reply, "Connection not found");
      const { upstream } = req.params;
      const entry = readUsageKeys(account)[upstream];
      if (!entry || !upstreamBalanceSource(upstream) || !(await readsAllowed())) return { balance: null };
      const refresh = req.query.refresh === "true";
      if (entry.accountId) {
        const linked = await accounts.getById(entry.accountId);
        // A deleted Connection, or one of another service, reads as no balance.
        const sameService =
          !!linked &&
          connectionBalanceSource({ ...linked, apiKey: decryptConnectionKey(linked.apiKeyEncrypted) }) ===
            upstreamBalanceSource(upstream);
        return sendBalance(reply, account.id, () => (sameService ? ownBalance(linked!, refresh) : null));
      }
      const key = decryptConnectionKey(entry.tokenEncrypted ?? "");
      return sendBalance(reply, account.id, () =>
        key
          ? readConnectionBalance(`${account.id}:${upstream}`, refresh, () => fetchUpstreamBalance(upstream, key))
          : null,
      );
    },
  );

  // Link a Connection of the upstream, or save a usage-only key (encrypted, never sent back).
  app.put<{ Params: { id: string; upstream: string } }>("/:id/usage-keys/:upstream", async (req, reply) => {
    const { upstream } = req.params;
    const source = upstreamBalanceSource(upstream);
    if (!source) return reply.status(400).send({ error: "This service has no balance Marinara can read" });
    const input = connectionUsageKeySchema.parse(req.body);
    if ("accountId" in input) {
      const linked = input.accountId !== req.params.id ? await accounts.getById(input.accountId) : null;
      if (
        !linked ||
        connectionBalanceSource({ ...linked, apiKey: decryptConnectionKey(linked.apiKeyEncrypted) }) !== source
      ) {
        return reply.status(400).send({ error: "Pick a Connection of the same service" });
      }
    }
    const updated = await accounts.setUsageKey(req.params.id, upstream, input);
    if (!updated) return notFound(reply, "Connection not found");
    forgetConnectionBalance(updated.id);
    return listItem(updated);
  });

  app.delete<{ Params: { id: string; upstream: string } }>("/:id/usage-keys/:upstream", async (req, reply) => {
    const updated = await accounts.setUsageKey(req.params.id, req.params.upstream, null);
    if (!updated) return notFound(reply, "Connection not found");
    forgetConnectionBalance(updated.id);
    return listItem(updated);
  });

  // Upload the Connection's picture (same checks and folder as a Model's). PATCH `icon` changes or resets it.
  app.post<{ Params: { id: string } }>("/:id/image", async (req, reply) => {
    if (!(await accounts.getById(req.params.id))) return notFound(reply, "Connection not found");
    const saved = await saveConnectionImage(req.params.id, req.body);
    if ("error" in saved) return reply.status(400).send(saved);
    const updated = await accounts.setImage(req.params.id, saved.imagePath);
    if (!updated) return notFound(reply, "Connection not found");
    return listItem(updated);
  });

  /** A new Connection with the same service, address, key, limits and saved model lists; no Models. */
  async function copyAccount(source: ConnectionAccountRow, name: string) {
    const copy = await accounts.create({
      name,
      provider: source.provider as CreateConnectionAccountInput["provider"],
      baseUrl: source.baseUrl,
      apiKey: decryptConnectionKey(source.apiKeyEncrypted),
      managementToken: decryptConnectionKey(source.managementTokenEncrypted),
      balanceUserId: source.balanceUserId ?? "",
      showUsageWidget: source.showUsageWidget === "true",
      showUsageFiveHour: source.showUsageFiveHour === "true",
      showUsageWeekly: source.showUsageWeekly === "true",
      treatAsLocalEndpoint: source.treatAsLocalEndpoint === "true",
      enabled: source.enabled === "true",
      maxRequestsPerMinute: source.maxRequestsPerMinute,
      maxParallelJobs: source.maxParallelJobs,
      icon: null,
    });
    // The copy serves the same model list, so the saved catalogs come along. A copy of an imported Connection still
    // under review stays under review until its endpoint or key is saved locally.
    const copied = {
      // The copy starts in the source card's folder (#10799).
      folderId: source.folderId ?? null,
      folderSetAt: source.folderSetAt ?? null,
      modelCatalogs: source.modelCatalogs,
      usageKeys: source.usageKeys,
      profileImportReviewRequired: source.profileImportReviewRequired,
    };
    await app.db.update(connectionAccounts).set(copied).where(eq(connectionAccounts.id, copy.id));
    return { ...copy, ...copied };
  }

  // "Move to a new connection": a copy of this Connection (same service, address, key and limits) takes one Model.
  // It splits what the upgrade grouped; the copy keeps its own models from then on.
  app.post<{ Params: { id: string } }>("/:id/split", async (req, reply) => {
    const body = splitBodySchema.parse(req.body);
    const source = await accounts.getById(req.params.id);
    const model = source ? await linkedModel(source.id, body.connectionId) : null;
    if (!source || !model) {
      return notFound(reply, "Model not found in this Connection");
    }
    const copy = await copyAccount(source, body.name);
    // The new card starts where the Model sat, so splitting it off never takes it out of its folder (#10799).
    await app.db
      .update(connectionAccounts)
      .set({ folderId: model.folderId ?? null, folderSetAt: new Date().toISOString() })
      .where(eq(connectionAccounts.id, copy.id));
    const moved = await connections.moveToAccount(body.connectionId, copy.id);
    if (typeof moved === "string") {
      await accounts.remove(copy.id);
      logger.warn("Split of model %s from connection %s failed: %s", body.connectionId, source.id, moved);
      return reply.status(409).send({ error: "This model cannot move to a new connection.", reason: moved });
    }
    reply.status(201);
    return { account: await listItem(copy) };
  });

  // "Duplicate": a copy of the Connection with a copy of each of its Models. The Model copies keep their names and
  // settings but take no default roles.
  app.post<{ Params: { id: string } }>("/:id/duplicate", async (req, reply) => {
    const source = await accounts.getById(req.params.id);
    if (!source) return notFound(reply, "Connection not found");
    const copy = await app.db.transaction(async () => {
      const created = await copyAccount(source, `${source.name} (Copy)`);
      for (const row of await accounts.linkedRows(source.id)) {
        const duplicate = await connections.duplicate(row.id);
        if (!duplicate) continue;
        await app.db
          .update(apiConnections)
          .set({ accountId: created.id, name: row.name })
          .where(eq(apiConnections.id, duplicate.id));
      }
      return created;
    });
    reply.status(201);
    return { account: await listItem(copy) };
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const result = await accounts.remove(req.params.id);
    if (result === "not_found") return notFound(reply, "Connection not found");
    if (result !== "deleted") {
      return reply.status(409).send({
        error: "This Connection still has Models. Remove them first.",
        models: result.map((row) => ({ id: row.id, name: row.name, model: row.model })),
      });
    }
    return reply.status(204).send();
  });

  // Save a model (the star, panel Add model, "Make it my Main model"): the account's saved Model for the id, or a new
  // one. A new Model takes the catalog limits and neutral tuning, never a sibling's. Saves of one
  // Connection run one at a time, so a double click finds the Model the first click created.
  app.post<{ Params: { id: string } }>("/:id/for-model", async (req, reply) => {
    const body = forModelBodySchema.parse(req.body);
    const result = await oneAtATime(req.params.id, async () => {
      const found = await accounts.findChatModel(req.params.id, body.model);
      if (typeof found !== "object") return found;
      if (!body.model && !accountAllowsLoadedModel(found.account)) return "needs_model";
      if (found.existing) return { connectionId: found.existing.id, created: false };
      // A saved Model takes its name and limits from the catalog, never from a sibling Model.
      const row = await connections.create(
        createConnectionSchema.parse({
          name: body.name ?? found.catalog.name ?? (body.model || "Default"),
          provider: found.provider,
          baseUrl: found.provider === found.account.provider ? found.account.baseUrl : "",
          model: body.model,
          accountId: found.account.id,
          ...withCatalogSource(pickLimits(body, found.catalog)),
        }),
      );
      return row ? { connectionId: row.id, created: true } : "failed";
    });
    if (result === "not_found") return notFound(reply, "Connection not found");
    if (result === "not_chat") return reply.status(400).send({ error: "This Connection cannot hold chat Models." });
    if (result === "failed") return reply.status(500).send({ error: "Could not save the model" });
    if (result === "needs_model")
      return reply.status(400).send({ error: "This Connection's server needs a model id. Pick a model." });
    if (result.created) reply.status(201);
    return { connectionId: result.connectionId };
  });

  /** A picked size comes from the model list, so the app-open refresh may still correct it. */
  function withCatalogSource<T extends { maxContext?: number }>(limits: T) {
    return limits.maxContext !== undefined ? { ...limits, maxContextSource: "catalog" as const } : limits;
  }

  /** The account's saved Model with this id, or null. */
  async function linkedModel(accountId: string, connectionId: string) {
    return (await accounts.linkedRows(accountId)).find((row) => row.id === connectionId) ?? null;
  }

  // Remove a saved Model's star. `removable` tells the client the Model may go: it then hides it,
  // offers Undo, and asks for the removal below when the Undo is gone.
  app.post<{ Params: { id: string; connectionId: string } }>("/:id/models/:connectionId/unstar", async (req, reply) => {
    const result = await oneAtATime(req.params.id, async () => {
      const row = await linkedModel(req.params.id, req.params.connectionId);
      if (!row) return null;
      await connections.setModelPinned(row.id, row.model, false);
      const updated = await linkedModel(req.params.id, row.id);
      const reason = updated ? await modelKeepReason(app.db, updated) : null;
      return { removable: !!updated && reason === null, reason };
    });
    if (!result) return notFound(reply, "Model not found");
    return result;
  });

  // Remove an unstarred saved Model, only when nothing keeps it any more. Chats that used it keep it as their pick.
  app.delete<{ Params: { id: string; connectionId: string } }>("/:id/models/:connectionId", async (req, reply) => {
    const result = await oneAtATime(req.params.id, async () => {
      const row = await linkedModel(req.params.id, req.params.connectionId);
      if (!row) return "not_found" as const;
      const reason = await modelKeepReason(app.db, row);
      if (reason) return reason;
      await connections.remove(row.id, true);
      resetMemoryRecallVectorizerCache();
      return "removed" as const;
    });
    if (result === "not_found") return notFound(reply, "Model not found");
    if (result !== "removed") return reply.status(409).send({ error: "This model is still in use.", reason: result });
    return reply.status(204).send();
  });
}
