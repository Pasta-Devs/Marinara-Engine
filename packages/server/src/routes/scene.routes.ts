// Routes: Scene (character-initiated mini-roleplay)
// A scene is a short roleplay session initiated by a character
// (via the [scene: ...] command) or by the user (via /scene).
// It branches off from a conversation chat, runs as a separate
// roleplay chat, and returns a summary memory when concluded.
import type { FastifyInstance, FastifyReply } from "fastify";
import { createReplyFallbackNotifier } from "./generate/fallback-notification.js";
import type {
  SceneCreateRequest,
  SceneConcludeRequest,
  SceneForkRequest,
  ScenePlanRequest,
} from "@marinara-engine/shared";
import { parseScenePackageData } from "../services/capability-packages/capability-scene-origin.service.js";
import { createSceneSessions, SceneRefusal } from "../services/scene/scene-sessions.js";
import {
  waitForNewScenePackage,
  waitForScenePackage,
} from "../services/capability-packages/capability-package-gates.js";

/** Sends a scene service's result, or its refusal with the status and `{ error }`. */
function sendScene<T>(reply: FastifyReply, result: T | SceneRefusal) {
  return result instanceof SceneRefusal ? reply.status(result.status).send({ error: result.error }) : result;
}

/** Register routes for planning, creating, ending, and forking scenes. */
export async function sceneRoutes(app: FastifyInstance) {
  const scenes = createSceneSessions(app.db);

  // CREATE
  // Creates a new roleplay chat for the scene using the full plan,
  // injects description as narrator + firstMessage as character message,
  // stores conversation history as hidden context in metadata.
  app.post<{ Body: SceneCreateRequest }>("/create", { preHandler: waitForNewScenePackage }, async (req, reply) => {
    const { plan } = req.body;
    const packageData = parseScenePackageData(req.body.packageData);
    if (packageData === "invalid" || (packageData && !req.body.packageOrigin))
      return reply.status(400).send({ error: "Package data must be a small JSON object for a package origin" });
    // A package may hand over a plan it wrote itself, so the fields the chat is built from are checked.
    if (
      !plan ||
      typeof plan !== "object" ||
      (["name", "description", "firstMessage", "systemPrompt"] as const).some(
        (field) => typeof plan[field] !== "string",
      ) ||
      !plan.name.trim()
    )
      return reply.status(400).send({ error: "Invalid scene plan" });
    return sendScene(reply, await scenes.createScene(req.body, packageData));
  });

  // CONCLUDE
  // Generates a summary of the scene, injects it as a permanent memory
  // on the character(s), cleans up the scene state, and returns the user
  // to the origin conversation.
  app.post<{ Body: SceneConcludeRequest }>("/conclude", { preHandler: waitForScenePackage }, async (req, reply) => {
    return sendScene(reply, await scenes.concludeScene(req.body, createReplyFallbackNotifier(reply)));
  });

  // ABANDON
  // Discard a scene without generating a summary — just clean up and delete.
  app.post<{ Body: { sceneChatId: string } }>("/abandon", { preHandler: waitForScenePackage }, async (req, reply) => {
    const { sceneChatId } = req.body;
    return sendScene(reply, await scenes.abandonScene(sceneChatId));
  });

  // Copy an active scene into a standalone roleplay chat. Clone leaves the
  // original scene running; convert detaches and deletes the original scene
  // without generating summaries or character memory. The new chat preserves
  // narrative continuity only; scene lifecycle metadata is stripped.
  app.post<{ Body: SceneForkRequest }>("/fork", { preHandler: waitForScenePackage }, async (req, reply) => {
    const {
      sceneChatId,
      mode,
      upToMessageId,
      includePreSceneSummary = true,
      includeParticipationGuide = true,
    } = req.body ?? ({} as SceneForkRequest);

    if (!sceneChatId) return reply.status(400).send({ error: "sceneChatId is required" });
    if (mode !== "clone" && mode !== "convert") {
      return reply.status(400).send({ error: "mode must be 'clone' or 'convert'" });
    }
    if (mode === "convert" && upToMessageId) {
      return reply.status(400).send({ error: "Convert cannot be limited to a message" });
    }
    return sendScene(
      reply,
      await scenes.forkScene({ sceneChatId, mode, upToMessageId, includePreSceneSummary, includeParticipationGuide }),
    );
  });

  // PLAN (user-initiated)
  // The user typed /scene with a prompt. The LLM plans the full scene setup
  // including system prompt, first message, background, rating, etc.
  app.post<{ Body: ScenePlanRequest }>("/plan", { preHandler: waitForNewScenePackage }, async (req, reply) => {
    return sendScene(reply, await scenes.planScene(req.body, createReplyFallbackNotifier(reply)));
  });
}
