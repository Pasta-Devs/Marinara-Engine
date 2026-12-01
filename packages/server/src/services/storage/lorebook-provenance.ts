// Message-provenance parsing shared by the lorebook store and the chat
// message-delete cascade. A leaf module on purpose: lorebooks.storage already
// imports chats.storage, so neither side can host this without a cycle.
import type { SourceMessageRef } from "@marinara-engine/shared";

/**
 * Parse an entry's source-ref JSON column. Accepts the stored shape
 * ({ id, swipeIndex } objects) and bare id strings, dropping malformed
 * entries and de-duplicating on (id, swipeIndex) so repeated writes over the
 * same turn cannot grow the array unboundedly.
 */
export function parseSourceMessageRefs(value: unknown): SourceMessageRef[] {
  const normalize = (items: unknown[]): SourceMessageRef[] =>
    items
      .map((item) => {
        if (typeof item === "string") return { id: item, swipeIndex: null };
        if (item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string") {
          const swipeIndex = (item as { swipeIndex?: unknown }).swipeIndex;
          return {
            id: (item as { id: string }).id,
            swipeIndex: typeof swipeIndex === "number" ? swipeIndex : null,
          };
        }
        return null;
      })
      .filter((ref): ref is SourceMessageRef => ref !== null && ref.id.trim().length > 0)
      .filter(
        (ref, index, all) =>
          all.findIndex((other) => other.id === ref.id && other.swipeIndex === ref.swipeIndex) === index,
      );
  if (Array.isArray(value)) return normalize(value);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? normalize(parsed) : [];
  } catch {
    return [];
  }
}

/**
 * #9999: how an agent-written entry reads while its chat sits on the active swipes. A regenerate keeps the message and
 * switches its swipe, so lore an agent wrote from the swipe left behind must not steer the next reply, nor reach an
 * agent as something it already knows (Lorebook Keeper would write it back under the new swipe, and it would stay for
 * good). The entry reads as its depth-1 snapshot when that still holds (an older entry the left swipe rewrote), and is
 * hidden when nothing does (one the left swipe created). Swiping back brings that swipe's version back.
 */
export type AgentLoreSwipeState =
  | { view: "current" }
  | {
      view: "previous";
      content: string;
      sourceMessageRefs: SourceMessageRef[];
      sourceAgentId: string | null;
      /** The snapshot's keys, tag and description; null for a snapshot from before they were kept (entry's stay). */
      keys: string[] | null;
      tag: string | null;
      description: string | null;
    }
  | { view: "hidden" };

/**
 * #9999: message id → the swipe index a reader treats as active instead of the stored one. A regenerate maps its
 * message to -1 until the new swipe is saved (no swipe of it holds, so the reply being replaced steers nothing), and a
 * write maps its own refs, so it is judged by the swipe it came from even when the chat has moved on since.
 */
export type SwipeOverride = ReadonlyMap<string, number>;

/** `base` with the numbered swipes of `refs` on top: what a write from those refs is judged against. */
export function swipeOverrideFromRefs(
  refs: readonly SourceMessageRef[] | null | undefined,
  base?: SwipeOverride,
): Map<string, number> {
  const override = new Map(base);
  for (const ref of refs ?? []) if (typeof ref.swipeIndex === "number") override.set(ref.id, ref.swipeIndex);
  return override;
}

/**
 * Whether refs hold for the active swipes (message id → active swipe index); a missing message, or one overridden to
 * -1, never holds.
 */
export function sourceRefsHold(refs: readonly SourceMessageRef[], activeSwipes: ReadonlyMap<string, number>): boolean {
  return refs.every((ref) => {
    const active = activeSwipes.get(ref.id);
    return active !== undefined && active >= 0 && (ref.swipeIndex === null || active === ref.swipeIndex);
  });
}

/** The view of one entry from its refs, its stored snapshot columns and the active swipes of every ref'd message. */
export function agentLoreSwipeState(
  sourceMessageRefs: readonly SourceMessageRef[],
  snapshot:
    | {
        previousContent: unknown;
        previousSourceMessageRefs: unknown;
        previousSourceAgentId: unknown;
        previousKeys?: unknown;
        previousTag?: unknown;
        previousDescription?: unknown;
      }
    | undefined,
  activeSwipes: ReadonlyMap<string, number>,
): AgentLoreSwipeState {
  if (sourceMessageRefs.length === 0 || sourceRefsHold(sourceMessageRefs, activeSwipes)) return { view: "current" };
  if (!snapshot || typeof snapshot.previousContent !== "string") return { view: "hidden" };
  const previousRefs = parseSourceMessageRefs(snapshot.previousSourceMessageRefs);
  if (!sourceRefsHold(previousRefs, activeSwipes)) return { view: "hidden" };
  return {
    view: "previous",
    content: snapshot.previousContent,
    sourceMessageRefs: previousRefs,
    sourceAgentId: typeof snapshot.previousSourceAgentId === "string" ? snapshot.previousSourceAgentId : null,
    keys: parseSnapshotKeys(snapshot.previousKeys),
    tag: typeof snapshot.previousTag === "string" ? snapshot.previousTag : null,
    description: typeof snapshot.previousDescription === "string" ? snapshot.previousDescription : null,
  };
}

/**
 * What an agent write builds on: the entry as its view reads it, or blank (keys, tag and description too) when it is
 * hidden.
 */
export function agentLoreWriteBase<T extends object>(entry: T, state: AgentLoreSwipeState | undefined): T {
  if (state?.view === "hidden") return { ...entry, content: "", keys: [], tag: "", description: "" };
  if (state?.view !== "previous") return entry;
  return {
    ...entry,
    content: state.content,
    ...(state.keys ? { keys: state.keys } : {}),
    ...(state.tag !== null ? { tag: state.tag } : {}),
    ...(state.description !== null ? { description: state.description } : {}),
  };
}

function parseSnapshotKeys(value: unknown): string[] | null {
  if (typeof value !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string") : null;
  } catch {
    return null;
  }
}
