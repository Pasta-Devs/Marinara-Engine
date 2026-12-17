// Routes: Combat Encounter (non-streaming JSON)
import type { FastifyInstance } from "fastify";
import type { EncounterInitRequest, EncounterActionRequest, EncounterSummaryRequest } from "@marinara-engine/shared";
import { createCombatEncounters } from "../services/game/combat-encounter.service.js";

// ponytail: re-exported for game-ruleset-room-fight-players.regression.ts, which open PR #10985 edits. Point that
// import at services/game/combat-encounter-context.ts once #10985 merges, and drop this line.
export { withRoomCharacters } from "../services/game/combat-encounter-context.js";

export async function encounterRoutes(app: FastifyInstance) {
  const encounters = createCombatEncounters(app.db);

  app.post<{ Body: EncounterInitRequest }>("/init", async (req, reply) => {
    const answer = await encounters.setUpEncounter(req.body);
    return reply.status(answer.status).send(answer.body);
  });

  app.post<{ Body: EncounterActionRequest }>("/action", async (req, reply) => {
    const { chatId, action, combatStats, settings } = req.body;

    if (!chatId || !action || !combatStats || !settings) {
      return reply.status(400).send({ error: "Missing required fields: chatId, action, combatStats, settings" });
    }

    const answer = await encounters.runEncounterAction(req.body);
    return reply.status(answer.status).send(answer.body);
  });

  app.post<{ Body: EncounterSummaryRequest }>("/summary", async (request, reply) => {
    const { chatId, encounterLog, result: combatResult, settings } = request.body;

    const validResults = ["victory", "defeat", "fled", "interrupted"];
    if (!chatId || !encounterLog?.length || !combatResult || !settings) {
      return reply.status(400).send({ error: "Missing required fields: chatId, encounterLog, result, settings" });
    }
    if (!validResults.includes(combatResult)) {
      return reply.status(400).send({ error: `Invalid result. Must be one of: ${validResults.join(", ")}` });
    }

    const answer = await encounters.summarizeEncounter(request.body, () => request.signal.aborted);
    return reply.status(answer.status).send(answer.body);
  });
}
