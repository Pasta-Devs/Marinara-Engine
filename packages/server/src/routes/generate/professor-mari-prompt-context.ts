import { estimateTextTokens, PROFESSOR_MARI_ID, sliceTextToTokenBudget } from "@marinara-engine/shared";

import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { buildMariAssistantPrompt } from "../../db/seed-mari.js";
import { getOfficialAgentCatalogKnowledge } from "../../services/professor-mari/official-agent-knowledge.js";
import { createEntityEmbeddingStore } from "../../services/entity-embedding-store.js";
import type { EntitySearchType } from "../../services/entity-semantic-search.js";
import { localEmbed } from "../../platform/local-models/local-embedder.js";
import { cosineSimilarity } from "../../services/lorebook/embeddings.js";
import { embedMemoryRecallTexts, type MemoryRecallEmbeddingSource } from "../../services/memory-recall.js";
import { measureContextBudget, type ChatMessage, type ChatOptions } from "../../services/llm/base-provider.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";

type ProfessorMariCharactersStore = {
  list(): Promise<Array<{ id?: string | null; data?: unknown }>>;
  listPersonas(): Promise<Array<{ data: { name?: unknown } }>>;
};

type NamedListStore = {
  list(): Promise<unknown[]>;
};

// When the conversation can be embedded, the name lists are ranked by relevance to it and trimmed
// to a small top-K instead of an arbitrary alphabetical slice. This runs only on the volatile tail
// (so it never churns the cached system prefix), embeds ONLY the conversation query per turn (the
// entities use the persisted store's vectors), and degrades to the alphabetical list below when the
// embedder is unavailable or cold.
const MAX_MARI_RELEVANT_NAMES_PER_TYPE = 12;
const MARI_RELEVANCE_TYPES: EntitySearchType[] = ["character", "persona", "lorebook", "chat", "preset"];

// Per-category cap on the <available_names> reference lists. Bounds the tokens on large libraries
// and, with the deterministic sort below, keeps the block byte-stable across turns so it doesn't
// churn the prompt prefix. A code constant, not a user setting. Fetching still works for any exact
// name beyond the cap (see <data_access>).
export const MAX_MARI_AVAILABLE_NAMES_PER_TYPE = 100;

// Lexicographic UTF-16 code-unit order (JS string relational comparison), not localeCompare:
// ICU-independent, so the emitted block is byte-identical across Node builds (small-icu vs
// full-icu).
function compareCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Dedupe → sort → cap. Sorted by name rather than store order, so merely touching an item
// (updatedAt bump) doesn't reorder the output.
function buildNameSection(type: string, rawNames: Array<string | null>): string | null {
  const unique = Array.from(new Set(rawNames.filter((name): name is string => name !== null)));
  if (unique.length === 0) return null;
  unique.sort(compareCodeUnit);

  const shown = unique.slice(0, MAX_MARI_AVAILABLE_NAMES_PER_TYPE);
  const overflow = unique.length - shown.length;
  const lines = [shown.join(", ")];
  if (overflow > 0) {
    lines.push(
      `…and ${overflow} more not listed — you can still fetch any of them by exact name if the user names one.`,
    );
  }
  return `<available_names type="${type}">\n${lines.join("\n")}\n</available_names>`;
}

// Emit names in relevance-rank order, deduped and capped to a small top-K, with an
// overflow hint counted from the DEDUPED set (so shared names don't overstate it).
function buildRankedNameSection(type: string, orderedNames: string[]): string | null {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of orderedNames) {
    const name = raw.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    unique.push(name);
  }
  if (unique.length === 0) return null;
  const shown = unique.slice(0, MAX_MARI_RELEVANT_NAMES_PER_TYPE);
  const overflow = unique.length - shown.length;
  const lines = [shown.join(", ")];
  if (overflow > 0) {
    lines.push(
      `…and ${overflow} more not shown (these are ranked by relevance to this conversation) — fetch any item by name or description.`,
    );
  }
  return `<available_names type="${type}">\n${lines.join("\n")}\n</available_names>`;
}

// Rank each type's entities by cosine similarity of their stored embedding to the
// conversation query. Embeds ONLY the query (once — memoized across the turn's
// follow-up passes via queryEmbeddingCache); entities are never embedded here.
// A type with NO warmed embeddings falls back to the alphabetical list rather
// than emit an arbitrary insertion-order slice mislabeled as relevance-ranked.
// Returns null (→ full alphabetical fallback) when the embedder is unavailable.
async function buildRelevanceRankedSections(
  db: DB,
  queryText: string,
  embeddingSource: MemoryRecallEmbeddingSource | null | undefined,
  queryEmbeddingCache: Map<string, number[] | null> | undefined,
): Promise<string[] | null> {
  try {
    const sourceId = embeddingSource?.spaceId ?? embeddingSource?.label ?? "local";
    const cacheKey = `${sourceId}\u0000${queryText}`;
    let queryEmbedding = queryEmbeddingCache?.get(cacheKey);
    if (queryEmbedding === undefined) {
      const [embedded] = await embedMemoryRecallTexts([queryText], { embeddingSource, localEmbedder: localEmbed });
      queryEmbedding = embedded && embedded.length > 0 ? embedded : null;
      queryEmbeddingCache?.set(cacheKey, queryEmbedding);
    }
    if (!queryEmbedding || queryEmbedding.length === 0) return null; // unavailable ⇒ fall back

    const store = createEntityEmbeddingStore(db, sourceId);
    const sections: string[] = [];
    for (const type of MARI_RELEVANCE_TYPES) {
      const candidates = await store.listCandidates(type);
      if (candidates.length === 0) continue;
      const scored = candidates.map((candidate) => ({
        name: candidate.name,
        score:
          candidate.embedding && candidate.embedding.length === queryEmbedding!.length
            ? cosineSimilarity(queryEmbedding!, candidate.embedding)
            : -1,
      }));
      const anyWarm = scored.some((entry) => entry.score > -1);
      const section = anyWarm
        ? buildRankedNameSection(
            type,
            [...scored].sort((a, b) => b.score - a.score).map((entry) => entry.name),
          )
        : buildNameSection(
            type,
            candidates.map((candidate) => candidate.name),
          );
      if (section) sections.push(section);
    }
    return sections.length > 0 ? sections : null;
  } catch (err) {
    logger.warn(err, "[mari-prompt] relevance ranking failed; falling back to alphabetical names");
    return null;
  }
}

const LOADED_CONTEXT_OPEN =
  "<loaded_context>\nThe following items were previously fetched and are available for reference:\n\n";
const LOADED_CONTEXT_CLOSE = "\n</loaded_context>";

/**
 * Fetched items stand in one message, which the context fit would remove whole when it is too large. So only the items
 * that fit beside everything else that stays are sent, the newest first and each whole, and the others are named. A
 * newest item that is larger than all the room is shortened. Older turns give way to the items.
 */
export function fitMariFetchedItems(
  messages: ChatMessage[],
  window: { maxContext?: number; maxTokens?: number; tools?: ChatOptions["tools"] },
): ChatMessage[] {
  const { maxContext } = window;
  const index = messages.findIndex(
    (message) => message.contextKind === "injection" && message.content.includes(LOADED_CONTEXT_OPEN),
  );
  if (!maxContext || index < 0) return messages;
  const { content } = messages[index]!;
  const start = content.indexOf(LOADED_CONTEXT_OPEN) + LOADED_CONTEXT_OPEN.length;
  const end = content.lastIndexOf(LOADED_CONTEXT_CLOSE);
  const withItems = (items: string[]) => ({
    ...messages[index]!,
    content: content.slice(0, start) + items.join("\n\n") + content.slice(end),
  });

  const newestTurn = messages.reduce(
    (newest, message, at) => (message.role === "user" && message.contextKind === "history" ? at : newest),
    -1,
  );
  const kept = messages.filter(
    (message, at) => at !== index && (message.contextKind !== "history" || at === newestTurn),
  );
  // The context fit lets a long reply give way down to a quarter of the window.
  const maxTokens = Math.min(window.maxTokens ?? 0, Math.floor(maxContext / 4));
  const roomBeside = (items: string[]) => {
    const budget = measureContextBudget([...kept, withItems(items)], { maxContext, maxTokens, tools: window.tools });
    return budget.inputBudget - budget.estimatedTokens;
  };
  const items = content.slice(start, end).split(/\n\n(?=<fetched_data key=")/u);
  if (roomBeside(items) >= 0) return messages;

  const nameOf = (item: string) => /^<fetched_data key="(.*)">$/mu.exec(item)?.[1] ?? "";
  const leftOutNote = (names: string[]) =>
    `(${names.length} fetched item(s) were too large to include here: ${names.join("; ")}. You can still fetch any of them by exact name if the user names one.)`;
  let room = roomBeside([leftOutNote(items.map(nameOf))]);
  const shown: string[] = [];
  const leftOut: string[] = [];
  for (const [age, item] of items.reverse().entries()) {
    const cost = (text: string) => estimateTextTokens(text) + 1;
    const fitting = age === 0 && cost(item) > room ? shortenFetchedItem(item, room - 1) : item;
    if (cost(fitting) <= room) {
      shown.unshift(fitting);
      room -= cost(fitting);
    } else {
      leftOut.unshift(nameOf(item));
    }
  }
  const fitted = [...messages];
  fitted[index] = withItems(leftOut.length > 0 ? [...shown, leftOutNote(leftOut)] : shown);
  return fitted;
}

/** The start of a fetched item, with a note on how much is missing, or the item as it is when not even that fits. */
function shortenFetchedItem(item: string, tokenBudget: number): string {
  const bodyStart = item.indexOf("\n") + 1;
  const bodyEnd = item.lastIndexOf("\n</fetched_data>");
  const body = item.slice(bodyStart, bodyEnd);
  const around = (text: string) =>
    `${item.slice(0, bodyStart)}${text}\n...[truncated ${body.length - text.length} chars]${item.slice(bodyEnd)}`;
  const head = sliceTextToTokenBudget(body, tokenBudget - estimateTextTokens(around("")));
  return head ? around(head) : item;
}

/**
 * Builds Professor Mari's Home-assistant prompt context, split into two halves:
 *
 * - `stablePrompt`: the invariant instruction block (buildMariAssistantPrompt()).
 *   The caller appends this to the system message.
 * - `volatileContext`: the `<available_names>` reference lists plus any `<loaded_context>` fetched
 *   data. The caller injects this as a tail user-role message (contextKind "injection") so a change
 *   to the library or a `[fetch:]` doesn't invalidate the static system prefix.
 */
export async function resolveProfessorMariPromptContext(args: {
  chatMeta: Record<string, unknown>;
  chars: ProfessorMariCharactersStore;
  lorebooksStore: NamedListStore;
  chats: NamedListStore;
  presets: NamedListStore;
  /** Enables relevance ranking (all four are needed; otherwise the list is alphabetical). */
  db?: DB;
  queryText?: string;
  embeddingSource?: MemoryRecallEmbeddingSource | null;
  vectorizerAvailable?: boolean;
  /** Request-scoped cache so the query is embedded once across a turn's follow-up passes. */
  queryEmbeddingCache?: Map<string, number[] | null>;
  /** Optional override for callers/tests pinning a static catalog snapshot. */
  agentCatalogBlock?: string;
  /** Optional cancellation signal for bounding live catalog lookup during prompt assembly. */
  signal?: AbortSignal;
}): Promise<{ stablePrompt: string; volatileContext: string }> {
  const volatileSections: string[] = [];

  // Preferred path: rank the lists by relevance to the conversation. Falls
  // through to the alphabetical list when ranking is disabled/unavailable.
  let namesSections: string[] | null = null;
  if (args.db && args.vectorizerAvailable && args.queryText?.trim()) {
    namesSections = await buildRelevanceRankedSections(
      args.db,
      args.queryText,
      args.embeddingSource,
      args.queryEmbeddingCache,
    );
  }

  if (!namesSections) {
    try {
      const allChars = await args.chars.list();
      const allPersonasList = await args.chars.listPersonas();
      const allLorebooks = await args.lorebooksStore.list();
      const allChats = await args.chats.list();
      const allPresets = await args.presets.list();

      const charNames = allChars
        .filter((c) => c.id !== PROFESSOR_MARI_ID)
        .map((c) => {
          try {
            const d = typeof c.data === "string" ? JSON.parse(c.data) : c.data;
            return trimmedStringOrNull(d?.name);
          } catch {
            return null;
          }
        });

      const personaNames = allPersonasList.map((p) => trimmedStringOrNull(p.data.name));
      const lorebookNames = allLorebooks.map((row) => trimmedStringOrNull((row as { name?: unknown })?.name));
      const chatNames = allChats.map((row) => trimmedStringOrNull((row as { name?: unknown })?.name));
      const presetNames = allPresets.map((row) => trimmedStringOrNull((row as { name?: unknown })?.name));

      namesSections = [
        buildNameSection("character", charNames),
        buildNameSection("persona", personaNames),
        buildNameSection("lorebook", lorebookNames),
        buildNameSection("chat", chatNames),
        buildNameSection("preset", presetNames),
      ].filter((section): section is string => section !== null);
    } catch {
      // Non-critical: continue without name lists.
      namesSections = null;
    }
  }

  if (namesSections && namesSections.length > 0) volatileSections.push(namesSections.join("\n\n"));

  const mariContext = args.chatMeta.mariContext as Record<string, string> | undefined;
  if (mariContext && Object.keys(mariContext).length > 0) {
    const contextSections: string[] = [];
    for (const [key, value] of Object.entries(mariContext)) {
      contextSections.push(`<fetched_data key="${key}">\n${value}\n</fetched_data>`);
    }
    volatileSections.push(LOADED_CONTEXT_OPEN + contextSections.join("\n\n") + LOADED_CONTEXT_CLOSE);
  }

  const agentCatalogBlock =
    args.agentCatalogBlock ??
    (await getOfficialAgentCatalogKnowledge({ runtime: "assistant", signal: args.signal, timeoutMs: 2_000 })).block;
  return {
    stablePrompt: buildMariAssistantPrompt(agentCatalogBlock),
    volatileContext: volatileSections.join("\n\n"),
  };
}
