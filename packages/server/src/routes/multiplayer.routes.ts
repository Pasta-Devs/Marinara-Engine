import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  MULTIPLAYER_LIMITS,
  combatDirectorKeySchema,
  multiplayerActionLimit,
  multiplayerActionSchema,
  multiplayerHostBodySchema,
  multiplayerIdSchema,
  multiplayerJoinBodySchema,
  multiplayerLeaveGuestQuerySchema,
  multiplayerPrepareBodySchema,
  multiplayerPreviewBodySchema,
  multiplayerSettingsBodySchema,
} from "@marinara-engine/shared";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { MULTIPLAYER_GUEST_VIEW_RATE_LIMIT } from "../middleware/rate-limit.js";
import { logger } from "../lib/logger.js";
import { NotAvailableOnDeviceError } from "../lib/app-error.js";
import { MultiplayerService } from "../services/multiplayer/service.js";
import { MultiplayerError } from "../services/multiplayer/room-store.js";
import { multiplayerGuestDocument } from "../services/multiplayer/guest-document.js";
import { readTextFile } from "../platform/files.js";
import { parseRoomGameConfig } from "../services/multiplayer/game-runtime.js";
import { bytesToBase64Url, WORLD_SHARE_FILE_MAX_BYTES } from "@marinara-engine/shared";
import { notFound } from "../utils/not-found.js";

function participantAction(body: unknown) {
  const action = multiplayerActionSchema.parse(body);
  if (Buffer.byteLength(JSON.stringify(action)) > multiplayerActionLimit(action))
    throw new MultiplayerError("invalid-message");
  return action;
}

const id = multiplayerIdSchema;
const hostAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("invite") }).strict(),
  z.object({ type: z.literal("revoke-invite") }).strict(),
  z.object({ type: z.literal("pause") }).strict(),
  z.object({ type: z.literal("resume") }).strict(),
  z.object({ type: z.literal("retry") }).strict(),
  z.object({ type: z.literal("stop") }).strict(),
  z
    .object({
      type: z.literal("configure"),
      automaticReplies: z.boolean(),
      maxGenerations: z.number().int().min(1).max(1000),
    })
    .strict(),
  z.object({ type: z.literal("approve"), requestId: id }).strict(),
  z.object({ type: z.literal("decline"), requestId: id }).strict(),
  z.object({ type: z.literal("kick"), participantId: id }).strict(),
  z.object({ type: z.literal("pass"), participantId: id }).strict(),
  z.object({ type: z.literal("proposal-approve"), proposalId: id }).strict(),
  z.object({ type: z.literal("proposal-decline"), proposalId: id }).strict(),
  z.object({ type: z.literal("add-character"), characterId: id, role: z.enum(["character", "gm"]) }).strict(),
  z.object({ type: z.literal("remove-character"), characterId: id }).strict(),
  z
    .object({
      type: z.literal("fight-retreat"),
      origin: z.object({ roomId: id, roundId: id, anchor: combatDirectorKeySchema }).strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("fight-result"),
      text: z.string().min(1).max(8000),
      origin: z
        .object({ roomId: id, roundId: id, anchor: combatDirectorKeySchema, instanceId: combatDirectorKeySchema })
        .strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal("startGame"),
      config: z.unknown().transform(parseRoomGameConfig),
      preferences: z.string().max(16_000),
      gmConnectionId: id.optional(),
      gameName: z.string().trim().min(1).max(80).optional(),
    })
    .strict(),
]);

/** These are the user's own authenticated controls. The peer listener never registers this plugin. */
export async function multiplayerRoutes(app: FastifyInstance, options: { service: MultiplayerService }) {
  const service = options.service;
  app.setErrorHandler((error, _request, reply) => {
    // Off on this device (#11270): the app's error handler answers it with its reason.
    if (error instanceof NotAvailableOnDeviceError) throw error;
    if (error instanceof MultiplayerError || error instanceof z.ZodError) {
      const code = error instanceof MultiplayerError ? error.code : "invalid-message";
      return reply
        .status(code === "disabled" ? 404 : code === "busy" || code === "stale-action" ? 409 : 400)
        .send({ error: code });
    }
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode && statusCode >= 400 && statusCode < 500)
      return reply.status(statusCode).send({ error: "invalid-message" });
    logger.error(error, "[multiplayer] Unexpected control route failure");
    return reply.status(500).send({ error: "unavailable" });
  });
  app.addHook("onRequest", (request, reply, done) => {
    reply.header("Cache-Control", "no-store");
    const path = request.url.split("?", 1)[0];
    if (path === "/api/multiplayer/status") return done();
    const status = service.featureState();
    if (!status.available || (path !== "/api/multiplayer/settings" && !status.enabled))
      return notFound(reply, "disabled");
    if (path === "/api/multiplayer/guest-view") return done();
    if (!requirePrivilegedAccess(request, reply, { feature: "Multiplayer controls" })) return;
    done();
  });
  app.get("/status", async () => service.status());
  app.put("/settings", { bodyLimit: 1024 }, async (request) => {
    const input = multiplayerSettingsBodySchema.parse(request.body);
    return service.settings(input.enabled);
  });
  app.post("/prepare", { bodyLimit: 1024 }, async (request) =>
    service.prepare(multiplayerPrepareBodySchema.parse(request.body)),
  );
  app.post("/host", { bodyLimit: 16_384 }, async (request) =>
    service.startHost(multiplayerHostBodySchema.parse(request.body)),
  );
  app.get("/host", async () => service.hostState());
  app.post("/host/action", { bodyLimit: MULTIPLAYER_LIMITS.sceneBytes }, async (request) =>
    service.hostParticipantAction(participantAction(request.body)),
  );
  // Room for a game's start with a world's snapshot, which can be as large as a world file.
  app.post("/host/actions", { bodyLimit: WORLD_SHARE_FILE_MAX_BYTES + 65_536 }, async (request) =>
    service.hostAction(hostAction.parse(request.body)),
  );
  app.post("/preview", { bodyLimit: 4096 }, async (request) =>
    service.preview(multiplayerPreviewBodySchema.parse(request.body).inviteCode),
  );
  app.post("/join", { bodyLimit: 16_384 }, async (request) => {
    if (request.headers["user-agent"]?.includes("MarinaraEngine/Android")) throw new MultiplayerError("unavailable");
    return service.join(multiplayerJoinBodySchema.parse(request.body));
  });
  app.get("/guest", async () => service.guestState());
  app.post("/guest/action", { bodyLimit: MULTIPLAYER_LIMITS.sceneBytes }, async (request) =>
    service.guestAction(participantAction(request.body)),
  );
  app.delete("/guest", async (request) => {
    await service.leaveGuest(multiplayerLeaveGuestQuerySchema.parse(request.query).chatId);
    return { left: true };
  });
  app.get("/guest-view", { config: { rateLimit: MULTIPLAYER_GUEST_VIEW_RATE_LIMIT } }, async (request, reply) => {
    // The current Android wrapper injects its bridge into every frame, even an opaque sandbox.
    if (request.headers["user-agent"]?.includes("MarinaraEngine/Android")) throw new MultiplayerError("unavailable");
    const [javascript, css] = await Promise.all([
      readTextFile(new URL("../../../client/dist/multiplayer/guest.js", import.meta.url)),
      readTextFile(new URL("../../../client/dist/multiplayer/guest.css", import.meta.url)),
    ]);
    const document = multiplayerGuestDocument(
      { javascript, css },
      bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24))),
    );
    return reply.headers(document.headers).send(document.html);
  });
}
