import type { FastifyReply, FastifyRequest } from "fastify";
import { CONVERSATION_COMMAND_AGENT_IDS, type InstalledCapabilityPackage } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isConversationCommandEnabled } from "../generation/conversation-command-runtime.js";
import { isHierarchicalMapsEnabledForChat } from "../spatial-context/activation.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createGameEngineStateStorage } from "../storage/game-engine-state.storage.js";
import { TURN_GAME_SCOPE } from "../turn-games/turn-game-runner.service.js";
import { capabilityModuleRuntime } from "./capability-module-runtime.service.js";
import { capabilityPackageManager } from "./package-manager.service.js";
import { parseScenePackageOrigin } from "./capability-scene-origin.service.js";

type ChatRecord = { id: string; mode: string; metadata: unknown };
/** What one request uses beyond what the chat has saved. */
type ChatRequestUse = { agentTypes?: readonly string[]; spatialTransition?: boolean };

/**
 * Whether a reply in this chat would be wrong without the package. A package that is neither a listed agent nor reached
 * by name (the prompt context of Slurp2 or Noodle) never holds a reply.
 */
async function chatUsesPackage(
  db: DB,
  chat: ChatRecord,
  { id, manifest }: InstalledCapabilityPackage,
  { agentTypes = [], spatialTransition = false }: ChatRequestUse,
): Promise<boolean> {
  const metadata = parseJsonRecord(chat.metadata);
  if (manifest.permissions?.includes("agent-runtime")) {
    const active =
      metadata.enableAgents === true && Array.isArray(metadata.activeAgentIds) ? metadata.activeAgentIds : [];
    if (await providesAny(id, [...active, ...agentTypes])) return true;
  }
  // Features the Engine reaches by name. Long-Term Memory needs no line: it is a listed agent.
  if (metadata.gameExperienceId === id) return true;
  if (id === "hierarchical-maps") return spatialTransition || isHierarchicalMapsEnabledForChat(metadata);
  if (
    chat.mode === "conversation" &&
    Object.entries(CONVERSATION_COMMAND_AGENT_IDS).some(
      ([command, agentId]) => agentId === id && isConversationCommandEnabled(metadata, command),
    )
  ) {
    return true;
  }
  if (manifest.kind.includes("turn-game")) {
    return !!(await createGameEngineStateStorage(db).getLatest(chat.id, TURN_GAME_SCOPE));
  }
  return false;
}

async function providesAny(packageId: string, agentTypes: readonly unknown[]): Promise<boolean> {
  if (agentTypes.length === 0) return false;
  const provided = [packageId, ...(await capabilityPackageManager.packageAgentIds(packageId))];
  return provided.some((agentId) => agentTypes.includes(agentId));
}

/** Aborts when the client goes away before it has its answer. */
export function clientGoneSignal(reply: FastifyReply): AbortSignal {
  const controller = new AbortController();
  const gone = () => {
    if (!reply.raw.writableEnded) controller.abort();
  };
  if (reply.raw.destroyed) gone();
  else reply.raw.once("close", gone);
  return controller.signal;
}

/** False when `signal` aborted during the wait: the caller must then read and save nothing. */
async function waited(packageIds: string[] | null, signal?: AbortSignal): Promise<boolean> {
  try {
    await capabilityModuleRuntime.waitForPackages(packageIds, signal);
  } catch (error) {
    if (signal?.aborted) return false;
    throw error;
  }
  return true;
}

/**
 * Waits for the packages the chat uses, judging the chat again after each wait, since its settings can change meanwhile.
 * Returns the chat as it is then, null when it was deleted, or false when `signal` aborted first.
 */
export async function waitForChatPackages<T extends ChatRecord>(
  db: DB,
  chat: T,
  signal?: AbortSignal,
  use: ChatRequestUse = {},
): Promise<T | null | false> {
  let current = chat;
  for (;;) {
    const starting = capabilityModuleRuntime.startingPackages();
    if (starting.length === 0) return current;
    const used = await Promise.all(starting.map((installed) => chatUsesPackage(db, current, installed, use)));
    const ids = starting.filter((_, index) => used[index]).map((installed) => installed.id);
    if (ids.length === 0) {
      const skipped = starting.map((installed) => installed.id).join(", ");
      logger.info("Not waiting for starting capability packages this chat does not use: %s", skipped);
      return current;
    }
    if (!(await waited(ids, signal))) return false;
    const fresh = (await createChatsStorage(db).getById(current.id)) as T | null;
    if (!fresh) return null;
    current = fresh;
  }
}

/**
 * A preHandler that waits for the packages `select` names, all of them for null. Only for routes: a function a package
 * can call while it activates would wait for itself.
 */
function waitFor(select: (request: FastifyRequest) => string[] | null | Promise<string[] | null>) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (capabilityModuleRuntime.startingPackages().length === 0) return;
    if (await waited(await select(request), clientGoneSignal(reply))) return;
    reply.hijack();
    return reply;
  };
}

// The body is not validated yet in a preHandler, so every read here allows for anything.
type GateRequest = { id?: string; agentType?: string };

export const waitForAllPackages = waitFor(() => null);
export const waitForWorldMaps = waitFor(() => ["hierarchical-maps"]);
/** A branch also tells Long-Term Memory about the new chat. */
export const waitForChatBranchPackages = waitFor(() => ["hierarchical-maps", "long-term-memory"]);
/** For a manual edit of a chat's trackers: World Maps owns the location while the chat has it on. */
export const waitForChatWorldMaps = waitFor(async (request) => {
  const chat = await createChatsStorage(request.server.db).getById((request.params as GateRequest).id!);
  return isHierarchicalMapsEnabledForChat(chat?.metadata) ? ["hierarchical-maps"] : [];
});
/** For routes whose `:id` is a package id. */
export const waitForThatPackage = waitFor((request) => [(request.params as GateRequest).id!]);

/** For agent routes: the package that provides the agent type named by the route, the saved row or the body. */
export const waitForAgentPackage = waitFor(async (request) => {
  const { id, agentType } = (request.params ?? {}) as GateRequest;
  const body = parseJsonRecord(request.body);
  const saved = id ? await createAgentsStorage(request.server.db).getById(id) : null;
  const types = [id, agentType, saved?.type, body.type, parseJsonRecord(body.agent).type];
  const starting = capabilityModuleRuntime.startingPackages();
  const provides = await Promise.all(starting.map((installed) => providesAny(installed.id, types)));
  return starting.filter((_, index) => provides[index]).map((installed) => installed.id);
});

/** For scene routes and chat delete: the package whose thread the scene started from. */
export const waitForScenePackage = waitFor(async (request) => {
  const body = parseJsonRecord(request.body);
  const chatId = typeof body.sceneChatId === "string" ? body.sceneChatId : (request.params as GateRequest)?.id;
  const chat = chatId ? await createChatsStorage(request.server.db).getById(chatId) : null;
  const origin = parseScenePackageOrigin(body.packageOrigin ?? parseJsonRecord(chat?.metadata).scenePackageOrigin);
  return origin ? [origin.packageId] : [];
});
