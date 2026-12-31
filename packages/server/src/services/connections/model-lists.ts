// Model lists: what a saved model list needs beyond the fetch
// The cost badges and billing word a list is shown with, the target catalog a move reads, and the background
// catalog refresh. Moved from routes/connections.routes.ts (#10605).
import { noteReachable, reachabilityKey } from "./reachability.js";
import { OUTSIDE_READS_SETTINGS_KEY, connectionBilling, modelCost } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { decryptConnectionKey } from "../../utils/crypto.js";
import {
  cachedPlanActive,
  fetchNanoGptSubscriptionUsage,
  readNanoGptPlan,
  withNanoGptPlan,
} from "../nanogpt/subscription-usage.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { accountBlocksRows } from "../storage/connection-accounts.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { cachedLinkApiGroup } from "./balance.js";
import type { CatalogRefreshOutcome } from "./model-catalog.js";
import { discoverQuietly } from "./model-discovery.js";
import { withCatalogPrices } from "./price-catalog.js";

export function createModelListService(db: DB) {
  const storage = createConnectionsStorage(db);
  const appSettings = createAppSettingsStorage(db);

  /** Whether a direct NanoGPT account has an active plan; null when unknown (other provider, no key, failed read). */
  const readPlanActive = (provider: string, accountId?: string | null): Promise<boolean | null> => {
    if (provider !== "nanogpt" || !accountId) return Promise.resolve(null);
    return cachedPlanActive(accountId, async () => {
      try {
        const row = await storage.getById(accountId);
        const usage = await fetchNanoGptSubscriptionUsage({
          managementToken: await storage.getManagementToken(accountId),
          apiKey: row?.apiKeyEncrypted ? decryptConnectionKey(row.apiKeyEncrypted) : "",
          timeoutMs: 3_000,
        });
        return usage ? usage.active : null;
      } catch {
        return null;
      }
    });
  };

  /**
   * Each model gets its cost badge (left out when unknown), and the list the Connection's billing word. A proxy's
   * `nanogpt/<id>` models take NanoGPT's plan facts, and models without a price one from the price catalog, once
   * the user allowed outside reads.
   */
  const withCosts = async <T extends { models: Array<Record<string, unknown>> }>(
    conn: Parameters<typeof connectionBilling>[0] & { accountId?: string | null; apiKey?: string },
    list: T,
  ) => {
    const billing = connectionBilling(conn);
    const planActivePending = readPlanActive(conn.provider, conn.accountId);
    const allowed = (await appSettings.get(OUTSIDE_READS_SETTINGS_KEY)) === "on";
    const planned =
      conn.provider !== "nanogpt" &&
      list.models.some((model) => typeof model.id === "string" && model.id.startsWith("nanogpt/")) &&
      allowed
        ? withNanoGptPlan(list.models, await readNanoGptPlan())
        : list.models;
    // Prices from public price lists for models the provider's own list leaves without one, once allowed.
    const priced =
      billing === null && allowed
        ? await withCatalogPrices(conn, planned, cachedLinkApiGroup(conn.accountId))
        : planned;
    const planActive = await planActivePending;
    const models = priced.map((model) => {
      const cost = modelCost(model, billing, planActive);
      return cost ? { ...model, cost } : model;
    });
    return { ...list, billing, models };
  };

  // The background refresh uses the same fetch and save.
  const refreshCatalog = async (id: string): Promise<CatalogRefreshOutcome> => {
    const conn = await storage.getForKeyCheck(id);
    if (!conn) return { ok: false, error: "The connection is off, under review, or needs an API key." };
    const discovered = await discoverQuietly(conn);
    if (!discovered.ok) return discovered;
    noteReachable(reachabilityKey(conn));
    if (discovered.builtIn) return { ok: true };
    return (await storage.saveModelListIfUnchanged(conn, discovered.models))
      ? { ok: true }
      : { ok: false, error: "The connection changed while its models were loading." };
  };

  /**
   * A move to another service reads the target's catalog for its own provider. Without one (no linked Model of that
   * provider yet, or a key change cleared it) it is fetched with the target's key and saved, like a Refresh.
   */
  const ensureMoveCatalog = async (plan: Exclude<Awaited<ReturnType<typeof storage.planMove>>, string>) => {
    // A custom endpoint takes any id, so a missing list never blocks it (and often has no list to fetch).
    if (plan.kind !== "cross" || plan.catalog || plan.account.provider === "custom") return { catalog: plan.catalog };
    const { account, row } = plan;
    if (accountBlocksRows(account))
      return { catalog: null, error: "The connection is off, under review, or needs an API key." };
    const discovered = await discoverQuietly({
      ...row,
      provider: account.provider as typeof row.provider,
      baseUrl: account.baseUrl,
      model: "",
      accountId: account.id,
      apiKeyEncrypted: account.apiKeyEncrypted,
      apiKey: decryptConnectionKey(account.apiKeyEncrypted),
      treatAsLocalEndpoint: account.treatAsLocalEndpoint,
    });
    if (!discovered.ok) return { catalog: null, error: discovered.error };
    const catalog = await storage.saveAccountCatalogIfUnchanged(account, discovered.models);
    return catalog ? { catalog } : { catalog: null, error: "The connection changed while its models were loading." };
  };

  return { readPlanActive, withCosts, ensureMoveCatalog, refreshCatalog };
}
