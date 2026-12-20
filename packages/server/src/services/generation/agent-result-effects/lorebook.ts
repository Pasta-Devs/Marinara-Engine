import {
  BUILT_IN_AGENTS,
  customAgentHasCapability,
  parseLorebookWriterOrder,
  type AgentResult,
} from "@marinara-engine/shared";
import { logger } from "../../../lib/logger.js";
import { isAgentWriteApprovalEnvelope } from "../../../routes/generate/agent-write-approval.js";
import {
  getLorebookNamingScheme,
  persistLorebookKeeperUpdates,
} from "../../../routes/generate/lorebook-keeper-utils.js";
import { resolveCustomWritableLorebookIds } from "../agent-prompt-runtime.js";
import type { AgentResultEffectDeps } from "./types.js";

/**
 * Writes the Lorebook Keeper's entries (or a custom agent's with lorebook permissions) into the chat's books.
 *
 * 1. A write the user must approve first is left for the approval commit.
 * 2. A custom agent needs "edit lorebooks" (into its writable books) or "create lorebooks" (a new book).
 * 3. The entries are anchored to the turn's messages, so deleting the turn removes them again.
 * 4. An updated entry loses its embedding with its old content; the route's re-embedder restores it for recall.
 */
export async function applyLorebookResult(result: AgentResult, deps: AgentResultEffectDeps): Promise<void> {
  const target = deps.lorebook;
  const report = (status: "applied" | "pending_approval" | "failed") => target.onStatus?.(result.agentId, status);
  try {
    if (isAgentWriteApprovalEnvelope(result.data)) {
      report("pending_approval");
      return;
    }
    const resultAgent = target.findAgent(result);
    const isBuiltIn = BUILT_IN_AGENTS.some((agent) => agent.id === result.agentType);
    const canEdit =
      isBuiltIn || (resultAgent ? customAgentHasCapability(resultAgent.settings, "edit_lorebooks") : false);
    const canCreate =
      isBuiltIn || (resultAgent ? customAgentHasCapability(resultAgent.settings, "create_lorebooks") : false);
    if (!canEdit && !canCreate) {
      report("failed");
      return;
    }

    const rawUpdates = (result.data as { updates?: unknown }).updates;
    const updates = Array.isArray(rawUpdates) ? (rawUpdates as Array<Record<string, unknown>>) : [];
    if (updates.length > 0) {
      const { agentContext } = target;
      const memory = agentContext.memory;
      const customWritableLorebookIds =
        !isBuiltIn && resultAgent
          ? resolveCustomWritableLorebookIds(resultAgent.settings)
          : agentContext.writableLorebookIds;
      const writableLorebookIds = canEdit ? customWritableLorebookIds : null;
      const preferredTargetLorebookId =
        !isBuiltIn && resultAgent
          ? (writableLorebookIds?.[0] ?? null)
          : typeof memory._lorebookKeeperTargetLorebookId === "string"
            ? memory._lorebookKeeperTargetLorebookId
            : null;
      if (!canCreate && !preferredTargetLorebookId && !writableLorebookIds?.length) {
        report("failed");
        return;
      }
      await persistLorebookKeeperUpdates({
        lorebooksStore: target.lorebooksStore,
        chatId: deps.chatId,
        chatName: target.chatName,
        preferredTargetLorebookId,
        writableLorebookIds,
        allowTargetRouting: !isBuiltIn || memory._lorebookKeeperTargetIsExplicit !== true,
        writableLorebooks: Array.isArray(memory._writableLorebooks)
          ? (memory._writableLorebooks as Array<{ id: string; name: string }>)
          : undefined,
        writerOrder:
          resultAgent?.isCustomAgent === true
            ? parseLorebookWriterOrder(resultAgent.settings.newLorebookEntryOrder)
            : undefined,
        lorebookNamingScheme: getLorebookNamingScheme(resultAgent?.settings),
        worldName: agentContext.characters[0]?.world ?? target.chatName,
        sourceAgentId: isBuiltIn || !resultAgent?.id ? "lorebook-keeper" : resultAgent.id,
        sourceMessageRefs: target.sourceMessageRefs(result),
        updates,
        // A run cancelled for its reply (regenerated, or a swipe deleted) writes nothing more (#9999).
        signal: target.signal,
        revectorizeEntry: target.revectorizeEntry,
      });
      deps.signal?.throwIfAborted();
    }
    report("applied");
  } catch (err) {
    deps.signal?.throwIfAborted();
    // Generate's run was cancelled for its reply: the write stops quietly, as before.
    if (target.signal?.aborted) return;
    report("failed");
    logger.warn(
      err,
      "[agent-effects] Could not save the lorebook entries origin=%s chatId=%s agent=%s",
      deps.origin,
      deps.chatId,
      result.agentId,
    );
  }
}
