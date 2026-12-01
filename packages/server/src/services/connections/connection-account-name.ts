import { connectionAccountName } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { getConnectionAccount } from "../storage/connection-accounts.storage.js";

/**
 * The account name a model's prompt views show (KoboldCpp, Ollama, OpenRouter), as the Connections page heads it,
 * rather than the raw provider id ("custom").
 */
export async function connectionAccountNameFor(
  db: DB,
  conn:
    { accountId?: string | null; name?: string | null; provider: string; baseUrl?: string | null } | null | undefined,
): Promise<string | null> {
  if (!conn) return null;
  const account = conn.accountId ? await getConnectionAccount(db, conn.accountId).catch(() => null) : null;
  return connectionAccountName({
    // A Model with no account of its own (an old or standalone one) goes by its own name.
    name: account ? account.name : (conn.name ?? null),
    provider: account?.provider ?? conn.provider,
    baseUrl: account?.baseUrl ?? conn.baseUrl ?? null,
  });
}
