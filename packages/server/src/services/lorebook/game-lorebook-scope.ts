import { collectCapabilityLorebookClaims } from "../capability-packages/capability-lorebook-claims.service.js";
import type { CapabilityLorebookContext } from "../capability-packages/capability-lorebook-claims.service.js";

export const GAME_LOREBOOK_KEEPER_SOURCE_ID = "game-lorebook-keeper";

export type LorebookScopeExclusions = {
  excludedLorebookIds: string[];
  excludedSourceAgentIds: string[];
  /** The package claims among `excludedLorebookIds`, by package (none without a chat id). */
  claims: Array<{ packageId: string; lorebookIds: string[] }>;
  /** `excludedLorebookIds` without the claims: the user's own exclusions and Game's hidden keeper book. These
   *  always win over a provider's fallback. */
  unclaimedExcludedLorebookIds: string[];
  capabilityProvider?: CapabilityLorebookContext;
};

function readTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Resolve which lorebooks/source-agents are excluded from scope for a chat.
 *
 * Two independent sources are merged:
 *  - Per-chat user exclusions (`metadata.excludedLorebookIds`): books the user
 *    explicitly disabled for THIS chat via the Lorebooks panel. These apply in
 *    every mode — they are how a character/global/persona book (which is
 *    auto-activated, not pinned) gets turned off without unbinding it.
 *  - Game Lorebook Keeper hiding: during normal game play (keeper disabled) the
 *    keeper's managed book and source-agent are hidden so its bookkeeping does
 *    not leak into the prompt.
 *  - Package claims (only when `options.chatId` is given): books an active capability package injects itself in
 *    this chat (`registerLorebookClaims`), so the scanner doesn't inject them a second time. Callers that scan
 *    for the prompt pass the chat id; callers that only ask whether a book belongs to the chat don't.
 */
export function resolveLorebookScopeExclusions(
  chatMode: unknown,
  metadata: Record<string, unknown> | null | undefined,
  options?: { chatId?: string | null } & Pick<CapabilityLorebookContext, "regenerateMessageId" | "currentLocation">,
): LorebookScopeExclusions {
  const normalizedChatMode = typeof chatMode === "string" ? chatMode : "";
  const userExcludedLorebookIds = Array.isArray(metadata?.excludedLorebookIds)
    ? (metadata.excludedLorebookIds as unknown[]).filter(
        (value): value is string => typeof value === "string" && value.trim().length > 0,
      )
    : [];

  const hideGameKeeper = chatMode === "game" && metadata?.gameLorebookKeeperEnabled !== true;
  const gameLorebookId = hideGameKeeper ? readTrimmedString(metadata?.gameLorebookKeeperLorebookId) : null;

  // Provider dispatch is handed these same claims (capabilityProvider.claims), so exclusion and ownership agree.
  const capabilityContext = { ...metadata, mode: chatMode };
  const claims = options?.chatId
    ? collectCapabilityLorebookClaims({
        chatId: options.chatId,
        chatMode: normalizedChatMode,
        chatMeta: capabilityContext,
      })
    : { lorebookIds: [], byPackage: [] };
  const unclaimedExcludedLorebookIds = [
    ...new Set([...userExcludedLorebookIds, ...(gameLorebookId ? [gameLorebookId] : [])]),
  ];
  const claimsByPackage = claims.byPackage.map(({ packageId, lorebookIds }) => ({ packageId, lorebookIds }));

  return {
    ...(options?.chatId
      ? {
          capabilityProvider: {
            mode: normalizedChatMode,
            regenerateMessageId: options.regenerateMessageId,
            currentLocation: options.currentLocation,
            capabilityContext,
            userExcludedLorebookIds: unclaimedExcludedLorebookIds,
            claims: claimsByPackage,
          },
        }
      : {}),
    excludedLorebookIds: [...new Set([...unclaimedExcludedLorebookIds, ...claims.lorebookIds])],
    excludedSourceAgentIds: hideGameKeeper ? [GAME_LOREBOOK_KEEPER_SOURCE_ID] : [],
    claims: claimsByPackage,
    unclaimedExcludedLorebookIds,
  };
}

export function filterGameInternalAgentIds(chatMode: unknown, agentIds: string[]): string[] {
  if (chatMode !== "game") return agentIds;
  return agentIds.filter((agentId) => agentId !== "lorebook-keeper");
}
