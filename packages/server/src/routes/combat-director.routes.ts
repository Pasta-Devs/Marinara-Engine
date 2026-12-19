import type { FastifyInstance, FastifyReply } from "fastify";
import {
  combatDirectorCommandBodySchema,
  combatDirectorMarinaraProgressionSchema,
  combatDirectorStartSchema,
  combatDirectorStateSchema,
} from "@marinara-engine/shared";
import { guardSoloGameWrite } from "../services/multiplayer/pending-game-reply.js";
import type { chooseGmCombatOption } from "../services/game/combat-boss.service.js";
import { RULESET_ROOM_HOST } from "../services/game/ruleset-combat-director.service.js";
import {
  createCombatDirectorSessions,
  type CombatDirectorAnswer,
  type RoomFightHooks,
} from "../services/game/combat-director-session.js";
import { logger } from "../lib/logger.js";

/** Sends a fight service's answer: its body on 200, otherwise its status with the body. */
function sendAnswer(reply: FastifyReply, answer: CombatDirectorAnswer) {
  return answer.code === 200 ? answer.body : reply.code(answer.code).send(answer.body);
}

export async function combatDirectorRoutes(
  app: FastifyInstance,
  options: { chooseBoss?: typeof chooseGmCombatOption; room?: RoomFightHooks } = {},
) {
  app.addHook("preHandler", guardSoloGameWrite);
  const sessions = createCombatDirectorSessions(app.db, options);
  app.post("/start", async (req, reply) => {
    const parsed = combatDirectorStartSchema.safeParse(req.body);
    if (!parsed.success) {
      // Where it went wrong, so a refused fight can be traced to the one value ("Number must be
      // greater than or equal to 1" alone names nothing).
      const issue = parsed.error.issues[0];
      const path = issue?.path.join(".") ?? "";
      logger.warn("[combat-director/start] refused: %s: %s", path || "body", issue?.message ?? "invalid");
      // A nested field is named; a top-level refusal ("This fight has nobody to fight.") reads as is.
      return reply
        .code(400)
        .send({ error: issue && issue.path.length > 1 ? `${path}: ${issue.message}` : issue?.message });
    }
    return sendAnswer(reply, await sessions.startFight(parsed.data));
  });
  app.post("/marinara/progression", async (req, reply) => {
    const parsed = combatDirectorMarinaraProgressionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    return sendAnswer(reply, await sessions.changeProgression(parsed.data));
  });
  app.get("/state", async (req, reply) => {
    const parsed = combatDirectorStateSchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    const { chatId, anchor } = parsed.data;
    return sendAnswer(reply, await sessions.readFight(chatId, anchor));
  });
  app.post("/command", async (req, reply) => {
    const parsed = combatDirectorCommandBodySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    const answer = await sessions.runCommand(parsed.data, RULESET_ROOM_HOST, "native");
    return answer.code === 200 ? answer.body : reply.code(400).send(answer.body);
  });
  options.room?.ready({ view: sessions.roomView, command: sessions.roomCommand });
}
