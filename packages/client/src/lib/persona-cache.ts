import type { Persona } from "@marinara-engine/shared";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Personas keep their own key family, though they are read as cards (#10015 D4b): Marinara-Agents packages
 * mirror these keys (Story Writer follows the "personas" prefix; bundled packages carry a copy of this table), so
 * moving them under "characters" would leave those packages stale. A Move between libraries invalidates both.
 */
export const personaCacheKeys = {
  list: ["personas"] as const,
  detail: (id: string) => ["personas", "detail", id] as const,
  /** A chat's own persona, which may be filed in the character library (moved, #10015). Under `detail` so its
   *  invalidations reach it. */
  inChat: (id: string) => ["personas", "detail", id, "in-chat"] as const,
};

/**
 * Reconcile an authoritative Persona mutation response with caches that can
 * represent it directly. Paginated lists are intentionally left to targeted
 * invalidation because a response cannot safely place an item across their
 * search, sort, and offset boundaries.
 */
export async function syncCachedPersona(qc: QueryClient, persona: Persona) {
  const listState = qc.getQueryState<Persona[]>(personaCacheKeys.list);
  const completeList = listState?.data;

  await Promise.all([
    qc.cancelQueries({ queryKey: personaCacheKeys.list, exact: true }),
    qc.cancelQueries({ queryKey: personaCacheKeys.detail(persona.id), exact: true }),
    qc.cancelQueries({ queryKey: personaCacheKeys.inChat(persona.id), exact: true }),
  ]);

  qc.setQueryData<Persona>(personaCacheKeys.detail(persona.id), persona);
  // Only a chat that already reads it; this never creates the entry.
  qc.setQueriesData<Persona>({ queryKey: personaCacheKeys.inChat(persona.id), exact: true }, persona);
  if (completeList !== undefined) {
    qc.setQueryData<Persona[]>(personaCacheKeys.list, (old) => [
      persona,
      ...(old ?? completeList).filter((row) => row.id !== persona.id),
    ]);
  }

  if (listState !== undefined && listState.data === undefined) {
    await qc.invalidateQueries({ queryKey: personaCacheKeys.list, exact: true, refetchType: "all" });
  }
}
