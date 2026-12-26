import type { FastifyInstance } from "fastify";
import {
  approvePersonalExtensionSchema,
  createPersonalExtensionSchema,
  externalExtensionsPolicyUpdateSchema,
  personalExtensionStoragePatchSchema,
  personalExtensionRevisionRetentionSchema,
  rollbackPersonalExtensionSchema,
  updatePersonalExtensionSchema,
  type PersonalClientExtensionRuntime,
  type PersonalExtensionListItem,
  bytesToBase64,
} from "@marinara-engine/shared";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { EXTENSION_REVISION_HISTORY_RATE_LIMIT } from "../middleware/rate-limit.js";
import { createPersonalExtensionsStorage } from "../services/extensions/personal-extension-storage.service.js";
import { createPersonalExtensionSettingsStorage } from "../services/extensions/personal-extension-settings.service.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { personalServerExtensionRuntime } from "../services/extensions/personal-server-extension-runtime.js";
import {
  canExecutePersonalExtension,
  getPersonalExtensionPolicy,
  isExternalPersonalExtensionSource,
  refuseExternalExtensionsOnPhone,
  setExternalExtensionsEnabled,
} from "../services/extensions/personal-extension-policy.service.js";
import { notFound } from "../utils/not-found.js";
import { ID_PATTERN, readPersonalExtensionContext } from "../services/extensions/personal-extension-context.js";
import {
  hasFullPageAccess,
  fullPageExtensionSource,
  sandboxDocument,
} from "../services/extensions/personal-extension-sources.js";

function privileged(
  req: Parameters<typeof requirePrivilegedAccess>[0],
  reply: Parameters<typeof requirePrivilegedAccess>[1],
) {
  return requirePrivilegedAccess(req, reply, { feature: "Personal Extensions" });
}

export async function personalExtensionsRoutes(app: FastifyInstance) {
  const storage = createPersonalExtensionsStorage(app.db);
  const settings = createPersonalExtensionSettingsStorage(createAppSettingsStorage(app.db));

  app.get("/policy", async () => getPersonalExtensionPolicy(app.db));

  app.get("/revision-history", { config: { rateLimit: EXTENSION_REVISION_HISTORY_RATE_LIMIT } }, async (req, reply) => {
    if (!privileged(req, reply)) return;
    return { limit: await storage.getRevisionRetention() };
  });

  app.patch(
    "/revision-history",
    { config: { rateLimit: EXTENSION_REVISION_HISTORY_RATE_LIMIT } },
    async (req, reply) => {
      if (!privileged(req, reply)) return;
      const input = personalExtensionRevisionRetentionSchema.parse(req.body);
      const result = await storage.setRevisionRetention(input);
      if (!result) {
        return reply.status(409).send({
          error: "Confirm permanently removing older extension revisions before changing retention.",
          code: "confirmation_required",
        });
      }
      return result;
    },
  );

  app.patch("/policy/external", async (req, reply) => {
    if (!privileged(req, reply)) return;
    const input = externalExtensionsPolicyUpdateSchema.parse(req.body);
    if (input.enabled && !(await getPersonalExtensionPolicy(app.db)).externalExtensionsEnvEnabled) {
      refuseExternalExtensionsOnPhone();
      return reply.status(409).send({
        error: "External Extensions are locked. Set ENABLE_EXTERNAL_EXTENSIONS=true in .env first.",
      });
    }
    const policy = await setExternalExtensionsEnabled(app.db, input.enabled);
    if (!policy.externalExtensionsEnabled) await storage.disableExternal();
    await personalServerExtensionRuntime.enforceExternalPolicy();
    return policy;
  });

  app.get("/", async (req, reply) => {
    if (!privileged(req, reply)) return;
    const policy = await getPersonalExtensionPolicy(app.db);
    return (await storage.list())
      .filter((extension) => canExecutePersonalExtension(extension, policy))
      .map((extension): PersonalExtensionListItem => ({
        ...personalServerExtensionRuntime.withRuntimeStatus(extension),
        revisions: extension.revisions.map(({ contentHash, version, runtime, capabilities, savedAt }) => ({
          contentHash,
          version,
          runtime,
          capabilities,
          savedAt,
        })),
      }));
  });

  app.get("/runtime/client", async (): Promise<PersonalClientExtensionRuntime[]> => {
    const policy = await getPersonalExtensionPolicy(app.db);
    const extensions = await storage.list();
    return extensions
      .filter(
        (extension) =>
          extension.runtime === "client" &&
          extension.enabled &&
          extension.approvedHash === extension.contentHash &&
          canExecutePersonalExtension(extension, policy),
      )
      .map((extension) => ({
        id: extension.id,
        name: extension.name,
        description: extension.description,
        capabilities: extension.capabilities,
        contentHash: extension.contentHash,
        executionMode: hasFullPageAccess(extension) ? "full-page" : "sandboxed",
        runtimeUrl: hasFullPageAccess(extension)
          ? `/api/personal-extensions/${encodeURIComponent(extension.id)}/page-runtime.js?hash=${encodeURIComponent(extension.contentHash)}`
          : `/api/personal-extensions/${encodeURIComponent(extension.id)}/sandbox.html?hash=${encodeURIComponent(extension.contentHash)}`,
        styleUrl:
          hasFullPageAccess(extension) && extension.css
            ? `/api/personal-extensions/${encodeURIComponent(extension.id)}/page-style.css?hash=${encodeURIComponent(extension.contentHash)}`
            : null,
      }));
  });

  app.get<{ Params: { id: string }; Querystring: { hash?: string } }>("/:id/sandbox.html", async (req, reply) => {
    if (!ID_PATTERN.test(req.params.id)) return reply.status(404).send("Not Found");
    const policy = await getPersonalExtensionPolicy(app.db);
    const extension = await storage.getById(req.params.id);
    if (
      !extension ||
      extension.runtime !== "client" ||
      !extension.enabled ||
      extension.approvedHash !== extension.contentHash ||
      req.query.hash !== extension.contentHash ||
      hasFullPageAccess(extension) ||
      !canExecutePersonalExtension(extension, policy)
    ) {
      return reply.status(404).send("Not Found");
    }
    const nonce = bytesToBase64(crypto.getRandomValues(new Uint8Array(18)));
    reply.type("text/html; charset=utf-8");
    reply.header("Cache-Control", "no-store");
    reply.header("X-Frame-Options", "SAMEORIGIN");
    // `sandbox` gives the document an opaque origin wherever it loads, not only inside the client's sandboxed iframe.
    reply.header(
      "Content-Security-Policy",
      `sandbox allow-scripts; default-src 'none'; script-src 'nonce-${nonce}'; worker-src blob:; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; font-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`,
    );
    return sandboxDocument(extension, nonce);
  });

  const approvedFullPageExtension = async (id: string, hash: string | undefined) => {
    const extension = ID_PATTERN.test(id) ? await storage.getById(id) : null;
    if (
      !extension ||
      extension.runtime !== "client" ||
      !extension.enabled ||
      extension.approvedHash !== extension.contentHash ||
      hash !== extension.contentHash ||
      !hasFullPageAccess(extension) ||
      !isExternalPersonalExtensionSource(extension.source) ||
      !canExecutePersonalExtension(extension, await getPersonalExtensionPolicy(app.db))
    ) {
      return null;
    }
    return extension;
  };

  app.get<{ Params: { id: string }; Querystring: { hash?: string } }>("/:id/page-runtime.js", async (req, reply) => {
    const extension = await approvedFullPageExtension(req.params.id, req.query.hash);
    if (!extension) return reply.status(404).send("Not Found");
    reply.type("application/javascript; charset=utf-8");
    reply.header("Cache-Control", "no-store");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cross-Origin-Resource-Policy", "same-origin");
    return fullPageExtensionSource(extension);
  });

  app.get<{ Params: { id: string }; Querystring: { hash?: string } }>("/:id/page-style.css", async (req, reply) => {
    const extension = await approvedFullPageExtension(req.params.id, req.query.hash);
    if (!extension || !extension.css) return reply.status(404).send("Not Found");
    reply.type("text/css; charset=utf-8");
    reply.header("Cache-Control", "no-store");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cross-Origin-Resource-Policy", "same-origin");
    return extension.css;
  });

  app.post("/", async (req, reply) => {
    if (!privileged(req, reply)) return;
    const policy = await getPersonalExtensionPolicy(app.db);
    if (!policy.externalExtensionsEnabled) {
      refuseExternalExtensionsOnPhone();
      return reply.status(403).send({
        error:
          "External Extension imports require both ENABLE_EXTERNAL_EXTENSIONS=true and the opt-in in Settings → Advanced → Security.",
      });
    }
    const input = createPersonalExtensionSchema.parse(req.body);
    const existing = await storage.getByName(input.name);
    if (existing) {
      return reply
        .status(409)
        .send({ error: `A Personal Extension named "${input.name}" already exists`, id: existing.id });
    }
    return storage.create(input, { source: "external" });
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    if (!privileged(req, reply)) return;
    if (!ID_PATTERN.test(req.params.id)) return notFound(reply, "Personal Extension not found");
    const input = updatePersonalExtensionSchema.parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Personal Extension not found");
    const updated =
      input.enabled === false ? await storage.disable(req.params.id) : await storage.update(req.params.id, input);
    if (existing.runtime === "server" || updated?.runtime === "server") {
      await personalServerExtensionRuntime.reloadExtension(req.params.id);
    }
    return updated;
  });

  app.post<{ Params: { id: string } }>("/:id/approve", async (req, reply) => {
    if (!privileged(req, reply)) return;
    if (!ID_PATTERN.test(req.params.id)) return notFound(reply, "Personal Extension not found");
    const input = approvePersonalExtensionSchema.parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Personal Extension not found");
    const policy = await getPersonalExtensionPolicy(app.db);
    if (isExternalPersonalExtensionSource(existing.source) && !policy.externalExtensionsEnabled) {
      refuseExternalExtensionsOnPhone();
      return reply.status(403).send({ error: "External Extensions are locked by the two-step safety gate." });
    }
    if (existing.runtime === "server" && !policy.serverSandboxAvailable) {
      return reply
        .status(503)
        .send({ error: policy.serverSandboxReason ?? "No supported server sandbox is available." });
    }
    if (hasFullPageAccess(existing) && input.acknowledgeFullPageAccess !== true) {
      return reply.status(400).send({ error: "Full page access must be explicitly acknowledged." });
    }
    const approved = await storage.approve(req.params.id, input.contentHash);
    if (!approved) return notFound(reply, "Personal Extension not found");
    if (approved.runtime === "server") await personalServerExtensionRuntime.reloadExtension(approved.id);
    return personalServerExtensionRuntime.withRuntimeStatus(approved);
  });

  app.post<{ Params: { id: string } }>("/:id/rollback", async (req, reply) => {
    if (!privileged(req, reply)) return;
    if (!ID_PATTERN.test(req.params.id)) return notFound(reply, "Personal Extension not found");
    const input = rollbackPersonalExtensionSchema.parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Personal Extension not found");
    const rolledBack = await storage.rollback(req.params.id, input.contentHash);
    if (existing.runtime === "server" || rolledBack?.runtime === "server") {
      await personalServerExtensionRuntime.reloadExtension(req.params.id);
    }
    return rolledBack;
  });

  const browserStorageExtension = async (id: string) => {
    const extension = ID_PATTERN.test(id) ? await storage.getById(id) : null;
    if (
      !extension ||
      extension.runtime !== "client" ||
      !extension.enabled ||
      extension.approvedHash !== extension.contentHash ||
      !canExecutePersonalExtension(extension, await getPersonalExtensionPolicy(app.db))
    ) {
      return null;
    }
    return extension;
  };

  app.get<{ Params: { id: string } }>("/:id/storage", async (req, reply) => {
    const extension = await browserStorageExtension(req.params.id);
    if (!extension) return notFound(reply, "Personal Extension not found");
    return { value: await settings.get(extension.id) };
  });

  app.patch<{ Params: { id: string } }>("/:id/storage", async (req, reply) => {
    const extension = await browserStorageExtension(req.params.id);
    if (!extension) return notFound(reply, "Personal Extension not found");
    const patch = personalExtensionStoragePatchSchema.parse(req.body ?? {});
    return { value: await settings.patch(extension.id, patch) };
  });

  app.delete<{ Params: { id: string } }>("/:id/storage", async (req, reply) => {
    const extension = await browserStorageExtension(req.params.id);
    if (!extension) return notFound(reply, "Personal Extension not found");
    await settings.remove(extension.id);
    return { value: {} };
  });

  app.post<{ Params: { id: string }; Body: { chatId?: unknown } }>("/:id/context", async (req, reply) => {
    const extension = await browserStorageExtension(req.params.id);
    if (!extension) return notFound(reply, "Personal Extension not found");
    const chatId = typeof req.body?.chatId === "string" && ID_PATTERN.test(req.body.chatId) ? req.body.chatId : null;
    if (!chatId) return { characters: [], persona: null };
    return readPersonalExtensionContext(app.db, extension, chatId);
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    if (!privileged(req, reply)) return;
    if (!ID_PATTERN.test(req.params.id)) return notFound(reply, "Personal Extension not found");
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Personal Extension not found");
    await settings.remove(existing.id);
    await storage.remove(existing.id);
    if (existing.runtime === "server") await personalServerExtensionRuntime.unloadExtension(existing.id);
    return reply.status(204).send();
  });
}
