import { sha256Hex } from "../utils/sha256.js";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ContentPackDownloadError } from "../services/capability-packages/content-packs.js";
import {
  BUILT_IN_AGENT_MANIFESTS,
  contentPackIdSchema,
  contentPackSchema,
  EXPERIENCE_FILE_CONTENT_TYPE,
  ExperienceFileError,
  type InstalledRuleset,
  type ListedRulesetDefinition,
  type RulesetCatalogEntry,
  type RulesetCatalogPayload,
  type RulesetDefinition,
} from "@marinara-engine/shared";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import {
  DEFAULT_API_RATE_LIMIT,
  EXPERIENCE_FILE_IMPORT_RATE_LIMIT,
  PACKAGE_INSTALL_RATE_LIMIT,
  PACKAGE_UPDATE_DECLINE_RATE_LIMIT,
  RULESET_LANGUAGE_RATE_LIMIT,
} from "../middleware/rate-limit.js";
import { openRulesetCatalog, openRulesetLocale } from "../services/game/ruleset-catalog.service.js";
import { readRulesetRegistry } from "../services/game/ruleset-registry.service.js";
import {
  capabilityPackageManager,
  CapabilityPackageCompatibilityError,
  CapabilityPackageVersionMismatchError,
} from "../services/capability-packages/package-manager.service.js";
import { capabilityModuleRuntime } from "../services/capability-packages/capability-module-runtime.service.js";
import { refreshCapabilityAgentRegistry } from "../services/capability-packages/capability-agent-registry.service.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { notFound } from "../utils/not-found.js";
import { waitForThatPackage } from "../services/capability-packages/capability-package-gates.js";

const rulesetVersionQuery = z.object({
  rulesetId: z.string().min(1).max(140),
  version: z.coerce.number().int().min(1),
});
const packageParams = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(80),
});

/** Ids are only ever looked up, never joined into a path: the asset path is built from the catalog
 *  the definition itself declares, so an id nothing matches is a 404 and nothing more. */
const rulesetCatalogQuery = z.object({
  rulesetId: z.string().min(1).max(140),
  catalogId: z.string().min(1).max(40),
  version: z.coerce.number().int().min(1).optional(),
});

const rulesetLocale = z
  .string()
  .min(2)
  .max(30)
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/);

const rulesetStringsQuery = z.object({
  rulesetId: z.string().min(1).max(140),
  version: z.coerce.number().int().min(1).optional(),
  locale: rulesetLocale,
});

const rulesetLanguageBody = z.object({ locale: rulesetLocale }).strict();

/** The definition as the ruleset LIST reports it: an inline catalog's entries are replaced by their
 *  count, because the list is read whenever a sheet editor opens and the entries have a route of
 *  their own. A ruleset with no catalogs is passed through untouched, byte for byte. */
function listedRulesetDefinition(definition: RulesetDefinition): ListedRulesetDefinition {
  if (!definition.catalogs) return definition;
  return {
    ...definition,
    catalogs: definition.catalogs.map(({ entries, ...header }) =>
      entries ? { ...header, entryCount: entries.length } : header,
    ),
  };
}

/** Strong ETag from the manifest-recorded sha256 — the same value the serve
 *  path re-verifies the bytes against, so the validator can never drift. */
function packageFileEtag(sha256: string): string {
  return `"${sha256}"`;
}

function ifNoneMatchSatisfied(headerValue: string | undefined, etag: string): boolean {
  if (!headerValue) return false;
  if (headerValue.trim() === "*") return true;
  // Weak comparison is fine for 304s: a W/-prefixed candidate with the same
  // hash still identifies the same bytes here.
  return headerValue.split(",").some((candidate) => candidate.trim().replace(/^W\//, "") === etag);
}
const packageAssetParams = packageParams.extend({ "*": z.string().min(1).max(240) });
const packageVersion = z
  .string()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
  .max(80);
const packageUpdateParams = packageParams.extend({ version: packageVersion });
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const installBody = z.object({
  expectedVersion: packageVersion,
  expectedArtifactSha256: sha256,
  expectedContentPacks: z.array(contentPackSchema).max(32).optional(),
  /** The page's language, for a ruleset's language pack (1.811). */
  locale: rulesetLocale.optional(),
});
const declineUpdatesBody = z.object({
  updates: z
    .array(packageParams.extend({ version: packageVersion }))
    .min(1)
    .max(500),
});

function removeAgentMapEntries(value: unknown, agentIds: ReadonlySet<string>): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  const filtered = entries.filter(([agentId]) => !agentIds.has(agentId));
  return filtered.length === entries.length ? null : Object.fromEntries(filtered);
}

export function buildCapabilityAgentCleanupPatch(
  metadata: Record<string, unknown>,
  packageAgentIds: readonly string[],
): Record<string, unknown> | null {
  const agentIds = new Set(packageAgentIds);
  const patch: Record<string, unknown> = {};
  const activeAgentIds = Array.isArray(metadata.activeAgentIds)
    ? metadata.activeAgentIds.filter((candidate: unknown): candidate is string => typeof candidate === "string")
    : [];
  const filteredActiveAgentIds = activeAgentIds.filter((agentId) => !agentIds.has(agentId));
  if (filteredActiveAgentIds.length !== activeAgentIds.length) patch.activeAgentIds = filteredActiveAgentIds;

  for (const key of [
    "agentOverrides",
    "agentPromptTemplateIds",
    "knowledgeAgentSources",
    "customAgentImageSettings",
  ] as const) {
    const filtered = removeAgentMapEntries(metadata[key], agentIds);
    if (filtered) patch[key] = filtered;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

export async function capabilityPackagesRoutes(app: FastifyInstance) {
  app.get("/catalog", async () => capabilityPackageManager.catalog());
  app.get("/installed", async () => capabilityPackageManager.installed());
  app.get("/updates/pending", async () => capabilityPackageManager.pendingUpdates());
  app.get("/agents", async () => BUILT_IN_AGENT_MANIFESTS);
  // Every installed ruleset, whole, because the sheet editors are rendered from the definition.
  // A failed read is an error here, never an empty list: the editors call a stored sheet "not
  // installed" when its ruleset is absent, and must not say that because the lookup failed.
  // Imported rulesets are listed whatever the import policy says, for the same reason: an existing
  // sheet has to stay readable after the switch goes off. `source` is what tells the two apart.
  app.get("/rulesets", async (): Promise<InstalledRuleset[]> =>
    [...(await readRulesetRegistry(app.db)).values()].map(({ definition, packageId, source, versions }) => ({
      packageId,
      definition: listedRulesetDefinition(definition),
      ...(source ? { source } : {}),
      ...(versions ? { versions: [...versions.keys()].sort((left, right) => left - right) } : {}),
    })),
  );
  // One stored version of an IMPORTED ruleset. The list above carries only the newest definition,
  // but a game plays on the exact version it pinned, so the in-game sheet has to be able to ask for
  // that one. Official packages install a single version and are answered by the list alone.
  app.get("/rulesets/version", async (request, reply) => {
    const { rulesetId, version } = rulesetVersionQuery.parse(request.query);
    const registered = (await readRulesetRegistry(app.db)).get(rulesetId);
    const definition = registered?.versions?.get(version);
    if (!registered || !definition) {
      return reply
        .status(404)
        .send({ error: "That version of the ruleset is not installed", code: "ruleset_version_missing" });
    }
    const listed: InstalledRuleset = {
      packageId: registered.packageId,
      definition: listedRulesetDefinition(definition),
      ...(registered.source ? { source: registered.source } : {}),
      versions: [...registered.versions!.keys()].sort((left, right) => left - right),
    };
    return listed;
  });
  // Registered before the `/:id/...` routes so a package could never take the path. One catalog's
  // entries, which is the only part of a ruleset big enough to be worth asking for separately. No
  // privileged gate: it is read-only data of a ruleset this install already has, exactly like
  // `/rulesets`, and the picker that reads it is the ordinary sheet editor.
  app.get("/rulesets/catalog", async (request, reply) => {
    const { rulesetId, catalogId, version } = rulesetCatalogQuery.parse(request.query);
    const registry = await readRulesetRegistry(app.db);
    const registered = registry.get(rulesetId);
    if (!registered) {
      return reply.status(404).send({ error: "That ruleset is not installed", code: "ruleset_not_installed" });
    }
    let definition = registered.definition;
    if (version !== undefined && version !== definition.version) {
      // A community ruleset keeps every version it was imported at, so a game built on an older one
      // picks its own entries rather than the author's latest.
      const exact = registered.versions?.get(version);
      if (!exact) {
        return reply
          .status(404)
          .send({ error: "That version of the ruleset is not installed", code: "ruleset_version_missing" });
      }
      definition = exact;
    }
    const catalog = definition.catalogs?.find((entry) => entry.id === catalogId);
    if (!catalog) {
      return reply.status(404).send({ error: "That ruleset has no such catalog", code: "ruleset_catalog_missing" });
    }
    const { entries: _inline, asset: _asset, ...header } = catalog;
    const payload = (entries: RulesetCatalogEntry[]): RulesetCatalogPayload => ({
      rulesetId: definition.id,
      version: definition.version,
      catalog: header,
      entries,
    });
    const unusable = (issues: string[]) =>
      reply.status(422).send({ error: "That catalog cannot be read", code: "ruleset_catalog_unusable", issues });
    const opened = await openRulesetCatalog(registered.packageId, definition, catalog, registry);
    if (opened.kind === "missing") {
      return reply.status(404).send({ error: "That ruleset has no such catalog", code: "ruleset_catalog_missing" });
    }
    if (opened.kind === "unusable") return unusable(opened.issues);
    if (opened.kind === "inline") return payload(opened.entries);
    // A catalog can be a megabyte of JSON that is parsed and checked entry by entry. The pinned hash
    // names the file, and the ruleset version plus a digest of the catalog's header name what it was
    // checked against and answered with. A browser that already holds this answer is told so before
    // any of that work. `no-cache` still makes it ask.
    const headerDigest = sha256Hex(JSON.stringify(header)).slice(0, 16);
    const etag = `"${opened.sha256}.${definition.version}.${headerDigest}"`;
    reply.header("ETag", etag).header("Cache-Control", "no-cache");
    if (ifNoneMatchSatisfied(request.headers["if-none-match"], etag)) return reply.status(304).send();
    const read = await opened.read();
    if (!read.ok) return unusable(read.issues);
    return payload(read.entries);
  });
  // The Engine's language changed (or a page opened in it): each installed catalog ruleset's language pack
  // (1.811) is fetched in it and the old language's removed. A pack that cannot be had leaves English.
  app.post("/rulesets/language", { config: { rateLimit: RULESET_LANGUAGE_RATE_LIMIT } }, async (request, reply) => {
    if (!requirePrivilegedAccess(request, reply, { feature: "Ruleset language packs" })) return;
    const { locale } = rulesetLanguageBody.parse(request.body);
    return { locale, rulesets: await capabilityPackageManager.setRulesetLanguage(locale) };
  });
  // A ruleset's display strings in one language: what the fight screen shows in place of the ruleset's
  // English, word for word, from its language pack (1.811) or the language kept with an imported file.
  // None is an empty set, so a screen just shows the English.
  app.get("/rulesets/strings", async (request, reply) => {
    const { rulesetId, version, locale } = rulesetStringsQuery.parse(request.query);
    const registry = await readRulesetRegistry(app.db);
    const registered = registry.get(rulesetId);
    if (!registered) {
      return reply.status(404).send({ error: "That ruleset is not installed", code: "ruleset_not_installed" });
    }
    const definition =
      version !== undefined && version !== registered.definition.version
        ? registered.versions?.get(version)
        : registered.definition;
    if (!definition) {
      return reply
        .status(404)
        .send({ error: "That version of the ruleset is not installed", code: "ruleset_version_missing" });
    }
    const none = { rulesetId: definition.id, version: definition.version, locale: null, strings: {} };
    if (locale === "en") return none;
    const opened = await openRulesetLocale(registered.packageId, definition, locale);
    if (!opened) return none;
    const etag = `"${opened.sha256}.${opened.locale}"`;
    reply.header("ETag", etag).header("Cache-Control", "no-cache");
    if (ifNoneMatchSatisfied(request.headers["if-none-match"], etag)) return reply.status(304).send();
    const read = await opened.read();
    if (!read.ok) {
      return reply
        .status(422)
        .send({ error: "That translation cannot be read", code: "ruleset_locale_unusable", issues: [read.issue] });
    }
    return { rulesetId: definition.id, version: definition.version, locale: opened.locale, strings: read.strings };
  });
  app.get<{ Params: { id: string } }>("/:id/release-notes", async (request) => {
    const { id } = packageParams.parse(request.params);
    return capabilityPackageManager.releaseNotes(id);
  });
  app.get<{ Params: { id: string } }>("/:id/documentation", async (request) => {
    const { id } = packageParams.parse(request.params);
    const { guide } = z
      .object({
        guide: z
          .string()
          .regex(/^[a-z0-9][a-z0-9-]{0,63}$/u)
          .default("overview"),
      })
      .parse(request.query);
    return capabilityPackageManager.documentation(id, guide);
  });
  app.post("/updates/decline", { config: { rateLimit: PACKAGE_UPDATE_DECLINE_RATE_LIMIT } }, async (request, reply) => {
    if (!requirePrivilegedAccess(request, reply, { feature: "Agent update decline" })) return;
    const { updates } = declineUpdatesBody.parse(request.body);
    return { declined: await capabilityPackageManager.declineUpdates(updates) };
  });
  app.post<{ Params: { id: string; version: string } }>("/:id/updates/:version/decline", async (request, reply) => {
    if (!requirePrivilegedAccess(request, reply, { feature: "Agent update decline" })) return;
    const { id, version } = packageUpdateParams.parse(request.params);
    if (!(await capabilityPackageManager.declineUpdate(id, version))) {
      return reply.status(409).send({ error: "This agent update is no longer available" });
    }
    return { declined: true };
  });
  app.get<{ Params: { id: string } }>("/:id/client", async (request, reply) => {
    const { id } = packageParams.parse(request.params);
    const entrypoint = await capabilityPackageManager.clientEntrypoint(id);
    if (!entrypoint) return notFound(reply, "Active client package not found");
    // Deliberately NOT immutable, even though the URL carries ?v=: a package
    // author (or the catalog) can republish the same version string with
    // different bytes during development, and an immutable client bundle would
    // pin the stale copy with no way to evict it short of a hard reload.
    // no-cache + a strong ETag keeps "always revalidate" semantics while
    // letting the revalidation answer 304 instead of re-sending the body.
    const etag = packageFileEtag(entrypoint.sha256);
    reply.header("Cache-Control", "no-cache, must-revalidate");
    reply.header("ETag", etag);
    reply.header("X-Content-Type-Options", "nosniff");
    if (ifNoneMatchSatisfied(request.headers["if-none-match"], etag)) {
      return reply.status(304).send();
    }
    reply.header("Content-Type", "text/javascript; charset=utf-8");
    // The verification step already read and hashed these exact bytes.
    return reply.send(entrypoint.data);
  });
  for (const route of ["/:id/assets/*", "/:id/content-packs/:packId/assets/*"]) {
    app.get<{ Params: { id: string; packId?: string; "*": string } }>(route, async (request, reply) => {
      const { id, "*": assetPath } = packageAssetParams.parse(request.params);
      const packId = contentPackIdSchema.optional().parse(request.params.packId);
      const asset = await capabilityPackageManager.packageAsset(id, assetPath, packId);
      if (!asset) return notFound(reply, "Active package asset not found");
      const etag = packageFileEtag(asset.sha256);
      // Never `immutable`: install policy permits republishing the SAME version
      // with different bytes (assertNotDowngrade refuses only lower versions),
      // and the URL carries no content digest — an immutable response could pin
      // stale art for a year. no-cache + the hash ETag keeps revalidation cheap:
      // an unchanged asset answers 304 with no body.
      reply.header("Cache-Control", "private, no-cache, must-revalidate");
      reply.header("ETag", etag);
      reply.header("X-Content-Type-Options", "nosniff");
      if (ifNoneMatchSatisfied(request.headers["if-none-match"], etag)) {
        return reply.status(304).send();
      }
      reply.header("Content-Type", asset.contentType);
      // The verification step read and hashed these exact bytes.
      return reply.send(asset.data);
    });
  }
  app.post<{ Params: { id: string; packId: string } }>(
    "/:id/content-packs/:packId",
    { preHandler: waitForThatPackage, config: { rateLimit: PACKAGE_INSTALL_RATE_LIMIT } },
    async (request, reply) => {
      if (!requirePrivilegedAccess(request, reply, { feature: "Agent content packs" })) return;
      const { id, packId } = packageParams.extend({ packId: contentPackIdSchema }).parse(request.params);
      const { expectedVersion, expectedSha256, selected } = z
        .object({
          expectedVersion: packageVersion,
          expectedSha256: sha256,
          selected: z.boolean(),
        })
        .strict()
        .parse(request.body);
      try {
        return await capabilityPackageManager.setContentPack(id, packId, expectedVersion, expectedSha256, selected);
      } catch (error) {
        if (error instanceof ContentPackDownloadError) return reply.status(502).send({ error: error.message });
        if (
          error instanceof CapabilityPackageVersionMismatchError ||
          error instanceof CapabilityPackageCompatibilityError
        )
          return reply.status(409).send({ error: error.message });
        throw error;
      }
    },
  );
  app.post<{
    Params: { id: string };
    Body: { expectedVersion: string; expectedArtifactSha256: string; locale?: string };
  }>(
    "/:id/install",
    { preHandler: waitForThatPackage, config: { rateLimit: PACKAGE_INSTALL_RATE_LIMIT } },
    async (request, reply) => {
      if (!requirePrivilegedAccess(request, reply, { feature: "Agent package installation" })) return;
      const { id } = packageParams.parse(request.params);
      const { expectedVersion, expectedArtifactSha256, locale, expectedContentPacks } = installBody.parse(request.body);
      let installed;
      try {
        installed = await capabilityPackageManager.install(
          id,
          expectedVersion,
          expectedArtifactSha256,
          locale,
          expectedContentPacks,
        );
      } catch (error) {
        // A version this Engine refuses says why ("Package requires capability API 1.342; this Engine supports
        // 1.341"), instead of the error handler's "Internal Server Error".
        if (error instanceof ContentPackDownloadError) return reply.status(502).send({ error: error.message });
        if (
          error instanceof CapabilityPackageVersionMismatchError ||
          error instanceof CapabilityPackageCompatibilityError
        ) {
          return reply.status(409).send({ error: error.message });
        }
        throw error;
      }
      try {
        const result =
          installed.manifest.kind.includes("turn-game") && installed.status !== "restart-required"
            ? await capabilityModuleRuntime.activatePackage(app, id)
            : installed;
        return { ...result, usesDecisions: installed.usesDecisions };
      } finally {
        // A restart-required update leaves the prior runtime active in this
        // process. Keep its agent definitions visible until startup activates
        // the replacement; refreshing now would make the package disappear.
        if (installed.status !== "restart-required") await refreshCapabilityAgentRegistry();
      }
    },
  );
  // An Experience file (Capability API 1.373), after the user reviewed it: the body is read as it arrives,
  // never buffered, so the file may be any size; the manager checks every byte against the manifest.
  app.addContentTypeParser(EXPERIENCE_FILE_CONTENT_TYPE, (_request, payload, done) => done(null, payload));
  app.post("/experience-file", { config: { rateLimit: EXPERIENCE_FILE_IMPORT_RATE_LIMIT } }, async (request, reply) => {
    if (!requirePrivilegedAccess(request, reply, { feature: "Experience import" })) return;
    const body = request.body as AsyncIterable<Uint8Array> | undefined;
    if (!body || typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] !== "function") {
      return reply.status(415).send({ error: `Send the experience file as ${EXPERIENCE_FILE_CONTENT_TYPE}` });
    }
    try {
      const installed = await capabilityPackageManager.installExperienceFile(body);
      return { ...installed, usesDecisions: false };
    } catch (error) {
      if (error instanceof ExperienceFileError) return reply.status(400).send({ error: error.message });
      throw error;
    }
  });
  const removeOptions = { preHandler: waitForThatPackage, config: { rateLimit: DEFAULT_API_RATE_LIMIT } };
  app.delete<{ Params: { id: string } }>("/:id", removeOptions, async (request, reply) => {
    if (!requirePrivilegedAccess(request, reply, { feature: "Agent package removal" })) return;
    const { id } = packageParams.parse(request.params);
    await capabilityModuleRuntime.deactivatePackage(id);
    const removed = await capabilityPackageManager.uninstall(id);
    if (!removed) return notFound(reply, "Package not found");
    const chats = createChatsStorage(app.db);
    for (const chat of await chats.list()) {
      let metadata: Record<string, unknown> = {};
      try {
        const parsed = typeof chat.metadata === "string" ? (JSON.parse(chat.metadata) as unknown) : chat.metadata;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
          metadata = parsed as Record<string, unknown>;
      } catch {
        continue;
      }
      const patch = buildCapabilityAgentCleanupPatch(metadata, removed.agentIds);
      if (patch) await chats.patchMetadata(chat.id, patch, { touchUpdatedAt: false });
    }
    const agents = createAgentsStorage(app.db);
    for (const agentId of removed.agentIds) {
      const agentConfig = await agents.getByType(agentId);
      if (agentConfig) await agents.remove(agentConfig.id);
    }
    await refreshCapabilityAgentRegistry();
    return {
      restartRequired:
        !removed.manifest.kind.includes("turn-game") &&
        Boolean(removed.manifest.entrypoints.server || removed.manifest.entrypoints.client),
    };
  });
}
