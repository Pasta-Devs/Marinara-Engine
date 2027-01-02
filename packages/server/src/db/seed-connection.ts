// Seed: Default connection placeholder
// The bundled OpenRouter starter key was removed; keep the seed hook so older
// installs that already have DEFAULT_CONNECTION_ID remain compatible.
import { logger } from "../lib/logger.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import type { DB } from "./connection.js";
import { apiConnections } from "./schema/connections.js";
import { eq } from "./file-query.js";
import { DEFAULT_CONNECTION_ID } from "@marinara-engine/shared";

/**
 * Once per install: NanoGPT Models had no caching switch, but one moved over from OpenRouter kept that service's "on",
 * which did nothing. Now it would bill requests outside the NanoGPT subscription although nobody asked for it.
 */
export async function turnOffLeftoverNanoGptCaching(db: DB) {
  const settings = createAppSettingsStorage(db);
  if ((await settings.get("migration:nanogpt-caching-off")) === "done") return;
  await db.update(apiConnections).set({ enableCaching: "false" }).where(eq(apiConnections.provider, "nanogpt"));
  await settings.set("migration:nanogpt-caching-off", "done");
}

export async function seedDefaultConnection(db: DB) {
  const existing = await db.select().from(apiConnections).where(eq(apiConnections.id, DEFAULT_CONNECTION_ID));

  if (existing.length > 0) return;

  const anyExistingConnections = await db.select({ id: apiConnections.id }).from(apiConnections).limit(1);

  if (anyExistingConnections.length > 0) {
    logger.info("[seed] Skipped default connection seed because saved connections already exist");
    return;
  }

  logger.info("[seed] Skipped default OpenRouter Free connection seed");
}
