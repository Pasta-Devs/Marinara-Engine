import type { FastifyInstance } from "fastify";
import {
  BUILT_IN_TOOLS,
  bulkSetCustomToolsEnabledSchema,
  createCustomToolSchema,
  reorderCustomToolsSchema,
  STORED_SECRET_MASK,
  updateCustomToolSchema,
} from "@marinara-engine/shared";
import { createCustomToolsStorage } from "../services/storage/custom-tools.storage.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { CUSTOM_TOOL_BULK_TOGGLE_RATE_LIMIT } from "../middleware/rate-limit.js";
import { customToolScriptsOffMessage, isCustomToolScriptEnabled } from "../config/runtime-config.js";
import { clearCustomToolStats, listCustomToolStats } from "../services/tools/custom-tool-stats.js";
import { notFound } from "../utils/not-found.js";

const SCRIPT_TOOL_DISABLED_MESSAGE = customToolScriptsOffMessage(
  "Script custom tools are disabled. Set CUSTOM_TOOL_SCRIPT_ENABLED=true in your .env only for trusted isolated script tools. No restart is needed.",
);

function isReservedBuiltInToolName(name: string): boolean {
  return BUILT_IN_TOOLS.some((tool) => tool.name === name);
}

/**
 * A webhook URL often carries its token (a Discord webhook's is in the path), so responses show STORED_SECRET_MASK
 * in its place, like a connection's API key. A save that sends the mask back keeps the saved URL.
 */
function withMaskedWebhookUrl<T extends { webhookUrl: string | null }>(tool: T): T {
  return tool.webhookUrl ? { ...tool, webhookUrl: STORED_SECRET_MASK } : tool;
}

export async function customToolsRoutes(app: FastifyInstance) {
  const storage = createCustomToolsStorage(app.db);

  app.get("/", async () => {
    return (await storage.list()).map(withMaskedWebhookUrl);
  });

  app.get("/capabilities", async () => {
    return { scriptExecutionEnabled: isCustomToolScriptEnabled() };
  });

  /** Every called tool's statistics; empty while the "usageAndActivationStats" switch is off. */
  app.get("/stats", async () => listCustomToolStats(app.db));

  app.put("/reorder", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom tool reorder" })) return;
    const input = reorderCustomToolsSchema.parse(req.body);
    return (await storage.reorder(input.toolIds)).map(withMaskedWebhookUrl);
  });

  app.put("/enabled", { config: { rateLimit: CUSTOM_TOOL_BULK_TOGGLE_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom tool bulk toggle" })) return;
    const { toolIds, enabled } = bulkSetCustomToolsEnabledSchema.parse(req.body);
    if (!(await storage.setEnabled(toolIds, enabled))) {
      return notFound(reply, "One or more custom tools were not found");
    }
    return reply.status(204).send();
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const tool = await storage.getById(req.params.id);
    if (!tool) return notFound(reply, "Tool not found");
    return withMaskedWebhookUrl(tool);
  });

  app.post("/", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom tool creation" })) return;
    const input = createCustomToolSchema.parse(req.body);
    if (input.executionType === "script" && !isCustomToolScriptEnabled()) {
      return reply.status(403).send({ error: SCRIPT_TOOL_DISABLED_MESSAGE });
    }
    if (isReservedBuiltInToolName(input.name)) {
      return reply.status(409).send({ error: `"${input.name}" is a reserved built-in tool name.` });
    }
    const existing = await storage.getByName(input.name);
    if (existing) {
      return reply.status(409).send({ error: `A tool named "${input.name}" already exists.` });
    }
    const created = await storage.create(input);
    return created && withMaskedWebhookUrl(created);
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom tool update" })) return;
    const body = req.body as Record<string, unknown> | null | undefined;
    // The mask stands for the saved URL, which stays as it is.
    const data = updateCustomToolSchema.parse(
      body?.webhookUrl === STORED_SECRET_MASK ? { ...body, webhookUrl: undefined } : body,
    );
    const current = await storage.getById(req.params.id);
    if (!current) return notFound(reply, "Tool not found");

    const nextExecutionType = data.executionType ?? current.executionType;
    if (nextExecutionType === "script" && !isCustomToolScriptEnabled()) {
      return reply.status(403).send({ error: SCRIPT_TOOL_DISABLED_MESSAGE });
    }
    if (data.name !== undefined) {
      if (isReservedBuiltInToolName(data.name)) {
        return reply.status(409).send({ error: `"${data.name}" is a reserved built-in tool name.` });
      }
      const existing = await storage.getByName(data.name);
      if (existing && existing.id !== req.params.id) {
        return reply.status(409).send({ error: `A tool named "${data.name}" already exists.` });
      }
    }

    const updated = await storage.update(req.params.id, data);
    return updated && withMaskedWebhookUrl(updated);
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom tool deletion" })) return;
    await storage.remove(req.params.id);
    return reply.status(204).send();
  });

  app.delete<{ Params: { id: string } }>("/:id/stats", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom tool statistics reset" })) return;
    await clearCustomToolStats(app.db, req.params.id);
    return reply.status(204).send();
  });
}
