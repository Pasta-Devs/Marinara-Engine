import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CharacterData } from "@marinara-engine/shared";
import {
  cardFieldValue,
  cardSavePatch,
  changedCardFields,
  mergeServerCard,
  savedFieldMerge,
  touchedCardFields,
  withCardFieldValue,
  type CardDraft,
  type CardFieldKey,
} from "../components/cards/card-editor-fields";
import { useCardEditorSave } from "./use-card-editor-save";

/** A card row as the card read answers it: `data` is JSON text or already parsed. */
export interface CardEditorRow {
  id: string;
  data: unknown;
  comment?: string | null;
}

/** The card row's draft, or null when its data can't be read. */
export function cardDraftOfRow(row: CardEditorRow | null | undefined): CardDraft | null {
  if (!row) return null;
  try {
    const data = typeof row.data === "string" ? (JSON.parse(row.data) as unknown) : row.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    // An older card may have no extensions record; the editor reads `data.extensions.*` throughout. Adds no field, so
    // the card stays clean and a save sends nothing for it.
    const { extensions } = data as { extensions?: unknown };
    const withExtensions =
      extensions && typeof extensions === "object" && !Array.isArray(extensions) ? data : { ...data, extensions: {} };
    return { data: withExtensions as CharacterData, comment: row.comment ?? "" };
  } catch {
    return null;
  }
}

export type CardSavePatch = ReturnType<typeof cardSavePatch>;
export type CardSaveOutcome = "saved" | "edited" | "failed";

/**
 * One card editor's draft against the card it loaded (#10015 D4d-2a), for either library.
 *
 * - Dirty compares values, field by field: undoing an edit makes the card clean again.
 * - A refetch of the same card fills the fields the user hasn't touched; a field the user edited keeps their text,
 *   and `onConflict` hears when the server changed it too.
 * - A save sends only the changed fields. While it runs, typing goes on: a sent field not edited again takes the
 *   server's canonical value (a trimmed summary), one edited again keeps the draft. The answer may arrive as a cache
 *   refetch before the request resolves; both take the same path, so neither raises a false conflict.
 * - `adoptServerWrite` mirrors a write the server already has (a lorebook embed, a cleared crop): the draft and the
 *   loaded card move together, so it is not an unsaved edit.
 */
export function useCardEditorSession(options: {
  id: string | null;
  row: CardEditorRow | null | undefined;
  onConflict?: (conflicts: CardFieldKey[], useServerValues: () => void) => void;
}) {
  const { id, row, onConflict } = options;
  const [draft, renderDraft] = useState<CardDraft | null>(null);
  const [base, renderBase] = useState<CardDraft | null>(null);
  const draftRef = useRef<CardDraft | null>(null);
  const baseRef = useRef<CardDraft | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  /** Bumped on every open and close: a conflict toast from an earlier open of the same card can't act. */
  const openRef = useRef(0);
  /** Per-field edit counters: which edits a save carried, never whether a field is dirty. */
  const versionsRef = useRef(new Map<CardFieldKey, number>());
  /** The save in flight: the fields it sent and at which edit. */
  const pendingRef = useRef<ReadonlyMap<CardFieldKey, number> | null>(null);
  const onConflictRef = useRef(onConflict);
  useLayoutEffect(() => {
    onConflictRef.current = onConflict;
  });
  const { saving, runSave, pendingSave } = useCardEditorSave(id);

  const commit = useCallback((nextDraft: CardDraft | null, nextBase?: CardDraft | null) => {
    draftRef.current = nextDraft;
    renderDraft(nextDraft);
    if (nextBase !== undefined) {
      baseRef.current = nextBase;
      renderBase(nextBase);
    }
  }, []);

  /** Merge a server copy into the draft; during a save, see `savedFieldMerge`. */
  const mergeServer = useCallback(
    (server: CardDraft, answer: boolean) => {
      const current = draftRef.current;
      const loaded = baseRef.current;
      if (!current || !loaded) {
        commit(server, server);
        return;
      }
      const pending = pendingRef.current;
      const sets = pending ? savedFieldMerge(pending, versionsRef.current, answer) : {};
      const merged = mergeServerCard(current, loaded, server, sets);
      commit(merged.draft, server);
      // The fields a running save sent are adopted or preserved, never conflicts: what is left is someone else's.
      if (merged.conflicts.length === 0) return;
      const conflicts = merged.conflicts;
      const open = openRef.current;
      onConflictRef.current?.(conflicts, () => {
        // The toast can outlive a switch to another card, or a reopen of this one.
        if (openRef.current !== open) return;
        let next = draftRef.current;
        if (!next) return;
        // The user's choice: a running save's answer must not replace it.
        for (const key of conflicts) versionsRef.current.set(key, (versionsRef.current.get(key) ?? 0) + 1);
        // A later refetch may have moved on since the toast: the base holds the newest copy.
        const latest = baseRef.current ?? server;
        for (const key of conflicts) next = withCardFieldValue(next, key, cardFieldValue(latest, key));
        commit(next);
      });
    },
    [commit],
  );
  /** Merge a server copy of this card into the draft (a refetch, a read after someone else's write). */
  const adoptServer = useCallback((server: CardDraft) => mergeServer(server, false), [mergeServer]);

  // Load on open or on a switch; merge a refetch of the same card.
  useEffect(() => {
    if (!row || row.id !== id) return;
    const server = cardDraftOfRow(row);
    if (loadedIdRef.current !== row.id) {
      loadedIdRef.current = row.id;
      openRef.current += 1;
      versionsRef.current.clear();
      pendingRef.current = null;
      commit(server, server);
      return;
    }
    if (server) adoptServer(server);
  }, [id, row, adoptServer, commit]);

  // A switch drops the previous card at once: until the next row loads, nothing can save its diff to the new id.
  useLayoutEffect(() => {
    const versions = versionsRef.current;
    const opens = openRef;
    return () => {
      opens.current += 1;
      loadedIdRef.current = null;
      pendingRef.current = null;
      versions.clear();
      commit(null, null);
    };
  }, [id, commit]);

  const changedKeys = useMemo(() => changedCardFields(draft, base), [draft, base]);
  const dirty = changedKeys.length > 0;
  /** Dirty as of now, for handlers that outlive a render. */
  const isDirty = useCallback(() => changedCardFields(draftRef.current, baseRef.current).length > 0, []);
  /** The draft's card data as of now. */
  const dataRef = useMemo(
    () => ({
      get current() {
        return draftRef.current?.data ?? null;
      },
    }),
    [],
  );

  const edit = useCallback(
    (next: CardDraft) => {
      const previous = draftRef.current;
      for (const key of touchedCardFields(previous, next))
        versionsRef.current.set(key, (versionsRef.current.get(key) ?? 0) + 1);
      commit(next);
    },
    [commit],
  );

  /** A user edit of the card data. */
  const setData = useCallback(
    (update: CharacterData | ((current: CharacterData) => CharacterData)) => {
      const previous = draftRef.current;
      if (!previous) return;
      edit({ ...previous, data: typeof update === "function" ? update(previous.data) : update });
    },
    [edit],
  );

  /** A user edit of the card's comment. */
  const setComment = useCallback(
    (comment: string) => {
      const previous = draftRef.current;
      if (!previous) return;
      edit({ ...previous, comment });
    },
    [edit],
  );

  /** A write the server already holds: the draft and the loaded card both take it. */
  const adoptServerWrite = useCallback(
    (update: (data: CharacterData) => CharacterData) => {
      const current = draftRef.current;
      const loaded = baseRef.current;
      if (!current || !loaded) return;
      commit({ ...current, data: update(current.data) }, { ...loaded, data: update(loaded.data) });
    },
    [commit],
  );

  const revert = useCallback(() => {
    const loaded = baseRef.current;
    if (!loaded) return;
    versionsRef.current.clear();
    commit(structuredClone(loaded));
  }, [commit]);

  /**
   * Save the changed fields through `write`. Resolves "saved" when it landed and nothing is left unsaved, "edited"
   * when it landed but the user typed meanwhile, "failed" when it was refused or another save is running.
   */
  const save = useCallback(
    async (
      write: (patch: CardSavePatch) => Promise<unknown>,
      reportFailure: (error: unknown) => void,
    ): Promise<CardSaveOutcome> => {
      const current = draftRef.current;
      const loaded = baseRef.current;
      if (!id || !current || !loaded || pendingSave.current) return "failed";
      const keys = changedCardFields(current, loaded);
      if (keys.length === 0) return "saved";
      const submitted = new Map(keys.map((key) => [key, versionsRef.current.get(key) ?? 0]));
      const patch = cardSavePatch(current, loaded, keys);
      let landed = false;
      pendingRef.current = submitted;
      const saved = await runSave(
        async () => {
          const reply = await write(patch);
          landed = true;
          return reply;
        },
        (reply) => {
          if (pendingRef.current !== submitted) return false;
          const server = cardDraftOfRow(reply as CardEditorRow | null);
          if (server) mergeServer(server, true);
          pendingRef.current = null;
          return !isDirty();
        },
        (error) => {
          if (pendingRef.current === submitted) pendingRef.current = null;
          reportFailure(error);
        },
      );
      if (pendingRef.current === submitted) pendingRef.current = null;
      if (saved) return "saved";
      return landed ? "edited" : "failed";
    },
    [id, runSave, pendingSave, mergeServer, isDirty],
  );

  /** How often the user edited a field since the card loaded (a refetch or a mirrored server write doesn't count). */
  const editVersion = useCallback((key: CardFieldKey) => versionsRef.current.get(key) ?? 0, []);

  return {
    draft,
    draftRef,
    dataRef,
    base,
    baseRef,
    changedKeys,
    dirty,
    isDirty,
    saving,
    pendingSave,
    setData,
    setComment,
    adoptServerWrite,
    adoptServer,
    revert,
    save,
    editVersion,
  };
}
