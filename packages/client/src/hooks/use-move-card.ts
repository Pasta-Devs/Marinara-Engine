import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PROFESSOR_MARI_ID, personaViewOfCard, type Character } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { flushEditorSave } from "../lib/editor-leave";
import { useUIStore } from "../stores/ui.store";
import { characterKeys } from "./use-characters";

// Move a card between Characters and Personas (#10015, D4c). The card keeps its id, so its chats, lorebooks and
// voices follow it; the move refuses nothing it can't undo, so it asks no question and offers Undo instead.

export type CardLibrary = "character" | "persona";

export type MoveCardRequest = { id: string; name: string; from: CardLibrary };

type FolderRow = { id: string; characterIds?: unknown; personaIds?: unknown };

const otherLibrary = (library: CardLibrary): CardLibrary => (library === "persona" ? "character" : "persona");

const editorKey = (library: CardLibrary, id: string) =>
  `${library === "persona" ? "personaDetailId" : "characterDetailId"}:${id}`;

const folderListPath = (library: CardLibrary) =>
  library === "persona" ? "/characters/persona-groups/list" : "/characters/groups/list";

function folderMemberIds(row: FolderRow, library: CardLibrary): string[] {
  let ids = library === "persona" ? row.personaIds : row.characterIds;
  if (typeof ids === "string") {
    try {
      ids = JSON.parse(ids);
    } catch {
      return [];
    }
  }
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

/** The folders of one library that hold the card. */
export function foldersHolding(rows: FolderRow[], id: string, library: CardLibrary): string[] {
  return rows.filter((row) => folderMemberIds(row, library).includes(id)).map((row) => row.id);
}

/** What puts the card back in the folders it left: one member list per folder. Folders deleted since are skipped. */
export function folderReturns(
  rows: FolderRow[],
  id: string,
  library: CardLibrary,
  folderIds: string[],
): Array<{ id: string; memberIds: string[] }> {
  return folderIds.flatMap((folderId) => {
    const row = rows.find((candidate) => candidate.id === folderId);
    if (!row) return [];
    const members = folderMemberIds(row, library);
    return members.includes(id) ? [] : [{ id: folderId, memberIds: [...members, id] }];
  });
}

/**
 * Files the moved card under its new library in the caches, then hands the open editor over, before any list
 * refetches: the editor that reads the new library finds the card at once, and the old one never sees it vanish.
 */
export function applyMovedCard(
  qc: QueryClient,
  moved: Character,
  routeEditor: (id: string, library: CardLibrary) => void,
): Promise<unknown> {
  const to: CardLibrary = moved.library === "persona" ? "persona" : "character";
  const without = <T extends { id?: unknown }>(old: T[] | undefined) =>
    Array.isArray(old) ? old.filter((item) => item?.id !== moved.id) : old;
  const withCard =
    <T extends { id?: unknown }>(item: T) =>
    (old: T[] | undefined) =>
      Array.isArray(old) ? [item, ...(without(old) ?? [])] : old;
  const characterLists = [characterKeys.list(), characterKeys.listWithBuiltIns()];

  qc.setQueryData(characterKeys.detail(moved.id), moved);
  if (to === "persona") {
    for (const key of characterLists) qc.setQueryData(key, without);
    const persona = personaViewOfCard(moved);
    qc.setQueryData(characterKeys.personas, withCard(persona));
    qc.setQueryData(characterKeys.personaDetail(moved.id), persona);
  } else {
    qc.setQueryData(characterKeys.personas, without);
    for (const key of characterLists) qc.setQueryData(key, withCard(moved));
  }
  routeEditor(moved.id, to);
  return Promise.all([
    qc.invalidateQueries({ queryKey: characterKeys.all }),
    qc.invalidateQueries({ queryKey: characterKeys.personas }),
    qc.invalidateQueries({ queryKey: characterKeys.groups }),
    qc.invalidateQueries({ queryKey: characterKeys.personaGroups }),
    qc.invalidateQueries({ queryKey: characterKeys.personaGallery(moved.id) }),
  ]);
}

async function returnToFolders(id: string, library: CardLibrary, folderIds: string[]) {
  if (folderIds.length === 0) return;
  const rows = await api.get<FolderRow[]>(folderListPath(library));
  for (const folder of folderReturns(rows, id, library, folderIds)) {
    await (library === "persona"
      ? api.patch(`/characters/persona-groups/${encodeURIComponent(folder.id)}`, { personaIds: folder.memberIds })
      : api.patch(`/characters/groups/${encodeURIComponent(folder.id)}`, { characterIds: folder.memberIds }));
  }
}

const inFlight = new Set<string>();
const UNDO_TOAST_MS = 10_000;

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * Saves the card's open editor, moves the card and hands the editor over. `returnTo` is set by Undo: the folders
 * the card left on the way out, which it goes back into. Resolves whether the card moved.
 */
async function moveCard(qc: QueryClient, t: Translate, card: MoveCardRequest, returnTo?: string[]) {
  const { id, name, from } = card;
  if (id === PROFESSOR_MARI_ID || inFlight.has(id)) return false;
  inFlight.add(id);
  try {
    const to = otherLibrary(from);
    // Folders belong to one library, so the server takes the card out of them; Undo puts it back.
    let leftFolders: string[] = [];
    let moved: Character;
    try {
      // Without this list, Undo could not put the card back, so a failed read stops the move too.
      if (!returnTo) leftFolders = foldersHolding(await api.get<FolderRow[]>(folderListPath(from)), id, from);
      // Save last, right before the move: an edit typed meanwhile still goes through the editor's own route. A failed
      // save keeps the editor open with its edits, and the card stays where it is.
      if (!(await flushEditorSave(editorKey(from, id)))) return false;
      moved = await api.post<Character>(`/characters/${encodeURIComponent(id)}/move`, { library: to });
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t("ui.cards.move.failed"));
      return false;
    }
    void applyMovedCard(qc, moved, useUIStore.getState().routeCardEditorToLibrary);
    const movedLabel = t(to === "persona" ? "ui.cards.move.movedToPersonas" : "ui.cards.move.movedToCharacters", {
      name,
    });
    if (returnTo) {
      try {
        await returnToFolders(id, to, returnTo);
      } catch {
        toast.error(t("ui.cards.move.foldersNotRestored"));
      }
      void Promise.all([
        qc.invalidateQueries({ queryKey: characterKeys.groups }),
        qc.invalidateQueries({ queryKey: characterKeys.personaGroups }),
        qc.invalidateQueries({ queryKey: characterKeys.list() }),
      ]);
      toast.success(movedLabel);
      return true;
    }
    toast.success(movedLabel, {
      // Undo is the only way back into the folders the card left, and it stands in for a confirm: give it time.
      duration: UNDO_TOAST_MS,
      action: {
        label: t("ui.cards.move.undo"),
        onClick: () => void moveCard(qc, t, { id, name, from: to }, leftFolders),
      },
    });
    return true;
  } finally {
    inFlight.delete(id);
  }
}

/** The editors' Move to Personas / Move to Characters. */
export function useMoveCard() {
  const qc = useQueryClient();
  const { t } = useTranslation();
  return useCallback((card: MoveCardRequest) => moveCard(qc, t as Translate, card), [qc, t]);
}
