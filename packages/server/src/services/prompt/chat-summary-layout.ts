import {
  hasDeferredCharacterConditionals,
  hasDeferredRelocationConditionals,
  type CharacterMacroProfile,
  type MacroContext,
  type ResolveMacroOptions,
  type WrapFormat,
} from "@marinara-engine/shared";
import { wrapContent } from "./format-engine.js";
import { resolveChatSummaryMacros } from "./macro-context.js";
import { sanitizePromptLeaf } from "./prompt-escaping.js";

/**
 * The Chat Summary as separate entries, for prompts that give each one a header or split recalled older
 * summaries from the recent ones. Without a layout the summary stays one compiled text.
 */
export type ChatSummaryPromptLayout = {
  entries: ReadonlyArray<{
    /** Literal text such as `Messages #1–#10 · Day 1 — Title`, or "" for no header. Never macro-resolved. */
    header: string;
    /** The shared text. */
    content: string;
    /** Private notes as `{{#if char == …}}` blocks (#10960), kept apart so they never decide the header. */
    notes?: string;
    /** Set only when semantic retrieval recalled older summaries next to the recent ones. */
    bucket: "older" | "recent" | null;
  }>;
  /**
   * The sentence naming the messages the prompt sends word for word, or null. It changes every turn, so it goes in
   * the prompt's context block after the history (injectCommittedTrackerContext), never in the rendered summary.
   */
  presentRange: string | null;
};

/**
 * The summaries of a reply that recalled older ones, as two layouts, for a preset with an Older Summaries marker.
 * `recent` is null when nothing but recalled summaries went in.
 */
export type RecalledSummaryLayouts = { older: ChatSummaryPromptLayout; recent: ChatSummaryPromptLayout | null };

const KNOWN_ONLY_PREFIX = "[Known only to ";

/**
 * Who can read a resolved summary body: "all" when any of it is shared, the readers named by its
 * `[Known only to …]` blocks when it is nothing but such blocks, or null when its shape is unclear.
 */
function bodyReaders(body: string): "all" | string[] | null {
  const names = new Set<string>();
  let index = 0;
  while (index < body.length) {
    if (/\s/u.test(body[index]!)) {
      index += 1;
      continue;
    }
    if (!body.startsWith(KNOWN_ONLY_PREFIX, index)) return "all";
    const colon = body.indexOf(": ", index);
    if (colon < 0) return null;
    let depth = 0;
    let end = -1;
    for (let cursor = index; cursor < body.length; cursor += 1) {
      if (body[cursor] === "[") depth += 1;
      else if (body[cursor] === "]" && --depth === 0) {
        end = cursor;
        break;
      }
    }
    if (end < 0 || colon > end) return null;
    for (const name of body.slice(index + KNOWN_ONLY_PREFIX.length, colon).split(", ")) names.add(name);
    index = end + 1;
  }
  return [...names];
}

/**
 * Resolve each entry for the readers on its own, so an entry a reader may not see loses its header too,
 * and a header only some readers may see gets their `[Known only to …]` mark. Output is prompt-safe.
 */
export function renderChatSummaryLayout(
  layout: ChatSummaryPromptLayout,
  macroCtx: MacroContext,
  macroOptions: ResolveMacroOptions | undefined,
  readers: readonly CharacterMacroProfile[] | undefined,
  wrapFormat: WrapFormat,
): string {
  const buckets = { older: [] as string[], recent: [] as string[], none: [] as string[] };
  const inOrder: string[] = [];
  const resolve = (text: string | undefined) =>
    text ? sanitizePromptLeaf(resolveChatSummaryMacros(text, macroCtx, macroOptions, readers), wrapFormat).trim() : "";
  for (const entry of layout.entries) {
    const shared = resolve(entry.content);
    const body = [shared, resolve(entry.notes)].filter(Boolean).join("\n\n");
    if (!body) continue;
    let block = body;
    // The shared text decides the header; notes follow it, so a condition in them can't take the header away.
    const lead = shared || body;
    // A condition left for a later responder can still empty the body, so such an entry keeps no header.
    const header =
      hasDeferredCharacterConditionals(lead) || hasDeferredRelocationConditionals(lead)
        ? ""
        : sanitizePromptLeaf(entry.header, wrapFormat).trim();
    if (header) {
      const who = bodyReaders(lead);
      if (who === "all") block = `${header}:\n${body}`;
      else if (who?.length) block = `${KNOWN_ONLY_PREFIX}${who.join(", ")}: ${header}]\n${body}`;
    }
    buckets[entry.bucket ?? "none"].push(block);
    inOrder.push(block);
  }
  const join = (blocks: string[]) => blocks.join("\n\n");
  const split = buckets.older.length > 0 && buckets.recent.length > 0;
  return split
    ? [
        join(buckets.none),
        wrapContent(join(buckets.older), "Older Summaries", wrapFormat).trim(),
        wrapContent(join(buckets.recent), "Recent Summaries", wrapFormat).trim(),
      ]
        .filter(Boolean)
        .join("\n\n")
    : join(inOrder);
}
