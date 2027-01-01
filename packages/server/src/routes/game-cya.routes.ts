import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { createCyaSessions, type CyaAnswer } from "../services/game/cya-session.service.js";
import { guardSoloGameWrite } from "../services/multiplayer/pending-game-reply.js";

const id = z.string().min(1).max(200);
const fight = z.object({ chatId: id, anchor: id });
const command = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("act"),
      unit: id,
      action: id,
      targets: z.array(id).max(40).optional(),
      extras: z.array(id).max(20).optional(),
      words: z.string().max(200).optional(),
    })
    .strict(),
  z
    .object({ type: z.literal("answer"), asking: z.number().int(), option: id, words: z.string().max(200).optional() })
    .strict(),
  z.object({ type: z.literal("pass"), unit: id }).strict(),
  z.object({ type: z.literal("run"), unit: id, run: z.enum(["player", "auto"]) }).strict(),
]);

const send = (reply: FastifyReply, answer: CyaAnswer) => {
  if (answer.ok) return { fight: answer.fight };
  const { code, error, reason, fight: now } = answer;
  return reply.code(code).send({ error, ...(reason ? { reason } : {}), ...(now ? { fight: now } : {}) });
};

/** Choose Your Action fights: started from a story message, read, and played one command at a time. */
export async function gameCyaRoutes(app: FastifyInstance) {
  app.addHook("preHandler", guardSoloGameWrite);
  const sessions = createCyaSessions(app.db);
  app.post("/start", async (req, reply) => {
    const body = fight.extend({ debugMode: z.boolean().optional() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "A fight is started from a message of a chat." });
    return send(reply, await sessions.start(body.data.chatId, body.data.anchor, body.data.debugMode));
  });
  app.get("/state", async (req, reply) => {
    const query = fight.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "A fight is read by its chat and message." });
    return send(reply, await sessions.state(query.data.chatId, query.data.anchor));
  });
  app.post("/leave", async (req, reply) => {
    const body = fight.extend({ leaving: id }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "A fight is left by its chat and message." });
    return send(reply, await sessions.leave(body.data.chatId, body.data.anchor, body.data.leaving));
  });
  app.post("/command", async (req, reply) => {
    const body = fight.extend({ revision: z.number().int(), command }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "That is no command of a fight." });
    const { chatId, anchor, revision, command: said } = body.data;
    return send(reply, await sessions.command(chatId, anchor, revision, said));
  });
}
