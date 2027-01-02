import type { FastifyInstance } from "fastify";
import {
  bulkSetRegexEnabledSchema,
  createRegexScriptSchema,
  importRegexScriptSchema,
  reorderRegexScriptsSchema,
  updateRegexScriptSchema,
} from "@marinara-engine/shared";
import { validationDetails } from "../middleware/error-handler.js";
import { createLibraryFoldersStorage } from "../services/storage/library-folders.storage.js";
import { createPromptsStorage } from "../services/storage/prompts.storage.js";
import { createRegexScriptsStorage } from "../services/storage/regex-scripts.storage.js";
import { notFound } from "../utils/not-found.js";

export async function regexScriptsRoutes(app: FastifyInstance) {
  const storage = createRegexScriptsStorage(app.db);

  app.get("/", async () => {
    return storage.list();
  });

  app.put("/reorder", async (req) => {
    const input = reorderRegexScriptsSchema.parse(req.body);
    return storage.reorder(input.scriptIds);
  });

  app.put("/enabled", async (req, reply) => {
    const { scriptIds, enabled } = bulkSetRegexEnabledSchema.parse(req.body);
    if (!(await storage.setEnabled(scriptIds, enabled))) {
      return notFound(reply, "One or more regex scripts were not found");
    }
    return reply.status(204).send();
  });

  // A whole file comes as a list in one request, and gets one result per script:
  // its new ID, or what is wrong with it. `presetId` also puts the new scripts in the folder with that preset's name.
  app.post<{ Querystring: { presetId?: string } }>("/import", async (req) => {
    const { body } = req;
    if (!Array.isArray(body)) return storage.create(importRegexScriptSchema.parse(body));
    return app.db.transaction(async (tx) => {
      const imports = createRegexScriptsStorage(tx);
      const results: Array<{ id: string } | { details: Array<{ path: string; message: string }> }> = [];
      for (const entry of body) {
        const input = importRegexScriptSchema.safeParse(entry);
        if (input.success) results.push({ id: (await imports.create(input.data))!.id });
        else results.push({ details: [...validationDetails(input.error.issues)] });
      }
      const itemIds = results.flatMap((result) => ("id" in result ? [result.id] : []));
      const { presetId } = req.query;
      const preset = presetId && itemIds.length > 0 ? await createPromptsStorage(tx).getById(presetId) : null;
      if (preset) {
        // The folder an imported preset's own scripts went to has its name without "Imported:".
        await createLibraryFoldersStorage(tx).addToNamed("regex", preset.name.replace(/^Imported: /, ""), itemIds);
      }
      return results;
    });
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const script = await storage.getById(req.params.id);
    if (!script) return notFound(reply, "Regex script not found");
    return script;
  });

  app.post("/", async (req) => {
    const input = createRegexScriptSchema.parse(req.body);
    return storage.create(input);
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req) => {
    const data = updateRegexScriptSchema.parse(req.body);
    return storage.update(req.params.id, data);
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    await storage.remove(req.params.id);
    // A deleted script leaves its Regex scripts folder too.
    await createLibraryFoldersStorage(app.db).removeItemReferences("regex", [req.params.id]);
    return reply.status(204).send();
  });
}
