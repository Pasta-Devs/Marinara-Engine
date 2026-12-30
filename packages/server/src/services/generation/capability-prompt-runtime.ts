import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import {
  collectCapabilityPromptContext,
  type CapabilityPromptContextRequest,
} from "../capability-packages/capability-prompt-context.service.js";
import type { ResolvedOwnerSpatialProjection } from "@marinara-engine/shared";
import { formatOwnerSpatialBreadcrumb } from "../spatial-context/projection.js";
import { collectRoleplayEventContext } from "../capability-packages/capability-roleplay-events.service.js";
import { linkedTextBudget, type PromptWindow } from "../conversation/prompt-window.js";
import { rescanLorebooks, type LorebookScanResult } from "../lorebook/index.js";
import type { LorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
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
 * What one turn can put back for packages that claimed lorebooks and then didn't deliver: the claims its scan
 * left out, and that scan re-run on some of them.
 */
export interface ClaimedLorebookFallback {
  /** The claims the turn's scan skipped, by package: the same snapshot, so exclusion and restore agree. */
  claims: ReadonlyArray<{ packageId: string; lorebookIds: string[] }>;
  /** The claimed books the scan's lorebook providers already covered (placed, or re-scanned natively on failure). */
  covered: ReadonlySet<string>;
  /**
   * The turn's scan re-run on these claimed books (`rescanLorebooks`), with the user's own exclusions in place of
   * the scan's and within what is left of its token budget. Null when nothing activates.
   */
  rescan(lorebookIds: string[]): Promise<LorebookScanResult | null>;
}

/**
 * The fallback for one turn, from the call site's own lorebook scan and the exclusions it ran with. Undefined when
 * the call site ran no lorebook scan (lorebooks off for this request) or nothing was claimed: there is no lore to
 * put back.
 */
export function claimedLorebookFallback(
  scan: LorebookScanResult | null | undefined,
  exclusions: LorebookScopeExclusions,
): ClaimedLorebookFallback | undefined {
  if (!scan || exclusions.claims.length === 0) return undefined;
  // Every rescan of the turn shares one budget with the scan itself.
  // Provider lore doesn't count against the Engine's budget (1.850), so only the native part is already spent.
  let usedTokens = scan.nativeTokensEstimate;
  return {
    claims: exclusions.claims,
    covered: new Set(scan.providerCoveredLorebookIds),
    async rescan(lorebookIds) {
      const result = await rescanLorebooks(scan, {
        onlyLorebookIds: lorebookIds,
        excludedLorebookIds: exclusions.unclaimedExcludedLorebookIds,
        usedTokens,
      });
      if (result) usedTokens += result.totalTokensEstimate;
      return result;
    },
  };
}

function withEmittedOutletImages(result: LorebookScanResult): LorebookScanResult {
  const emitted = new Set(Object.keys(result.outlets).filter((name) => result.outlets[name]?.trim()));
  if (!result.imageEntries?.length || emitted.size === 0) return result;
  return {
    ...result,
    imageEntries: result.imageEntries.map((entry) =>
      entry.position === 7 && emitted.has(entry.outletName ?? "") ? { ...entry, outletUsed: true } : entry,
    ),
  };
}

function fallbackLoreText(
  result: LorebookScanResult,
  wrapFormat: CapabilityPromptContextRequest["wrapFormat"],
): string | null {
  const text = [
    result.worldInfoBefore,
    result.worldInfoAfter,
    ...result.depthEntries.map((entry) => entry.content),
    ...Object.values(result.outlets),
  ]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join("\n\n");
  if (!text) return null;
  if (wrapFormat === "markdown") return `## World info\n\n${text}`;
  if (wrapFormat === "none") return text;
  return `<world_info>\n${text}\n</world_info>`;
}

/**
 * The same read-only package placement for generation and Peek Prompt.
 *
 * A package that claimed lorebooks for this chat (`registerLorebookClaims`) had them skipped by the scan that
 * already ran. If its contributor then fails, times out or is gone, the fallback puts that lore back, in the
 * package's place, so a broken package never costs the turn lore the Engine would have injected on its own. The
 * restored scans come back as `restoredLorebookScans`; a call site whose later steps read the turn's scan
 * (per-responder scoping, lorebook images) merges them in with `withRestoredLorebookEntries`.
 *
 * Package events get the room that `window` has for them. Their block comes back as `eventBlock`: a call site that adds
 * instructions to the system message later puts them in front of it, because the context fit cuts from the end.
 */
export async function injectCapabilityContexts(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  request: CapabilityPromptContextRequest,
  db: DB,
  sectionTokens: ReadonlyMap<string, RuntimeAgentSectionTokens>,
  options: { claimedLorebooks?: ClaimedLorebookFallback; window?: PromptWindow } = {},
) {
  const promptContext = await collectCapabilityPromptContext(request);
  const placed = [...promptContext.packageBlocks];
  const restoredLorebookScans: LorebookScanResult[] = [];
  const fallback = options.claimedLorebooks;
  if (fallback) {
    const completed = new Set(promptContext.completedPackageIds);
    // A book another claimant delivered this turn is already in the prompt, and so is one a lorebook provider covered
    // in the scan (placed there, or re-scanned there when the provider failed): scanning it again would put the same
    // lore in twice. Books the scan did not cover still come back, whichever package claimed them.
    const restored = new Set([
      ...fallback.covered,
      ...fallback.claims.filter((claim) => completed.has(claim.packageId)).flatMap((claim) => claim.lorebookIds),
    ]);
    for (const claim of fallback.claims) {
      if (completed.has(claim.packageId)) continue;
      // Two failed packages claiming one book put it back once.
      const lorebookIds = claim.lorebookIds.filter((id) => !restored.has(id));
      if (lorebookIds.length === 0) continue;
      try {
        const result = await fallback.rescan(lorebookIds);
        for (const id of lorebookIds) restored.add(id);
        if (result) {
          const text = fallbackLoreText(result, request.wrapFormat);
          if (text) placed.push({ packageId: claim.packageId, text });
          // An image-only entry adds no text but still reaches the turn through its scan. The fallback text carries
          // every outlet, so an outlet entry's images count as used, as the assembler marks the outlets it fills.
          restoredLorebookScans.push(text ? withEmittedOutletImages(result) : result);
        }
        logger.warn(
          "[capability] %s did not deliver context; re-scanned its %d claimed lorebook(s)",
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
  const eventBlock = await collectRoleplayEventContext(
    db,
    request.chatId,
    request.targetCharacterIds ?? [],
    linkedTextBudget(messages, options.window ?? {}),
  );
  if (eventBlock) blocks.push(eventBlock);
  if (blocks.length > 0) {
    const context = blocks.join("\n\n");
    const systemMessage = messages.find((message) => message.role === "system");
    if (systemMessage) systemMessage.content += "\n\n" + context;
    else messages.unshift({ role: "system", content: context });
  }
  return { ...promptContext, restoredLorebookScans, eventBlock };
}
