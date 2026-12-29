import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { useContextMenu } from "../../hooks/use-context-menu";
import { useMoveCard } from "../../hooks/use-move-card";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { TagFilterActiveChips, TagFilterPicker } from "../ui/TagFilterPicker";
import { matchesTagFilter, type TagMatchMode } from "../../lib/tag-filter";
import { useState, useRef, useCallback, useEffect, useMemo, type ReactNode } from "react";
import { AvatarImage } from "../characters/AvatarImage";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { activateRowFromKey } from "../../lib/activate-row-from-key";
import { browserUnavailable } from "../../lib/card-browser";
import {
  fetchAllPersonaPages,
  flattenPersonaPages,
  usePersonaPages,
  useDeletePersona,
  useUploadPersonaAvatar,
  usePersonaGroups,
  useCreatePersonaGroup,
  useUpdatePersonaGroup,
  useDeletePersonaGroup,
  useUpdatePersona,
  useDuplicatePersona,
} from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { sortFoldersByTokens, sortItemsByTokens, sortPanelFolders, type LibrarySort } from "../../lib/panel-sort";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import {
  Trash2,
  User,
  VenetianMask,
  Camera,
  Copy,
  Check,
  FolderInput,
  UserMinus,
  Bot,
  Hash,
  Upload,
  ArrowRightLeft,
} from "lucide-react";
import {
  confirmNonEmptyFolderDelete,
  promptFolderParent,
  promptMoveToFolder,
  promptNewFolderName,
  promptNewSubfolderName,
  showConfirmDialog,
} from "../../lib/app-dialogs";
import { checkFolderNest, folderTree, nestFolders, withFolderDescendants } from "../../lib/folder-tree";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { api } from "../../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { CharacterExportPicker, ImportExportModal } from "../modals/ImportExportModal";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { buildFolderCollapseActions, LibraryToolbar, useFolderExpansion } from "../ui/LibraryToolbar";
import { LibraryFolderHeader } from "../ui/LibraryFolderHeader";
import {
  GRID_ART_CLASS,
  GRID_CHECKBOX_CLASS,
  GRID_ROW_CLASS,
  GridCaption,
  LibrarySectionHeader,
  LibraryList,
  pictureOnlyCard,
} from "../ui/library-grid";
import { CardPreviewModal } from "../characters/CardPreviewModal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { PanelLoadMoreBar } from "./PanelLoadMoreBar";
import { PanelListSkeleton } from "../ui/PanelStates";
import { EmptyState } from "../ui/EmptyState";
import {
  formatCardLibraryMeta,
  getCardLibrarySummary,
  matchesCardLibrarySearch,
  parseCardLibrarySearchQuery,
} from "../../lib/card-library-search";
import { clearActiveChatResourceDrag, writeChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { ChatResourceActionButton } from "../chat/ChatResourceActionButton";
import {
  estimatePersonaTokens,
  folderAncestorIds,
  folderParents,
  isTokenSort,
  type Persona,
} from "@marinara-engine/shared";
import { avatarSrcFor } from "../../lib/avatar-preview";
import { readBlobAsDataUrl } from "../../lib/read-file";
import { COARSE_POINTER_QUERY, PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { Button } from "../ui/Button";
import { pickFiles } from "../../lib/pick-files";

type PersonaGroupRow = {
  id: string;
  name: string;
  description: string;
  personaIds: string;
  /** The folder it sits inside (#10402); null at the top level. */
  parentId?: string | null;
  createdAt: string;
};
type ParsedPersonaGroupRow = PersonaGroupRow & { memberIds: string[] };

type SortOption = LibrarySort;

function parseDroppedPersonaIds(payload: string): unknown {
  if (!payload) return undefined;
  try {
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
}

function getPersonaPreviewMetadata(p: Persona): string | null {
  const parts: string[] = [];
  const creator = p.creator.trim();
  const version = p.personaVersion.trim();

  if (creator) parts.push(`by ${creator}`);
  if (version) parts.push(`v${version}`);

  return parts.length > 0 ? parts.join(", ") : null;
}

export function PersonasPanel() {
  // #10024: a wide floating window lays the rows out in columns.
  const manualOrder = useLibraryOrder("persona");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  const { t: localizeUi } = useUiTranslation();
  const deletePersona = useDeletePersona();
  const duplicatePersona = useDuplicatePersona();
  const moveCard = useMoveCard();
  const updatePersona = useUpdatePersona();
  const uploadAvatar = useUploadPersonaAvatar();
  const { data: personaGroupsRaw } = usePersonaGroups();
  const createPGroup = useCreatePersonaGroup();
  const updatePGroup = useUpdatePersonaGroup();
  const deletePGroup = useDeletePersonaGroup();
  const openPersonaDetail = useAsideOpener(
    "personas",
    useUIStore((s) => s.openPersonaDetail),
  );
  const grid = useUIStore((s) => !!s.libraryGridView.personas);
  const [preview, setPreview] = useState<{ id: string; name: string } | null>(null);
  /** A tap on a card: the grid previews it, the list opens its editor. */
  const openCard = (id: string, name: string) => (grid ? setPreview({ id, name }) : openPersonaDetail(id));
  const openBotBrowser = useUIStore((s) => s.openBotBrowser);
  const openModal = useUIStore((s) => s.openModal);

  const [sort, setSort] = useState<SortOption>("name-asc");
  const [search, setSearch] = useState("");
  const [includedTags, setIncludedTags] = useState<string[]>([]);
  const [excludedTags, setExcludedTags] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<TagMatchMode>("all");
  const [selectionMode, setSelectionMode] = useState(false);
  const personaContextMenu = useContextMenu<{ id: string; name: string }>({
    surface: "library",
    disabled: selectionMode,
  });
  const [selectedPersonaIds, setSelectedPersonaIds] = useState<Set<string>>(new Set());
  const [exportingSelected, setExportingSelected] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [pendingExportIds, setPendingExportIds] = useState<string[] | null>(null);
  const [movingSelected, setMovingSelected] = useState(false);
  const clientOnlyPersonaFilterActive = includedTags.length > 0 || excludedTags.length > 0;
  const [completeFilteredPersonas, setCompleteFilteredPersonas] = useState<Persona[] | null>(null);
  const [completePersonasLoading, setCompletePersonasLoading] = useState(false);
  const serverSearch = useMemo(() => parseCardLibrarySearchQuery(search).text, [search]);
  const personaPages = usePersonaPages({ search: serverSearch, sort });
  const pagedPersonas = useMemo(() => flattenPersonaPages(personaPages.data), [personaPages.data]);
  const personas = useMemo(
    () => (clientOnlyPersonaFilterActive ? (completeFilteredPersonas ?? []) : pagedPersonas),
    [clientOnlyPersonaFilterActive, completeFilteredPersonas, pagedPersonas],
  );
  const isLoading =
    personaPages.isLoading ||
    (clientOnlyPersonaFilterActive && completePersonasLoading && completeFilteredPersonas === null);

  const groupIds = useMemo(
    () => ((personaGroupsRaw as PersonaGroupRow[] | undefined) ?? []).map((group) => group.id),
    [personaGroupsRaw],
  );
  const folderExpansion = useFolderExpansion(groupIds);
  const [draggedPersonaId, setDraggedPersonaId] = useState<string | null>(null);
  const suppressPersonaClickRef = useRef(false);
  const coarsePointer = useMatchMedia(COARSE_POINTER_QUERY);
  const phoneLayout = useMatchMedia(PHONE_LAYOUT_QUERY);
  const touchSafePersonaDragMode = coarsePointer || phoneLayout;
  const nativePersonaDragEnabled = !touchSafePersonaDragMode;

  useEffect(() => {
    let cancelled = false;
    if (!clientOnlyPersonaFilterActive) {
      setCompleteFilteredPersonas(null);
      setCompletePersonasLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setCompletePersonasLoading(true);
    fetchAllPersonaPages({ search: serverSearch, sort })
      .then((rows) => {
        if (!cancelled) setCompleteFilteredPersonas(rows);
      })
      .catch(() => {
        if (!cancelled) {
          setCompleteFilteredPersonas(null);
          toast.error(localizeUi("ui.panels.personaspanel.failedToLoadAllMatchingPersonas"));
        }
      })
      .finally(() => {
        if (!cancelled) setCompletePersonasLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [clientOnlyPersonaFilterActive, serverSearch, sort, localizeUi, personaPages.dataUpdatedAt]);

  const handleCreate = () => {
    openModal("create-persona", { stepAside: true });
  };

  const handleAvatarClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    pickFiles({ accept: "image/*", onSelect: (files) => handleAvatarUpload(id, files) });
  };

  const handleAvatarUpload = useCallback(
    (id: string, files: FileList) => {
      const file = files[0];
      if (!file) return;
      // A file that can't be read uploads nothing.
      void readBlobAsDataUrl(file).then(
        (dataUrl) =>
          uploadAvatar.mutate({
            id,
            avatar: dataUrl,
            filename: `persona-${id}-${Date.now()}.${file.name.split(".").pop()}`,
          }),
        () => undefined,
      );
    },
    [uploadAvatar],
  );

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const p of personas) {
      for (const t of p.tags) tagSet.add(t);
    }
    return [...tagSet].sort((a, b) => a.localeCompare(b));
  }, [personas]);

  const handleDeleteTag = useCallback(
    async (tag: string) => {
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.panels.characterspanel.removeTag"),
          message: localizeUi("ui.panels.personaspanel.removeTagValue1FromAllPersonas", { value1: tag }),
          confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      try {
        const allPersonas = await fetchAllPersonaPages({ sort });
        const affected = allPersonas.filter((p) => p.tags.includes(tag));
        for (const p of affected) {
          const newTags = p.tags.filter((t) => t !== tag);
          await updatePersona.mutateAsync({ id: p.id, tags: newTags });
        }
        setIncludedTags((prev) => prev.filter((item) => item !== tag));
        setExcludedTags((prev) => prev.filter((item) => item !== tag));
      } catch {
        toast.error(localizeUi("ui.panels.personaspanel.failedToRemoveTagFromSomePersonas"));
      }
    },
    [sort, updatePersona, localizeUi],
  );

  const personaMap = useMemo(() => {
    const map = new Map<string, Persona>();
    for (const p of personas) map.set(p.id, p);
    return map;
  }, [personas]);

  const parsedGroups = useMemo<ParsedPersonaGroupRow[]>(() => {
    if (!personaGroupsRaw) return [];
    return (personaGroupsRaw as PersonaGroupRow[]).map((g) => {
      const memberIds = (() => {
        try {
          return JSON.parse(g.personaIds);
        } catch {
          return [];
        }
      })() as string[];
      return {
        ...g,
        memberIds,
      };
    });
  }, [personaGroupsRaw]);

  const groupParents = useMemo(() => folderParents(parsedGroups), [parsedGroups]);
  const folderSaveFailed = (error: unknown) =>
    toast.error(localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));
  // Opens a folder and every folder above it, so what was just put inside it shows.
  const openFolderPath = (id: string) => {
    for (const folderId of [id, ...folderAncestorIds(groupParents, id)]) folderExpansion.expand(folderId);
  };
  // Moves folders inside another (null: the top level) and, once saved, opens it to show them there (#10402).
  const nestGroups = (ids: string[], parentId: string | null) =>
    nestFolders(parsedGroups, ids, parentId, (id, nextParentId) => {
      void updatePGroup.mutateAsync({ id, parentId: nextParentId }).then(() => {
        if (nextParentId) openFolderPath(nextParentId);
      }, folderSaveFailed);
    });
  const folderDrag = useLibraryFolderDrag("persona", undefined, {
    parentOf: (id) => groupParents.get(id) ?? null,
    onNest: nestGroups,
  });
  // The personas in a folder and in its subfolders, once each.
  const subtreeMemberIds = useMemo(() => {
    const membersOf = new Map(parsedGroups.map((group) => [group.id, group.memberIds]));
    return new Map(
      parsedGroups.map((group) => [
        group.id,
        new Set([...withFolderDescendants(parsedGroups, [group.id])].flatMap((id) => membersOf.get(id) ?? [])),
      ]),
    );
  }, [parsedGroups]);

  const folderedPersonaIds = useMemo(() => {
    const ids = new Set<string>();
    for (const folder of parsedGroups) {
      for (const id of folder.memberIds) ids.add(id);
    }
    return ids;
  }, [parsedGroups]);

  const handleCreateFolder = useCallback(async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createPGroup.mutate({ name, personaIds: [] });
  }, [createPGroup, localizeUi]);

  const handleDeleteGroup = useCallback(
    async (group: ParsedPersonaGroupRow) => {
      const memberCount = group.memberIds.length;
      const parent = parsedGroups.find((folder) => folder.id === groupParents.get(group.id));
      const hasSubfolders = parsedGroups.some((folder) => groupParents.get(folder.id) === group.id);
      // What it holds and its subfolders move to its parent (#10402); a folder holding subfolders asks first too.
      const ok = await confirmNonEmptyFolderDelete(
        memberCount + (hasSubfolders ? 1 : 0),
        parent || hasSubfolders
          ? {
              title: localizeUi("ui.folders.deleteTitle"),
              message: parent
                ? localizeUi("ui.folders.deleteNestedMessage", { name: group.name, parent: parent.name })
                : localizeUi("ui.folders.deleteTopWithSubfoldersMessage", { name: group.name }),
              confirmLabel: localizeUi("ui.folders.delete"),
              tone: "destructive",
            }
          : {
              title: localizeUi("ui.folders.deleteTitle"),
              message: localizeUi("ui.folders.deletePersonasMessage", { name: group.name, count: memberCount }),
              confirmLabel: localizeUi("ui.folders.delete"),
              tone: "destructive",
            },
      );
      if (!ok) return;
      deletePGroup.mutate(group.id);
      folderExpansion.collapse(group.id);
    },
    [deletePGroup, folderExpansion, groupParents, localizeUi, parsedGroups],
  );

  const handleCreateSubfolder = async (parent: ParsedPersonaGroupRow) => {
    const name = await promptNewSubfolderName(parent.name);
    if (!name || !checkFolderNest(parsedGroups, null, parent.id)) return;
    try {
      await createPGroup.mutateAsync({ name, personaIds: [], parentId: parent.id });
      openFolderPath(parent.id);
    } catch (error) {
      folderSaveFailed(error);
    }
  };

  const handleMoveFolder = async (group: ParsedPersonaGroupRow) => {
    const parentId = await promptFolderParent({ folders: parsedGroups, folderId: group.id, folderName: group.name });
    if (parentId !== undefined) nestGroups([group.id], parentId);
  };

  const getDraggedPersonaIds = useCallback(
    (personaId: string) =>
      selectionMode && selectedPersonaIds.has(personaId) ? Array.from(selectedPersonaIds) : [personaId],
    [selectedPersonaIds, selectionMode],
  );

  const parsedGroupsRef = useRef(parsedGroups);
  useEffect(() => {
    parsedGroupsRef.current = parsedGroups;
  }, [parsedGroups]);

  const movePersonasToFolder = useCallback(
    async (personaIds: string[], folderId: string | null) => {
      const ids = Array.from(new Set(personaIds.filter(Boolean)));
      if (ids.length === 0) return;
      const currentGroups = parsedGroupsRef.current;
      const idSet = new Set(ids);
      const targetFolder = folderId ? currentGroups.find((folder) => folder.id === folderId) : null;
      if (folderId && !targetFolder) {
        throw new Error(localizeUi("ui.folders.moveFailed"));
      }
      const updates = currentGroups
        .map((folder) => {
          const withoutPersona = folder.memberIds.filter((id) => !idSet.has(id));
          const nextMembers =
            targetFolder && folder.id === targetFolder.id
              ? [...withoutPersona, ...ids.filter((id) => !withoutPersona.includes(id))]
              : withoutPersona;
          if (
            nextMembers.length === folder.memberIds.length &&
            nextMembers.every((id, index) => id === folder.memberIds[index])
          ) {
            return null;
          }
          return updatePGroup.mutateAsync({ id: folder.id, personaIds: nextMembers });
        })
        .filter((promise): promise is Promise<unknown> => promise !== null);
      if (updates.length > 0) {
        const results = await Promise.allSettled(updates);
        const rejected = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
        if (rejected) throw rejected.reason;
      }
    },
    [localizeUi, updatePGroup],
  );

  const handlePersonaDrop = useCallback(
    (folderId: string | null, personaIds?: unknown) => {
      const ids = Array.isArray(personaIds)
        ? personaIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : draggedPersonaId
          ? [draggedPersonaId]
          : [];
      if (ids.length === 0) return;
      void movePersonasToFolder(ids, folderId);
      setDraggedPersonaId(null);
    },
    [draggedPersonaId, movePersonasToFolder],
  );

  const finishPersonaTouchDrag = useCallback(
    (personaId: string, x: number, y: number, dragIds?: string[]) => {
      const target = document.elementFromPoint(x, y);
      const folderElement = target?.closest("[data-persona-folder-id]") as HTMLElement | null;
      const rootElement = target?.closest("[data-persona-folder-root]") as HTMLElement | null;
      if (folderElement?.dataset.personaFolderId) {
        void movePersonasToFolder(dragIds ?? getDraggedPersonaIds(personaId), folderElement.dataset.personaFolderId);
      } else if (rootElement || target?.closest('[data-drag-kind="persona"]')) {
        void movePersonasToFolder(dragIds ?? getDraggedPersonaIds(personaId), null);
      }
      setDraggedPersonaId(null);
      window.setTimeout(() => {
        suppressPersonaClickRef.current = false;
      }, 0);
    },
    [getDraggedPersonaIds, movePersonasToFolder],
  );

  const cancelPersonaTouchDrag = useCallback((_personaId: string, wasActive: boolean) => {
    setDraggedPersonaId(null);
    if (wasActive) {
      window.setTimeout(() => {
        suppressPersonaClickRef.current = false;
      }, 0);
    } else {
      suppressPersonaClickRef.current = false;
    }
  }, []);

  const { startTouchDrag: startPersonaTouchDrag, startMouseDrag: startPersonaMouseDrag } = useTouchFolderDrag({
    getDragIds: getDraggedPersonaIds,
    onReorder: manualOrder.reorder,
    onActivate: (personaId) => {
      suppressPersonaClickRef.current = true;
      setDraggedPersonaId(personaId);
    },
    onDrop: finishPersonaTouchDrag,
    onCancel: cancelPersonaTouchDrag,
  });

  const filteredList = useMemo(() => {
    let arr = personas;
    const query = parseCardLibrarySearchQuery(search);
    arr = arr.filter((p) => {
      const tags = p.tags;
      return matchesCardLibrarySearch(
        {
          name: p.name,
          aliases: p.nameAliases,
          title: p.comment,
          meta: formatCardLibraryMeta(p.creator, p.personaVersion),
          summary: getCardLibrarySummary([p.summary, p.creatorNotes, p.description, p.personality, p.backstory]),
          creatorNotes: p.creatorNotes,
          tags,
          sections: [
            { content: p.description },
            { content: p.personality },
            { content: p.scenario },
            { content: p.backstory },
            { content: p.appearance },
            { content: p.mes_example },
          ],
        },
        query,
      );
    });
    if (includedTags.length > 0 || excludedTags.length > 0) {
      arr = arr.filter((p) => matchesTagFilter(p.tags, includedTags, excludedTags, tagMode));
    }
    return arr;
  }, [personas, search, includedTags, excludedTags, tagMode]);

  const listBySort = useMemo(() => {
    const arr = [...filteredList];
    switch (sort) {
      case "name-asc":
        return arr.sort((a, b) => a.name.localeCompare(b.name));
      case "name-desc":
        return arr.sort((a, b) => b.name.localeCompare(a.name));
      case "newest":
        return arr.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
      case "oldest":
        return arr.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
      case "tokens-desc":
      case "tokens-asc":
        return sortItemsByTokens(arr, sort, estimatePersonaTokens, (persona) => persona.name);
      default:
        return arr;
    }
  }, [filteredList, sort]);
  const list = useMemo(() => orderLibraryItems(listBySort), [orderLibraryItems, listBySort]);

  const sortedGroups = useMemo(() => {
    if (!isTokenSort(sort)) return sortPanelFolders(parsedGroups, sort);
    const tokens = new Map(list.map((persona) => [persona.id, estimatePersonaTokens(persona)]));
    // A folder's size includes its subfolders' personas (#10402).
    return sortFoldersByTokens(parsedGroups, sort, (folder) =>
      [...(subtreeMemberIds.get(folder.id) ?? [])].reduce((total, id) => total + (tokens.get(id) ?? 0), 0),
    );
  }, [parsedGroups, sort, list, subtreeMemberIds]);
  // Nested folders (#10402): every level follows the folder sort and the manual order.
  const { orderItems: orderFolders } = folderDrag;
  const groupTree = useMemo(() => folderTree(orderFolders(sortedGroups)), [orderFolders, sortedGroups]);

  const visibleRootPersonas = useMemo(
    () => list.filter((persona) => !folderedPersonaIds.has(persona.id)),
    [list, folderedPersonaIds],
  );
  // Only the root cards near the viewport are in the DOM; a dragged card stays mounted (see PanelVirtualList).
  const draggedRootIndex = draggedPersonaId ? visibleRootPersonas.findIndex((p) => p.id === draggedPersonaId) : -1;
  const personaOrder = useMemo(() => new Map(list.map((persona, index) => [persona.id, index])), [list]);
  const folderFilterActive = search.trim().length > 0 || includedTags.length > 0 || excludedTags.length > 0;
  // A folder counts the personas in it and in its subfolders, once each; while filtering, the matching ones.
  const folderCounts = useMemo(
    () =>
      new Map(
        [...subtreeMemberIds].map(([id, ids]) => [
          id,
          folderFilterActive ? [...ids].filter((personaId) => personaOrder.has(personaId)).length : ids.size,
        ]),
      ),
    [subtreeMemberIds, folderFilterActive, personaOrder],
  );

  const selectionSessionRef = useRef(0);

  const exitSelectionMode = useCallback(() => {
    selectionSessionRef.current += 1;
    setSelectionMode(false);
    setSelectedPersonaIds(new Set());
  }, []);

  const handleMoveSelected = useCallback(async () => {
    const ids = [...selectedPersonaIds];
    if (ids.length === 0 || movingSelected) return;

    const session = selectionSessionRef.current;
    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders: parsedGroups,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined || selectionSessionRef.current !== session) return;

      try {
        await movePersonasToFolder(ids, targetFolderId);
        if (selectionSessionRef.current === session) {
          exitSelectionMode();
        }
      } catch (error) {
        toastError(error, localizeUi("ui.folders.moveFailed"));
      }
    } finally {
      setMovingSelected(false);
    }
  }, [exitSelectionMode, localizeUi, movePersonasToFolder, movingSelected, parsedGroups, selectedPersonaIds]);

  const buildPersonaMenuItems = useCallback(
    ({ id, name }: { id: string; name: string }): ContextMenuItem[] => [
      {
        label: localizeUi("ui.contextMenu.moveToFolder"),
        icon: <FolderInput size="0.75rem" />,
        onSelect: () => {
          void (async () => {
            try {
              const targetFolderId = await promptMoveToFolder({
                folders: parsedGroups,
                message: localizeUi("ui.folders.chooseFolderForItems", { count: 1 }),
                onCreateFolder: async () => {
                  const folderName = await promptNewFolderName(localizeUi);
                  if (!folderName) return null;
                  const oldGroups = parsedGroups.filter((g) => g.memberIds.includes(id));
                  await createPGroup.mutateAsync({ name: folderName, personaIds: [id] });
                  await Promise.all(
                    oldGroups.map((g) =>
                      updatePGroup.mutateAsync({
                        id: g.id,
                        personaIds: g.memberIds.filter((pid) => pid !== id),
                      }),
                    ),
                  );
                  return null;
                },
              });
              if (targetFolderId === undefined) return;
              await movePersonasToFolder([id], targetFolderId);
            } catch (error) {
              toastError(error, localizeUi("ui.folders.moveFailed"));
            }
          })();
        },
      },
      {
        label: localizeUi("ui.personas.personaeditor.exportPersona"),
        icon: <Upload size="0.75rem" />,
        onSelect: () => {
          setPendingExportIds([id]);
          setExportDialogOpen(true);
        },
      },
      {
        label: localizeUi("ui.cards.move.toCharacters"),
        icon: <ArrowRightLeft size="0.75rem" />,
        onSelect: () => void moveCard({ id, name, from: "persona" }),
      },
      {
        label: localizeUi("ui.presets.sectionstab.duplicate"),
        icon: <Copy size="0.75rem" />,
        onSelect: () => {
          duplicatePersona.mutate(id, {
            onSuccess: () => {
              toast.success(localizeUi("ui.panels.characterspanel.duplicatedValue1", { value1: name }));
            },
          });
        },
      },
      {
        label: localizeUi("lorebook.editor.batch.delete"),
        icon: <Trash2 size="0.75rem" />,
        destructive: true,
        dividerBefore: true,
        onSelect: () => {
          void (async () => {
            if (
              !(await showConfirmDialog({
                title: localizeUi("ui.panels.personaspanel.deletePersona"),
                message: localizeUi("ui.panels.characterspanel.deleteValue1ThisCannotBeUndone", { value1: name }),
                confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                tone: "destructive",
              }))
            ) {
              return;
            }
            deletePersona.mutate(id);
          })();
        },
      },
    ],
    [
      createPGroup,
      deletePersona,
      duplicatePersona,
      localizeUi,
      moveCard,
      movePersonasToFolder,
      parsedGroups,
      updatePGroup,
    ],
  );

  const toggleSelection = useCallback((personaId: string) => {
    setSelectedPersonaIds((prev) => {
      const next = new Set(prev);
      if (next.has(personaId)) next.delete(personaId);
      else next.add(personaId);
      return next;
    });
  }, []);

  const handleExportSelected = useCallback(
    async (format: ExportFormatChoice, overrideIds?: string[]) => {
      const ids = overrideIds ?? [...selectedPersonaIds];
      if (ids.length === 0) return;
      setExportDialogOpen(false);
      setPendingExportIds(null);
      setExportingSelected(true);
      try {
        let saveStatus: string;
        if (ids.length === 1) {
          const singleId = ids[0]!;
          saveStatus =
            format === "compatible-png"
              ? await api.download(`/characters/${singleId}/export-png`, "persona.png")
              : await api.download(`/characters/personas/${singleId}/export?format=${format}`);
        } else {
          const fallbackName =
            format === "compatible-png"
              ? "compatible-png-personas.zip"
              : format === "compatible"
                ? "compatible-personas.zip"
                : "marinara-personas.zip";
          saveStatus = await api.downloadPost("/characters/personas/export-bulk", { ids, format }, fallbackName);
        }
        if (saveStatus === "saved")
          toast.success(localizeUi("ui.panels.personaspanel.exportedPersonas", { count: ids.length }));
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.panels.personaspanel.failedToExportPersonas"),
          { id: EXPORT_FAILED_TOAST_ID },
        );
      } finally {
        setExportingSelected(false);
      }
    },
    [selectedPersonaIds, localizeUi],
  );

  const handleDeleteSelected = useCallback(async () => {
    const ids = [...selectedPersonaIds];
    if (ids.length === 0) return;

    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.panels.personaspanel.deletePersonas"),
        message: localizeUi("ui.panels.personaspanel.deleteSelectedPersonasQuestion", { count: ids.length }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    const results = await Promise.allSettled(ids.map((id) => deletePersona.mutateAsync(id)));
    const failedIds = ids.filter((_, index) => results[index]?.status === "rejected");
    const deletedCount = ids.length - failedIds.length;

    if (deletedCount > 0) {
      toast.success(localizeUi("ui.panels.personaspanel.deletedPersonas", { count: deletedCount }));
    }

    if (failedIds.length > 0) {
      setSelectedPersonaIds(new Set(failedIds));
      toast.error(localizeUi("ui.panels.personaspanel.failedToDeletePersonas", { count: failedIds.length }));
      return;
    }

    exitSelectionMode();
  }, [deletePersona, exitSelectionMode, selectedPersonaIds, localizeUi]);

  // A folder row: its header, then its subfolders and its own personas inside it (#10402).
  const renderFolder = (group: ParsedPersonaGroupRow): ReactNode => {
    const folderMemberIds = (
      folderFilterActive ? group.memberIds.filter((personaId) => personaOrder.has(personaId)) : [...group.memberIds]
    ).sort((a, b) => (personaOrder.get(a) ?? list.length) - (personaOrder.get(b) ?? list.length));
    const folderCount = folderCounts.get(group.id) ?? 0;
    if (folderFilterActive && folderCount === 0) return null;
    const isExpanded = (folderFilterActive && folderCount > 0) || folderExpansion.isExpanded(group.id);
    const renderableMemberIds = folderMemberIds.filter((pid) => personaMap.has(pid));
    const subfolders = groupTree
      .childrenOf(group.id)
      .filter((child) => !folderFilterActive || (folderCounts.get(child.id) ?? 0) > 0);
    return (
      <div
        key={group.id}
        {...folderDrag.bind(group.id)}
        data-persona-folder-id={group.id}
        onDragOver={(event) => {
          if (draggedPersonaId) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const payload = event.dataTransfer.getData("application/x-marinara-persona-ids");
          handlePersonaDrop(group.id, parseDroppedPersonaIds(payload));
        }}
        className="flex flex-col rounded-lg transition-colors"
      >
        <LibraryFolderHeader
          tone="personas"
          folder={group}
          expanded={isExpanded}
          onToggle={() => folderExpansion.toggle(group.id)}
          count={folderCount}
          depth={groupTree.depthOf(group.id)}
          onRename={(name) => updatePGroup.mutate({ id: group.id, name })}
          onCreateSubfolder={() => void handleCreateSubfolder(group)}
          onMove={() => void handleMoveFolder(group)}
          onDelete={() => void handleDeleteGroup(group)}
        />

        {/* Expanded member list */}
        <SmoothFolderContent
          open={isExpanded}
          className="ml-4 border-l border-[var(--border)]/20 pb-1 pl-1"
          innerClassName="flex flex-col gap-0.5"
        >
          {subfolders.map(renderFolder)}
          {folderMemberIds.length === 0 ? (
            subfolders.length === 0 && (
              <p className="py-2 text-[0.625rem] italic text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.personaspanel.dropPersonasHere")}
              </p>
            )
          ) : (
            <LibraryList
              grid={grid}
              listKey={`personas:folder:${group.id}`}
              count={renderableMemberIds.length}
              getItemKey={(index) => renderableMemberIds[index]!}
              estimateSize={56}
              gap={2}
              pinnedIndex={draggedPersonaId ? renderableMemberIds.indexOf(draggedPersonaId) : -1}
              renderRow={(index, tiles) => {
                const pid = renderableMemberIds[index]!;
                const p = personaMap.get(pid)!;
                const isBulkSelected = selectedPersonaIds.has(pid);
                const personaMetadata = getPersonaPreviewMetadata(p);
                const small = pictureOnlyCard(tiles, {
                  name: p.name,
                  selected: selectionMode ? isBulkSelected : undefined,
                });
                return (
                  <div
                    data-touch-drag-card="persona"
                    data-drag-id={pid}
                    aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                    data-drag-kind="persona"
                    data-drag-payload={JSON.stringify({ version: 1, kind: "persona", ids: [pid], label: p.name })}
                    onTouchStart={(event) => {
                      startPersonaTouchDrag(event, pid, {
                        chatResourcePayload: { version: 1, kind: "persona", ids: [pid], label: p.name },
                        sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="persona"]'),
                      });
                    }}
                    onMouseDown={(event) =>
                      startPersonaMouseDrag(event, pid, {
                        chatResourcePayload: { version: 1, kind: "persona", ids: [pid], label: p.name },
                      })
                    }
                    onClick={() => {
                      if (suppressPersonaClickRef.current) return;
                      if (selectionMode) {
                        toggleSelection(pid);
                        return;
                      }
                      openCard(pid, p.name);
                    }}
                    onKeyDown={(event) =>
                      activateRowFromKey(event, () => {
                        if (selectionMode) toggleSelection(pid);
                        else openCard(pid, p.name);
                      })
                    }
                    draggable={nativePersonaDragEnabled}
                    onContextMenu={(event) => {
                      if (personaContextMenu.open(event, { id: pid, name: p.name })) return;
                      if (touchSafePersonaDragMode) event.preventDefault();
                    }}
                    onDragStart={(event) => {
                      if (!nativePersonaDragEnabled) {
                        event.preventDefault();
                        return;
                      }
                      const ids = getDraggedPersonaIds(pid);
                      setDraggedPersonaId(pid);
                      event.dataTransfer.effectAllowed = "copyMove";
                      event.dataTransfer.setData("application/x-marinara-persona-ids", JSON.stringify(ids));
                      event.dataTransfer.setData("text/plain", pid);
                      writeChatResourceDragPayload(event.dataTransfer, {
                        version: 1,
                        kind: "persona",
                        ids: [pid],
                        label: p.name,
                      });
                    }}
                    onDragEnd={() => {
                      setDraggedPersonaId(null);
                      clearActiveChatResourceDrag();
                    }}
                    role="button"
                    tabIndex={0}
                    className={cn(
                      "group group/member relative flex min-h-11 touch-pan-y cursor-grab active:cursor-grabbing items-center gap-2 rounded-lg p-1.5 text-xs transition-[color,background-color,box-shadow,opacity] hover:bg-[var(--sidebar-accent)]",
                      touchSafePersonaDragMode && "select-none",
                      selectionMode &&
                        isBulkSelected &&
                        "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
                      draggedPersonaId === pid && "opacity-50",
                      grid && GRID_ROW_CLASS,
                      small?.className,
                    )}
                    {...small?.props}
                  >
                    {selectionMode && !small && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelection(pid);
                        }}
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                          grid && GRID_CHECKBOX_CLASS,
                          isBulkSelected
                            ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]"
                            : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
                        )}
                        aria-label={
                          isBulkSelected
                            ? localizeUi("ui.panels.personaspanel.deselectPersona")
                            : localizeUi("ui.panels.personaspanel.selectPersona")
                        }
                      >
                        {isBulkSelected && <Check size="0.75rem" />}
                      </button>
                    )}

                    <div
                      className={cn(
                        "mari-avatar-placeholder mari-avatar-placeholder--persona relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg",
                        grid && GRID_ART_CLASS,
                      )}
                    >
                      {p.avatarPath ? (
                        <AvatarImage
                          src={avatarSrcFor(p.avatarPath, p.avatarCrop ?? null, tiles?.sharpPx)}
                          alt=""
                          iconSize="0.625rem"
                          className="h-full w-full rounded-lg object-cover"
                          style={getAvatarCropStyle(p.avatarCrop)}
                        />
                      ) : (
                        <User size="0.625rem" />
                      )}
                    </div>
                    {small ? null : grid ? (
                      <GridCaption name={p.name} detail={formatEstimatedTokens(estimatePersonaTokens(p), localizeUi)} />
                    ) : (
                      <div
                        className={cn(
                          "min-w-0 flex-1",
                          !selectionMode && "pr-0 max-md:pr-14 [@media(pointer:coarse)]:pr-14",
                        )}
                      >
                        <div className="truncate text-[0.75rem] font-medium">{p.name}</div>
                        {p.comment && (
                          <div className="truncate text-[0.5625rem] italic text-[var(--muted-foreground)]">
                            {p.comment}
                          </div>
                        )}
                        {personaMetadata && (
                          <div className="truncate text-[0.5625rem] text-[var(--muted-foreground)]">
                            {personaMetadata}
                          </div>
                        )}
                        <div
                          className="mari-chrome-text-muted flex items-center gap-1 text-[0.5625rem]"
                          title={localizeUi("ui.panels.personaspanel.tokenEstimateHint")}
                        >
                          <Hash size="0.5rem" />
                          {formatEstimatedTokens(estimatePersonaTokens(p), localizeUi)}
                        </div>
                        <div className="truncate text-[0.625rem] text-[var(--muted-foreground)]">
                          {p.description || localizeUi("ui.panels.agentcard.noDescription")}
                        </div>
                      </div>
                    )}
                    {!selectionMode && !grid && (
                      <div className="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] p-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover/member:opacity-100 [@media(pointer:fine)]:group-focus-within/member:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover/member:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within/member:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto">
                        <ChatResourceActionButton
                          payload={{ version: 1, kind: "persona", ids: [pid], label: p.name }}
                          className="flex h-6 min-h-6 w-6 items-center justify-center p-0"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void movePersonasToFolder([pid], null);
                          }}
                          className="rounded p-0.5 text-[var(--muted-foreground)] transition-all hover:bg-[var(--destructive)]/10 hover:text-[var(--destructive)]"
                          title={localizeUi("ui.panels.characterspanel.removeFromFolder")}
                        >
                          <UserMinus size="0.625rem" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              }}
            />
          )}
        </SmoothFolderContent>
      </div>
    );
  };

  return (
    <div className="flex min-h-full flex-col gap-2 p-3">
      <LibraryToolbar
        tone="personas"
        library={{
          download: {
            label: localizeUi("ui.panels.resourceLibraryLauncher.download"),
            title: localizeUi("ui.panels.resourceLibraryLauncher.downloadCards"),
            icon: Bot,
            onClick: openBotBrowser,
            disabledReason: browserUnavailable("cards"),
          },
          dataComponent: "PersonaLibraryActions",
        }}
        create={{
          label: localizeUi("ui.panels.personaspanel.createPersona"),
          title: localizeUi("ui.lorebooks.lorebookassignmentsection.new"),
          onClick: handleCreate,
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.personasTitle"),
          title: localizeUi("ui.modals.importExport.personasTitle"),
          unified: true,
          onClick: () => setImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: selectionMode
            ? localizeUi("ui.panels.personaspanel.exitPersonaSelectionMode")
            : localizeUi("ui.panels.personaspanel.selectPersonas"),
          title: localizeUi("settings.common.select"),
          onToggle: () => {
            if (selectionMode) exitSelectionMode();
            else setSelectionMode(true);
          },
        }}
        search={{ value: search, placeholder: localizeUi("search.panels.personasAndTags"), onChange: setSearch }}
        sort={{
          value: manualOrderActive || folderDrag.active ? "custom" : sort,
          label: localizeUi("ui.panels.personaspanel.sortPersonas"),
          onChange: (value) => {
            manualOrder.setActive(value === "custom");
            folderDrag.setActive(value === "custom");
            if (value !== "custom") setSort(value as SortOption);
          },
          tokenSort: true,
        }}
        moreActions={{
          items: buildFolderCollapseActions(localizeUi, {
            hasFolders: parsedGroups.length > 0,
            allCollapsed: folderExpansion.allCollapsed,
            allExpanded: folderExpansion.allExpanded,
            forcedOpen: folderFilterActive,
            onFoldAll: folderExpansion.foldAll,
            onOpenAll: folderExpansion.openAll,
          }),
        }}
        folder={{
          label: localizeUi("ui.panels.backgroundpicker.newFolder"),
          onCreate: () => void handleCreateFolder(),
          helper:
            parsedGroups.length > 0
              ? localizeUi("ui.panels.personaspanel.dragAndDropPersonasToFoldersDoubleClickOr")
              : undefined,
        }}
      >
        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <TagFilterPicker
              tags={allTags}
              includedTags={includedTags}
              excludedTags={excludedTags}
              matchMode={tagMode}
              onChange={(next) => {
                setIncludedTags(next.includedTags);
                setExcludedTags(next.excludedTags);
              }}
              onMatchModeChange={setTagMode}
              onDeleteTag={handleDeleteTag}
              triggerData={{ "data-persona-tag-filter-trigger": "" }}
            />
          </div>
        )}

        <TagFilterActiveChips
          includedTags={includedTags}
          excludedTags={excludedTags}
          matchMode={tagMode}
          onChange={(next) => {
            setIncludedTags(next.includedTags);
            setExcludedTags(next.excludedTags);
          }}
        />
      </LibraryToolbar>

      <div className="flex flex-col gap-0.5">{groupTree.roots.map(renderFolder)}</div>

      <LibrarySectionHeader
        kind="personas"
        icon={VenetianMask}
        label={localizeUi("navigation.topbar.personas")}
        count={`${visibleRootPersonas.length}${!clientOnlyPersonaFilterActive && personaPages.hasNextPage ? "+" : ""}`}
        selected={selectionMode ? selectedPersonaIds.size : undefined}
      />

      {isLoading && <PanelListSkeleton rows={2} rowClassName="h-16 rounded-xl" />}

      {!isLoading && list.length === 0 && (
        <EmptyState
          icon={<VenetianMask size="1.25rem" className="text-emerald-400" />}
          tileClassName="bg-gradient-to-br from-emerald-400/20 to-teal-500/20"
          message={localizeUi("ui.panels.personaspanel.noPersonasYetCreateOne")}
        />
      )}

      {draggedPersonaId && (
        <div
          data-persona-folder-root
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
          onDrop={(event) => {
            event.preventDefault();
            const payload = event.dataTransfer.getData("application/x-marinara-persona-ids");
            handlePersonaDrop(null, parseDroppedPersonaIds(payload));
          }}
          className="rounded-xl border border-dashed border-emerald-400/35 bg-emerald-400/5 px-3 py-2 text-[0.625rem] text-emerald-300"
        >
          {localizeUi("ui.panels.agentspanel.dropHereToMoveOutOfFolder")}
        </div>
      )}

      <LibraryList
        grid={grid}
        listKey="personas:root"
        count={visibleRootPersonas.length}
        getItemKey={(index) => visibleRootPersonas[index]!.id}
        estimateSize={64}
        gap={4}
        pinnedIndex={draggedRootIndex}
        paging={
          clientOnlyPersonaFilterActive
            ? undefined
            : {
                hasNextPage: personaPages.hasNextPage,
                isFetchingNextPage: personaPages.isFetchingNextPage,
                isFetchNextPageError: personaPages.isFetchNextPageError,
                onNearEnd: () => void personaPages.fetchNextPage(),
              }
        }
        className="min-h-8 rounded-xl transition-colors"
        renderRow={(index, tiles) => {
          const persona = visibleRootPersonas[index]!;
          const isBulkSelected = selectedPersonaIds.has(persona.id);
          const personaMetadata = getPersonaPreviewMetadata(persona);
          const small = pictureOnlyCard(tiles, {
            name: persona.name,
            selected: selectionMode ? isBulkSelected : undefined,
          });

          return (
            <div
              data-touch-drag-card="persona"
              data-drag-id={persona.id}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              data-drag-kind="persona"
              data-drag-payload={JSON.stringify({
                version: 1,
                kind: "persona",
                ids: [persona.id],
                label: persona.name,
              })}
              onTouchStart={(event) => {
                startPersonaTouchDrag(event, persona.id, {
                  chatResourcePayload: {
                    version: 1,
                    kind: "persona",
                    ids: [persona.id],
                    label: persona.name,
                  },
                  sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="persona"]'),
                });
              }}
              onMouseDown={(event) =>
                startPersonaMouseDrag(event, persona.id, {
                  chatResourcePayload: { version: 1, kind: "persona", ids: [persona.id], label: persona.name },
                })
              }
              className={cn(
                "group relative flex touch-pan-y cursor-grab active:cursor-grabbing items-center gap-3 rounded-xl p-2.5 transition-[color,background-color,box-shadow,opacity] hover:bg-[var(--sidebar-accent)]",
                selectionMode &&
                  isBulkSelected &&
                  "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
                draggedPersonaId === persona.id && "opacity-50",
                touchSafePersonaDragMode && "select-none",
                grid && GRID_ROW_CLASS,
                small?.className,
              )}
              {...small?.props}
              onClick={() => {
                if (suppressPersonaClickRef.current) return;
                if (selectionMode) {
                  toggleSelection(persona.id);
                } else {
                  openCard(persona.id, persona.name);
                }
              }}
              onKeyDown={(event) =>
                activateRowFromKey(event, () => {
                  if (selectionMode) toggleSelection(persona.id);
                  else openCard(persona.id, persona.name);
                })
              }
              role="button"
              tabIndex={0}
              draggable={nativePersonaDragEnabled}
              onContextMenu={(event) => {
                if (personaContextMenu.open(event, { id: persona.id, name: persona.name })) return;
                if (touchSafePersonaDragMode) event.preventDefault();
              }}
              onDragStart={(event) => {
                if (!nativePersonaDragEnabled) {
                  event.preventDefault();
                  return;
                }
                const ids = getDraggedPersonaIds(persona.id);
                setDraggedPersonaId(persona.id);
                event.dataTransfer.effectAllowed = "copyMove";
                event.dataTransfer.setData("application/x-marinara-persona-ids", JSON.stringify(ids));
                event.dataTransfer.setData("text/plain", persona.id);
                writeChatResourceDragPayload(event.dataTransfer, {
                  version: 1,
                  kind: "persona",
                  ids: [persona.id],
                  label: persona.name,
                });
              }}
              onDragEnd={() => {
                setDraggedPersonaId(null);
                clearActiveChatResourceDrag();
              }}
            >
              {selectionMode && !small && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSelection(persona.id);
                  }}
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                    grid && GRID_CHECKBOX_CLASS,
                    isBulkSelected
                      ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]"
                      : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
                  )}
                  aria-label={
                    isBulkSelected
                      ? localizeUi("ui.panels.personaspanel.deselectPersona")
                      : localizeUi("ui.panels.personaspanel.selectPersona")
                  }
                >
                  {isBulkSelected && <Check size="0.75rem" />}
                </button>
              )}

              <button
                onClick={(e) => handleAvatarClick(e, persona.id)}
                className={cn(
                  "mari-avatar-placeholder mari-avatar-placeholder--persona relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm group/avatar",
                  grid && GRID_ART_CLASS,
                  grid && "pointer-events-none",
                )}
                tabIndex={grid ? -1 : undefined}
                title={localizeUi("ui.panels.personaspanel.changeAvatar")}
              >
                {/* Inner clip wrapper — needed because new-format avatarCrop renders the
                    <img> with position:absolute and dimensions larger than the container.
                    The wrapper provides both `position:relative` (so the absolute img
                    resolves here) and `overflow:hidden` (so the oversized img is clipped
                    to the rounded-xl shape). The wrapper can't be the button itself
                    so the camera-hover overlay stays above the cropped image. */}
                <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl">
                  {persona.avatarPath ? (
                    <AvatarImage
                      src={avatarSrcFor(persona.avatarPath, persona.avatarCrop ?? null, tiles?.sharpPx)}
                      alt=""
                      iconSize="1rem"
                      loading="lazy"
                      className="h-full w-full rounded-xl object-cover"
                      style={getAvatarCropStyle(persona.avatarCrop)}
                    />
                  ) : (
                    <User size="1rem" />
                  )}
                </div>
                <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition-opacity group-hover/avatar:opacity-100">
                  <Camera size="0.75rem" className="text-white" />
                </div>
              </button>

              {/* Info */}
              {small ? null : grid ? (
                <GridCaption
                  name={persona.name}
                  detail={formatEstimatedTokens(estimatePersonaTokens(persona), localizeUi)}
                />
              ) : (
                <div
                  className={cn("min-w-0 flex-1", !selectionMode && "pr-0 max-md:pr-32 [@media(pointer:coarse)]:pr-32")}
                >
                  <div className="w-fit max-w-full truncate text-sm font-medium">{persona.name}</div>
                  {persona.comment && (
                    <div className="truncate text-[0.625rem] italic text-[var(--muted-foreground)]">
                      {persona.comment}
                    </div>
                  )}
                  {personaMetadata && (
                    <div className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{personaMetadata}</div>
                  )}
                  <div
                    className="mari-chrome-text-muted flex items-center gap-1 text-[0.625rem]"
                    title={localizeUi("ui.panels.personaspanel.tokenEstimateHint")}
                  >
                    <Hash size="0.5625rem" />
                    {formatEstimatedTokens(estimatePersonaTokens(persona), localizeUi)}
                  </div>
                  <div className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                    {persona.description || localizeUi("ui.panels.agentcard.noDescription")}
                  </div>
                </div>
              )}

              {!selectionMode && !grid && (
                <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 flex shrink-0 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] px-1 py-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto">
                  <ChatResourceActionButton
                    payload={{ version: 1, kind: "persona", ids: [persona.id], label: persona.name }}
                  />
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicatePersona.mutate(persona.id, {
                        onSuccess: () => {
                          toast.success(
                            localizeUi("ui.panels.characterspanel.duplicatedValue1", { value1: persona.name }),
                          );
                        },
                      });
                    }}
                    size="small"
                    className="p-1.5"
                    title={localizeUi("ui.presets.sectionstab.duplicate")}
                  >
                    <Copy size="0.75rem" />
                  </Button>
                  <Button
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (
                        !(await showConfirmDialog({
                          title: localizeUi("ui.panels.personaspanel.deletePersona"),
                          message: localizeUi("ui.panels.characterspanel.deleteValue1ThisCannotBeUndone", {
                            value1: persona.name,
                          }),
                          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                          tone: "destructive",
                        }))
                      ) {
                        return;
                      }
                      deletePersona.mutate(persona.id);
                    }}
                    size="small"
                    className="p-1.5"
                    title={localizeUi("lorebook.editor.batch.delete")}
                  >
                    <Trash2 size="0.75rem" />
                  </Button>
                </div>
              )}
            </div>
          );
        }}
      />

      {!clientOnlyPersonaFilterActive && personaPages.hasNextPage && (
        <PanelLoadMoreBar
          onLoadMore={() => void personaPages.fetchNextPage()}
          disabled={personaPages.isFetchingNextPage}
          autoLoad={false}
        >
          {personaPages.isFetchingNextPage
            ? localizeUi("ui.characters.characterlibraryview.loading")
            : localizeUi("ui.panels.characterspanel.loadMoreValue1Loaded", { value1: personas.length })}
        </PanelLoadMoreBar>
      )}

      {preview && (
        <CardPreviewModal
          target={{ kind: "personas", id: preview.id }}
          name={preview.name}
          onClose={() => setPreview(null)}
          onEdit={() => openPersonaDetail(preview.id)}
          onMore={(x, y) => personaContextMenu.openAt(x, y, preview)}
        />
      )}

      {selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedPersonaIds.size}
          allSelected={list.length > 0 && list.every((persona) => selectedPersonaIds.has(persona.id))}
          onToggleSelectAll={() => {
            if (list.length > 0 && list.every((persona) => selectedPersonaIds.has(persona.id))) {
              setSelectedPersonaIds(new Set());
            } else {
              setSelectedPersonaIds(new Set(list.map((persona) => persona.id)));
            }
          }}
          extraAction={
            <Button
              onClick={() => void handleMoveSelected()}
              disabled={selectedPersonaIds.size === 0 || parsedGroups.length === 0 || movingSelected}
              className="flex-1 px-3 py-2 text-xs"
              title={localizeUi("lorebook.editor.batch.move")}
            >
              <FolderInput size="0.75rem" />
              {localizeUi("lorebook.editor.batch.move")}
            </Button>
          }
          onExport={() => {
            setPendingExportIds(null);
            setExportDialogOpen(true);
          }}
          onDelete={handleDeleteSelected}
          onDone={exitSelectionMode}
          exporting={exportingSelected}
        />
      )}
      <ImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        title={localizeUi("ui.modals.importExport.personasTitle")}
        importDescription={localizeUi("ui.modals.importExport.personasImportDescription")}
        exportDescription={localizeUi("ui.modals.importExport.personasExportDescription")}
        exportEmpty={false}
        renderExportPicker={({ selectedIds, toggleId, pickGroup, setSelectedIds }) => (
          <CharacterExportPicker
            kind="persona"
            selectedIds={selectedIds}
            toggleId={toggleId}
            pickGroup={pickGroup}
            setSelectedIds={setSelectedIds}
          />
        )}
        onImport={() => openModal("import-persona")}
        onExport={(ids) => {
          setPendingExportIds(ids);
          setExportDialogOpen(true);
        }}
        exporting={exportingSelected}
      />
      <ExportFormatDialog
        open={exportDialogOpen}
        title={localizeUi("ui.personas.personaeditor.exportPersona_ae29ab5")}
        description={localizeUi(
          "ui.personas.personaeditor.nativeKeepsMarinaraPersonaMetadataSpritesAndAttachedLorebooks",
        )}
        compatibleDescription={localizeUi("ui.modals.export.personaCompatibleDescription")}
        showPngOption
        onClose={() => {
          setExportDialogOpen(false);
          setPendingExportIds(null);
        }}
        onSelect={(format) => void handleExportSelected(format, pendingExportIds ?? undefined)}
      />
      {personaContextMenu.menu && (
        <ContextMenu
          autoFocus={personaContextMenu.menu.explicit}
          x={personaContextMenu.menu.x}
          y={personaContextMenu.menu.y}
          targetDocument={personaContextMenu.menu.targetDocument}
          onClose={personaContextMenu.close}
          items={buildPersonaMenuItems(personaContextMenu.menu.data)}
        />
      )}
    </div>
  );
}
