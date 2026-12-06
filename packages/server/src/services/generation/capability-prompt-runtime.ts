import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import {
  collectCapabilityPromptContext,
  type CapabilityPromptContextRequest,
} from "../capability-packages/capability-prompt-context.service.js";
import { collectCapabilityLorebookClaims } from "../capability-packages/capability-lorebook-claims.service.js";
import type { ResolvedOwnerSpatialProjection } from "@marinara-engine/shared";
import { formatOwnerSpatialBreadcrumb } from "../spatial-context/projection.js";
import { collectRoleplayEventContext } from "../capability-packages/capability-roleplay-events.service.js";
import { rescanLorebooks, type LorebookScanResult } from "../lorebook/index.js";
import { resolveLorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
import { replaceRuntimeAgentSection, type RuntimeAgentSectionTokens } from "./runtime-agent-sections.js";

/**
 * The current location for a prompt-context request: only when the projection's map belongs to this chat's mode,
 * the same rule the Engine's own scan uses for World Maps' forced entries.
 */
export function capabilityPromptLocation(
  projection: ResolvedOwnerSpatialProjection | null | undefined,
  chatMode: string,
): CapabilityPromptContextRequest["currentLocation"] {
  if (!projection || projection.ownerMode !== chatMode) return null;
  return {
    locationId: projection.currentLocationId,
    path: formatOwnerSpatialBreadcrumb(projection).trim(),
    lorebookEntryIds: [...projection.lorebookEntryIds],
  };
}

/**
 * Re-scans lorebooks a package claimed for this chat, for the turn that package failed to deliver its own context,
 * with `excludedLorebookIds` (the user's own) in place of the scan's exclusions. Returns the activated lore as one
 * text block, or null when nothing activates.
 */
export type ClaimedLorebookRescan = (lorebookIds: string[], excludedLorebookIds: string[]) => Promise<string | null>;

function wrapFallbackLore(text: string, wrapFormat: CapabilityPromptContextRequest["wrapFormat"]): string {
  if (wrapFormat === "markdown") return `## World info\n\n${text}`;
  if (wrapFormat === "none") return text;
  return `<world_info>\n${text}\n</world_info>`;
}

/**
 * The fallback for one turn: the call site's own lorebook scan, re-run on the failed package's books
 * (`rescanLorebooks`), so it reads the turn exactly as that scan did. Undefined when the call site ran no lorebook
 * scan (lorebooks off for this request): there is no lore to put back.
 */
export function claimedLorebookFallback(
  scan: LorebookScanResult | null | undefined,
  wrapFormat: CapabilityPromptContextRequest["wrapFormat"],
): ClaimedLorebookRescan | undefined {
  if (!scan) return undefined;
  return async (lorebookIds, excludedLorebookIds) => {
    const result = await rescanLorebooks(scan, { onlyLorebookIds: lorebookIds, excludedLorebookIds });
    if (!result) return null;
    const parts = [
      result.worldInfoBefore,
      result.worldInfoAfter,
      ...result.depthEntries.map((entry) => entry.content),
      ...Object.values(result.outlets),
    ]
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    return parts.length > 0 ? wrapFallbackLore(parts.join("\n\n"), wrapFormat) : null;
  };
}

/**
 * The same read-only package placement for generation and Peek Prompt.
 *
 * A package that claimed lorebooks for this chat (`registerLorebookClaims`) had them skipped by the scan that
 * already ran. If its contributor then fails or times out, `rescanClaimedLorebooks` puts that lore back, in the
 * package's place, so a broken package never costs the turn lore the Engine would have injected on its own.
 */
export async function injectCapabilityContexts(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  request: CapabilityPromptContextRequest,
  db: DB,
  sectionTokens: ReadonlyMap<string, RuntimeAgentSectionTokens>,
  options: { rescanClaimedLorebooks?: ClaimedLorebookRescan } = {},
) {
  // The claims the scan left out, read before contributors run: a package deactivated mid-turn keeps its books.
  const claims = options.rescanClaimedLorebooks
    ? collectCapabilityLorebookClaims({ chatId: request.chatId, chatMode: request.mode, chatMeta: request.chatMeta })
    : null;
  const promptContext = await collectCapabilityPromptContext(request);
  const placed = [...promptContext.packageBlocks];
  if (claims && options.rescanClaimedLorebooks && promptContext.failedPackageIds.length > 0) {
    const failed = new Set(promptContext.failedPackageIds);
    // The user's own exclusions (and Game's hidden keeper book), without any package's claims.
    const { excludedLorebookIds } = resolveLorebookScopeExclusions(request.mode, request.chatMeta);
    // Two failed packages claiming one book put it back once.
    const restored = new Set<string>();
    for (const claim of claims.byPackage) {
      if (!failed.has(claim.packageId)) continue;
      const lorebookIds = claim.lorebookIds.filter((id) => !restored.has(id));
      if (lorebookIds.length === 0) continue;
      try {
        const text = await options.rescanClaimedLorebooks(lorebookIds, excludedLorebookIds);
        for (const id of lorebookIds) restored.add(id);
        if (text) placed.push({ packageId: claim.packageId, text });
        logger.warn(
          "[capability] %s failed to deliver context; re-scanned its %d claimed lorebook(s)",
          claim.packageId,
          lorebookIds.length,
        );
      } catch (error) {
        logger.error(error, "[capability] claimed-lorebook fallback scan failed for %s", claim.packageId);
      }
    }
  }
  const blocks = placed.flatMap((block) => {
    const tokens = sectionTokens.get(block.packageId);
    return tokens && replaceRuntimeAgentSection(messages, tokens, block.text) ? [] : [block.text];
  });
  const eventBlock = await collectRoleplayEventContext(db, request.chatId, request.targetCharacterIds ?? []);
  if (eventBlock) blocks.push(eventBlock);
  if (blocks.length > 0) {
    const context = blocks.join("\n\n");
    const systemMessage = messages.find((message) => message.role === "system");
    if (systemMessage) systemMessage.content += "\n\n" + context;
    else messages.unshift({ role: "system", content: context });
  }
  return promptContext;
}
