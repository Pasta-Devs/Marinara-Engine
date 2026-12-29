import { LibrarySectionHeader } from "../ui/LibrarySectionHeader";
import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { NoResults } from "../ui/NoResults";
import { deleteWithUndo, usePendingDeletes } from "../../lib/pending-delete";
import { FilterChips } from "../ui/FilterChips";
import { openRowMenu } from "../../lib/row-menu";
import { CharacterCardSheet, type CharacterCard } from "./CharacterCardSheet";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { useContextMenu } from "../../hooks/use-context-menu";
import { useMoveCard } from "../../hooks/use-move-card";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { PROFESSOR_MARI_ID } from "@marinara-engine/shared";
import {
  useState,
  useMemo,
  useCallback,
  useDeferredValue,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type UIEvent,
} from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { activateRowFromKey } from "../../lib/activate-row-from-key";
import { browserUnavailable } from "../../lib/card-browser";
import {
  fetchAllCharacterCatalog,
  useBulkEditCharacterTags,
  useCharacterPanelCatalog,
  useCharacterCatalogTags,
  useDeleteCharacter,
  useCharacterGroups,
  useCreateGroup,
  useUpdateGroup,
  useDeleteGroup,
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
import { checkFolderNest, folderTree, nestFolders, withFolderDescendants } from "../../lib/folder-tree";
import {
  LayoutGrid,
  List,
  Trash2,
  User,
  Check,
  FolderInput,
  Copy,
  Users,
  UserMinus,
  Tag,
  Star,
  MessageCircle,
  Bot,
  UserPlus,
  Upload,
  ArrowRightLeft,
} from "lucide-react";
import { getCharacterTitle } from "../../lib/character-display";
import { TagFilterActiveChips, TagFilterPicker } from "../ui/TagFilterPicker";
import { matchesTagFilter } from "../../lib/tag-filter";
import { parseCardLibrarySearchQuery } from "../../lib/card-library-search";
import { useUIStore, type CharacterLibrarySort } from "../../stores/ui.store";
import { sortFoldersByTokens, sortPanelFolders } from "../../lib/panel-sort";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import {
  compareTokenEstimates,
  folderAncestorIds,
  folderParents,
  isTokenSort,
  normalizeAvatarCrop,
} from "@marinara-engine/shared";
import type { CharacterCatalogSummaryEntry } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { CharacterRowDetails } from "../ui/CharacterRowDetails";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { CharacterExportPicker, ImportExportModal } from "../modals/ImportExportModal";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { buildFolderCollapseActions, LibraryToolbar, useFolderExpansion } from "../ui/LibraryToolbar";
import { FolderFaces, LibraryFolderHeader } from "../ui/LibraryFolderHeader";
import { Avatar } from "../ui/Avatar";
import { PanelListSkeleton } from "../ui/PanelStates";
import { EmptyState } from "../ui/EmptyState";
import { PanelVirtualList } from "./PanelVirtualList";
import { usePanelListColumns } from "../layout/panel-layout";
import { clearActiveChatResourceDrag, writeChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { ChatResourceActionButton, useChatResourceMenuItems } from "../chat/ChatResourceActionButton";
import { CharacterBulkTagsModal } from "../characters/CharacterBulkTagsModal";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { LibraryDeleteButton, LibraryRowActions } from "../ui/LibraryRowActions";
import { Button, IconButton } from "../ui/Button";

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
        "absolute -bottom-1 -right-1 flex items-center justify-center rounded-(--mp-radius-control) bg-[var(--background)] text-[var(--primary)] shadow-sm ring-1 ring-[var(--border)]",
        small ? "h-3.5 w-3.5" : "h-4 w-4",
      )}
    >
      <UserPlus size={small ? "0.5625rem" : "0.625rem"} />
    </div>
  );
}

function getCharacterCreatorLine(char: ParsedCharacterRow): string {
  const creator = typeof char.parsed.creator === "string" ? char.parsed.creator.trim() : "";
  const version = typeof char.parsed.character_version === "string" ? char.parsed.character_version.trim() : "";
  return [creator && `by ${creator}`, version && `v${version}`].filter(Boolean).join(", ");
}

// Characters and Personas share these so their rows look like one component.
const ROW_CLASS =
  "group relative flex w-full shrink-0 touch-pan-y cursor-grab items-center gap-2 p-2 mp-surface transition-[color,background-color,box-shadow,opacity] active:cursor-grabbing";
const ROW_SELECTED_CLASS = "bg-[var(--mp-selected)]! ring-1 ring-[var(--mp-accent)]";
const ROW_ACTIONS_CLASS =
  "rounded-[var(--mp-radius-surface)] [&_button]:h-8! [&_button]:min-h-8! [&_button]:w-8! [&_button]:rounded-(--mp-radius-control) [&_button]:p-0! [&_svg]:size-[1.125rem]!";

const gridColumns = (width: number) => Math.max(3, Math.floor(width / 130));

export function CharactersPanel() {
  // #10024: a wide floating window lays the rows out in columns.
  const listColumns = usePanelListColumns();
  const listView = useUIStore((s) => s.characterListView);
  const setListView = useUIStore((s) => s.setCharacterListView);
  const grid = listView === "grid";
  const [card, setCard] = useState<CharacterCard | null>(null);
  const manualOrder = useLibraryOrder("character");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const { data: groups } = useCharacterGroups();
  const deleteCharacter = useDeleteCharacter();
  const duplicateCharacter = useDuplicateCharacter();
  const moveCard = useMoveCard();
  const bulkEditTags = useBulkEditCharacterTags();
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
    <Button size="panel" onClick={() => void folderMembers.refetch()} className="self-start text-[var(--destructive)]">
      {localizeUi("ui.panels.characterspanel.folderMembersLoadFailed")}
    </Button>
  ) : visibleFolderMembers?.isFetching && (!visibleFolderMembers.data || visibleFolderMembers.isPlaceholderData) ? (
    <div className="px-2 py-2 text-[0.6875rem] text-[var(--muted-foreground)]">
      {localizeUi("ui.panels.characterspanel.folderMembersLoading")}
    </div>
  ) : null;
  const catalogTags = useCharacterCatalogTags();
  const firstPage = characterCatalog.data;
  const pendingDeletes = usePendingDeletes();
  const loadedCharacters = useMemo(() => {
    const rows = characterCatalog.data?.items ?? [];
    const members = visibleFolderMembers?.data?.items;
    if (!members?.length) return rows;
    const loaded = new Set(rows.map((row) => row.id));
    const merged: typeof rows = [...rows, ...members.filter((member) => !loaded.has(member.id))];
    return merged;
  }, [characterCatalog.data, visibleFolderMembers?.data]);
  const characters = useMemo(
    () => loadedCharacters.filter((row) => !pendingDeletes.has(row.id)),
    [loadedCharacters, pendingDeletes],
  );
  const isLoading = characterCatalog.isLoading;

  const [draggedCharacterId, setDraggedCharacterId] = useState<string | null>(null);
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingPanelScrollTopRef = useRef(0);
  const panelScrollFrameRef = useRef<number | null>(null);
  const suppressCharacterClickRef = useRef(false);
  const isMobileOverlay = useMatchMedia(PHONE_LAYOUT_QUERY);
  const includedTags = useMemo(() => new Set(includedTagValues), [includedTagValues]);
  const excludedTags = useMemo(() => new Set(excludedTagValues), [excludedTagValues]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<Set<string>>(new Set());
  const [exportingSelected, setExportingSelected] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [pendingExportIds, setPendingExportIds] = useState<string[] | null>(null);
  const [movingSelected, setMovingSelected] = useState(false);
  const [bulkTagsOpen, setBulkTagsOpen] = useState(false);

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
    if (favFilter === "favorites") {
      list = list.filter((c) => c.parsed.extensions?.fav);
    } else if (favFilter === "non-favorites") {
      list = list.filter((c) => !c.parsed.extensions?.fav);
    }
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
        // The whole library's slim rows, so cards in closed folders or outside the search lose the tag too.
        const ids = (await fetchAllCharacterCatalog()).filter((row) => row.tags.includes(tag)).map((row) => row.id);
        // With no ids the hook sends nothing but still refreshes the lists, so a stale tag drops out of them.
        const { failedIds } = await bulkEditTags.mutateAsync({ ids, remove: [tag] });
        if (failedIds.length > 0) throw new Error("Some characters kept the tag");
        if (ids.length === 0)
          toast.warning(localizeUi("ui.panels.characterspanel.noCharacterHasTagValue1", { value1: tag }));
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
      bulkEditTags,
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

  const characterContextMenu = useContextMenu<{ id: string; name: string }>({
    surface: "library",
    disabled: selectionMode,
  });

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
        toastError(error, localizeUi("ui.panels.characterspanel.failedToMoveCharacters"));
      }
    } finally {
      setMovingSelected(false);
    }
  }, [selectedCharacterIds, parsedGroups, moveCharactersToFolder, exitSelectionMode, localizeUi, movingSelected]);

  const chatResourceItems = useChatResourceMenuItems();
  const buildCharacterMenuItems = useCallback(
    ({ id, name }: { id: string; name: string }): ContextMenuItem[] => [
      ...chatResourceItems({ version: 1, kind: "character", ids: [id], label: name }),
      {
        label: localizeUi("ui.contextMenu.startNewChat"),
        icon: <MessageCircle size="0.75rem" />,
        onSelect: () => openModal("start-character-chat", { characterId: id, characterName: name }),
      },
      {
        label: localizeUi("ui.contextMenu.moveToFolder"),
        icon: <FolderInput size="0.75rem" />,
        dividerBefore: true,
        onSelect: () => {
          void (async () => {
            try {
              const targetFolderId = await promptMoveToFolder({
                folders: parsedGroups,
                message: localizeUi("ui.panels.characterspanel.chooseFolderForValue1Character", {
                  value1: 1,
                  value2: "",
                }),
                noFolderLabel: localizeUi("ui.panels.characterspanel.noFolder"),
                onCreateFolder: async () => {
                  const folderName = await promptNewFolderName(localizeUi);
                  if (!folderName) return null;
                  const oldGroups = parsedGroups.filter((g) => g.memberIds.includes(id));
                  await createGroup.mutateAsync({ name: folderName, characterIds: [id] });
                  await Promise.all(
                    oldGroups.map((g) =>
                      updateGroup.mutateAsync({
                        id: g.id,
                        characterIds: g.memberIds.filter((cid) => cid !== id),
                      }),
                    ),
                  );
                  return null;
                },
              });
              if (targetFolderId === undefined) return;
              await moveCharactersToFolder([id], targetFolderId);
            } catch (error) {
              toastError(error, localizeUi("ui.panels.characterspanel.failedToMoveCharacters"));
            }
          })();
        },
      },
      {
        label: localizeUi("ui.characters.charactereditor.exportCharacter"),
        icon: <Upload size="0.75rem" />,
        onSelect: () => {
          setPendingExportIds([id]);
          setExportDialogOpen(true);
        },
      },
      ...(id !== PROFESSOR_MARI_ID
        ? [
            {
              label: localizeUi("ui.cards.move.toPersonas"),
              icon: <ArrowRightLeft size="0.75rem" />,
              onSelect: () => void moveCard({ id, name, from: "character" }),
            },
          ]
        : []),
      {
        label: localizeUi("ui.presets.sectionstab.duplicate"),
        icon: <Copy size="0.75rem" />,
        onSelect: () => {
          duplicateCharacter.mutate(id, {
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
            deleteWithUndo(id, name, () => deleteCharacter.mutateAsync(id));
          })();
        },
      },
    ],
    [
      chatResourceItems,
      createGroup,
      deleteCharacter,
      duplicateCharacter,
      localizeUi,
      moveCard,
      moveCharactersToFolder,
      openModal,
      parsedGroups,
      updateGroup,
    ],
  );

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
        className="flex flex-col rounded-[var(--mp-radius-surface)] transition-colors"
      >
        <LibraryFolderHeader
          tone="characters"
          folder={group}
          expanded={isExpanded}
          onToggle={() => folderExpansion.toggle(group.id)}
          count={folderCount}
          depth={groupTree.depthOf(group.id)}
          onRename={(name) => updateGroup.mutate({ id: group.id, name })}
          onCreateSubfolder={() => void handleCreateSubfolder(group)}
          onMove={() => void handleMoveFolder(group)}
          onDelete={() => void handleDeleteGroup(group)}
          faces={
            <FolderFaces
              urls={folderMemberIds.slice(0, 8).map((id) => {
                const url = charMap.get(id)?.avatarPath;
                return url ? avatarPreviewSrc(url) : null;
              })}
            />
          }
        />

        {/* Expanded: show members */}
        <SmoothFolderContent
          open={isExpanded}
          className="ml-4 border-l border-[var(--border)]/20 pb-1 pl-1"
          innerClassName="flex flex-col gap-2"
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
              <div className="px-2 py-2 text-[0.6875rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.characterspanel.dropCharactersHere")}
              </div>
            )}
          <PanelVirtualList
            columns={listColumns}
            listKey={`characters:folder:${group.id}`}
            count={renderableMemberIds.length}
            getItemKey={(index) => renderableMemberIds[index]!}
            estimateSize={66}
            gap={8}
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
                  onContextMenu={(event) => {
                    characterContextMenu.open(event, { id: memberId, name: memberName });
                  }}
                  onKeyDown={(event) =>
                    activateRowFromKey(event, () => {
                      if (selectionMode) toggleSelection(memberId);
                      else openCharacterDetailFromPanel(memberId);
                    })
                  }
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
                    ROW_CLASS,
                    selectionMode && isBulkSelected && ROW_SELECTED_CLASS,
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
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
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

                  <div
                    data-row-art=""
                    className="mari-avatar-placeholder mari-avatar-placeholder--character relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  >
                    <Avatar
                      src={member.avatarPath ? avatarPreviewSrc(member.avatarPath) : null}
                      alt={memberName}
                      crop={memberAvatarCrop}
                      loading="lazy"
                      shape="circle"
                      className="h-full w-full"
                      fallback={<User size="0.75rem" />}
                    />
                    {fullMember?.hasOnboarding && (
                      <OnboardingMarker small label={localizeUi("ui.characters.onboarding.hasOnboarding")} />
                    )}
                    {member.isFavorite && (
                      <div
                        aria-hidden="true"
                        data-character-favorite-indicator="folder"
                        className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--background)] text-[var(--marinara-chat-chrome-accent)] shadow-sm ring-1 ring-[var(--border)]"
                      >
                        <Star size="0.5625rem" className="fill-current" />
                      </div>
                    )}
                  </div>
                  <div
                    className={cn(
                      "min-w-0 flex-1",
                      !selectionMode && "pr-0 max-md:pr-44 [@media(pointer:coarse)]:pr-11!",
                    )}
                  >
                    <span
                      className="block truncate text-sm font-medium"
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
                      <span className="block truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                        {memberTitle}
                      </span>
                    )}
                    <CharacterRowDetails
                      tokens={memberTokenEstimate}
                      creatorLine={fullMember ? getCharacterCreatorLine(fullMember) : null}
                      tags={memberTags}
                      onTag={toggleIncludedTag}
                    />
                  </div>
                  {!selectionMode && (
                    <LibraryRowActions data-character-row-actions className={ROW_ACTIONS_CLASS}>
                      <ChatResourceActionButton
                        payload={{ version: 1, kind: "character", ids: [memberId], label: memberName }}
                        size="row"
                        className="mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                        iconClassName="h-4 w-4 shrink-0"
                      />
                      <IconButton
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
                        className="mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                        label={localizeUi("ui.presets.sectionstab.duplicate")}
                      >
                        <Copy className="h-4 w-4 shrink-0" />
                      </IconButton>
                      <LibraryDeleteButton
                        label={localizeUi("lorebook.editor.batch.delete")}
                        onDelete={() => {
                          deleteWithUndo(memberId, memberName, () => deleteCharacter.mutateAsync(memberId));
                        }}
                      />
                      <IconButton
                        data-row-chat=""
                        onClick={(e) => {
                          e.stopPropagation();
                          openModal("start-character-chat", {
                            characterId: memberId,
                            characterName: memberName,
                          });
                        }}
                        className="mari-character-row-action flex w-7 items-center justify-center border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)] max-md:w-6"
                        label={localizeUi("ui.panels.characterspanel.startNewChatWithValue1", {
                          value1: memberName,
                        })}
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" />
                      </IconButton>
                      <IconButton
                        onClick={(e) => {
                          e.stopPropagation();
                          void moveCharactersToFolder([memberId], null);
                        }}
                        className="mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                        label={localizeUi("ui.panels.characterspanel.removeFromFolder")}
                      >
                        <UserMinus className="h-4 w-4 shrink-0" />
                      </IconButton>
                    </LibraryRowActions>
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
            disabledReason: browserUnavailable("cards"),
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
        <FilterChips
          label={localizeUi("ui.panels.characterspanel.favs")}
          value={favFilter}
          onChange={setFavFilter}
          items={(["all", "favorites", "non-favorites"] as const).map((opt) => ({
            id: opt,
            label:
              opt === "all"
                ? localizeUi("ui.noodle.stageprofilesourcepicker.all")
                : opt === "favorites"
                  ? localizeUi("ui.panels.characterspanel.favs")
                  : localizeUi("ui.panels.characterspanel.nonFavs"),
          }))}
        >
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
              triggerClassName="flex h-8 items-center gap-1 rounded-(--mp-radius-control) bg-(--mp-surface) px-3 text-xs font-semibold text-[var(--foreground)] transition-[color,background-color,transform] hover:bg-[var(--mp-surface-hover)] active:scale-95 [@media(pointer:coarse)]:h-9"
            />
          )}
        </FilterChips>

        <TagFilterActiveChips
          includedTags={includedTagValues}
          excludedTags={excludedTagValues}
          matchMode={tagMode}
          onChange={handleTagFilterChange}
          onClear={clearTagFilters}
        />
      </LibraryToolbar>

      <LibrarySectionHeader
        icon={<User size="0.6875rem" />}
        title={localizeUi("navigation.topbar.characters")}
        count={filteredCharacters.length}
        note={
          selectionMode && (
            <span className="font-normal normal-case">
              · {selectedCharacterIds.size} {localizeUi("ui.panels.npcdefaultvoicepool.selected")}
            </span>
          )
        }
        onNewFolder={() => void handleCreateFolder()}
        newFolderHint={
          parsedGroups.length > 0
            ? localizeUi("ui.panels.characterspanel.dragAndDropCharactersToFoldersDoubleClickOr")
            : undefined
        }
      >
        <Button
          size="tool"
          onClick={() => setListView(grid ? "list" : "grid")}
          aria-label={localizeUi(grid ? "ui.gameAssets.toolbar.listView" : "ui.gameAssets.toolbar.gridView")}
          title={localizeUi(grid ? "ui.gameAssets.toolbar.listView" : "ui.gameAssets.toolbar.gridView")}
        >
          {grid ? <List size="0.875rem" /> : <LayoutGrid size="0.875rem" />}
        </Button>
      </LibrarySectionHeader>

      <div data-folder-strip="" className="flex flex-col gap-2">
        {folderFilterActive && folderStatus}
        {groupTree.roots.map(renderFolder)}
      </div>

      {isLoading && <PanelListSkeleton />}

      {!isLoading &&
        filteredCharacters.length === 0 &&
        (search || favFilter !== "all" || includedTags.size > 0 || excludedTags.size > 0 ? (
          <NoResults
            onClear={() => {
              setSearch("");
              setFavFilter("all");
              setCharacterPanelIncludedTags([]);
              setCharacterPanelExcludedTags([]);
            }}
          />
        ) : (
          <EmptyState
            icon={<User size="1.25rem" />}
            tileClassName="mari-chrome-accent-soft-tile mari-accent-animated rounded-[var(--mp-radius-surface)]"
            message={
              search
                ? localizeUi("ui.panels.characterspanel.noMatchesFound")
                : localizeUi("ui.panels.characterspanel.noCharactersYet")
            }
          />
        ))}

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
          className="rounded-[var(--mp-radius-surface)] border border-dashed border-[var(--mp-accent)] bg-[var(--mp-selected)] px-3 py-2 text-[0.6875rem] text-[var(--foreground)]"
        >
          {localizeUi("ui.panels.agentspanel.dropHereToMoveOutOfFolder")}
        </div>
      )}

      {card && (
        <CharacterCardSheet
          card={card}
          onClose={() => setCard(null)}
          onStartChat={() => {
            setCard(null);
            openModal("start-character-chat", { characterId: card.id, characterName: card.name });
          }}
          onEdit={() => {
            setCard(null);
            openCharacterDetailFromPanel(card.id);
          }}
          onMore={(button) => {
            const row = document.querySelector<HTMLElement>(`[data-character-id="${CSS.escape(card.id)}"]`);
            setCard(null);
            if (row) openRowMenu(row.firstElementChild ?? row);
            else button.blur();
          }}
        />
      )}

      <PanelVirtualList
        columns={grid ? gridColumns : listColumns}
        listKey={`characters:root:${listView}`}
        count={visibleRootCharacters.length}
        getItemKey={(index) => visibleRootCharacters[index]!.id}
        estimateSize={grid ? 190 : 66}
        gap={8}
        pinnedIndex={draggedRootIndex}
        className="min-h-8 shrink-0 rounded-[var(--mp-radius-surface)] transition-colors"
        renderRow={(index) => {
          const char = visibleRootCharacters[index]!;
          const charName = char.parsed.name ?? "Unnamed";
          const charTitle = getCharacterTitle({ name: charName, comment: char.comment });
          const charTags = getCharacterTags(char);
          const charNameColor = (char.parsed.extensions?.nameColor as string) || undefined;
          const isBulkSelected = selectedCharacterIds.has(char.id);
          const isFavorite = !!char.parsed.extensions?.fav;
          const avatarUrl = char.avatarPath;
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
                } else if (grid) {
                  setCard({
                    id: char.id,
                    name: charName,
                    detail: formatEstimatedTokens(tokenEstimate, localizeUi),
                    tags: charTags.slice(0, 3),
                    avatarUrl: avatarUrl ? avatarPreviewSrc(avatarUrl) : null,
                  });
                } else {
                  openCharacterDetailFromPanel(char.id);
                }
              }}
              onKeyDown={(event) => activateRowFromKey(event, () => event.currentTarget.click())}
              role="button"
              tabIndex={0}
              onContextMenu={(event) => {
                characterContextMenu.open(event, { id: char.id, name: charName });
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
                ROW_CLASS,
                selectionMode && isBulkSelected && ROW_SELECTED_CLASS,
                draggedCharacterId === char.id && "opacity-50",
                grid && "h-full flex-col items-stretch gap-1 p-0",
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
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                    grid && "absolute left-2 top-2 z-10",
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

              <div
                data-row-art={grid ? undefined : ""}
                className={cn(
                  "mari-avatar-placeholder mari-avatar-placeholder--character relative flex shrink-0 items-center justify-center",
                  grid
                    ? "aspect-[3/4] h-auto w-full rounded-[var(--mp-radius-surface)]"
                    : "h-9 w-9 rounded-(--mp-radius-control)",
                )}
              >
                <Avatar
                  src={avatarUrl ? avatarPreviewSrc(avatarUrl) : null}
                  alt={charName}
                  crop={normalizeAvatarCrop(char.parsed.extensions?.avatarCrop)}
                  size="2xl"
                  shape={grid ? "rounded" : "circle"}
                  className={cn("h-full! w-full!", grid && "rounded-[var(--mp-radius-surface)]")}
                  fallback={<User size="1rem" />}
                />
                {char.hasOnboarding && (
                  <OnboardingMarker label={localizeUi("ui.characters.onboarding.hasOnboarding")} />
                )}
                {isFavorite && (
                  <div
                    aria-hidden="true"
                    data-character-favorite-indicator="panel"
                    className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--background)] text-[var(--marinara-chat-chrome-accent)] shadow-sm ring-1 ring-[var(--border)]"
                  >
                    <Star size="0.625rem" className="fill-current" />
                  </div>
                )}
              </div>

              {/* Info */}
              <div
                className={cn(
                  "min-w-0 flex-1",
                  grid && "px-2 pb-2",
                  !selectionMode && !grid && "pr-0 max-md:pr-36 [@media(pointer:coarse)]:pr-11!",
                )}
              >
                <div
                  data-character-row-name
                  className={cn(
                    "w-fit max-w-full truncate",
                    grid ? "text-[0.8125rem] font-semibold" : "text-sm font-medium",
                  )}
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
                  <div className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">{charTitle}</div>
                )}
                {grid && (
                  <div className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                    {[charTags[0], formatEstimatedTokens(tokenEstimate, localizeUi)].filter(Boolean).join(" · ")}
                  </div>
                )}
                <CharacterRowDetails
                  hidden={grid}
                  tokens={tokenEstimate}
                  creatorLine={getCharacterCreatorLine(char)}
                  tags={charTags}
                  onTag={toggleIncludedTag}
                />
              </div>

              {!selectionMode && !grid && (
                <LibraryRowActions data-character-row-actions className={ROW_ACTIONS_CLASS}>
                  <ChatResourceActionButton
                    payload={{ version: 1, kind: "character", ids: [char.id], label: charName }}
                    size="row"
                    className="mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                    iconClassName="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5"
                  />
                  <IconButton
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
                    className="mari-character-row-action flex w-7 items-center justify-center max-md:w-6"
                    label={localizeUi("ui.presets.sectionstab.duplicate")}
                  >
                    <Copy className="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5" />
                  </IconButton>
                  <LibraryDeleteButton
                    label={localizeUi("lorebook.editor.batch.delete")}
                    onDelete={async () => {
                      deleteWithUndo(char.id, char.parsed?.name ?? "", () => deleteCharacter.mutateAsync(char.id));
                    }}
                  />
                  <IconButton
                    data-row-chat=""
                    onClick={(e) => {
                      e.stopPropagation();
                      openModal("start-character-chat", {
                        characterId: char.id,
                        characterName: charName,
                      });
                    }}
                    className="mari-character-row-action flex w-7 items-center justify-center border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)] max-md:w-6"
                    label={localizeUi("ui.panels.characterspanel.startNewChatWithValue1", {
                      value1: charName,
                    })}
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0 max-md:h-3 max-md:w-3" />
                  </IconButton>
                </LibraryRowActions>
              )}
            </div>
          );
        }}
      />

      {selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedCharacterIds.size}
          allSelected={characters.length > 0 && characters.every((char) => selectedCharacterIds.has(char.id))}
          onToggleSelectAll={() => {
            if (characters.length > 0 && characters.every((char) => selectedCharacterIds.has(char.id))) {
              setSelectedCharacterIds(new Set());
            } else {
              setSelectedCharacterIds(new Set(characters.map((char) => char.id)));
            }
          }}
          secondaryActions={
            <>
              <Button
                onClick={() => void handleMoveSelected()}
                disabled={selectedCharacterIds.size === 0 || parsedGroups.length === 0 || movingSelected}
                className="flex-1 px-3 py-2 text-xs"
                title={localizeUi("lorebook.editor.batch.move")}
              >
                <FolderInput size="0.75rem" />
                {localizeUi("lorebook.editor.batch.move")}
              </Button>
              <Button
                onClick={() => setBulkTagsOpen(true)}
                disabled={selectedCharacterIds.size === 0}
                className="flex-1 px-3 py-2 text-xs"
              >
                <Tag size="0.75rem" />
                {localizeUi("characters.bulkTags.actionShort")}
              </Button>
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
        exportEmpty={false}
        renderExportPicker={({ selectedIds, toggleId, pickGroup, setSelectedIds }) => (
          <CharacterExportPicker
            kind="character"
            selectedIds={selectedIds}
            toggleId={toggleId}
            pickGroup={pickGroup}
            setSelectedIds={setSelectedIds}
          />
        )}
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
      {characterContextMenu.menu && (
        <ContextMenu
          x={characterContextMenu.menu.x}
          y={characterContextMenu.menu.y}
          targetDocument={characterContextMenu.menu.targetDocument}
          title={characterContextMenu.menu.data.name}
          onClose={characterContextMenu.close}
          items={buildCharacterMenuItems(characterContextMenu.menu.data)}
        />
      )}
    </div>
  );
}
