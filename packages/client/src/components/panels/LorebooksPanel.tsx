import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { TagFilterActiveChips, TagFilterPicker } from "../ui/TagFilterPicker";
import { matchesTagFilter } from "../../lib/tag-filter";
// ──────────────────────────────────────────────
// Panel: Lorebooks (overhauled)
// Category tabs, search, click-to-edit, AI generate
// ──────────────────────────────────────────────
import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import { toast } from "sonner";
import {
  Bot,
  Copy,
  BookOpen,
  Library,
  UserRound,
  ChevronRight,
  Trash2,
  Camera,
  FolderInput,
  FolderPlus,
  Hash,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import { useUIStore, type LorebookPanelCategory, type LorebookPanelSort } from "../../stores/ui.store";
import { sortFoldersByTokens, sortItemsByTokens, sortPanelFolders } from "../../lib/panel-sort";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { chatPlayerCardId, isTokenSort, lorebookLinkedToCards, remapEntryRelationships } from "@marinara-engine/shared";
import { useChatStore } from "../../stores/chat.store";
import {
  fetchAllLorebookPages,
  flattenLorebookPages,
  useLorebookPages,
  useCreateLorebook,
  useDeleteLorebook,
  useUpdateLorebook,
  useUploadLorebookImage,
  type LorebookListItem,
} from "../../hooks/use-lorebooks";
import type { Lorebook, LorebookCategory, LorebookEntry, LorebookFolder } from "@marinara-engine/shared";
import {
  confirmNonEmptyFolderDelete,
  promptFolderParent,
  promptMoveToFolder,
  promptNewFolderName,
  promptNewSubfolderName,
  showConfirmDialog,
} from "../../lib/app-dialogs";
import { folderTree, MAX_FOLDER_DEPTH, nestFolders, withFolderDescendants } from "../../lib/folder-tree";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { api } from "../../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import { getChatCharacterIds } from "../../lib/chat-macros";
import { buildLorebookDuplicateInput } from "../../lib/lorebook-duplicate";
import {
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useLibraryFolders,
  useMoveLibraryItem,
  useUpdateLibraryFolder,
  type LibraryFolder,
} from "../../hooks/use-library-folders";
import { handleFolderRenameKeyDown, useFolderRenameGesture } from "../../hooks/use-folder-rename-gesture";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { Select } from "../ui/Select";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { ImportExportModal } from "../modals/ImportExportModal";
import { LIBRARY_ROW_ART, LibraryArt } from "../ui/LibraryPickers";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { buildFolderCollapseActions, LibraryToolbar, useFolderExpansion } from "../ui/LibraryToolbar";
import { LorebookSelectionEnableActions } from "./library/LorebookSelectionEnableActions";
import { LorebookSetsSection } from "./library/LorebookSetsSection";
import { useTranslation as useUiTranslation } from "react-i18next";
import { PanelLoadMoreBar } from "./PanelLoadMoreBar";
import { PanelVirtualList } from "./PanelVirtualList";
import { usePanelListColumns } from "../layout/panel-layout";
import { PanelListSkeleton } from "../ui/PanelStates";
import { clearActiveChatResourceDrag, writeChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { ChatResourceActionButton } from "../chat/ChatResourceActionButton";

const CATEGORIES: Array<{ id: LorebookCategory | "all" | "active"; label: string }> = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "world", label: "World" },
  { id: "character", label: "Character" },
  { id: "npc", label: "NPC" },
  { id: "spellbook", label: "Spellbook" },
  { id: "uncategorized", label: "Other" },
];
const PRIMARY_CATEGORIES = CATEGORIES.filter((category) => category.id === "all" || category.id === "active");
const TAGGED_CATEGORIES = CATEGORIES.filter((category) => category.id !== "all" && category.id !== "active");

const CATEGORY_COLORS: Record<string, string> = {
  world: "from-amber-400 to-orange-500",
  character: "from-amber-400 to-orange-500",
  npc: "from-amber-400 to-orange-500",
  spellbook: "from-amber-400 to-orange-500",
  uncategorized: "from-amber-400 to-orange-500",
  all: "from-amber-400 to-orange-500",
};

function usePanelMobileOverlay() {
  const [isMobileOverlay, setIsMobileOverlay] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 767px)").matches : false,
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileOverlay(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return isMobileOverlay;
}

export function LorebooksPanel() {
  // #10024: a wide floating window lays the rows out in columns.
  const listColumns = usePanelListColumns();
  const manualOrder = useLibraryOrder("lorebook");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  const { data: lorebookFolders = [] } = useLibraryFolders("lorebooks");
  const lorebookFolderIds = useMemo(() => lorebookFolders.map((folder) => folder.id), [lorebookFolders]);
  const folderExpansion = useFolderExpansion(lorebookFolderIds);
  const updateLorebookFolder = useUpdateLibraryFolder("lorebooks");
  const { t: localizeUi } = useUiTranslation();
  const lorebookFolderParentOf = useMemo(() => folderTree(lorebookFolders).parentOf, [lorebookFolders]);
  // Opens a folder and every folder above it, so what was just put inside it shows.
  const expandFolderPath = (id: string | null) => {
    for (let at = id; at; at = lorebookFolderParentOf(at)) folderExpansion.expand(at);
  };
  const toastFolderSaveFailed = (error: unknown) =>
    toast.error(localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));
  // Nested folders (#10402): a drag or Move folder saves the new parents one at a time, then opens the folder they
  // went into. Returns false when nestFolders refused a move, so the drag skips its reorder.
  const nestLorebookFolders = (ids: string[], parentId: string | null) => {
    const moving: string[] = [];
    const ok = nestFolders(lorebookFolders, ids, parentId, (id) => {
      moving.push(id);
    });
    if (moving.length) {
      void (async () => {
        try {
          for (const id of moving) await updateLorebookFolder.mutateAsync({ id, parentId });
          expandFolderPath(parentId);
        } catch (error) {
          toastFolderSaveFailed(error);
        }
      })();
    }
    return ok;
  };
  const folderDrag = useLibraryFolderDrag("lorebook", undefined, {
    parentOf: lorebookFolderParentOf,
    onNest: nestLorebookFolders,
  });
  const activeCategory = useUIStore((s) => s.lorebookPanelCategory);
  const setActiveCategory = useUIStore((s) => s.setLorebookPanelCategory);
  const searchQuery = useUIStore((s) => s.lorebookPanelSearch);
  const setSearchQuery = useUIStore((s) => s.setLorebookPanelSearch);
  const sort = useUIStore((s) => s.lorebookPanelSort);
  const setSort = useUIStore((s) => s.setLorebookPanelSort);
  const includedTagValues = useUIStore((s) => s.lorebookPanelIncludedTags);
  const setIncludedTagValues = useUIStore((s) => s.setLorebookPanelIncludedTags);
  const excludedTagValues = useUIStore((s) => s.lorebookPanelExcludedTags);
  const setExcludedTagValues = useUIStore((s) => s.setLorebookPanelExcludedTags);
  const tagMode = useUIStore((s) => s.lorebookPanelTagMode);
  const setTagMode = useUIStore((s) => s.setLorebookPanelTagMode);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedLorebookIds, setSelectedLorebookIds] = useState<Set<string>>(new Set());
  const [exportingSelected, setExportingSelected] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [exportLorebooks, setExportLorebooks] = useState<Lorebook[] | null>(null);
  const [exportCatalogLoading, setExportCatalogLoading] = useState(false);
  const [exportCatalogError, setExportCatalogError] = useState<string | null>(null);
  const exportCatalogRequestIdRef = useRef(0);
  const [pendingExportIds, setPendingExportIds] = useState<string[] | null>(null);

  const loadExportLorebooks = useCallback(() => {
    const requestId = ++exportCatalogRequestIdRef.current;
    setExportCatalogLoading(true);
    setExportCatalogError(null);
    void fetchAllLorebookPages()
      .then((all) => {
        if (exportCatalogRequestIdRef.current !== requestId) return;
        setExportLorebooks(all);
        setExportCatalogLoading(false);
      })
      .catch((error) => {
        if (exportCatalogRequestIdRef.current !== requestId) return;
        setExportCatalogError(error instanceof Error ? error.message : localizeUi("ui.modals.importExport.loadFailed"));
        setExportCatalogLoading(false);
      });
  }, [localizeUi]);
  const [movingSelected, setMovingSelected] = useState(false);
  const isMobileOverlay = usePanelMobileOverlay();
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editFolderName, setEditFolderName] = useState("");
  const [draggedLorebookId, setDraggedLorebookId] = useState<string | null>(null);
  const lorebookImageInputRef = useRef<HTMLInputElement>(null);
  const imageTargetLorebookIdRef = useRef<string | null>(null);
  const suppressLorebookClickRef = useRef(false);
  const handleFolderRenameGesture = useFolderRenameGesture();

  // Active chat context for the "Active" filter
  const activeChat = useChatStore((s) => s.activeChat);
  const activeChatMetadata = activeChat?.metadata;
  const activeLorebookIds: string[] = useMemo(() => {
    if (!activeChatMetadata) return [];
    try {
      const meta = typeof activeChatMetadata === "string" ? JSON.parse(activeChatMetadata) : activeChatMetadata;
      return Array.isArray(meta.activeLorebookIds) ? meta.activeLorebookIds : [];
    } catch {
      return [];
    }
  }, [activeChatMetadata]);
  const activeCharacterIds = useMemo(() => getChatCharacterIds(activeChat), [activeChat]);
  // The player card from either library (#10015, D5); the server matches it through both link lists.
  const activePersonaId = chatPlayerCardId(activeChat);
  const activeChatId = activeChat?.id ?? null;

  const lorebookPages = useLorebookPages({
    category: activeCategory === "active" || activeCategory === "all" ? undefined : activeCategory,
    search: searchQuery,
    sort,
    active:
      activeCategory === "active"
        ? {
            lorebookIds: activeLorebookIds,
            characterIds: activeCharacterIds,
            personaId: activePersonaId,
            chatId: activeChatId,
          }
        : undefined,
  });
  const lorebooks = useMemo(() => flattenLorebookPages(lorebookPages.data), [lorebookPages.data]);
  const isLoading = lorebookPages.isLoading;
  const createLorebook = useCreateLorebook();
  const deleteLorebook = useDeleteLorebook();
  const updateLorebook = useUpdateLorebook();
  const uploadLorebookImage = useUploadLorebookImage();
  const createLorebookFolder = useCreateLibraryFolder("lorebooks");
  const deleteLorebookFolder = useDeleteLibraryFolder("lorebooks");
  const moveLorebookItem = useMoveLibraryItem("lorebooks");
  const openModal = useUIStore((s) => s.openModal);
  const openLorebookDetail = useAsideOpener(
    "lorebooks",
    useUIStore((s) => s.openLorebookDetail),
  );
  const openLorebookBrowser = useUIStore((s) => s.openLorebookBrowser);
  const openLorebookLibrary = useUIStore((s) => s.openLorebookLibrary);

  const getCharacterNames = useCallback((lb: LorebookListItem) => {
    if (Array.isArray(lb.characterNames) && lb.characterNames.length > 0) return lb.characterNames;
    const ids =
      Array.isArray(lb.characterIds) && lb.characterIds.length > 0
        ? lb.characterIds
        : lb.characterId
          ? [lb.characterId]
          : [];
    return ids;
  }, []);
  const getPersonaNames = useCallback((lb: LorebookListItem) => {
    if (Array.isArray(lb.personaNames) && lb.personaNames.length > 0) return lb.personaNames;
    const ids =
      Array.isArray(lb.personaIds) && lb.personaIds.length > 0 ? lb.personaIds : lb.personaId ? [lb.personaId] : [];
    return ids;
  }, []);

  const parseTags = (lb: Lorebook): string[] => {
    const raw = lb.tags;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string")
      try {
        return JSON.parse(raw);
      } catch {
        return [];
      }
    return [];
  };

  const allTags = useMemo(() => {
    if (!lorebooks) return [] as string[];
    const tagSet = new Set<string>();
    for (const lb of lorebooks as Lorebook[]) {
      for (const t of parseTags(lb)) tagSet.add(t);
    }
    return Array.from(tagSet).sort();
  }, [lorebooks]);
  const hasTagFilter = includedTagValues.length > 0 || excludedTagValues.length > 0;

  const handleTagFilterChange = useCallback(
    (next: { includedTags: string[]; excludedTags: string[] }) => {
      setIncludedTagValues(next.includedTags);
      setExcludedTagValues(next.excludedTags);
    },
    [setExcludedTagValues, setIncludedTagValues],
  );

  const handleDeleteTag = useCallback(
    async (tag: string) => {
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.panels.characterspanel.removeTag"),
          message: localizeUi("ui.panels.lorebookspanel.removeTagValue1FromAllLorebooks", { value1: tag }),
          confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      try {
        const allLorebooks = await fetchAllLorebookPages({ sort });
        const affected = allLorebooks.filter((lb) => parseTags(lb).includes(tag));
        for (const lb of affected) {
          const newTags = parseTags(lb).filter((t) => t !== tag);
          await updateLorebook.mutateAsync({ id: lb.id, tags: newTags });
        }
        const { lorebookPanelIncludedTags: latestIncluded, lorebookPanelExcludedTags: latestExcluded } =
          useUIStore.getState();
        if (latestIncluded.includes(tag)) {
          setIncludedTagValues(latestIncluded.filter((item) => item !== tag));
        }
        if (latestExcluded.includes(tag)) {
          setExcludedTagValues(latestExcluded.filter((item) => item !== tag));
        }
      } catch {
        toast.error(localizeUi("ui.panels.lorebookspanel.failedToRemoveTagFromSomeLorebooks"));
      }
    },
    [sort, updateLorebook, setIncludedTagValues, setExcludedTagValues, localizeUi],
  );

  // Filter by search
  const filtered = useMemo(() => {
    if (!lorebooks) return [];
    let list = lorebooks as LorebookListItem[];
    // "Active" filter: show lorebooks active in the current chat
    // Mirrors server-side filterRelevantLorebooks: global + pinned + character-linked + persona-linked + chat-scoped
    if (activeCategory === "active") {
      list = list.filter(
        (lb) =>
          lb.enabled &&
          (lb.isGlobal ||
            activeLorebookIds.includes(lb.id) ||
            // The cast and the player, by either link list (#10015, D5).
            lorebookLinkedToCards(lb, [...activeCharacterIds, activePersonaId]) ||
            (lb.chatId && lb.chatId === activeChatId)),
      );
    }
    if (hasTagFilter) {
      list = list.filter((lb) => matchesTagFilter(parseTags(lb), includedTagValues, excludedTagValues, tagMode));
    }
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (lb: LorebookListItem) =>
        lb.name.toLowerCase().includes(q) ||
        lb.description.toLowerCase().includes(q) ||
        getCharacterNames(lb).some((name) => name.toLowerCase().includes(q)) ||
        getPersonaNames(lb).some((name) => name.toLowerCase().includes(q)) ||
        parseTags(lb).some((t) => t.toLowerCase().includes(q)),
    );
  }, [
    lorebooks,
    activeCategory,
    activeLorebookIds,
    activeCharacterIds,
    activePersonaId,
    activeChatId,
    searchQuery,
    hasTagFilter,
    includedTagValues,
    excludedTagValues,
    tagMode,
    getCharacterNames,
    getPersonaNames,
  ]);

  const sortedBySort = useMemo(() => {
    const list = [...filtered];
    switch (sort) {
      case "name-asc":
        return list.sort((a, b) => a.name.localeCompare(b.name));
      case "name-desc":
        return list.sort((a, b) => b.name.localeCompare(a.name));
      case "newest":
        return list.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
      case "oldest":
        return list.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
      case "tokens-desc":
      case "tokens-asc":
        return sortItemsByTokens(
          list,
          sort,
          (lorebook) => lorebook.tokenEstimate,
          (lorebook) => lorebook.name,
        );
      default:
        return list;
    }
  }, [filtered, sort]);
  const sorted = useMemo(() => orderLibraryItems(sortedBySort), [orderLibraryItems, sortedBySort]);

  const sortedFolders = useMemo(() => {
    if (!isTokenSort(sort)) return sortPanelFolders(lorebookFolders, sort);
    // The server totals every matching book, so folders whose books are not loaded yet still rank right.
    // A folder ranks with the books of its subfolders too.
    const totals = lorebookPages.data?.pages[0]?.folderTokenTotals ?? {};
    const subtreeTotals = new Map(
      lorebookFolders.map((folder) => [
        folder.id,
        [...withFolderDescendants(lorebookFolders, [folder.id])].reduce((sum, id) => sum + (totals[id] ?? 0), 0),
      ]),
    );
    return sortFoldersByTokens(lorebookFolders, sort, (folder) => subtreeTotals.get(folder.id) ?? 0);
  }, [lorebookFolders, sort, lorebookPages.data]);
  // Siblings at every level keep the panel's folder order.
  const orderFolders = folderDrag.orderItems;
  const lorebookFolderTree = useMemo(() => folderTree(orderFolders(sortedFolders)), [orderFolders, sortedFolders]);

  const folderFilterActive = searchQuery.trim().length > 0 || activeCategory !== "all" || hasTagFilter;

  const folderedLorebookIds = useMemo(() => {
    const ids = new Set<string>();
    for (const folder of lorebookFolders) {
      for (const id of folder.itemIds) ids.add(id);
    }
    return ids;
  }, [lorebookFolders]);

  const rootLorebooks = useMemo(
    () => sorted.filter((lorebook) => !folderedLorebookIds.has(lorebook.id)),
    [sorted, folderedLorebookIds],
  );

  // Each folder's own visible books, and the books of it and its subfolders: those shown and all it holds.
  const lorebookFolderContents = useMemo(() => {
    const byId = new Map(lorebookFolders.map((folder) => [folder.id, folder]));
    return new Map(
      lorebookFolders.map((folder) => {
        const memberIds = new Set(folder.itemIds);
        const subtreeIds = new Set(
          [...lorebookFolderTree.subtreeOf(folder.id)].flatMap((id) => byId.get(id)?.itemIds ?? []),
        );
        return [
          folder.id,
          {
            items: sorted.filter((item) => memberIds.has(item.id)),
            matches: sorted.filter((item) => subtreeIds.has(item.id)).length,
            total: subtreeIds.size,
          },
        ];
      }),
    );
  }, [lorebookFolders, lorebookFolderTree, sorted]);

  const selectionSessionRef = useRef(0);

  const exitSelectionMode = useCallback(() => {
    selectionSessionRef.current += 1;
    setSelectionMode(false);
    setSelectedLorebookIds(new Set());
  }, []);

  const handleMoveSelected = useCallback(async () => {
    const ids = [...selectedLorebookIds];
    if (ids.length === 0 || movingSelected) return;

    const session = selectionSessionRef.current;
    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders: lorebookFolders,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined || selectionSessionRef.current !== session) return;

      try {
        await moveLorebookItem.mutateAsync({ itemIds: ids, folderId: targetFolderId });
        if (selectionSessionRef.current === session) {
          exitSelectionMode();
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.folders.moveFailed"));
      }
    } finally {
      setMovingSelected(false);
    }
  }, [exitSelectionMode, localizeUi, lorebookFolders, moveLorebookItem, movingSelected, selectedLorebookIds]);

  const toggleSelection = useCallback((lorebookId: string) => {
    setSelectedLorebookIds((prev) => {
      const next = new Set(prev);
      if (next.has(lorebookId)) next.delete(lorebookId);
      else next.add(lorebookId);
      return next;
    });
  }, []);

  const handleExportSelected = useCallback(
    async (format: ExportFormatChoice | "markdown" | "csv", overrideIds?: string[]) => {
      const ids = overrideIds ?? [...selectedLorebookIds];
      if (ids.length === 0) return;
      setExportDialogOpen(false);
      setPendingExportIds(null);
      setExportingSelected(true);
      try {
        let saveStatus: string;
        if (ids.length === 1) {
          const singleId = ids[0]!;
          saveStatus =
            format === "markdown" || format === "csv"
              ? await api.download(
                  `/lorebooks/${singleId}/export-text?format=${format}`,
                  format === "csv" ? "lorebook.csv" : "lorebook.md",
                )
              : await api.download(`/lorebooks/${singleId}/export?format=${format}`);
        } else {
          const fallbackName =
            format === "compatible"
              ? "compatible-lorebooks.zip"
              : format === "markdown"
                ? "markdown-lorebooks.zip"
                : format === "csv"
                  ? "csv-lorebooks.zip"
                  : "marinara-lorebooks.zip";
          saveStatus = await api.downloadPost("/lorebooks/export-bulk", { ids, format }, fallbackName);
        }
        if (saveStatus === "saved")
          toast.success(
            localizeUi("ui.panels.lorebookspanel.exportedValue1LorebookValue2", {
              value1: ids.length,
              value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            }),
          );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.panels.lorebookspanel.failedToExportLorebooks"),
          { id: EXPORT_FAILED_TOAST_ID },
        );
      } finally {
        setExportingSelected(false);
      }
    },
    [selectedLorebookIds, localizeUi],
  );

  const handleDeleteSelected = useCallback(async () => {
    const ids = [...selectedLorebookIds];
    if (ids.length === 0) return;

    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.panels.lorebookspanel.deleteLorebooks"),
        message: localizeUi("ui.panels.lorebookspanel.deleteValue1LorebookValue2AllEntriesInsideThemWill", {
          value1: ids.length,
          value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    const results = await Promise.allSettled(ids.map((id) => deleteLorebook.mutateAsync(id)));
    const failedIds = ids.filter((_, index) => results[index]?.status === "rejected");
    const deletedCount = ids.length - failedIds.length;

    if (deletedCount > 0) {
      toast.success(
        localizeUi("ui.panels.lorebookspanel.deletedValue1LorebookValue2", {
          value1: deletedCount,
          value2: deletedCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
    }

    if (failedIds.length > 0) {
      setSelectedLorebookIds(new Set(failedIds));
      toast.error(
        localizeUi("ui.panels.lorebookspanel.failedToDeleteValue1LorebookValue2", {
          value1: failedIds.length,
          value2: failedIds.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
      return;
    }

    exitSelectionMode();
  }, [selectedLorebookIds, deleteLorebook, exitSelectionMode, localizeUi]);

  const handlePickLorebookImage = useCallback((lorebookId: string) => {
    imageTargetLorebookIdRef.current = lorebookId;
    if (lorebookImageInputRef.current) {
      lorebookImageInputRef.current.value = "";
      lorebookImageInputRef.current.click();
    }
  }, []);

  const handleDuplicateLorebook = useCallback(
    async (lorebook: Lorebook) => {
      try {
        const [folders, entries] = await Promise.all([
          api.get<LorebookFolder[]>(`/lorebooks/${lorebook.id}/folders`),
          api.get<LorebookEntry[]>(`/lorebooks/${lorebook.id}/entries`),
        ]);
        const created = await createLorebook.mutateAsync(buildLorebookDuplicateInput(lorebook));
        const createdId = created.id;
        const folderIdMap = new Map<string, string>();
        const pendingFolders = [...folders].sort((a, b) => a.order - b.order);

        while (pendingFolders.length > 0) {
          let createdInPass = false;
          for (let index = pendingFolders.length - 1; index >= 0; index--) {
            const folder = pendingFolders[index];
            const parentFolderId = folder.parentFolderId ? folderIdMap.get(folder.parentFolderId) : null;
            if (folder.parentFolderId && !parentFolderId) continue;

            const createdFolder = await api.post<LorebookFolder>(`/lorebooks/${createdId}/folders`, {
              name: folder.name,
              enabled: folder.enabled,
              parentFolderId,
              order: folder.order,
            });
            folderIdMap.set(folder.id, createdFolder.id);
            pendingFolders.splice(index, 1);
            createdInPass = true;
          }

          if (!createdInPass) throw new Error("Could not copy lorebook folders");
        }

        if (entries.length > 0) {
          const clonedEntries = entries.map((entry) => {
            const clone: Partial<LorebookEntry> = { ...entry };
            delete clone.id;
            delete clone.lorebookId;
            delete clone.createdAt;
            delete clone.updatedAt;
            delete clone.embedding;
            clone.folderId = entry.folderId ? (folderIdMap.get(entry.folderId) ?? null) : null;
            clone.relationships = {};
            return clone;
          });

          const createdEntries = await api.post<LorebookEntry[]>(`/lorebooks/${createdId}/entries/bulk`, {
            entries: clonedEntries,
          });

          const entryIdMap = new Map<string, string>();
          entries.forEach((entry, index) => {
            const createdEntry = createdEntries[index];
            if (createdEntry) entryIdMap.set(entry.id, createdEntry.id);
          });

          const relationshipUpdates = entries
            .map((entry, index) => {
              const createdEntry = createdEntries[index];
              if (!createdEntry) return null;

              const relationships = remapEntryRelationships(entry.relationships, entryIdMap);
              if (Object.keys(relationships).length === 0) return null;

              return api.patch<LorebookEntry>(`/lorebooks/${createdId}/entries/${createdEntry.id}`, { relationships });
            })
            .filter((update): update is Promise<LorebookEntry> => Boolean(update));

          await Promise.all(relationshipUpdates);
        }

        toast.success(localizeUi("ui.panels.agentspanel.copiedValue1", { value1: lorebook.name }));
        openLorebookDetail(createdId);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.panels.lorebookspanel.failedToCopyLorebook"),
        );
      }
    },
    [createLorebook, openLorebookDetail, localizeUi],
  );

  const handleLorebookImageSelected = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const lorebookId = imageTargetLorebookIdRef.current;
      if (!file || !lorebookId) return;

      if (!file.type.startsWith("image/")) {
        imageTargetLorebookIdRef.current = null;
        toast.error(localizeUi("ui.panels.lorebookspanel.chooseAnImageFileForTheLorebookPicture"));
        return;
      }

      const reader = new FileReader();
      reader.onload = async () => {
        const image = typeof reader.result === "string" ? reader.result : "";
        if (!image) {
          toast.error(localizeUi("ui.panels.agentspanel.couldNotReadThatImage"));
          return;
        }

        try {
          await uploadLorebookImage.mutateAsync({ id: lorebookId, image });
          toast.success(localizeUi("ui.panels.lorebookspanel.lorebookPictureUpdated"));
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : localizeUi("ui.panels.lorebookspanel.failedToUploadLorebookPicture"),
          );
        } finally {
          imageTargetLorebookIdRef.current = null;
        }
      };
      reader.onerror = () => {
        imageTargetLorebookIdRef.current = null;
        toast.error(localizeUi("ui.panels.agentspanel.couldNotReadThatImage"));
      };
      reader.readAsDataURL(file);
    },
    [uploadLorebookImage, localizeUi],
  );

  const handleCreateFolder = useCallback(async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createLorebookFolder.mutate(
      { name },
      {
        onSuccess: (folder) => {
          folderExpansion.expand(folder.id);
        },
      },
    );
  }, [createLorebookFolder, folderExpansion, localizeUi]);

  const handleCreateSubfolder = async (parent: LibraryFolder) => {
    const name = await promptNewSubfolderName(parent.name);
    if (!name) return;
    try {
      const folder = await createLorebookFolder.mutateAsync({ name, parentId: parent.id });
      expandFolderPath(parent.id);
      folderExpansion.expand(folder.id);
    } catch (error) {
      toastFolderSaveFailed(error);
    }
  };

  const handleMoveFolder = async (folder: LibraryFolder) => {
    const parentId = await promptFolderParent({
      folders: lorebookFolders,
      folderId: folder.id,
      folderName: folder.name,
    });
    if (parentId !== undefined) nestLorebookFolders([folder.id], parentId);
  };

  // What it holds and its subfolders move to its parent (the top level for a top-level folder).
  const handleDeleteFolder = (folder: LibraryFolder) => {
    const parentId = lorebookFolderTree.parentOf(folder.id);
    const parent = lorebookFolders.find((entry) => entry.id === parentId);
    const subfolderCount = lorebookFolderTree.childrenOf(folder.id).length;
    const message = parent
      ? localizeUi("ui.folders.deleteNestedMessage", { name: folder.name, parent: parent.name })
      : subfolderCount > 0
        ? localizeUi("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name })
        : localizeUi("ui.folders.deleteLorebooksMessage", { name: folder.name, count: folder.itemIds.length });
    void confirmNonEmptyFolderDelete(folder.itemIds.length + subfolderCount, {
      title: localizeUi("ui.folders.deleteTitle"),
      message,
      confirmLabel: localizeUi("ui.folders.delete"),
      tone: "destructive",
    }).then((ok) => {
      if (!ok) return;
      deleteLorebookFolder.mutate(folder.id);
      folderExpansion.collapse(folder.id);
    });
  };

  const handleRenameFolder = useCallback(
    (folderId: string) => {
      const name = editFolderName.trim();
      if (name) updateLorebookFolder.mutate({ id: folderId, name });
      setEditingFolderId(null);
      setEditFolderName("");
    },
    [editFolderName, updateLorebookFolder],
  );

  const getDraggedLorebookIds = useCallback(
    (lorebookId: string) =>
      selectionMode && selectedLorebookIds.has(lorebookId) ? Array.from(selectedLorebookIds) : [lorebookId],
    [selectedLorebookIds, selectionMode],
  );

  const moveLorebooksToFolder = useCallback(
    (lorebookIds: string[], folderId: string | null) => {
      moveLorebookItem.mutate({ itemIds: lorebookIds, folderId });
    },
    [moveLorebookItem],
  );

  const handleLorebookDrop = useCallback(
    (folderId: string | null, lorebookIds?: string[]) => {
      if (!draggedLorebookId) return;
      moveLorebooksToFolder(lorebookIds ?? [draggedLorebookId], folderId);
      setDraggedLorebookId(null);
    },
    [draggedLorebookId, moveLorebooksToFolder],
  );

  const finishLorebookTouchDrag = useCallback(
    (lorebookId: string, x: number, y: number, dragIds?: string[]) => {
      const target = document.elementFromPoint(x, y);
      const folderElement = target?.closest("[data-lorebook-folder-id]") as HTMLElement | null;
      const rootElement = target?.closest("[data-lorebook-folder-root]") as HTMLElement | null;
      if (folderElement?.dataset.lorebookFolderId) {
        moveLorebooksToFolder(dragIds ?? getDraggedLorebookIds(lorebookId), folderElement.dataset.lorebookFolderId);
      } else if (rootElement || target?.closest('[data-drag-kind="lorebook"]')) {
        moveLorebooksToFolder(dragIds ?? getDraggedLorebookIds(lorebookId), null);
      }
      setDraggedLorebookId(null);
      window.setTimeout(() => {
        suppressLorebookClickRef.current = false;
      }, 0);
    },
    [getDraggedLorebookIds, moveLorebooksToFolder],
  );

  const cancelLorebookTouchDrag = useCallback((_lorebookId: string, wasActive: boolean) => {
    setDraggedLorebookId(null);
    if (wasActive) {
      window.setTimeout(() => {
        suppressLorebookClickRef.current = false;
      }, 0);
    } else {
      suppressLorebookClickRef.current = false;
    }
  }, []);

  const { startTouchDrag: startLorebookTouchDrag } = useTouchFolderDrag({
    getDragIds: getDraggedLorebookIds,
    onReorder: manualOrder.reorder,
    onActivate: (lorebookId) => {
      suppressLorebookClickRef.current = true;
      setDraggedLorebookId(lorebookId);
    },
    onDrop: finishLorebookTouchDrag,
    onCancel: cancelLorebookTouchDrag,
  });

  const renderLorebookRow = useCallback(
    (lb: LorebookListItem) => {
      const combinedNames = [...getCharacterNames(lb), ...getPersonaNames(lb)].join(", ") || undefined;
      return (
        <LorebookRow
          key={lb.id}
          lorebook={lb}
          characterName={combinedNames}
          onClick={() => {
            if (suppressLorebookClickRef.current) return;
            if (selectionMode) toggleSelection(lb.id);
            else openLorebookDetail(lb.id);
          }}
          onDelete={async () => {
            if (
              await showConfirmDialog({
                title: localizeUi("ui.panels.lorebookspanel.deleteLorebook"),
                message: localizeUi("ui.panels.lorebookspanel.deleteValue1AllEntriesWillBeLost", { value1: lb.name }),
                confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                tone: "destructive",
              })
            ) {
              deleteLorebook.mutate(lb.id);
            }
          }}
          onDuplicate={() => void handleDuplicateLorebook(lb)}
          onImagePick={() => handlePickLorebookImage(lb.id)}
          selectionMode={selectionMode}
          isSelected={selectedLorebookIds.has(lb.id)}
          onToggleSelect={() => toggleSelection(lb.id)}
          draggable={!isMobileOverlay}
          isDragging={draggedLorebookId === lb.id}
          onDragStart={(event) => {
            if (isMobileOverlay) return;
            const ids = getDraggedLorebookIds(lb.id);
            setDraggedLorebookId(lb.id);
            event.dataTransfer.effectAllowed = "copyMove";
            event.dataTransfer.setData("application/x-marinara-lorebook-ids", JSON.stringify(ids));
            event.dataTransfer.setData("text/plain", lb.id);
            writeChatResourceDragPayload(event.dataTransfer, {
              version: 1,
              kind: "lorebook",
              ids,
              label:
                ids.length === 1
                  ? lb.name
                  : localizeUi("ui.chat.chatresourcedropoverlay.lorebookCount", { count: ids.length }),
            });
          }}
          onDragEnd={() => {
            setDraggedLorebookId(null);
            clearActiveChatResourceDrag();
          }}
          onTouchStart={(event) => {
            startLorebookTouchDrag(event, lb.id, {
              chatResourcePayload: {
                version: 1,
                kind: "lorebook",
                ids: getDraggedLorebookIds(lb.id),
                label:
                  getDraggedLorebookIds(lb.id).length === 1
                    ? lb.name
                    : localizeUi("ui.chat.chatresourcedropoverlay.lorebookCount", {
                        count: getDraggedLorebookIds(lb.id).length,
                      }),
              },
              sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="lorebook"]'),
            });
          }}
        />
      );
    },
    [
      deleteLorebook,
      draggedLorebookId,
      getCharacterNames,
      getDraggedLorebookIds,
      getPersonaNames,
      handleDuplicateLorebook,
      handlePickLorebookImage,
      isMobileOverlay,
      openLorebookDetail,
      selectedLorebookIds,
      selectionMode,
      startLorebookTouchDrag,
      toggleSelection,
      localizeUi,
    ],
  );

  // A folder, its subfolders inside its content above its books, and theirs in turn (#10402).
  const renderLorebookFolder = (folder: LibraryFolder): ReactNode => {
    const contents = lorebookFolderContents.get(folder.id);
    if (!contents || (folderFilterActive && contents.matches === 0)) return null;
    const { items: folderItems, matches, total } = contents;
    const subfolders = lorebookFolderTree.childrenOf(folder.id);
    const isEditing = editingFolderId === folder.id;
    const isExpanded = (folderFilterActive && matches > 0) || folderExpansion.isExpanded(folder.id);
    // Use the visible list when complete; unloaded pages cannot establish a folder's full count.
    const folderCount = folderFilterActive || !lorebookPages.hasNextPage ? matches : total;
    return (
      <div
        key={folder.id}
        {...folderDrag.bind(folder.id)}
        data-lorebook-folder-id={folder.id}
        onDragOver={(event) => {
          if (draggedLorebookId) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const payload = event.dataTransfer.getData("application/x-marinara-lorebook-ids");
          handleLorebookDrop(folder.id, payload ? (JSON.parse(payload) as string[]) : undefined);
        }}
        className="flex flex-col rounded-lg transition-colors"
      >
        <div
          data-drag-surface
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          aria-label={localizeUi("ui.panels.agentspanel.value1FolderValue2DoubleTapOrPressF2To", {
            value1: isExpanded
              ? localizeUi("ui.panels.ttsconfigcard.collapse")
              : localizeUi("ui.panels.ttsconfigcard.expand"),
            value2: folder.name,
          })}
          title={localizeUi("ui.panels.backgroundpicker.doubleClickDoubleTapOrPressF2ToRename")}
          className="group relative flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 transition-all hover:bg-[var(--sidebar-accent)]/40 max-md:pr-28 [@media(pointer:coarse)]:pr-28"
          onClick={(event) =>
            handleFolderRenameGesture(folder.id, event, {
              onSingleClick: () => folderExpansion.toggle(folder.id),
              onRename: () => {
                setEditingFolderId(folder.id);
                setEditFolderName(folder.name);
              },
            })
          }
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            handleFolderRenameKeyDown(event, {
              onSingleClick: () => folderExpansion.toggle(folder.id),
              onRename: () => {
                setEditingFolderId(folder.id);
                setEditFolderName(folder.name);
              },
            });
          }}
        >
          <ChevronRight
            size="0.75rem"
            className={cn(
              "mari-chrome-accent-icon mari-accent-animated shrink-0 transition-transform duration-200 ease-out",
              isExpanded && "rotate-90",
            )}
          />
          <div className="min-w-0 flex-1">
            {isEditing ? (
              <input
                autoFocus
                value={editFolderName}
                onChange={(event) => setEditFolderName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setEditingFolderId(null);
                    setEditFolderName("");
                  }
                }}
                onClick={(event) => event.stopPropagation()}
                onBlur={() => handleRenameFolder(folder.id)}
                className="w-full rounded bg-transparent px-1 py-0.5 text-xs font-medium outline-none ring-1 ring-amber-400/30"
              />
            ) : (
              <div className="mari-chrome-text-muted truncate text-xs font-medium">{folder.name}</div>
            )}
          </div>
          {folderCount > 0 && (
            <span
              data-folder-item-count="inline"
              className="shrink-0 text-[0.5625rem] text-[var(--muted-foreground)] max-md:hidden [@media(pointer:coarse)]:hidden"
            >
              {folderCount}
            </span>
          )}
          <div
            data-folder-actions
            className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 shrink-0 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] px-1 py-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto"
          >
            {folderCount > 0 && (
              <span
                data-folder-item-count="actions"
                className="hidden px-1 text-[0.5625rem] text-[var(--muted-foreground)] max-md:inline [@media(pointer:coarse)]:inline"
              >
                {folderCount}
              </span>
            )}
            {lorebookFolderTree.depthOf(folder.id) < MAX_FOLDER_DEPTH - 1 && (
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  void handleCreateSubfolder(folder);
                }}
                className="mari-chrome-control mari-chrome-control--small p-1"
                title={localizeUi("ui.folders.newSubfolder")}
                aria-label={localizeUi("ui.folders.newSubfolder")}
              >
                <FolderPlus size="0.6875rem" />
              </button>
            )}
            <button
              onClick={(event) => {
                event.stopPropagation();
                void handleMoveFolder(folder);
              }}
              className="mari-chrome-control mari-chrome-control--small p-1"
              title={localizeUi("ui.folders.moveFolder")}
              aria-label={localizeUi("ui.folders.moveFolder")}
            >
              <FolderInput size="0.6875rem" />
            </button>
            <button
              onClick={(event) => {
                event.stopPropagation();
                handleDeleteFolder(folder);
              }}
              className="mari-chrome-control mari-chrome-control--small p-1"
              title={localizeUi("ui.panels.backgroundpicker.deleteFolder")}
            >
              <Trash2 size="0.6875rem" />
            </button>
          </div>
        </div>
        <SmoothFolderContent
          open={isExpanded}
          className="ml-4 border-l border-[var(--border)]/20 pb-1 pl-1"
          innerClassName="flex flex-col gap-0.5"
        >
          {subfolders.map(renderLorebookFolder)}
          {folderItems.length === 0 ? (
            subfolders.length === 0 && (
              <p className="mari-chrome-text-muted py-2 text-[0.625rem] italic">
                {localizeUi("ui.panels.lorebookspanel.dropLorebooksHere")}
              </p>
            )
          ) : (
            <PanelVirtualList
              columns={listColumns}
              listKey={`lorebooks:folder:${folder.id}`}
              count={folderItems.length}
              getItemKey={(index) => folderItems[index]!.id}
              estimateSize={64}
              gap={2}
              pinnedIndex={folderItems.findIndex((lb) => lb.id === draggedLorebookId)}
              renderRow={(index) => renderLorebookRow(folderItems[index]!)}
            />
          )}
        </SmoothFolderContent>
      </div>
    );
  };

  return (
    <div className="flex min-h-full flex-col gap-2 p-3">
      <input
        ref={lorebookImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLorebookImageSelected}
      />

      <LibraryToolbar
        tone="lorebooks"
        library={{
          download: {
            label: localizeUi("ui.panels.resourceLibraryLauncher.download"),
            title: localizeUi("ui.panels.resourceLibraryLauncher.downloadLorebooks"),
            icon: Bot,
            onClick: openLorebookBrowser,
          },
          openLibrary: {
            label: localizeUi("ui.panels.resourceLibraryLauncher.openLibrary"),
            title: localizeUi("ui.panels.lorebookspanel.openLorebooksLibrary"),
            icon: Library,
            onClick: openLorebookLibrary,
          },
          dataComponent: "LorebookLibraryActions",
        }}
        create={{
          label: localizeUi("ui.panels.lorebookspanel.createLorebook"),
          title: localizeUi("ui.lorebooks.lorebookassignmentsection.new"),
          onClick: () => openModal("create-lorebook"),
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.lorebooksTitle"),
          title: localizeUi("ui.modals.importExport.lorebooksTitle"),
          unified: true,
          onClick: () => setImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: selectionMode
            ? localizeUi("ui.panels.lorebookspanel.exitLorebookSelectionMode")
            : localizeUi("ui.panels.lorebookspanel.selectLorebooks"),
          title: localizeUi("settings.common.select"),
          onToggle: () => {
            if (selectionMode) exitSelectionMode();
            else setSelectionMode(true);
          },
        }}
        search={{ value: searchQuery, placeholder: localizeUi("search.panels.lorebooks"), onChange: setSearchQuery }}
        sort={{
          value: manualOrderActive || folderDrag.active ? "custom" : sort,
          label: localizeUi("ui.panels.lorebookspanel.sortLorebooks"),
          onChange: (value) => {
            manualOrder.setActive(value === "custom");
            folderDrag.setActive(value === "custom");
            if (value !== "custom") setSort(value as LorebookPanelSort);
          },
          tokenSort: true,
        }}
        moreActions={{
          items: buildFolderCollapseActions(localizeUi, {
            hasFolders: lorebookFolders.length > 0,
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
            lorebookFolders.length > 0
              ? localizeUi("ui.panels.lorebookspanel.dragAndDropLorebooksToFoldersDoubleClickOr")
              : undefined,
        }}
      />

      {/* Filters */}
      <div className="flex gap-1 md:hidden">
        <label htmlFor="lorebook-category-filter" className="sr-only">
          {localizeUi("ui.panels.lorebookspanel.lorebookCategory")}
        </label>
        <div className="relative min-w-0 flex-1">
          <Select
            id="lorebook-category-filter"
            value={activeCategory}
            onChange={(next) => setActiveCategory(next as LorebookPanelCategory)}
            className="mari-chrome-field h-10 w-full min-w-0 truncate py-0 pl-3 pr-3 text-xs"
            title={localizeUi("ui.panels.lorebookspanel.lorebookCategory")}
            label={localizeUi("ui.panels.lorebookspanel.lorebookCategory")}
            options={CATEGORIES.map((cat) => ({ value: cat.id, label: cat.label }))}
          />
        </div>
        {allTags.length > 0 && (
          <TagFilterPicker
            tags={allTags}
            includedTags={includedTagValues}
            excludedTags={excludedTagValues}
            matchMode={tagMode}
            onChange={handleTagFilterChange}
            onMatchModeChange={setTagMode}
            onDeleteTag={handleDeleteTag}
            triggerClassName="mari-chrome-control mari-chrome-control--small shrink-0 whitespace-nowrap px-2 text-[0.6875rem]"
            triggerData={{ "data-lorebook-tag-filter-trigger": "" }}
          />
        )}
      </div>

      <div className="hidden flex-wrap gap-1 md:flex">
        {PRIMARY_CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                "mari-chrome-control mari-chrome-control--small whitespace-nowrap text-[0.6875rem]",
                isActive && "mari-chrome-control--selected",
              )}
            >
              {cat.label}
            </button>
          );
        })}
        {allTags.length > 0 && (
          <TagFilterPicker
            tags={allTags}
            includedTags={includedTagValues}
            excludedTags={excludedTagValues}
            matchMode={tagMode}
            onChange={handleTagFilterChange}
            onMatchModeChange={setTagMode}
            onDeleteTag={handleDeleteTag}
            triggerClassName="mari-chrome-control mari-chrome-control--small whitespace-nowrap text-[0.6875rem]"
            triggerData={{ "data-lorebook-tag-filter-trigger": "" }}
          />
        )}
      </div>

      <div className="hidden flex-wrap items-center gap-1 border-t border-[var(--border)]/50 pt-1.5 md:flex">
        {TAGGED_CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(isActive ? "all" : cat.id)}
              className={cn(
                "mari-chrome-control mari-chrome-control--compact cursor-pointer",
                isActive && "mari-chrome-control--selected",
              )}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <TagFilterActiveChips
        includedTags={includedTagValues}
        excludedTags={excludedTagValues}
        matchMode={tagMode}
        onChange={handleTagFilterChange}
      />

      <LorebookSetsSection />

      <div className="flex flex-col gap-0.5">{lorebookFolderTree.roots.map(renderLorebookFolder)}</div>

      {/* Loading */}
      {isLoading && <PanelListSkeleton rowClassName="h-14 rounded-xl" />}

      {/* Empty state */}
      {!isLoading && sorted.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <div className="animate-float flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-orange-500/20">
            <BookOpen size="1.25rem" className="text-amber-400" />
          </div>
          <p className="mari-chrome-text-muted text-xs">
            {searchQuery
              ? localizeUi("ui.panels.lorebookspanel.noLorebooksMatchYourSearch")
              : localizeUi("ui.panels.lorebookspanel.noLorebooksYet")}
          </p>
        </div>
      )}

      {/* Lorebook list */}
      {!isLoading && sorted.length > 0 && (
        <>
          {draggedLorebookId && (
            <div
              data-lorebook-folder-root
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                event.preventDefault();
                const payload = event.dataTransfer.getData("application/x-marinara-lorebook-ids");
                handleLorebookDrop(null, payload ? (JSON.parse(payload) as string[]) : undefined);
              }}
              className="rounded-xl border border-dashed border-amber-400/35 bg-amber-400/5 px-3 py-2 text-[0.625rem] text-amber-300"
            >
              {localizeUi("ui.panels.agentspanel.dropHereToMoveOutOfFolder")}
            </div>
          )}

          <PanelVirtualList
            columns={listColumns}
            listKey="lorebooks:root"
            count={rootLorebooks.length}
            getItemKey={(index) => rootLorebooks[index]!.id}
            estimateSize={64}
            gap={4}
            pinnedIndex={rootLorebooks.findIndex((lb) => lb.id === draggedLorebookId)}
            paging={{
              hasNextPage: lorebookPages.hasNextPage,
              isFetchingNextPage: lorebookPages.isFetchingNextPage,
              isFetchNextPageError: lorebookPages.isFetchNextPageError,
              onNearEnd: () => void lorebookPages.fetchNextPage(),
            }}
            className="min-h-8 rounded-xl transition-colors"
            renderRow={(index) => renderLorebookRow(rootLorebooks[index]!)}
          />
        </>
      )}

      {lorebookPages.hasNextPage && (
        <PanelLoadMoreBar
          onLoadMore={() => void lorebookPages.fetchNextPage()}
          disabled={lorebookPages.isFetchingNextPage}
          // The virtual list asks for pages near its end; with no rows shown (e.g. a tag filter) it is not mounted.
          autoLoad={sorted.length === 0 && !lorebookPages.isFetchNextPageError}
        >
          {lorebookPages.isFetchingNextPage
            ? localizeUi("ui.characters.characterlibraryview.loading")
            : localizeUi("ui.panels.characterspanel.loadMoreValue1Loaded", { value1: lorebooks.length })}
        </PanelLoadMoreBar>
      )}

      {selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedLorebookIds.size}
          allSelected={sorted.length > 0 && sorted.every((lb) => selectedLorebookIds.has(lb.id))}
          onToggleSelectAll={() => {
            if (sorted.length > 0 && sorted.every((lb) => selectedLorebookIds.has(lb.id))) {
              setSelectedLorebookIds(new Set());
            } else {
              setSelectedLorebookIds(new Set(sorted.map((lb) => lb.id)));
            }
          }}
          secondaryActions={
            <>
              <LorebookSelectionEnableActions selectedIds={selectedLorebookIds} />
              <button
                type="button"
                onClick={() => void handleMoveSelected()}
                disabled={selectedLorebookIds.size === 0 || lorebookFolders.length === 0 || movingSelected}
                className="mari-chrome-control min-w-0 flex-1 px-2 py-2 text-xs"
                title={localizeUi("lorebook.editor.batch.move")}
              >
                <FolderInput size="0.75rem" className="shrink-0" />
                <span className="truncate">{localizeUi("lorebook.editor.batch.move")}</span>
              </button>
            </>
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
        onClose={() => {
          exportCatalogRequestIdRef.current += 1;
          setImportExportOpen(false);
          setExportLorebooks(null);
          setExportCatalogLoading(false);
          setExportCatalogError(null);
        }}
        title={localizeUi("ui.modals.importExport.lorebooksTitle")}
        importDescription={localizeUi("ui.modals.importExport.lorebooksImportDescription")}
        exportDescription={localizeUi("ui.modals.importExport.lorebooksExportDescription")}
        items={(exportLorebooks ?? []).map((lb) => ({
          id: lb.id,
          name: lb.name,
          icon: (
            <LibraryArt src={lb.imagePath ?? null} crop={lb.imageCrop} kind="lorebook" className={LIBRARY_ROW_ART} />
          ),
        }))}
        folders={lorebookFolders}
        exportEmpty={false}
        exportLoading={exportCatalogLoading}
        exportError={exportCatalogError}
        onRetryExportLoad={loadExportLorebooks}
        onEnterExport={loadExportLorebooks}
        onImport={() => openModal("import-lorebook")}
        onExport={(ids) => {
          setPendingExportIds(ids);
          setExportDialogOpen(true);
        }}
        exporting={exportingSelected}
      />
      <ExportFormatDialog
        open={exportDialogOpen}
        title={localizeUi("ui.lorebooks.lorebookeditor.exportLorebook")}
        description={localizeUi(
          "ui.lorebooks.lorebookeditor.nativeKeepsMarinaraFoldersAndEntryFieldsCompatibleExports",
        )}
        onClose={() => {
          setExportDialogOpen(false);
          setPendingExportIds(null);
        }}
        onSelect={(format) => void handleExportSelected(format, pendingExportIds ?? undefined)}
        extraOptions={[
          {
            id: "markdown",
            label: localizeUi("lorebook.textExport.markdown"),
            icon: FileText,
            description: localizeUi("lorebook.textExport.markdownDescription"),
          },
          {
            id: "csv",
            label: localizeUi("lorebook.textExport.csv"),
            icon: FileSpreadsheet,
            description: localizeUi("lorebook.textExport.csvDescription"),
          },
        ]}
        onSelectExtra={(format) =>
          void handleExportSelected(format as "markdown" | "csv", pendingExportIds ?? undefined)
        }
      />
    </div>
  );
}

function LorebookRow({
  lorebook,
  characterName,
  onClick,
  onDelete,
  onDuplicate,
  onImagePick,
  selectionMode,
  isSelected,
  onToggleSelect,
  draggable,
  isDragging,
  onDragStart,
  onDragEnd,
  onTouchStart,
}: {
  lorebook: Lorebook;
  characterName?: string;
  onClick: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onImagePick: () => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
  draggable?: boolean;
  isDragging?: boolean;
  onDragStart?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  onTouchStart?: (event: TouchEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const gradient = CATEGORY_COLORS[lorebook.category] ?? CATEGORY_COLORS.uncategorized;
  const imageContent = lorebook.imagePath ? (
    <img
      src={lorebook.imagePath}
      alt=""
      className="h-full w-full object-cover"
      style={getAvatarCropStyle(lorebook.imageCrop)}
      draggable={false}
    />
  ) : (
    <BookOpen size="1rem" />
  );
  const imageClasses = cn(
    "relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl text-white shadow-sm",
    lorebook.imagePath ? "bg-[var(--muted)]" : `bg-gradient-to-br ${gradient}`,
  );

  return (
    <div
      data-touch-drag-card="lorebook"
      data-drag-id={lorebook.id}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      data-drag-kind="lorebook"
      data-drag-payload={JSON.stringify({ version: 1, kind: "lorebook", ids: [lorebook.id], label: lorebook.name })}
      onMouseDown={onTouchStart}
      onTouchStart={(event) => {
        onTouchStart?.(event);
      }}
      className={cn(
        "group relative flex touch-pan-y cursor-grab active:cursor-grabbing items-center gap-3 rounded-xl p-2.5 transition-[color,background-color,box-shadow,opacity] hover:bg-[var(--sidebar-accent)]",
        selectionMode &&
          isSelected &&
          "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
        isDragging && "opacity-50",
      )}
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      {selectionMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.();
          }}
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
            isSelected
              ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]"
              : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
          )}
          aria-label={
            isSelected
              ? localizeUi("ui.panels.lorebookrow.deselectLorebook")
              : localizeUi("ui.panels.lorebookrow.selectLorebook")
          }
        >
          <span className="text-[0.75rem]">✓</span>
        </button>
      )}

      {selectionMode ? (
        <div className={imageClasses}>{imageContent}</div>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onImagePick();
          }}
          className={cn(
            imageClasses,
            "transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[var(--marinara-chat-chrome-focus-ring)]",
          )}
          title={
            lorebook.imagePath
              ? localizeUi("ui.panels.lorebookrow.replaceLorebookPicture")
              : localizeUi("ui.panels.lorebookrow.uploadLorebookPicture")
          }
          aria-label={
            lorebook.imagePath
              ? localizeUi("ui.panels.lorebookrow.replaceLorebookPicture")
              : localizeUi("ui.panels.lorebookrow.uploadLorebookPicture")
          }
        >
          {imageContent}
          <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
            <Camera size="0.875rem" />
          </span>
        </button>
      )}
      <div className={cn("min-w-0 flex-1", !selectionMode && "pr-0 max-md:pr-24 [@media(pointer:coarse)]:pr-24")}>
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-medium">{lorebook.name}</span>
          {!lorebook.enabled && (
            <span className="rounded bg-[var(--muted)]/50 px-1 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.lorebookrow.off")}
            </span>
          )}
        </div>
        <div className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
          {characterName ? (
            <span className="inline-flex items-center gap-1">
              <UserRound size="0.625rem" className="shrink-0" />
              {characterName}
              {lorebook.description ? localizeUi("ui.panels.lorebookrow.value1", { value1: lorebook.description }) : ""}
            </span>
          ) : (
            lorebook.description || "No description"
          )}
        </div>
        <div
          className="mari-chrome-text-muted flex items-center gap-1 text-[0.625rem]"
          title={localizeUi("ui.panels.lorebookspanel.tokenEstimateHint")}
        >
          <Hash size="0.5625rem" />
          {formatEstimatedTokens(lorebook.tokenEstimate ?? 0, localizeUi)}
        </div>
      </div>
      {!selectionMode && (
        <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 flex shrink-0 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] px-1 py-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto">
          <ChatResourceActionButton
            payload={{ version: 1, kind: "lorebook", ids: [lorebook.id], label: lorebook.name }}
          />
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="mari-chrome-control mari-chrome-control--small p-1.5"
            title={localizeUi("lorebook.editor.batch.copy")}
          >
            <Copy size="0.75rem" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="mari-chrome-control mari-chrome-control--small p-1.5"
            title={localizeUi("lorebook.editor.batch.delete")}
          >
            <Trash2 size="0.75rem" />
          </button>
        </div>
      )}
    </div>
  );
}
