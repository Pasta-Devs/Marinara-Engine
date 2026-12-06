import { currentRoomGeneration } from "../multiplayer/generation-policy.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { z } from "zod";
import type {
  CapabilityLorebookContributionEntry,
  CapabilityLorebookProviderFn,
  CapabilityLorebookProviderRequest,
  CapabilityRuntimeContext,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { resolveContributorTimeout, withDeadline } from "./capability-prompt-context.service.js";
// ──────────────────────────────────────────────
// Capability lorebook claims: a package that injects some lorebooks itself (the Lorebook Manager's retrieval)
// claims them for a chat, and the Engine's own scanner then skips them, so they aren't injected twice.
//
// A claim feeds the same exclusion list as the user's per-chat "exclude this lorebook", so it drops a book however
// it is attached (chat, character, persona, global) and also covers the World Maps `current_location` entries.
// Nothing is written to the chat: a claim lasts only while the package is active, so an uninstalled or disabled
// package can't leave books silently switched off.
// ──────────────────────────────────────────────

/** What a claim resolver sees: the chat being scanned. */
export interface CapabilityLorebookClaimRequest {
  chatId: string;
  chatMode: string;
  chatMeta: Record<string, unknown>;
}

/**
 * Returns the lorebook ids this package handles itself in this chat. Called on every scan, so it must be
 * synchronous and cheap: answer from state the package keeps in memory (for example its chat bindings).
 */
export type CapabilityLorebookClaimResolver = (request: CapabilityLorebookClaimRequest) => readonly string[] | null;

export interface CapabilityLorebookClaims {
  lorebookIds: string[];
  byPackage: Array<{ packageId: string; packageName: string; lorebookIds: string[] }>;
}

const resolversByPackage = new Map<string, { resolve: CapabilityLorebookClaimResolver; packageName: string }>();

export interface CapabilityLorebookProviderRegistration {
  packageId: string;
  version: string;
  handler: CapabilityLorebookProviderFn;
  timeoutMs?: number;
}

/** Prompt callers supply metadata separately from claim exclusions. */
export type CapabilityLorebookContext = Pick<
  CapabilityRuntimeContext,
  "capabilityContext" | "userId" | "ownerScope"
> & {
  mode?: CapabilityLorebookProviderRequest["mode"];
  regenerateMessageId?: CapabilityLorebookProviderRequest["regenerateMessageId"];
  currentLocation?: CapabilityLorebookProviderRequest["currentLocation"];
  userExcludedLorebookIds?: string[];
  /** The per-package claims the scan resolved and excluded; providers answer for exactly these. */
  claims: ReadonlyArray<{ packageId: string; lorebookIds: string[] }>;
};

const providersByPackage = new Map<string, CapabilityLorebookProviderRegistration>();

export function registerCapabilityLorebookProvider(owner: CapabilityLorebookProviderRegistration): () => void {
  if (typeof owner.handler !== "function") throw new Error("Capability lorebook provider is invalid");
  const registration = { ...owner };
  providersByPackage.set(owner.packageId, registration);
  return () => {
    if (providersByPackage.get(owner.packageId) === registration) providersByPackage.delete(owner.packageId);
  };
}

/** Whether this package places its claimed books itself (1.850): the scan already covered them, fallback included. */
export function hasCapabilityLorebookProvider(packageId: string): boolean {
  return providersByPackage.has(packageId);
}

export function hasCapabilityLorebookProviders(): boolean {
  return providersByPackage.size > 0;
}

const contributionSchema = z
  .object({
    entryId: z.string().min(1).optional(),
    id: z.string().min(1).optional(),
    lorebookId: z.string().min(1),
    name: z.string().trim().max(200).optional(),
    content: z.string().optional(),
    position: z.enum(["before", "after", "depth", "outlet"]).optional(),
    depth: z.number().int().nonnegative().optional(),
    role: z.enum(["system", "user", "assistant"]).optional(),
    outletName: z.string().trim().optional(),
    order: z.number().int().optional(),
    groupTag: z.string().nullable().optional(),
    score: z.number().optional(),
    source: z.string().optional(),
  })
  .refine((entry) => entry.entryId !== undefined || entry.content !== undefined);

/** Active registrations use the same per-chat claims and multiplayer guard as prompt context. */
export async function collectCapabilityLorebookContributions(
  request: CapabilityLorebookProviderRequest & CapabilityLorebookContext & { timeoutMs?: number },
): Promise<{
  contributions: Array<CapabilityLorebookContributionEntry & { packageId: string }>;
  failedPackageIds: string[];
  handledPackageIds: string[];
  failedLorebookIds: string[];
  unhandledLorebookIds: string[];
  /** Every book a provider answered for, however it ended: placed by the provider or handed back to the native scan. */
  coveredLorebookIds: string[];
}> {
  const contributions: Array<CapabilityLorebookContributionEntry & { packageId: string }> = [];
  const failedPackageIds: string[] = [];
  const handledPackageIds: string[] = [];
  const handledLorebookIds = new Set<string>();
  const failedLorebookIds = new Set<string>();
  const unhandledLorebookIds = new Set<string>();
  const coveredLorebookIds = new Set<string>();
  // The claims that excluded books from this scan, never a second resolver call: that could answer differently (a
  // binding changed meanwhile) and leave an excluded book without an owner.
  const claims = { byPackage: request.claims };
  // The providers this turn's claims were resolved against, as collectCapabilityPromptContext snapshots contributors.
  const providerSnapshot = new Map(providersByPackage);
  for (const { packageId, lorebookIds } of claims.byPackage) {
    const provider = providerSnapshot.get(packageId);
    if (!provider) continue;
    for (const id of lorebookIds) coveredLorebookIds.add(id);
    // Released or replaced while an earlier provider ran: its books were already excluded from the native scan,
    // so they come back to it rather than going missing this turn.
    if (providersByPackage.get(packageId) !== provider) {
      for (const id of lorebookIds) unhandledLorebookIds.add(id);
      continue;
    }
    try {
      const result = await withDeadline(
        provider.handler(request, {
          packageId,
          version: provider.version,
          capabilityContext: request.capabilityContext,
          userId: request.userId,
          ownerScope: request.ownerScope,
        }),
        `lorebook provider ${packageId}`,
        resolveContributorTimeout(request.timeoutMs ?? provider.timeoutMs),
      );
      // Released or replaced while the handler ran: its answer is stale, so its books go back to the native scan.
      if (providersByPackage.get(packageId) !== provider) {
        for (const id of lorebookIds) unhandledLorebookIds.add(id);
        continue;
      }
      if (!result || !Array.isArray(result.entries)) throw new Error("Lorebook provider entries must be an array");
      if (
        result.handledLorebookIds !== undefined &&
        (!Array.isArray(result.handledLorebookIds) || result.handledLorebookIds.some((id) => typeof id !== "string"))
      ) {
        throw new Error("Lorebook provider handledLorebookIds must be an array of ids");
      }
      const packageContributions: typeof contributions = [];
      for (const value of result.entries) {
        const parsed = contributionSchema.safeParse(value);
        if (!parsed.success || !lorebookIds.includes(parsed.data.lorebookId)) {
          logger.warn("[capability] Dropping invalid or unclaimed lorebook contribution from %s", packageId);
          continue;
        }
        packageContributions.push({ ...parsed.data, packageId });
      }
      contributions.push(...packageContributions);
      if (result.handledLorebookIds) {
        const handledSet = new Set(result.handledLorebookIds);
        for (const id of lorebookIds) {
          if (handledSet.has(id)) handledLorebookIds.add(id);
          else unhandledLorebookIds.add(id);
        }
      } else {
        for (const id of lorebookIds) handledLorebookIds.add(id);
      }
      handledPackageIds.push(packageId);
    } catch (error) {
      failedPackageIds.push(packageId);
      for (const id of lorebookIds) failedLorebookIds.add(id);
      logger.warn(error, "[capability] Lorebook provider failed for %s; using native scan", packageId);
    }
  }
  return {
    contributions,
    failedPackageIds,
    handledPackageIds,
    failedLorebookIds: [...failedLorebookIds].filter((id) => !handledLorebookIds.has(id)),
    unhandledLorebookIds: [...unhandledLorebookIds].filter((id) => !handledLorebookIds.has(id)),
    coveredLorebookIds: [...coveredLorebookIds],
  };
}

/** Register (or replace) a package's claim resolver. Returns a releaser for deactivation. */
export function registerCapabilityLorebookClaims(
  packageId: string,
  resolver: CapabilityLorebookClaimResolver,
  packageName: string = packageId,
): () => void {
  if (typeof resolver !== "function") throw new Error("Capability lorebook claim resolver is invalid");
  const registration = { resolve: resolver, packageName };
  resolversByPackage.set(packageId, registration);
  return () => {
    if (resolversByPackage.get(packageId) === registration) resolversByPackage.delete(packageId);
  };
}

/**
 * Every active package's claims for this chat. A resolver that throws or returns something odd claims nothing.
 * Skipped in hosted multiplayer rooms, like prompt-context contributors: a claimed book is only safe to skip when
 * the claiming package will inject it, and package context doesn't run there.
 */
export function collectCapabilityLorebookClaims(request: CapabilityLorebookClaimRequest): CapabilityLorebookClaims {
  if (resolversByPackage.size === 0 || currentRoomGeneration()) return { lorebookIds: [], byPackage: [] };
  const all = new Set<string>();
  const byPackage: CapabilityLorebookClaims["byPackage"] = [];
  for (const [packageId, { resolve, packageName }] of resolversByPackage) {
    try {
      const claimed: unknown = resolve(request);
      if (claimed && typeof (claimed as PromiseLike<unknown>).then === "function") {
        // Resolvers must be synchronous. Swallow a late rejection so it can't crash the server, and claim nothing.
        Promise.resolve(claimed).catch((error: unknown) =>
          logRateLimited(
            "warn",
            `lorebook-claims:${packageId}`,
            error,
            "[capability] async lorebook claim resolver rejected for %s",
            packageId,
          ),
        );
        continue;
      }
      if (!Array.isArray(claimed)) continue;
      const ids = [
        ...new Set(
          claimed.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map((id) => id.trim()),
        ),
      ];
      if (ids.length === 0) continue;
      for (const id of ids) all.add(id);
      byPackage.push({ packageId, packageName, lorebookIds: ids });
    } catch (error) {
      logRateLimited(
        "warn",
        `lorebook-claims:${packageId}`,
        error,
        "[capability] lorebook claim resolver failed for %s",
        packageId,
      );
    }
  }
  return { lorebookIds: [...all], byPackage };
}
