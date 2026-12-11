// ──────────────────────────────────────────────
// Routes: Recently deleted for Library items (QC panel 7 p2-01)
// Deleted characters, personas, lorebooks and presets wait here like deleted chats (those keep /api/chats/trash).
// ──────────────────────────────────────────────
import type { FastifyInstance } from "fastify";
import { createLibraryTrash, isLibraryTrashKind } from "../services/storage/library-trash.js";

const NOT_THERE = "That item is not in Recently deleted.";
const BAD_ID = "Invalid id";

/** Ids are stored ids, never paths; a path-like one is refused before anything is looked up (as the card door does). */
const isUnsafeId = (value: string) => value.includes("..") || value.includes("/") || value.includes("\\");

export async function libraryTrashRoutes(app: FastifyInstance) {
  const trash = createLibraryTrash(app.db);

  app.get("/", async () => trash.list());

  app.post<{ Params: { kind: string; id: string } }>("/:kind/:id/restore", async (req, reply) => {
    const { kind, id } = req.params;
    if (!isLibraryTrashKind(kind) || !(await trash.restore(kind, id)))
      return reply.status(404).send({ error: NOT_THERE });
    return { restored: id };
  });

  app.delete<{ Params: { kind: string; id: string } }>("/:kind/:id", async (req, reply) => {
    const { kind, id } = req.params;
    if (isUnsafeId(id)) return reply.status(400).send({ error: BAD_ID });
    if (!isLibraryTrashKind(kind) || !(await trash.purge(kind, id)))
      return reply.status(404).send({ error: NOT_THERE });
    return { purged: id };
  });

  app.delete("/", async () => ({ purged: await trash.empty() }));
}
