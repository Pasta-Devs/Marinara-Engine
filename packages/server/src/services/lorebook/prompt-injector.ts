// ──────────────────────────────────────────────
// Lorebook: Prompt Injector
// Takes activated lorebook entries and injects
// them into the prompt at the correct positions
// (WORLD_INFO_BEFORE / WORLD_INFO_AFTER / depth).
// ──────────────────────────────────────────────
import { estimateTextTokens, nameToXmlTag, type LorebookRole, type WrapFormat } from "@marinara-engine/shared";
import { wrapContent } from "../prompt/format-engine.js";
import type { LorebookImageEntry } from "../generation/lorebook-image-prompt.js";
import type { ActivatedEntry } from "./keyword-scanner.js";

/** Same per-image estimate used by provider context fitting. */
function estimateLorebookImageTokens(images: Array<{ caption: string }> = []): number {
  return images.reduce((tokens, image) => tokens + 256 + estimateTextTokens(image.caption), 0);
}

export function estimateLorebookEntryTokens(entry: { content: string; images?: Array<{ caption: string }> }): number {
  return estimateTextTokens(entry.content) + estimateLorebookImageTokens(entry.images);
}

/** Fit an entry into a budget, dropping its images before its text so text-only retries keep the lore. */
export function fitLorebookEntryToBudget(
  candidate: ActivatedEntry,
  fits: (tokens: number) => boolean,
  includeImages = true,
): { candidate: ActivatedEntry; tokens: number } | null {
  const textTokens = estimateTextTokens(candidate.entry.content);
  if (!candidate.entry.content.trim() && !candidate.entry.images?.length) return null;
  if (candidate.entry.content.trim() && !fits(textTokens)) return null;
  const images = [] as NonNullable<ActivatedEntry["entry"]["images"]>;
  let tokens = candidate.entry.content.trim() ? textTokens : 0;
  for (const image of includeImages ? (candidate.entry.images ?? []) : []) {
    const imageTokens = estimateLorebookImageTokens([image]);
    if (!fits(tokens + imageTokens)) continue;
    images.push(image);
    tokens += imageTokens;
  }
  if (tokens === 0 && images.length === 0) return null;
  return {
    candidate:
      images.length === (candidate.entry.images?.length ?? 0)
        ? candidate
        : { ...candidate, entry: { ...candidate.entry, images } },
    tokens,
  };
}

/** A prompt message ready for injection. */
export interface PromptMessage {
  role: "system" | "user" | "assistant";
  content: string;
  contextKind?: "prompt" | "history" | "injection";
  /** Optional name for multi-character */
  name?: string;
}

export interface InjectAtDepthOptions {
  /** Earliest index an entry may be inserted at. */
  minIndex?: number;
  /** Index considered "after the last message" for depth 0. Defaults to the full prompt length. */
  anchorIndex?: number;
  /**
   * Indexes of the chat messages, oldest first, when other blocks sit between them (a history split by Recent
   * History). Depth then counts these messages only: depth N goes right before the Nth newest one.
   */
  historyIndexes?: readonly number[];
}

/**
 * Join visible entries in placement order, wrapping adjacent entries with the same group tag.
 */
export function joinGroupedLorebookEntries(
  entries: ActivatedEntry[],
  separator: string,
  wrapFormat: WrapFormat = "xml",
): string {
  const visible = entries.filter(({ entry }) => entry.content.trim());
  const blocks: string[] = [];
  for (let i = 0; i < visible.length; i++) {
    const current = visible[i]!;
    const tag = current.groupTag?.trim();
    if (!tag || wrapFormat === "none") {
      blocks.push(current.entry.content);
      continue;
    }
    const parts = [current.entry.content];
    while (visible[i + 1]?.groupTag?.trim() === tag) parts.push(visible[++i]!.entry.content);
    // Reuse preset wrapping, but ensure XML names cannot be empty or start with a digit/combining mark.
    const slug = nameToXmlTag(tag);
    const safeTag = /^[\p{L}_]/u.test(slug) ? slug : `group_${slug}`;
    blocks.push(wrapContent(parts.join(separator), wrapFormat === "xml" ? safeTag : tag, wrapFormat));
  }
  return blocks.join(separator);
}

/** Position 0 = WORLD_INFO_BEFORE; position 1 = WORLD_INFO_AFTER. */
export function buildWorldInfoBlocks(
  activatedEntries: ActivatedEntry[],
  wrapFormat?: WrapFormat,
): {
  before: string;
  after: string;
} {
  // Sort by order
  const sorted = [...activatedEntries].sort((a, b) => a.entry.order - b.entry.order);

  return {
    before: joinGroupedLorebookEntries(
      sorted.filter(({ entry }) => entry.position <= 0),
      "\n\n",
      wrapFormat,
    ),
    after: joinGroupedLorebookEntries(
      sorted.filter(({ entry }) => entry.position === 1),
      "\n\n",
      wrapFormat,
    ),
  };
}

/**
 * Get entries that should be injected at specific depths in the message array.
 * Only entries with position 2 (depth injection mode) are included.
 * Position 0/1 entries always go to worldInfoBefore/After via buildWorldInfoBlocks.
 */
export function getDepthInjectedEntries(
  activatedEntries: ActivatedEntry[],
  wrapFormat?: WrapFormat,
): Array<{
  content: string;
  role: LorebookRole;
  depth: number;
  order: number;
}> {
  const sorted = activatedEntries
    .filter(({ entry }) => entry.position === 2 && entry.depth >= 0 && entry.content.trim())
    .sort((a, b) => a.entry.depth - b.entry.depth || a.entry.order - b.entry.order);
  const result: Array<{ content: string; role: LorebookRole; depth: number; order: number }> = [];
  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i]!;
    const group = [current];
    // "none" has no wrapper to share, so each entry stays its own message.
    const tag = wrapFormat === "none" ? undefined : current.groupTag?.trim();
    while (
      tag &&
      sorted[i + 1]?.groupTag?.trim() === tag &&
      sorted[i + 1]!.entry.depth === current.entry.depth &&
      sorted[i + 1]!.entry.role === current.entry.role
    ) {
      group.push(sorted[++i]!);
    }
    result.push({
      content: joinGroupedLorebookEntries(group, "\n\n", wrapFormat),
      role: current.entry.role,
      depth: current.entry.depth,
      order: current.entry.order,
    });
  }
  return result;
}

/**
 * Inject depth-based entries into a message array.
 * Depth 0 = after the latest message, depth 1 = before the last message, etc.
 */
export function injectAtDepth(
  messages: PromptMessage[],
  depthEntries: Array<{ content: string; role: LorebookRole; depth: number }>,
  options: InjectAtDepthOptions = {},
): PromptMessage[] {
  if (depthEntries.length === 0) return messages;

  const result = [...messages];
  const baseLength = messages.length;
  const minIndex = Math.min(Math.max(0, options.minIndex ?? 0), baseLength);
  const anchorIndex = Math.min(Math.max(minIndex, options.anchorIndex ?? baseLength), baseLength);
  // Without placement options, a depth of 1 or more counts chat messages (tagged "history") when the prompt has
  // them, so a depth-0 preset section or a block after the history does not push the entry one message too late.
  const historyIndexes =
    options.minIndex === undefined && options.anchorIndex === undefined
      ? messages.flatMap((message, index) => (message.contextKind === "history" ? [index] : []))
      : [];

  // Group entries by the final original-array insertion index. Computing
  // all targets before splicing keeps depth 0 anchored after the original
  // last message even when deeper entries are inserted earlier.
  const byIndex = new Map<number, Array<{ content: string; role: LorebookRole; depth: number; order: number }>>();
  for (const [order, entry] of depthEntries.entries()) {
    const depth = Number.isFinite(entry.depth) ? Math.max(0, Math.floor(entry.depth)) : 0;
    // A split history (Recent History) passes its chat message indexes: depth 0 stays at the anchor.
    const splitHistory = options.historyIndexes;
    const insertionIndex =
      splitHistory && splitHistory.length > 0
        ? depth === 0
          ? anchorIndex
          : splitHistory[Math.max(0, splitHistory.length - depth)]!
        : historyIndexes.length > 0 && depth > 0
          ? historyIndexes[Math.max(0, historyIndexes.length - depth)]!
          : Math.max(minIndex, anchorIndex - depth);
    const list = byIndex.get(insertionIndex) ?? [];
    list.push({ content: entry.content, role: entry.role, depth, order });
    byIndex.set(insertionIndex, list);
  }

  // Process later original indices first so earlier insertions do not shift them.
  const insertionIndexes = [...byIndex.keys()].sort((a, b) => b - a);

  for (const insertionIndex of insertionIndexes) {
    const entries = (byIndex.get(insertionIndex) ?? []).sort((a, b) => a.depth - b.depth || a.order - b.order);

    const toInsert: PromptMessage[] = entries.map((e) => ({
      role: e.role,
      content: e.content,
      contextKind: "injection",
    }));

    result.splice(insertionIndex, 0, ...toInsert);
  }

  return result;
}

/**
 * Apply token budget to activated entries.
 * Trims entries (by priority/order) until total tokens are within budget.
 * Uses the shared lightweight token estimator.
 */
export function applyTokenBudget(activatedEntries: ActivatedEntry[], tokenBudget: number): ActivatedEntry[] {
  if (tokenBudget <= 0) return activatedEntries;

  let totalTokens = 0;
  // Each kept entry remembers its own original, so entries sharing an id never swap images.
  const kept: Array<{ original: ActivatedEntry; candidate: ActivatedEntry; tokens: number; imageOnly: boolean }> = [];

  // Sort: constant entries first, then by order
  const sorted = [...activatedEntries].sort((a, b) => {
    if (a.entry.constant && !b.entry.constant) return -1;
    if (!a.entry.constant && b.entry.constant) return 1;
    return a.entry.order - b.entry.order;
  });

  // Text pass: text claims the budget first. Image-only entries cost nothing here and wait for the images pass.
  for (const entry of sorted) {
    const imageOnly = !entry.entry.content.trim() && Boolean(entry.entry.images?.length);
    if (imageOnly) {
      kept.push({ original: entry, candidate: entry, tokens: 0, imageOnly });
      continue;
    }
    const fitted = fitLorebookEntryToBudget(entry, (tokens) => totalTokens + tokens <= tokenBudget, false);
    if (!fitted) continue;
    totalTokens += fitted.tokens;
    kept.push({ original: entry, candidate: fitted.candidate, tokens: fitted.tokens, imageOnly });
  }

  // Images pass: add each entry's images in the same order while they still fit.
  const result: ActivatedEntry[] = [];
  for (const item of kept) {
    const fitted = fitLorebookEntryToBudget(
      item.original,
      (tokens) => totalTokens - item.tokens + tokens <= tokenBudget,
    );
    if (fitted) {
      totalTokens += fitted.tokens - item.tokens;
      result.push(fitted.candidate);
    } else if (!item.imageOnly) {
      result.push(item.candidate);
    }
    // An image-only entry whose images did not fit has nothing left to inject.
  }

  return result;
}

/**
 * Full pipeline: process activated entries into injectable content.
 */
export function processActivatedEntries(
  activatedEntries: ActivatedEntry[],
  tokenBudget: number = 0,
  wrapFormat?: WrapFormat,
): {
  worldInfoBefore: string;
  worldInfoAfter: string;
  depthEntries: Array<{ content: string; role: LorebookRole; depth: number; order: number }>;
  outlets: Record<string, string>;
  imageEntries?: LorebookImageEntry[];
  totalEntries: number;
  totalTokensEstimate: number;
} {
  // Apply budget
  // Legacy unnamed outlets have no injection target and must not count as included.
  const budgeted = applyTokenBudget(
    activatedEntries.filter(({ entry }) => entry.position !== 7 || Boolean(entry.outletName?.trim())),
    tokenBudget,
  );

  // Build blocks
  const { before, after } = buildWorldInfoBlocks(budgeted, wrapFormat);

  // Get depth entries
  const depthEntries = getDepthInjectedEntries(budgeted, wrapFormat);

  // Outlet names are deliberately exact and case-sensitive. Activated entries
  // with the same name are joined in insertion order, but are not injected at
  // any automatic lorebook position.
  const outletParts = new Map<string, ActivatedEntry[]>();
  for (const activated of [...budgeted].sort((a, b) => a.entry.order - b.entry.order)) {
    const { entry } = activated;
    if (entry.position !== 7 || !entry.outletName) continue;
    const parts = outletParts.get(entry.outletName) ?? [];
    parts.push(activated);
    outletParts.set(entry.outletName, parts);
  }
  const outlets = Object.fromEntries(
    Array.from(outletParts, ([name, parts]) => [name, joinGroupedLorebookEntries(parts, "\n", wrapFormat)]),
  );

  // Estimate tokens
  const totalTokensEstimate =
    estimateTextTokens(budgeted.map((a) => a.entry.content).join("")) +
    budgeted.reduce((tokens, a) => tokens + estimateLorebookImageTokens(a.entry.images), 0);

  return {
    worldInfoBefore: before,
    worldInfoAfter: after,
    depthEntries,
    outlets,
    ...(budgeted.some(({ entry }) => entry.images?.length)
      ? {
          imageEntries: budgeted
            .filter(({ entry }) => entry.images?.length)
            .map(({ entry }) => ({
              id: entry.id,
              name: entry.name,
              content: entry.content,
              position: entry.position,
              outletName: entry.outletName,
              images: entry.images!,
            })),
        }
      : {}),
    totalEntries: budgeted.length,
    totalTokensEstimate,
  };
}
