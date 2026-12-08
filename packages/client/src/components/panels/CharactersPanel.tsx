import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { useLibraryOrder } from "../../hooks/use-library-order";
// ──────────────────────────────────────────────
// Panel: Characters (overhauled — search, folders, avatars)
// ──────────────────────────────────────────────
import {
  useState,
  useMemo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type UIEvent,
} from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  fetchAllCharacterPages,
  useCharacterPanelCatalog,
  useCharacterCatalogTags,
  useDeleteCharacter,
  useCharacterGroups,
  useCreateGroup,
  useUpdateGroup,
  useDeleteGroup,
  useUpdateCharacter,
  useDuplicateCharacter,
} from "../../hooks/use-characters";
import { api } from "../../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import {
  confirmNonEmptyFolderDelete,
  promptFolderParent,
  promptMoveToFolder,
  promptNewFolderName,
  promptNewSubfolderName,
  showConfirmDialog,
} from "../../lib/app-dialogs";
import {
  checkFolderNest,
  folderTree,
  MAX_FOLDER_DEPTH,
  nestFolders,
  withFolderDescendants,
} from "../../lib/folder-tree";
import {
  Trash2,
  User,
  Check,
  FolderInput,
  FolderPlus,
  ChevronRight,
  Copy,
  Users,
  UserMinus,
  Tag,
  Hash,
  Star,
  MessageCircle,
  Bot,
  UserPlus,
} from "lucide-react";
import { getCharacterTitle } from "../../lib/character-display";
import { TagFilterActiveChips, TagFilterPicker } from "../ui/TagFilterPicker";
import { matchesTagFilter } from "../../lib/tag-filter";
import { parseCardLibrarySearchQuery } from "../../lib/card-library-search";
import { useUIStore, type CharacterLibrarySort } from "../../stores/ui.store";
import { sortFoldersByTokens, sortPanelFolders } from "../../lib/panel-sort";
import { handleFolderRenameKeyDown, useFolderRenameGesture } from "../../hooks/use-folder-rename-gesture";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import {
  compareTokenEstimates,
  folderAncestorIds,
  folderParents,
  isTokenSort,
  normalizeAvatarCrop,
} from "@marinara-engine/shared";
import type { CharacterCatalogSummaryEntry } from "@marinara-engine/shared";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { ImportExportModal } from "../modals/ImportExportModal";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { buildFolderCollapseActions, LibraryToolbar, useFolderExpansion } from "../ui/LibraryToolbar";
import { PanelListSkeleton } from "../ui/PanelStates";
import { PanelVirtualList } from "./PanelVirtualList";
import { usePanelListColumns } from "../layout/panel-layout";
import { clearActiveChatResourceDrag, writeChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { ChatResourceActionButton } from "../chat/ChatResourceActionButton";
import { CharacterBulkTagsModal } from "../characters/CharacterBulkTagsModal";
import { avatarPreviewSrc } from "../../lib/avatar-preview";

type CharacterRow = CharacterCatalogSummaryEntry;
type GroupRow = {
  id: string;
  name: string;
  description: string;
  characterIds: string;
  avatarPath: string | null;
  /** The folder it sits inside (#10402); null at the top level. */
  parentId?: string | null;
  createdAt: string;
};
type ParsedCharacterRow = CharacterRow & {
  parsed: {
    name: string;
    tags: string[];
    creator: string;
    character_version: string;
    extensions: { fav: boolean; avatarCrop: unknown; nameColor: string | null };
  };
};
type ParsedGroupRow = GroupRow & { memberIds: string[] };

function parseDroppedCharacterIds(payload: string): unknown {
  if (!payload) return undefined;
  try {
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
}

function getCharacterTags(char: ParsedCharacterRow): string[] {
  return Array.isArray(char.parsed.tags) ? (char.parsed.tags as string[]).filter(Boolean) : [];
}

function parseCharacterRow(char: CharacterRow): ParsedCharacterRow {
  return {
    ...char,
    parsed: {
      name: char.name,
      tags: char.tags,
      creator: char.creator,
      character_version: char.version,
      extensions: { fav: char.favorite, avatarCrop: char.avatarCrop, nameColor: char.nameColor },
    },
  };
}

/** Passive marker on a character's avatar: the card has interactive onboarding (same icon as Chat Settings). */
function OnboardingMarker({ label, small }: { label: string; small?: boolean }) {
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      data-character-onboarding-indicator
      className={cn(
        "absolute -bottom-1 -right-1 flex items-center justify-center rounded-md bg-[var(--background)] text-[var(--primary)] shadow-sm ring-1 ring-[var(--border)]",
        small ? "h-3.5 w-3.5" : "h-4 w-4",
      )}
    >
      <UserPlus size={small ? "0.5625rem" : "0.625rem"} />
    </div>
  );
}

function getCharacterPreviewMetadata(char: ParsedCharacterRow): string | null {
  const parts: string[] = [];
  const creator = typeof char.parsed.creator === "string" ? char.parsed.creator.trim() : "";
  const version = typeof char.parsed.character_version === "string" ? char.parsed.character_version.trim() : "";
  const spec = char.cardSpec.trim();
  const specVersion = char.cardSpecVersion.trim();
  const tags = getCharacterTags(char);

  if (creator) parts.push(`by ${creator}`);
  if (version) parts.push(`v${version}`);
  if (spec) parts.push(spec);
  if (specVersion) parts.push(`spec ${specVersion}`);
  if (parts.length > 0) return parts.join(", ");
  if (tags.length > 0) return tags.slice(0, 3).join(", ");
  return null;
}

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

export function CharactersPanel() {
  // #10024: a wide floating window lays the rows out in columns.
  const listColumns = usePanelListColumns();
  const manualOrder = useLibraryOrder("character");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const { data: groups } = useCharacterGroups();
  const deleteCharacter = useDeleteCharacter();
  const duplicateCharacter = useDuplicateCharacter();
  const updateCharacter = useUpdateCharacter();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();
  const openModal = useUIStore((s) => s.openModal);
  const openCharacterDetail = useAsideOpener(
    "characters",
    useUIStore((s) => s.openCharacterDetail),
  );
  const openCharacterLibrary = useUIStore((s) => s.openCharacterLibrary);
  const openBotBrowser = useUIStore((s) => s.openBotBrowser);
  const sort = useUIStore((s) => s.characterLibrarySort);
  const setCharacterLibrarySort = useUIStore((s) => s.setCharacterLibrarySort);
  const search = useUIStore((s) => s.characterPanelSearch);
  const setSearch = useUIStore((s) => s.setCharacterPanelSearch);
  const includedTagValues = useUIStore((s) => s.characterPanelIncludedTags);
  const setCharacterPanelIncludedTags = useUIStore((s) => s.setCharacterPanelIncludedTags);
  const excludedTagValues = useUIStore((s) => s.characterPanelExcludedTags);
  const setCharacterPanelExcludedTags = useUIStore((s) => s.setCharacterPanelExcludedTags);
  const tagMode = useUIStore((s) => s.characterPanelTagMode);
  const setTagMode = useUIStore((s) => s.setCharacterPanelTagMode);
  const favFilter = useUIStore((s) => s.characterPanelFavoriteFilter);
  const setFavFilter = useUIStore((s) => s.setCharacterPanelFavoriteFilter);
  const setCharacterPanelScrollTop = useUIStore((s) => s.setCharacterPanelScrollTop);
  const deferredSearch = useDeferredValue(search);
  const parsedSearch = useMemo(() => parseCardLibrarySearchQuery(deferredSearch), [deferredSearch]);
  const serverFavoriteFilter = favFilter === "favorites" || favFilter === "non-favorites" ? favFilter : "";
  const folderFilterActive =
    deferredSearch.trim().length > 0 ||
    includedTagValues.length > 0 ||
    excludedTagValues.length > 0 ||
    favFilter !== "all";
  // Filters run on the server so they cover every card, not only loaded pages. The root list skips
  // folder members; folders load their own: all matching members while filtering, else the open one.
  const serverFilters = {
    search: parsedSearch.text,
    sort,
    favoriteFilter: serverFavoriteFilter,
    tags: includedTagValues,
    tagMode,
    excludeTags: [...excludedTagValues, ...parsedSearch.excludedTags],
  };
  const characterCatalog = useCharacterPanelCatalog({ ...serverFilters, folder: "none" });
  const groupIds = useMemo(() => ((groups as GroupRow[] | undefined) ?? []).map((group) => group.id), [groups]);
  const folderExpansion = useFolderExpansion(groupIds);
  const parsedGroups = useMemo<ParsedGroupRow[]>(() => {
    if (!groups) return [];
    return (groups as GroupRow[]).map((g) => {
      const memberIds = (() => {
        try {
          return JSON.parse(g.characterIds);
        } catch {
          return [];
        }
      })() as string[];
      return {
        ...g,
        memberIds,
      };
    });
  }, [groups]);
  const groupParents = useMemo(() => folderParents(parsedGroups), [parsedGroups]);
  // Nested folders (#10402): browsing loads the cards of the open folders on screen that hold some; a folder inside
  // a closed one is not on screen.
  const openFolderIds = useMemo(
    () =>
      parsedGroups
        .filter(
          (group) =>
            group.memberIds.length > 0 &&
            [group.id, ...folderAncestorIds(groupParents, group.id)].every((id) => folderExpansion.expandedIds.has(id)),
        )
        .map((group) => group.id),
    [folderExpansion.expandedIds, groupParents, parsedGroups],
  );
  const folderMembers = useCharacterPanelCatalog({
    ...serverFilters,
    // Searching or filtering loads every filed match.
    // ponytail: past 100 open folders the id list would outgrow proxy URL limits, so they load every filed card too;
    // send the ids in a request body if that ever matters.
    folder: folderFilterActive || openFolderIds.length > 100 ? "any" : openFolderIds.join(","),
    enabled: folderFilterActive || openFolderIds.length > 0,
  });
  const visibleFolderMembers = folderFilterActive || openFolderIds.length > 0 ? folderMembers : null;
  const folderSaveFailed = (error: unknown) =>
    toast.error(localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));
  // Opens a folder and every folder above it, so what was just put inside it shows.
  const openFolderPath = (id: string) => {
    for (const folderId of [id, ...folderAncestorIds(groupParents, id)]) folderExpansion.expand(folderId);
  };
  // Moves folders inside another (null: the top level) and, once saved, opens it to show them there.
  const nestGroups = (ids: string[], parentId: string | null) =>
    nestFolders(parsedGroups, ids, parentId, (id, nextParentId) => {
      void updateGroup.mutateAsync({ id, parentId: nextParentId }).then(() => {
        if (nextParentId) openFolderPath(nextParentId);
      }, folderSaveFailed);
    });
  const folderDrag = useLibraryFolderDrag("character", undefined, {
    parentOf: (id) => groupParents.get(id) ?? null,
    onNest: nestGroups,
  });
  const folderStatus = visibleFolderMembers?.isError ? (
    <button
      type="button"
      onClick={() => void folderMembers.refetch()}
      className="px-2 py-2 text-left text-[0.625rem] text-[var(--destructive)]"
    >
      {localizeUi("ui.panels.characterspanel.folderMembersLoadFailed")}
    </button>
  ) : visibleFolderMembers?.isFetching && (!visibleFolderMembers.data || visibleFolderMembers.isPlaceholderData) ? (
    <div className="px-2 py-2 text-[0.625rem] italic text-[var(--muted-foreground)]">
      {localizeUi("ui.panels.characterspanel.folderMembersLoading")}
    </div>
  ) : null;
  const catalogTags = useCharacterCatalogTags();
  const firstPage = characterCatalog.data;
  const characters = useMemo(() => {
    const rows = characterCatalog.data?.items ?? [];
    const members = visibleFolderMembers?.data?.items;
    if (!members?.length) return rows;
    const loaded = new Set(rows.map((row) => row.id));
    const merged: typeof rows = [...rows, ...members.filter((member) => !loaded.has(member.id))];
    return merged;
  }, [characterCatalog.data, visibleFolderMembers?.data]);
  const isLoading = characterCatalog.isLoading;

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");
  const [draggedCharacterId, setDraggedCharacterId] = useState<string | null>(null);
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingPanelScrollTopRef = useRef(0);
  const panelScrollFrameRef = useRef<number | null>(null);
  const suppressCharacterClickRef = useRef(false);
  const isMobileOverlay = usePanelMobileOverlay();
  const handleFolderRenameGesture = useFolderRenameGesture();
  const includedTags = useMemo(() => new Set(includedTagValues), [includedTagValues]);
  const excludedTags = useMemo(() => new Set(excludedTagValues), [excludedTagValues]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<Set<string>>(new Set());
  const [exportingSelected, setExportingSelected] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [exportCatalogItems, setExportCatalogItems] = useState<Array<{ id: string; name: string }> | null>(null);
  const [pendingExportIds, setPendingExportIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (!importExportOpen) return;
    let cancelled = false;
    void fetchAllCharacterPages({ sort })
      .then((all) => {
        if (cancelled) return;
        setExportCatalogItems(
          all.map((char) => {
            const parsed =
              typeof char.data === "string"
                ? (JSON.parse(char.data) as { name?: string })
                : (char.data as { name?: string } | undefined);
            return { id: String(char.id), name: String(parsed?.name ?? char.name ?? char.id) };
          }),
        );
      })
      .catch(() => {
        // Fall back to loaded characters list if full-catalog fetch fails.
      });
    return () => {
      cancelled = true;
    };
  }, [importExportOpen, sort]);
  const [movingSelected, setMovingSelected] = useState(false);
  const [bulkTagsOpen, setBulkTagsOpen] = useState(false);

  // Parse character data and filter by search
  const parsedCharacters = useMemo(() => {
    if (!characters) return [];
    return characters.map(parseCharacterRow);
  }, [characters]);

  const charMap = useMemo(() => {
    const map = new Map<
      string,
      { name: string; comment?: string | null; avatarPath: string | null; isFavorite: boolean }
    >();
    for (const c of parsedCharacters) {
      map.set(c.id, {
        name: c.parsed.name ?? "Unknown",
        comment: c.comment,
        avatarPath: c.avatarPath,
        isFavorite: !!c.parsed.extensions?.fav,
      });
    }
    return map;
  }, [parsedCharacters]);

  const parsedCharacterMap = useMemo(
    () => new Map(parsedCharacters.map((character) => [character.id, character])),
    [parsedCharacters],
  );

  const filteredCharacters = useMemo(() => {
    let list = parsedCharacters;
    // Filter by favorites
    if (favFilter === "favorites") {
      list = list.filter((c) => c.parsed.extensions?.fav);
    } else if (favFilter === "non-favorites") {
      list = list.filter((c) => !c.parsed.extensions?.fav);
    }
    // Filter by included/excluded tags (All/Any)
    if (includedTagValues.length > 0 || excludedTagValues.length > 0) {
      list = list.filter((c) => matchesTagFilter(getCharacterTags(c), includedTagValues, excludedTagValues, tagMode));
    }
    return list;
  }, [parsedCharacters, includedTagValues, excludedTagValues, tagMode, favFilter]);

  // Collect all unique tags across characters for the filter bar
  const allTags = useMemo(() => {
    const tagSet = new Set<string>(catalogTags.data);
    for (const c of parsedCharacters) {
      for (const t of getCharacterTags(c)) {
        tagSet.add(t);
      }
    }
    return [...tagSet].sort((a, b) => a.localeCompare(b));
  }, [catalogTags.data, parsedCharacters]);

  const handleDeleteTag = useCallback(
    async (tag: string) => {
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.panels.characterspanel.removeTag"),
          message: localizeUi("ui.panels.characterspanel.removeTagValue1FromAllCharacters", { value1: tag }),
          confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      try {
        const allCharacters = (await fetchAllCharacterPages({ sort })).map((char) =>
          parseCharacterRow(char as CharacterRow),
        );
        const affected = allCharacters.filter((c) => getCharacterTags(c).includes(tag));
        for (const c of affected) {
          const newTags = getCharacterTags(c).filter((t) => t !== tag);
          await updateCharacter.mutateAsync({ id: c.id, data: { tags: newTags } });
        }
        if (includedTags.has(tag)) {
          const next = new Set(includedTags);
          next.delete(tag);
          setCharacterPanelIncludedTags([...next]);
        }
        if (excludedTags.has(tag)) {
          const next = new Set(excludedTags);
          next.delete(tag);
          setCharacterPanelExcludedTags([...next]);
        }
      } catch {
        toast.error(localizeUi("ui.panels.characterspanel.failedToRemoveTagFromSomeCharacters"));
      }
    },
    [
      sort,
      updateCharacter,
      includedTags,
      excludedTags,
      setCharacterPanelIncludedTags,
      setCharacterPanelExcludedTags,
      localizeUi,
    ],
  );

  const toggleIncludedTag = useCallback(
    (tag: string) => {
      const nextIncluded = new Set(includedTags);
      if (nextIncluded.has(tag)) {
        nextIncluded.delete(tag);
      } else {
        nextIncluded.add(tag);
      }
      setCharacterPanelIncludedTags([...nextIncluded]);

      if (excludedTags.has(tag)) {
        const nextExcluded = new Set(excludedTags);
        nextExcluded.delete(tag);
        setCharacterPanelExcludedTags([...nextExcluded]);
      }
    },
    [excludedTags, includedTags, setCharacterPanelExcludedTags, setCharacterPanelIncludedTags],
  );

  const handleTagFilterChange = useCallback(
    (next: { includedTags: string[]; excludedTags: string[] }) => {
      setCharacterPanelIncludedTags(next.includedTags);
      setCharacterPanelExcludedTags(next.excludedTags);
    },
    [setCharacterPanelExcludedTags, setCharacterPanelIncludedTags],
  );

  const clearTagFilters = useCallback(() => {
    setCharacterPanelIncludedTags([]);
    setCharacterPanelExcludedTags([]);
  }, [setCharacterPanelExcludedTags, setCharacterPanelIncludedTags]);

  const sortedCharactersBySort = useMemo(() => {
    const list = [...filteredCharacters];
    const hasIncludedTags = includedTags.size > 0;
    // Count lowercased chips once each, like the server, so later pages do not reorder loaded cards.
    const lowerIncluded = new Set([...includedTags].map((tag) => tag.toLowerCase()));
    const matchCounts = hasIncludedTags
      ? new Map(
          list.map((c) => {
            const tags = new Set(getCharacterTags(c).map((t) => t.toLowerCase()));
            return [c.id, [...lowerIncluded].filter((tag) => tags.has(tag)).length];
          }),
        )
      : null;
    switch (sort) {
      case "name-asc":
        return list.sort((a, b) => {
          if (hasIncludedTags) {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
          }
          return (a.parsed.name ?? "").localeCompare(b.parsed.name ?? "");
        });
      case "name-desc":
        return list.sort((a, b) => {
          if (hasIncludedTags) {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
          }
          return (b.parsed.name ?? "").localeCompare(a.parsed.name ?? "");
        });
      case "newest":
        return list.sort((a, b) => {
          if (hasIncludedTags) {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
          }
          return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
        });
      case "oldest":
        return list.sort((a, b) => {
          if (hasIncludedTags) {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
          }
          return (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
        });
      case "favorites":
        return list.sort((a, b) => {
          const aFav = a.parsed.extensions?.fav ? 1 : 0;
          const bFav = b.parsed.extensions?.fav ? 1 : 0;
          if (bFav !== aFav) return bFav - aFav;
          if (hasIncludedTags) {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
          }
          return (a.parsed.name ?? "").localeCompare(b.parsed.name ?? "");
        });
      case "tokens-desc":
      case "tokens-asc":
        // Matching tags first, like the server's catalog pages, then size, then name.
        return list.sort((a, b) => {
          if (hasIncludedTags) {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
          }
          return (
            compareTokenEstimates(sort, a.tokenEstimate, b.tokenEstimate) ||
            (a.parsed.name ?? "").localeCompare(b.parsed.name ?? "")
          );
        });
      default:
        if (hasIncludedTags) {
          return list.sort((a, b) => {
            const countDiff = (matchCounts!.get(b.id) ?? 0) - (matchCounts!.get(a.id) ?? 0);
            if (countDiff !== 0) return countDiff;
            return (a.parsed.name ?? "").localeCompare(b.parsed.name ?? "");
          });
        }
        return list;
    }
  }, [filteredCharacters, sort, includedTags]);
  const sortedCharacters = useMemo(
    () => orderLibraryItems(sortedCharactersBySort),
    [orderLibraryItems, sortedCharactersBySort],
  );

  const sortedGroups = useMemo(() => {
    if (isTokenSort(sort)) {
      // The server totals every matching member, so folders whose cards are not loaded yet still rank right.
      const totals = firstPage?.folderTokenTotals ?? {};
      return sortFoldersByTokens(parsedGroups, sort, (folder) => totals[folder.id] ?? 0);
    }
    const folders = sortPanelFolders(parsedGroups, sort === "favorites" ? "name-asc" : sort);
    if (sort !== "favorites") return folders;
    const favoriteFolders = new Set(firstPage?.favoriteFolderIds);
    return folders.sort((a, b) => Number(favoriteFolders.has(b.id)) - Number(favoriteFolders.has(a.id)));
  }, [parsedGroups, sort, firstPage]);

  const folderedCharacterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const folder of parsedGroups) {
      for (const id of folder.memberIds) ids.add(id);
    }
    return ids;
  }, [parsedGroups]);
  const characterOrder = useMemo(
    () => new Map(sortedCharacters.map((character, index) => [character.id, index])),
    [sortedCharacters],
  );
  // Nested folders (#10402): every level follows the folder sort and the manual order.
  const { orderItems: orderFolders } = folderDrag;
  const groupTree = useMemo(() => folderTree(orderFolders(sortedGroups)), [orderFolders, sortedGroups]);
  // A folder counts the cards in it and in its subfolders, once each; while filtering, the matching ones.
  const folderCounts = useMemo(() => {
    const membersOf = new Map(parsedGroups.map((group) => [group.id, group.memberIds]));
    return new Map(
      parsedGroups.map((group) => {
        const ids = new Set(
          [...withFolderDescendants(parsedGroups, [group.id])].flatMap((id) => membersOf.get(id) ?? []),
        );
        return [group.id, folderFilterActive ? [...ids].filter((id) => characterOrder.has(id)).length : ids.size];
      }),
    );
  }, [parsedGroups, folderFilterActive, characterOrder]);

  const visibleRootCharacters = useMemo(
    () => sortedCharacters.filter((char) => !folderedCharacterIds.has(char.id)),
    [sortedCharacters, folderedCharacterIds],
  );

  // Only the root cards near the viewport are in the DOM; with thousands of cards a full render stutters.
  const draggedRootIndex = draggedCharacterId
    ? visibleRootCharacters.findIndex((char) => char.id === draggedCharacterId)
    : -1;
  const rememberPanelScroll = useCallback(() => {
    const node = panelScrollRef.current;
    if (!node) return;
    pendingPanelScrollTopRef.current = node.scrollTop;
    setCharacterPanelScrollTop(node.scrollTop);
  }, [setCharacterPanelScrollTop]);

  const handlePanelScroll = useCallback(
    (event: UIEvent<HTMLDivElement>) => {
      if (event.currentTarget !== event.target) return;
      pendingPanelScrollTopRef.current = event.currentTarget.scrollTop;
      if (panelScrollFrameRef.current !== null) return;
      panelScrollFrameRef.current = window.requestAnimationFrame(() => {
        panelScrollFrameRef.current = null;
        setCharacterPanelScrollTop(pendingPanelScrollTopRef.current);
      });
    },
    [setCharacterPanelScrollTop],
  );

  const openCharacterDetailFromPanel = useCallback(
    (id: string) => {
      rememberPanelScroll();
      openCharacterDetail(id);
    },
    [openCharacterDetail, rememberPanelScroll],
  );

  useLayoutEffect(() => {
    const node = panelScrollRef.current;
    if (!node || isLoading) return;
    if (isMobileOverlay) return;
    const restoreScroll = () => {
      const maxScrollTop = Math.max(0, node.scrollHeight - node.clientHeight);
      node.scrollTop = Math.min(useUIStore.getState().characterPanelScrollTop, maxScrollTop);
    };
    restoreScroll();
    const frame = window.requestAnimationFrame(restoreScroll);
    return () => window.cancelAnimationFrame(frame);
  }, [isLoading, isMobileOverlay, parsedGroups.length, sortedCharacters.length, visibleRootCharacters.length]);

  useLayoutEffect(
    () => () => {
      if (panelScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(panelScrollFrameRef.current);
      }
    },
    [],
  );

  const handleCreateFolder = useCallback(async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createGroup.mutate({ name, characterIds: [] });
  }, [createGroup, localizeUi]);

  const handleRenameGroup = useCallback(
    (groupId: string) => {
      const name = editGroupName.trim();
      if (name) updateGroup.mutate({ id: groupId, name });
      setEditingGroupId(null);
      setEditGroupName("");
    },
    [editGroupName, updateGroup],
  );

  const handleDeleteGroup = useCallback(
    async (group: ParsedGroupRow) => {
      const memberCount = group.memberIds.length;
      const parent = parsedGroups.find((folder) => folder.id === groupTree.parentOf(group.id));
      const hasSubfolders = groupTree.childrenOf(group.id).length > 0;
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
              message: localizeUi("ui.folders.deleteCharactersMessage", { name: group.name, count: memberCount }),
              confirmLabel: localizeUi("ui.folders.delete"),
              tone: "destructive",
            },
      );
      if (!ok) return;
      deleteGroup.mutate(group.id);
      folderExpansion.collapse(group.id);
    },
    [deleteGroup, folderExpansion, groupTree, localizeUi, parsedGroups],
  );

  const handleCreateSubfolder = async (parent: ParsedGroupRow) => {
    const name = await promptNewSubfolderName(parent.name);
    if (!name || !checkFolderNest(parsedGroups, null, parent.id)) return;
    try {
      await createGroup.mutateAsync({ name, characterIds: [], parentId: parent.id });
      openFolderPath(parent.id);
    } catch (error) {
      folderSaveFailed(error);
    }
  };

  const handleMoveFolder = async (group: ParsedGroupRow) => {
    const parentId = await promptFolderParent({ folders: parsedGroups, folderId: group.id, folderName: group.name });
    if (parentId !== undefined) nestGroups([group.id], parentId);
  };

  const getDraggedCharacterIds = useCallback(
    (charId: string) =>
      selectionMode && selectedCharacterIds.has(charId) ? Array.from(selectedCharacterIds) : [charId],
    [selectedCharacterIds, selectionMode],
  );

  const moveCharactersToFolder = useCallback(
    async (charIds: string[], folderId: string | null) => {
      const ids = Array.from(new Set(charIds.filter(Boolean))).filter(
        (id) => (parsedGroups.find((folder) => folder.memberIds.includes(id))?.id ?? null) !== folderId,
      );
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const targetFolder = folderId ? parsedGroups.find((folder) => folder.id === folderId) : null;
      const updates = parsedGroups
        .map((folder) => {
          const withoutCharacter = folder.memberIds.filter((id) => !idSet.has(id));
          const nextMembers =
            targetFolder && folder.id === targetFolder.id
              ? [...withoutCharacter, ...ids.filter((id) => !withoutCharacter.includes(id))]
              : withoutCharacter;
          if (
            nextMembers.length === folder.memberIds.length &&
            nextMembers.every((id, index) => id === folder.memberIds[index])
          ) {
            return null;
          }
          return updateGroup.mutateAsync({ id: folder.id, characterIds: nextMembers });
        })
        .filter((promise): promise is Promise<unknown> => promise !== null);
      if (updates.length > 0) await Promise.all(updates);
    },
    [parsedGroups, updateGroup],
  );

  const handleCharacterDrop = useCallback(
    (folderId: string | null, charIds?: unknown) => {
      const ids = Array.isArray(charIds)
        ? charIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : draggedCharacterId
          ? [draggedCharacterId]
          : [];
      if (ids.length === 0) return;
      void moveCharactersToFolder(ids, folderId);
      setDraggedCharacterId(null);
    },
    [draggedCharacterId, moveCharactersToFolder],
  );

  const finishCharacterTouchDrag = useCallback(
    (characterId: string, x: number, y: number, dragIds?: string[]) => {
      const target = document.elementFromPoint(x, y);
      const folderElement = target?.closest("[data-character-folder-id]") as HTMLElement | null;
      const rootElement = target?.closest("[data-character-folder-root]") as HTMLElement | null;
      if (folderElement?.dataset.characterFolderId) {
        void moveCharactersToFolder(
          dragIds ?? getDraggedCharacterIds(characterId),
          folderElement.dataset.characterFolderId,
        );
      } else if (rootElement || target?.closest('[data-drag-kind="character"]')) {
        void moveCharactersToFolder(dragIds ?? getDraggedCharacterIds(characterId), null);
      }
      setDraggedCharacterId(null);
      window.setTimeout(() => {
        suppressCharacterClickRef.current = false;
      }, 0);
    },
    [getDraggedCharacterIds, moveCharactersToFolder],
  );

  const cancelCharacterTouchDrag = useCallback((_characterId: string, wasActive: boolean) => {
    setDraggedCharacterId(null);
    if (wasActive) {
      window.setTimeout(() => {
        suppressCharacterClickRef.current = false;
      }, 0);
    } else {
      suppressCharacterClickRef.current = false;
    }
  }, []);

  const { startTouchDrag: startCharacterTouchDrag, startMouseDrag: startCharacterMouseDrag } = useTouchFolderDrag({
    getDragIds: getDraggedCharacterIds,
    onReorder: manualOrder.reorder,
    onActivate: (characterId) => {
      suppressCharacterClickRef.current = true;
      setDraggedCharacterId(characterId);
    },
    onDrop: finishCharacterTouchDrag,
    onCancel: cancelCharacterTouchDrag,
  });

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedCharacterIds(new Set());
  }, []);

  const toggleSelection = useCallback((characterId: string) => {
    setSelectedCharacterIds((prev) => {
      const next = new Set(prev);
      if (next.has(characterId)) next.delete(characterId);
      else next.add(characterId);
      return next;
    });
  }, []);

  const handleExportSelected = useCallback(
    async (format: ExportFormatChoice, overrideIds?: string[]) => {
      const ids = overrideIds ?? [...selectedCharacterIds];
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
              ? await api.download(`/characters/${singleId}/export-png`, "character.png")
              : await api.download(`/characters/${singleId}/export?format=${format}`);
        } else {
          const fallbackName =
            format === "compatible-png"
              ? "compatible-png-characters.zip"
              : format === "compatible"
                ? "compatible-characters.zip"
                : "marinara-characters.zip";
          saveStatus = await api.downloadPost("/characters/export-bulk", { ids, format }, fallbackName);
        }
        if (saveStatus === "saved")
          toast.success(
            localizeUi("ui.panels.characterspanel.exportedValue1CharacterValue2", {
              value1: ids.length,
              value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            }),
          );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.panels.characterspanel.failedToExportCharacters"),
          { id: EXPORT_FAILED_TOAST_ID },
        );
      } finally {
        setExportingSelected(false);
      }
    },
    [selectedCharacterIds, localizeUi],
  );

  const handleMoveSelected = useCallback(async () => {
    const ids = [...selectedCharacterIds];
    if (ids.length === 0 || movingSelected) return;

    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders: parsedGroups,
        message: localizeUi("ui.panels.characterspanel.chooseFolderForValue1Character", {
          value1: ids.length,
          value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
        noFolderLabel: localizeUi("ui.panels.characterspanel.noFolder"),
      });
      if (targetFolderId === undefined) return;

      try {
        await moveCharactersToFolder(ids, targetFolderId);
        exitSelectionMode();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.panels.characterspanel.failedToMoveCharacters"),
        );
      }
    } finally {
      setMovingSelected(false);
    }
  }, [selectedCharacterIds, parsedGroups, moveCharactersToFolder, exitSelectionMode, localizeUi, movingSelected]);

  const handleDeleteSelected = useCallback(async () => {
    const ids = [...selectedCharacterIds];
    if (ids.length === 0) return;

    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.panels.characterspanel.deleteCharacters"),
        message: localizeUi("ui.panels.characterspanel.deleteValue1CharacterValue2", {
          value1: ids.length,
          value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    const results = await Promise.allSettled(ids.map((id) => deleteCharacter.mutateAsync(id)));
    const failedIds = ids.filter((_, index) => results[index]?.status === "rejected");
    const deletedCount = ids.length - failedIds.length;

    if (deletedCount > 0) {
      toast.success(
        localizeUi("ui.panels.characterspanel.deletedValue1CharacterValue2", {
          value1: deletedCount,
          value2: deletedCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
    }

    if (failedIds.length > 0) {
      setSelectedCharacterIds(new Set(failedIds));
      toast.error(
        localizeUi("ui.panels.characterspanel.failedToDeleteValue1CharacterValue2", {
          value1: failedIds.length,
          value2: failedIds.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
      return;
    }

    exitSelectionMode();
  }, [selectedCharacterIds, deleteCharacter, exitSelectionMode, localizeUi]);

  // A folder row: its header, then its subfolders and its own cards inside it (#10402).
  const renderFolder = (group: ParsedGroupRow): ReactNode => {
    const folderMemberIds = (
      folderFilterActive ? group.memberIds.filter((memberId) => characterOrder.has(memberId)) : [...group.memberIds]
    ).sort(
      (a, b) => (characterOrder.get(a) ?? sortedCharacters.length) - (characterOrder.get(b) ?? sortedCharacters.length),
    );
    const folderCount = folderCounts.get(group.id) ?? 0;
    if (folderFilterActive && folderCount === 0) return null;
    const isExpanded = (folderFilterActive && folderCount > 0) || folderExpansion.isExpanded(group.id);
    const isEditing = editingGroupId === group.id;
    const renderableMemberIds = folderMemberIds.filter((memberId) => charMap.has(memberId));
    const subfolders = groupTree
      .childrenOf(group.id)
      .filter((child) => !folderFilterActive || (folderCounts.get(child.id) ?? 0) > 0);

    return (
      <div
        key={group.id}
        {...folderDrag.bind(group.id)}
        data-character-folder-id={group.id}
        onDragOver={(event) => {
          if (draggedCharacterId) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const payload = event.dataTransfer.getData("application/x-marinara-character-ids");
          handleCharacterDrop(group.id, parseDroppedCharacterIds(payload));
        }}
        className="flex flex-col rounded-lg transition-colors"
      >
        {/* Folder header */}
        <div
          data-drag-surface
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          aria-label={localizeUi("ui.panels.agentspanel.value1FolderValue2DoubleTapOrPressF2To", {
            value1: isExpanded
              ? localizeUi("ui.panels.ttsconfigcard.collapse")
              : localizeUi("ui.panels.ttsconfigcard.expand"),
            value2: group.name,
          })}
          title={localizeUi("ui.panels.backgroundpicker.doubleClickDoubleTapOrPressF2ToRename")}
          className="group relative flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 transition-all hover:bg-[var(--sidebar-accent)]/40 max-md:pr-28 [@media(pointer:coarse)]:pr-28"
          onClick={(event) =>
            handleFolderRenameGesture(group.id, event, {
              onSingleClick: () => folderExpansion.toggle(group.id),
              onRename: () => {
                setEditingGroupId(group.id);
                setEditGroupName(group.name);
              },
            })
          }
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            handleFolderRenameKeyDown(event, {
              onSingleClick: () => folderExpansion.toggle(group.id),
              onRename: () => {
                setEditingGroupId(group.id);
                setEditGroupName(group.name);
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
                value={editGroupName}
                onChange={(e) => setEditGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setEditingGroupId(null);
                    setEditGroupName("");
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onBlur={() => handleRenameGroup(group.id)}
                className="w-full rounded bg-transparent px-1 py-0.5 text-xs font-medium outline-none ring-1 ring-[var(--marinara-chat-chrome-input-border-focus)]"
              />
            ) : (
              <>
                <div className="truncate text-xs font-medium text-[var(--muted-foreground)]">{group.name}</div>
              </>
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
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 flex shrink-0 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] px-1 py-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto"
          >
            {folderCount > 0 && (
              <span
                data-folder-item-count="actions"
                className="hidden px-1 text-[0.5625rem] text-[var(--muted-foreground)] max-md:inline [@media(pointer:coarse)]:inline"
              >
                {folderCount}
              </span>
            )}
            {groupTree.depthOf(group.id) < MAX_FOLDER_DEPTH - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleCreateSubfolder(group);
                }}
                className="mari-chrome-control mari-chrome-control--small p-1"
                title={localizeUi("ui.folders.newSubfolder")}
                aria-label={localizeUi("ui.folders.newSubfolder")}
              >
                <FolderPlus size="0.6875rem" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleMoveFolder(group);
              }}
              className="mari-chrome-control mari-chrome-control--small p-1"
              title={localizeUi("ui.folders.moveFolder")}
              aria-label={localizeUi("ui.folders.moveFolder")}
            >
              <FolderInput size="0.6875rem" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                void handleDeleteGroup(group);
              }}
              className="mari-chrome-control mari-chrome-control--small p-1"
              title={localizeUi("ui.panels.backgroundpicker.deleteFolder")}
            >
              <Trash2 size="0.6875rem" />
            </button>
          </div>
        </div>

        {/* Expanded: show members */}
        <SmoothFolderContent
          open={isExpanded}
          className="ml-4 border-l border-[var(--border)]/20 pb-1 pl-1"
          innerClassName="flex flex-col gap-0.5"
        >
          {subfolders.map(renderFolder)}
          {/* Loading shows only in a folder whose cards have not arrived yet, not in the open ones already shown. */}
          {!folderFilterActive &&
            isExpanded &&
            (visibleFolderMembers?.isError || renderableMemberIds.length < folderMemberIds.length) &&
            folderStatus}
          {folderMemberIds.length === 0 &&
            subfolders.length === 0 &&
            !visibleFolderMembers?.isError &&
            !visibleFolderMembers?.isFetching && (
              <div className="py-2 text-[0.625rem] italic text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.characterspanel.dropCharactersHere")}
              </div>
            )}
          <PanelVirtualList
            columns={listColumns}
            listKey={`characters:folder:${group.id}`}
            count={renderableMemberIds.length}
            getItemKey={(index) => renderableMemberIds[index]!}
            estimateSize={48}
            gap={2}
            pinnedIndex={draggedCharacterId ? renderableMemberIds.indexOf(draggedCharacterId) : -1}
            renderRow={(index) => {
              const memberId = renderableMemberIds[index]!;
              const member = charMap.get(memberId)!;
              const fullMember = parsedCharacterMap.get(memberId);
              const isBulkSelected = selectedCharacterIds.has(memberId);
              const memberName = fullMember?.parsed.name ?? member.name;
              const memberTitle = fullMember
                ? getCharacterTitle({ name: memberName, comment: fullMember.comment })
                : getCharacterTitle(member);
              const memberPreviewMetadata = fullMember ? getCharacterPreviewMetadata(fullMember) : null;
              const memberTags = fullMember ? getCharacterTags(fullMember) : [];
              const memberTokenEstimate = fullMember?.tokenEstimate ?? null;
              const memberNameColor = (fullMember?.parsed.extensions?.nameColor as string) || undefined;
              const memberAvatarCrop = normalizeAvatarCrop(fullMember?.parsed.extensions?.avatarCrop) ?? undefined;
              return (
                <div
                  key={memberId}
                  data-touch-drag-card="character"
                  data-drag-id={memberId}
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  data-drag-kind="character"
                  data-drag-payload={JSON.stringify({
                    version: 1,
                    kind: "character",
                    ids: [memberId],
                    label: memberName,
                  })}
                  onTouchStart={(event) => {
                    startCharacterTouchDrag(event, memberId, {
                      chatResourcePayload: {
                        version: 1,
                        kind: "character",
                        ids: getDraggedCharacterIds(memberId),
                        label:
                          getDraggedCharacterIds(memberId).length === 1
                            ? memberName
                            : localizeUi("ui.chat.chatresourcedropoverlay.characterCount", {
                                count: getDraggedCharacterIds(memberId).length,
                              }),
                      },
                      sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="character"]'),
                    });
                  }}
                  onMouseDown={(event) => {
                    const ids = getDraggedCharacterIds(memberId);
                    startCharacterMouseDrag(event, memberId, {
                      chatResourcePayload: {
                        version: 1,
                        kind: "character",
                        ids,
                        label:
                          ids.length === 1
                            ? memberName
                            : localizeUi("ui.chat.chatresourcedropoverlay.characterCount", {
                                count: ids.length,
                              }),
                      },
                    });
                  }}
                  onClick={() => {
                    if (suppressCharacterClickRef.current) return;
                    if (selectionMode) {
                      toggleSelection(memberId);
                      return;
                    }
                    openCharacterDetailFromPanel(memberId);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    if (selectionMode) {
                      toggleSelection(memberId);
                      return;
                    }
                    openCharacterDetailFromPanel(memberId);
                  }}
                  draggable
                  onDragStart={(event) => {
                    const ids = getDraggedCharacterIds(memberId);
                    setDraggedCharacterId(memberId);
                    event.dataTransfer.effectAllowed = "copyMove";
                    event.dataTransfer.setData("application/x-marinara-character-ids", JSON.stringify(ids));
                    event.dataTransfer.setData("text/plain", memberId);
                    writeChatResourceDragPayload(event.dataTransfer, {
                      version: 1,
                      kind: "character",
                      ids,
                      label:
                        ids.length === 1
                          ? memberName
                          : localizeUi("ui.chat.chatresourcedropoverlay.characterCount", { count: ids.length }),
                    });
                  }}
                  onDragEnd={() => {
                    setDraggedCharacterId(null);
                    clearActiveChatResourceDrag();
                  }}
                  role="button"
                  tabIndex={0}
                  className={cn(
                    "group group/member relative flex min-h-11 touch-pan-y cursor-grab active:cursor-grabbing items-center gap-2 rounded-lg p-1.5 transition-[color,background-color,box-shadow,opacity] hover:bg-[var(--sidebar-accent)]",
                    selectionMode &&
                      isBulkSelected &&
                      "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
                    draggedCharacterId === memberId && "opacity-50",
                  )}
                >
                  {selectionMode && (
                    <button
                      type="button"
                      aria-label={
                        isBulkSelected
                          ? localizeUi("ui.panels.characterspanel.deselectCharacter")
                          : localizeUi("ui.panels.ttsconfigcard.selectCharacter")
                      }
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                        isBulkSelected
                          ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]"
                          : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelection(memberId);
                      }}
                    >
                      {isBulkSelected && <Check size="0.75rem" />}
                    </button>
                  )}

                  <div className="mari-avatar-placeholder mari-avatar-placeholder--character relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
                    <div className="absolute inset-0 overflow-hidden rounded-lg">
                      {member.avatarPath ? (
                        <img
                          src={avatarPreviewSrc(member.avatarPath)}
                          alt={memberName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                          style={getAvatarCropStyle(memberAvatarCrop)}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <User size="0.75rem" />
                        </div>
                      )}
                    </div>
                    {fullMember?.hasOnboarding && (
                      <OnboardingMarker small label={localizeUi("ui.characters.onboarding.hasOnboarding")} />
                    )}
                    {member.isFavorite && (
                      <div
                        aria-hidden="true"
                        data-character-favorite-indicator="folder"
                        className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-md bg-[var(--background)] text-[var(--marinara-chat-chrome-accent)] shadow-sm ring-1 ring-[var(--border)]"
                      >
                        <Star size="0.5625rem" className="fill-current" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span
                      className="block truncate text-[0.75rem] font-medium"
                      style={
                        memberNameColor
                          ? memberNameColor.startsWith("linear-gradient")
                            ? {
                                background: memberNameColor,
                                backgroundRepeat: "no-repeat",
                                backgroundSize: "100% 100%",
                                WebkitBackgroundClip: "text",
                                WebkitTextFillColor: "transparent",
                                backgroundClip: "text",
                                color: "transparent",
                                display: "inline-block",
                              }
                            : { color: memberNameColor }
                          : undefined
                      }
                    >
                      {memberName}
                    </span>
                    {memberTitle && (
                      <span className="block truncate text-[0.5625rem] italic text-[var(--muted-foreground)]">
                        {memberTitle}
                      </span>
                    )}
                    {memberPreviewMetadata && (
                      <span className="block truncate text-[0.5625rem] text-[var(--muted-foreground)]">
                        {memberPreviewMetadata}
                      </span>
                    )}
                    {memberTokenEstimate !== null && (
                      <span
                        className="mari-chrome-text-muted flex items-center gap-1 text-[0.5625rem]"
                        title={localizeUi(
                          "ui.panels.characterspanel.estimatedFromCharacterCardTextFieldsActualTokenizerCounts",
                        )}
                      >
                        <Hash size="0.5rem" />
                        {formatEstimatedTokens(memberTokenEstimate, localizeUi)}
                      </span>
                    )}
                    {memberTags.length > 0 && (
                      <span className="mt-0.5 flex flex-wrap gap-0.5">
                        {memberTags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleIncludedTag(tag);
                            }}
                            className="mari-chrome-muted-badge cursor-pointer px-1.5 py-px text-[0.5rem] transition-all hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]"
                          >
                            {tag}
                          </span>
                        ))}
                        {memberTags.length > 3 && (
                          <span className="mari-chrome-tag bg-[var(--secondary)] px-1.5 py-px text-[0.5rem] text-[var(--muted-foreground)]">
                            +{memberTags.length - 3}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  {!selectionMode && (
                    <div
                      data-character-row-actions
                      className="pointer-events-none absolute right-1 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] p-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover/member:opacity-100 [@media(pointer:fine)]:group-focus-within/member:opacity-100 max-md:static max-md:translate-y-0 max-md:opacity-100 [@media(pointer:coarse)]:static [@media(pointer:coarse)]:translate-y-0 [@media(pointer:coarse)]:opacity-100 group-hover/member:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within/member:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto"
                    >
                      <ChatResourceActionButton
                        payload={{ version: 1, kind: "character", ids: [memberId], label: memberName }}
                        size="row"
                        className="flex h-5 min-h-5 w-5 items-center justify-center rounded-md p-0 active:scale-90"
                        iconClassName="h-2.5 w-2.5 shrink-0"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateCharacter.mutate(memberId, {
                            onSuccess: () => {
                              toast.success(
                                localizeUi("ui.panels.characterspanel.duplicatedValue1", {
                                  value1: memberName,
                                }),
                              );
                            },
                          });
                        }}
                        className="mari-chrome-control flex h-5 min-h-5 w-5 items-center justify-center rounded-md p-0 active:scale-90"
                        title={localizeUi("ui.presets.sectionstab.duplicate")}
                        aria-label={localizeUi("ui.presets.sectionstab.duplicate")}
                      >
                        <Copy size="0.625rem" />
                      </button>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (
                            !(await showConfirmDialog({
                              title: localizeUi("ui.panels.characterspanel.deleteCharacter"),
                              message: localizeUi("ui.panels.characterspanel.deleteValue1ThisCannotBeUndone", {
                                value1: memberName,
                              }),
                              confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                              tone: "destructive",
                            }))
                          ) {
                            return;
                          }
                          deleteCharacter.mutate(memberId);
                        }}
                        className="mari-chrome-control flex h-5 min-h-5 w-5 items-center justify-center rounded-md p-0 text-[var(--destructive)] active:scale-90"
                        title={localizeUi("lorebook.editor.batch.delete")}
                        aria-label={localizeUi("lorebook.editor.batch.delete")}
                      >
                        <Trash2 size="0.625rem" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openModal("start-character-chat", {
                            characterId: memberId,
                            characterName: memberName,
                          });
                        }}
                        className="mari-chrome-control flex h-5 min-h-5 w-5 items-center justify-center rounded-md border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] p-0 text-[var(--marinara-chat-chrome-button-text-active)] active:scale-90"
                        title={localizeUi("ui.panels.characterspanel.startNewChatWithValue1", {
                          value1: memberName,
                        })}
                        aria-label={localizeUi("ui.panels.characterspanel.startNewChatWithValue1", {
                          value1: memberName,
                        })}
                      >
                        <MessageCircle size="0.625rem" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void moveCharactersToFolder([memberId], null);
                        }}
                        className="mari-chrome-control flex h-5 min-h-5 w-5 items-center justify-center rounded-md p-0 text-[var(--muted-foreground)] active:scale-90"
                        title={localizeUi("ui.panels.characterspanel.removeFromFolder")}
                        aria-label={localizeUi("ui.panels.characterspanel.removeFromFolder")}
                      >
                        <UserMinus size="0.625rem" />
                      </button>
                    </div>
                  )}
                </div>
              );
            }}
          />
        </SmoothFolderContent>
      </div>
    );
  };

  return (
    <div
      ref={panelScrollRef}
      onScroll={handlePanelScroll}
      data-component="CharactersPanelScroll"
      className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3 [scrollbar-gutter:stable]"
    >
      <LibraryToolbar
        tone="characters"
        library={{
          download: {
            label: localizeUi("ui.panels.resourceLibraryLauncher.download"),
            title: localizeUi("ui.panels.resourceLibraryLauncher.downloadCards"),
            icon: Bot,
            onClick: openBotBrowser,
          },
          openLibrary: {
            label: localizeUi("ui.panels.resourceLibraryLauncher.openLibrary"),
            title: localizeUi("ui.panels.characterspanel.openCharactersLibrary"),
            icon: Users,
            onClick: () => openCharacterLibrary(),
          },
          dataComponent: "CharacterLibraryActions",
        }}
        create={{
          label: localizeUi("ui.panels.characterspanel.createCharacter"),
          title: localizeUi("ui.lorebooks.lorebookassignmentsection.new"),
          onClick: () => openModal("create-character", { stepAside: true }),
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.charactersTitle"),
          title: localizeUi("ui.modals.importExport.charactersTitle"),
          unified: true,
          onClick: () => setImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: selectionMode
            ? localizeUi("ui.panels.characterspanel.exitCharacterSelectionMode")
            : localizeUi("ui.panels.characterspanel.selectCharacters"),
          title: localizeUi("settings.common.select"),
          onToggle: () => {
            if (selectionMode) {
              exitSelectionMode();
            } else {
              setSelectionMode(true);
            }
          },
        }}
        search={{ value: search, placeholder: t("search.panels.charactersAndTags"), onChange: setSearch }}
        sort={{
          value: manualOrderActive || folderDrag.active ? "custom" : sort,
          label: localizeUi("ui.panels.characterspanel.sortCharacters"),
          onChange: (value) => {
            manualOrder.setActive(value === "custom");
            folderDrag.setActive(value === "custom");
            if (value !== "custom") setCharacterLibrarySort(value as CharacterLibrarySort);
          },
          extraOptions: [{ value: "favorites", label: localizeUi("ui.panels.characterspanel.favorites") }],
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
              ? localizeUi("ui.panels.characterspanel.dragAndDropCharactersToFoldersDoubleClickOr")
              : undefined,
        }}
      >
        <div className="flex flex-wrap gap-1">
          {(["all", "favorites", "non-favorites"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setFavFilter(opt)}
              aria-pressed={favFilter === opt}
              className={cn(
                "mari-chrome-control mari-chrome-control--compact",
                favFilter === opt && "mari-chrome-control--selected",
              )}
            >
              {opt === "all"
                ? localizeUi("ui.noodle.stageprofilesourcepicker.all")
                : opt === "favorites"
                  ? localizeUi("ui.panels.characterspanel.favs")
                  : localizeUi("ui.panels.characterspanel.nonFavs")}
            </button>
          ))}
          {allTags.length > 0 && (
            <TagFilterPicker
              tags={allTags}
              includedTags={includedTagValues}
              excludedTags={excludedTagValues}
              matchMode={tagMode}
              onChange={handleTagFilterChange}
              onMatchModeChange={setTagMode}
              onDeleteTag={handleDeleteTag}
              triggerData={{ "data-character-tag-filter-trigger": "" }}
            />
          )}
        </div>

        <TagFilterActiveChips
          includedTags={includedTagValues}
          excludedTags={excludedTagValues}
          matchMode={tagMode}
          onChange={handleTagFilterChange}
          onClear={clearTagFilters}
        />
      </LibraryToolbar>

      <div className="flex flex-col gap-0.5">
        {folderFilterActive && folderStatus}
        {groupTree.roots.map(renderFolder)}
      </div>

      {/* Characters Section Header */}
      <div className="flex items-center gap-1.5 px-1 pt-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
        <User size="0.6875rem" />
        {localizeUi("ui.panels.characterspanel.characters")}
        {filteredCharacters.length})
        {selectionMode && (
          <span className="text-[0.625rem] font-normal normal-case">
            · {selectedCharacterIds.size} {localizeUi("ui.panels.npcdefaultvoicepool.selected")}
          </span>
        )}
      </div>

      {/* Character list */}
      {isLoading && <PanelListSkeleton rowClassName="h-14 rounded-xl" />}

      {!isLoading && filteredCharacters.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <div className="mari-chrome-accent-soft-tile mari-accent-animated animate-float flex h-12 w-12 items-center justify-center rounded-2xl">
            <User size="1.25rem" />
          </div>
          <p className="mari-chrome-text-muted text-xs">
            {search
              ? localizeUi("ui.panels.characterspanel.noMatchesFound")
              : localizeUi("ui.panels.characterspanel.noCharactersYet")}
          </p>
        </div>
      )}

      {draggedCharacterId && (
        <div
          data-character-folder-root
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
          onDrop={(event) => {
            event.preventDefault();
            const payload = event.dataTransfer.getData("application/x-marinara-character-ids");
            handleCharacterDrop(null, parseDroppedCharacterIds(payload));
          }}
          className="rounded-xl border border-dashed border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-3 py-2 text-[0.625rem] text-[var(--marinara-chat-chrome-button-text-active)]"
        >
          {localizeUi("ui.panels.agentspanel.dropHereToMoveOutOfFolder")}
        </div>
      )}

      <PanelVirtualList
        columns={listColumns}
        listKey="characters:root"
        count={visibleRootCharacters.length}
        getItemKey={(index) => visibleRootCharacters[index]!.id}
        estimateSize={80}
        gap={4}
        pinnedIndex={draggedRootIndex}
        className="min-h-8 shrink-0 rounded-xl transition-colors"
        renderRow={(index) => {
          const char = visibleRootCharacters[index]!;
          const charName = char.parsed.name ?? "Unnamed";
          const charTitle = getCharacterTitle({ name: charName, comment: char.comment });
          const charTags = getCharacterTags(char);
          const charNameColor = (char.parsed.extensions?.nameColor as string) || undefined;
          const isBulkSelected = selectedCharacterIds.has(char.id);
          const isFavorite = !!char.parsed.extensions?.fav;
          const avatarUrl = char.avatarPath;
          const previewMetadata = getCharacterPreviewMetadata(char);
          const tokenEstimate = char.tokenEstimate;

          return (
            <div
              data-character-id={char.id}
              data-touch-drag-card="character"
              data-drag-id={char.id}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              data-drag-kind="character"
              data-drag-payload={JSON.stringify({ version: 1, kind: "character", ids: [char.id], label: charName })}
              onTouchStart={(event) => {
                startCharacterTouchDrag(event, char.id, {
                  chatResourcePayload: {
                    version: 1,
                    kind: "character",
                    ids: getDraggedCharacterIds(char.id),
                    label:
                      getDraggedCharacterIds(char.id).length === 1
                        ? charName
                        : localizeUi("ui.chat.chatresourcedropoverlay.characterCount", {
                            count: getDraggedCharacterIds(char.id).length,
                          }),
                  },
                  sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="character"]'),
                });
              }}
              onMouseDown={(event) => {
                const ids = getDraggedCharacterIds(char.id);
                startCharacterMouseDrag(event, char.id, {
                  chatResourcePayload: {
                    version: 1,
                    kind: "character",
                    ids,
                    label:
                      ids.length === 1
                        ? charName
                        : localizeUi("ui.chat.chatresourcedropoverlay.characterCount", {
                            count: ids.length,
                          }),
                  },
                });
              }}
              onClick={() => {
                if (suppressCharacterClickRef.current) return;
                if (selectionMode) {
                  toggleSelection(char.id);
                } else {
                  openCharacterDetailFromPanel(char.id);
                }
              }}
              draggable
              onDragStart={(event) => {
                const ids = getDraggedCharacterIds(char.id);
                setDraggedCharacterId(char.id);
                event.dataTransfer.effectAllowed = "copyMove";
                event.dataTransfer.setData("application/x-marinara-character-ids", JSON.stringify(ids));
                event.dataTransfer.setData("text/plain", char.id);
                writeChatResourceDragPayload(event.dataTransfer, {
                  version: 1,
                  kind: "character",
                  ids,
                  label:
                    ids.length === 1
                      ? charName
                      : localizeUi("ui.chat.chatresourcedropoverlay.characterCount", { count: ids.length }),
                });
              }}
              onDragEnd={() => {
                setDraggedCharacterId(null);
                clearActiveChatResourceDrag();
              }}
              className={cn(
                "group relative flex w-full min-h-[4.5rem] shrink-0 touch-pan-y cursor-grab active:cursor-grabbing items-center gap-2.5 rounded-xl p-2 transition-[color,background-color,box-shadow,opacity] hover:bg-[var(--sidebar-accent)] max-md:min-h-16",
                selectionMode &&
                  isBulkSelected &&
                  "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
                draggedCharacterId === char.id && "opacity-50",
              )}
            >
              {selectionMode && (
                <button
                  type="button"
                  aria-label={
                    isBulkSelected
                      ? localizeUi("ui.panels.characterspanel.deselectCharacter")
                      : localizeUi("ui.panels.ttsconfigcard.selectCharacter")
                  }
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                    isBulkSelected
                      ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]"
                      : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
                  )}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSelection(char.id);
                  }}
                >
                  {isBulkSelected && <Check size="0.75rem" />}
                </button>
              )}

              {/* Avatar */}
              <div className="mari-avatar-placeholder mari-avatar-placeholder--character relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm">
                {avatarUrl ? (
                  <div className="absolute inset-0 overflow-hidden rounded-xl">
                    <img
                      src={avatarPreviewSrc(avatarUrl)}
                      alt={charName}
                      className="h-full w-full object-cover"
                      style={getAvatarCropStyle(normalizeAvatarCrop(char.parsed.extensions?.avatarCrop))}
                    />
                  </div>
                ) : (
                  <User size="1rem" />
                )}
                {char.hasOnboarding && (
                  <OnboardingMarker label={localizeUi("ui.characters.onboarding.hasOnboarding")} />
                )}
                {isFavorite && (
                  <div
                    aria-hidden="true"
                    data-character-favorite-indicator="panel"
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-md bg-[var(--background)] text-[var(--marinara-chat-chrome-accent)] shadow-sm ring-1 ring-[var(--border)]"
                  >
                    <Star size="0.625rem" className="fill-current" />
                  </div>
                )}
              </div>

              {/* Info */}
              <div
                className={cn("min-w-0 flex-1", !selectionMode && "pr-0 max-md:pr-32 [@media(pointer:coarse)]:pr-32")}
              >
                <div
                  data-character-row-name
                  className="w-fit max-w-full truncate text-sm font-medium"
                  style={
                    charNameColor
                      ? charNameColor.startsWith("linear-gradient")
                        ? {
                            background: charNameColor,
                            backgroundRepeat: "no-repeat",
                            backgroundSize: "100% 100%",
                            WebkitBackgroundClip: "text",
                            WebkitTextFillColor: "transparent",
                            backgroundClip: "text",
                            color: "transparent",
                            display: "inline-block",
                          }
                        : { color: charNameColor }
                      : undefined
                  }
                >
                  {charName}
                </div>
                {charTitle && (
                  <div className="truncate text-[0.625rem] italic text-[var(--muted-foreground)]">{charTitle}</div>
                )}
                {previewMetadata && (
                  <div className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{previewMetadata}</div>
                )}
                <div
                  className="mari-chrome-text-muted flex items-center gap-1 text-[0.625rem]"
                  title={localizeUi(
                    "ui.panels.characterspanel.estimatedFromCharacterCardTextFieldsActualTokenizerCounts",
                  )}
                >
                  <Hash size="0.5625rem" />
                  {formatEstimatedTokens(tokenEstimate, localizeUi)}
                </div>
                {charTags.length > 0 && (
                  <div data-character-row-tags className="mt-0.5 flex flex-wrap gap-0.5">
                    {charTags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleIncludedTag(tag);
                        }}
                        className="mari-chrome-muted-badge cursor-pointer px-1.5 py-px text-[0.5rem] transition-all hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]"
                      >
                        {tag}
                      </span>
                    ))}
                    {charTags.length > 3 && (
                      <span className="mari-chrome-tag bg-[var(--secondary)] px-1.5 py-px text-[0.5rem] text-[var(--muted-foreground)]">
                        +{charTags.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Actions */}
              {!selectionMode && (
                <div
                  data-character-row-actions
                  className="pointer-events-none absolute right-2 top-1/2 z-10 flex w-auto -translate-y-1/2 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] p-1 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto"
                >
                  <ChatResourceActionButton
                    payload={{ version: 1, kind: "character", ids: [char.id], label: charName }}
                    size="row"
                    className="mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                    iconClassName="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateCharacter.mutate(char.id, {
                        onSuccess: () => {
                          toast.success(
                            localizeUi("ui.panels.characterspanel.duplicatedValue1", {
                              value1: char.parsed?.name ?? localizeUi("ui.noodle.noodlehome.character"),
                            }),
                          );
                        },
                      });
                    }}
                    className="mari-chrome-control mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                    title={localizeUi("ui.presets.sectionstab.duplicate")}
                    aria-label={localizeUi("ui.presets.sectionstab.duplicate")}
                  >
                    <Copy className="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      if (
                        !(await showConfirmDialog({
                          title: localizeUi("ui.panels.characterspanel.deleteCharacter"),
                          message: localizeUi("ui.panels.characterspanel.deleteValue1ThisCannotBeUndone", {
                            value1: char.parsed?.name ?? localizeUi("ui.panels.characterspanel.thisCharacter"),
                          }),
                          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                          tone: "destructive",
                        }))
                      ) {
                        return;
                      }
                      deleteCharacter.mutate(char.id);
                    }}
                    className="mari-chrome-control mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                    title={localizeUi("lorebook.editor.batch.delete")}
                    aria-label={localizeUi("lorebook.editor.batch.delete")}
                  >
                    <Trash2 className="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openModal("start-character-chat", {
                        characterId: char.id,
                        characterName: charName,
                      });
                    }}
                    className="mari-chrome-control mari-character-row-action flex w-7 items-center justify-center border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)] max-md:w-6"
                    title={localizeUi("ui.panels.characterspanel.startNewChatWithValue1", {
                      value1: charName,
                    })}
                    aria-label={localizeUi("ui.panels.characterspanel.startNewChatWithValue1", {
                      value1: charName,
                    })}
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0 max-md:h-3 max-md:w-3" />
                  </button>
                </div>
              )}
            </div>
          );
        }}
      />

      {selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedCharacterIds.size}
          secondaryActions={
            <>
              <button
                type="button"
                onClick={() => void handleMoveSelected()}
                disabled={selectedCharacterIds.size === 0 || parsedGroups.length === 0 || movingSelected}
                className="mari-chrome-control flex-1 px-3 py-2 text-xs"
                title={localizeUi("lorebook.editor.batch.move")}
              >
                <FolderInput size="0.75rem" />
                {localizeUi("lorebook.editor.batch.move")}
              </button>
              <button
                type="button"
                onClick={() => setBulkTagsOpen(true)}
                disabled={selectedCharacterIds.size === 0}
                className="mari-chrome-control flex-1 px-3 py-2 text-xs"
              >
                <Tag size="0.75rem" />
                {localizeUi("characters.bulkTags.actionShort")}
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
        onClose={() => setImportExportOpen(false)}
        title={localizeUi("ui.modals.importExport.charactersTitle")}
        importDescription={localizeUi("ui.modals.importExport.charactersImportDescription")}
        exportDescription={localizeUi("ui.modals.importExport.charactersExportDescription")}
        items={exportCatalogItems ?? characters.map((char) => ({ id: char.id, name: char.name }))}
        onImport={() => openModal("import-character")}
        onExport={(ids) => {
          setPendingExportIds(ids);
          setExportDialogOpen(true);
        }}
        exporting={exportingSelected}
      />
      <ExportFormatDialog
        open={exportDialogOpen}
        title={localizeUi("ui.characters.charactereditor.exportCharacter_cdcda78")}
        description={localizeUi(
          "ui.characters.charactereditor.nativeKeepsMarinaraMetadataSpritesGalleryImagesAndAttached",
        )}
        compatibleDescription={localizeUi("ui.modals.export.characterCompatibleDescription")}
        showPngOption
        onClose={() => {
          setExportDialogOpen(false);
          setPendingExportIds(null);
        }}
        onSelect={(format) => void handleExportSelected(format, pendingExportIds ?? undefined)}
      />
      <CharacterBulkTagsModal
        open={bulkTagsOpen}
        onClose={() => setBulkTagsOpen(false)}
        selectedIds={selectedCharacterIds}
        onApplied={(failedIds) => {
          setBulkTagsOpen(false);
          if (failedIds.length > 0) {
            setSelectedCharacterIds(new Set(failedIds));
            return;
          }
          exitSelectionMode();
        }}
      />
    </div>
  );
}
