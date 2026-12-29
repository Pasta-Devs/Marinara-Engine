import { LibrarySectionHeader } from "../ui/LibrarySectionHeader";
import { insertLibraryItems } from "../../lib/library-order";
import { SearchInput } from "../ui/SearchInput";
import { Tabs } from "../ui/Tabs";
import { COARSE_POINTER_QUERY, PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { useHeaderMenu } from "./use-header-menu";
import { requestCloseAllSurfaces } from "../../lib/back-layers";
import { librarySortOptions } from "../../lib/library-sort-options";
import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { hasEditorLeaveHandler } from "../../lib/editor-leave";
import {
  Upload,
  Pencil,
  ChevronLeft,
  MessageSquare,
  MessageSquareText,
  Trash2,
  Plus,
  Check,
  GitBranch,
  AlertTriangle,
  X,
  Circle,
  Moon,
  MinusCircle,
  FolderPlus,
  ChevronDown,
  CheckSquare,
  Square as SquareIcon,
  ArrowUpDown,
  MoreHorizontal,
  Loader2,
  PhoneIncoming,
  CalendarClock,
  TextSearch,
  Activity,
  FolderInput,
  SlidersHorizontal,
} from "lucide-react";
import { openActivityOverview, openGlobalSearch } from "../../lib/chat-insights";
import {
  useUpdateChat,
  useExportChat,
  useBulkExportChats,
  useChats,
  useCreateChat,
  useDeleteChat,
  useDeleteChatGroup,
  usePrefetchChatMessages,
} from "../../hooks/use-chats";
import { useChatPresets, useApplyChatPreset } from "../../hooks/use-chat-presets";
import { useConnections } from "../../hooks/use-connections";
import {
  useChatFolders,
  useCreateFolder,
  useUpdateFolder,
  useDeleteFolder,
  useReorderFolders,
  useMoveChat,
} from "../../hooks/use-chat-folders";
import { useCharacterSummaries } from "../../hooks/use-characters";
import { handleFolderRenameKeyDown, useFolderRenameGesture } from "../../hooks/use-folder-rename-gesture";
import { useChatStore } from "../../stores/chat.store";
import {
  confirmNonEmptyFolderDelete,
  promptFolderParent,
  promptMoveToFolder,
  promptNewFolderName,
  promptNewSubfolderName,
  showConfirmDialog,
  showConfirmWithOptionDialog,
  showPromptDialog,
} from "../../lib/app-dialogs";
import { folderTree, MAX_FOLDER_DEPTH, nestFolders, withFolderDescendants } from "../../lib/folder-tree";
import {
  isEditorFloating,
  isMobileShellViewport,
  selectSidebarShown,
  useUIStore,
  type UserStatus,
} from "../../stores/ui.store";
import { cn } from "../../lib/utils";
import { chatBackgroundMetadataToUrl } from "../../lib/backgrounds";
import { formatRelativeContact } from "../../lib/relative-time";
import { ChatRowPeek } from "./ChatRowPeek";
import { Avatar } from "../ui/Avatar";
import { Fragment, lazy, Suspense, useState, useCallback, useContext, useMemo, useRef, useEffect } from "react";
import { floatFromSidebar, sidebarPullFor, usePanelFloatAvailable } from "./PanelFloatHost";
import { PanelInWindowContext } from "./panel-layout";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { usePresenceClock } from "../../hooks/use-presence-clock";
import { useDismiss } from "../../hooks/use-dismiss";
import { usePanelKeyboardFocus } from "./use-panel-keyboard-focus";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { PanelErrorState, PanelListSkeleton } from "../ui/PanelStates";
import { EmptyState } from "../ui/EmptyState";
import { Select } from "../ui/Select";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { ImportFileModal, type ImportFileResult } from "../modals/ImportFileModal";
import { ImportExportModal } from "../modals/ImportExportModal";
import { formatZipReadError, isZipFile, readFilesFromZip } from "../../lib/read-zip-text";
import type { LibraryFolder } from "../../hooks/use-library-folders";
import { toast } from "sonner";
import {
  BACKGROUND_THUMBNAIL_WIDTH,
  folderAncestorIds,
  folderParents,
  includesTextForMatch,
  normalizeAvatarCrop,
  normalizeTextForMatch,
  type AvatarCrop,
  type Chat,
  type ChatFolder,
  type ChatMode,
  type ChatPreset,
  type ConversationPresenceStatus,
} from "@marinara-engine/shared";
import { resolveLiveConversationStatus } from "../../lib/conversation-presence-status";
import { Modal } from "../ui/Modal";
import { SHEET_CHOICE_GROUP_CLASS, SHEET_CHOICE_ROW_CLASS } from "../ui/neutral-surface-styles";
import { Reorder } from "framer-motion";
import { parseChatMetadata, getChatDisplayName, normalizeChatCharacterIds } from "../../lib/chat-display";
import { buildChatBranchRows, hasChatBranchLineage, type BranchTreeRow } from "../../lib/chat-branch-tree";
import {
  compareChatsByActivityDesc,
  compareChatsByCreatedAtAsc,
  compareChatsByCreatedAtDesc,
  getChatActivityTime,
} from "../../lib/chat-recency";
import { sortPanelFolders } from "../../lib/panel-sort";
import { getCurrentGameGroupRepresentative } from "../../lib/game-session-resolution";
import { TagFilterActiveChips, TagFilterPicker } from "../ui/TagFilterPicker";
import { matchesTagFilter, type TagMatchMode } from "../../lib/tag-filter";
import { api } from "../../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import { describeChatImportNotes, type STChatImportNote } from "../../lib/st-import-report";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { PickerWindow } from "../ui/PickerWindow";
import { PickerFolderList } from "../ui/PickerFolderList";
import { useProfilePickerItems } from "../chat/ProfilePickerField";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { HelpTooltip } from "../ui/HelpTooltip";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { PersonalExtensionContributionSlot } from "../extensions/PersonalExtensionContributionSlot";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { activateRowFromKey } from "../../lib/activate-row-from-key";
import { introductionMakesChat } from "../../lib/ai-introduction-state";
import { Spinner } from "../ui/Spinner";
import { LibraryDeleteButton, LibraryRowActions } from "../ui/LibraryRowActions";
import { FolderCount, FolderFaces, FolderTile, LibraryFolderActions } from "../ui/LibraryFolderHeader";
import { Button, IconButton } from "../ui/Button";
import { useContextMenu } from "../../hooks/use-context-menu";
import { useHomeFeed } from "../../hooks/use-home-feed";
import { handleMenuKeyDown, MenuItems } from "../ui/Popover";
import { Input } from "../ui/Input";

// Opened from a menu only, so it loads on first use instead of weighing on the AppShell chunk.
const CharacterScheduleManagerModal = lazy(async () => ({
  default: (await import("../chat/CharacterScheduleManagerModal")).CharacterScheduleManagerModal,
}));

type ChatSortOption = "custom" | "recent" | "newest" | "oldest" | "name-asc" | "name-desc";

/** One row of the list: the chat, plus its branches when the group has recorded lineage. */
type ChatListEntry = {
  chat: Chat;
  branchCount: number;
  branchRows?: BranchTreeRow<Chat>[];
};
const CONVERSATION_STATUS_PRIORITY: Record<ConversationPresenceStatus, number> = {
  online: 0,
  idle: 1,
  offline: 2,
  dnd: 3,
};

const CONVERSATION_STATUS_DOT_CLASS: Record<ConversationPresenceStatus, string> = {
  online: "bg-green-500",
  idle: "bg-yellow-500",
  offline: "bg-gray-400",
  dnd: "bg-red-500",
};

function asConversationStatus(value: unknown): ConversationPresenceStatus | undefined {
  return value === "online" || value === "idle" || value === "dnd" || value === "offline" ? value : undefined;
}

function conversationStatusDotClass(status?: string) {
  return CONVERSATION_STATUS_DOT_CLASS[asConversationStatus(status) ?? "online"];
}

function getConversationPresenceState(
  chatMode: ChatMode,
  chatMetadata: Chat["metadata"],
  charIds: string[],
  charLookup: Map<string, { name: string; conversationStatus?: string }>,
  presenceNow: Date,
): Map<string, ConversationPresenceStatus> {
  if (chatMode !== "conversation") {
    return new Map<string, ConversationPresenceStatus>();
  }

  const convoMeta = parseChatMetadata(chatMetadata);
  const chatCharStatuses = convoMeta?.conversationCharacterStatuses as Record<string, { status?: unknown }> | undefined;
  const conversationStatuses: Array<{
    id: string;
    status: ConversationPresenceStatus;
  }> = [];

  for (const id of charIds) {
    const base = charLookup.get(id);
    if (!base) continue;

    const live = resolveLiveConversationStatus(convoMeta, id, presenceNow);
    const snapshot = chatCharStatuses?.[id];
    conversationStatuses.push({
      id,
      status:
        live?.status ??
        asConversationStatus(snapshot?.status) ??
        asConversationStatus(base.conversationStatus) ??
        "online",
    });
  }

  return new Map(conversationStatuses.map(({ id, status }) => [id, status] as const));
}

function getChatTags(chat: Pick<Chat, "metadata">): string[] {
  return Array.isArray(chat.metadata?.tags)
    ? chat.metadata.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0)
    : [];
}

function toSearchText(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

const MODE_CONFIG: Record<
  string,
  {
    icon: React.ReactNode;
    label: string;
    shortLabel: string;
    description: string;
    logoModeClass: string;
    comingSoon?: boolean;
  }
> = {
  conversation: {
    icon: <ChatModeIcon mode="conversation" size="0.875rem" className="mari-rgb-static-icon" />,
    label: "Conversation",
    shortLabel: "CONVO",
    description: "A straightforward AI conversation — no roleplay elements.",
    logoModeClass: "mari-chat-logo-mode--conversation",
  },
  roleplay: {
    icon: <ChatModeIcon mode="roleplay" size="0.875rem" className="mari-rgb-static-icon" />,
    label: "Roleplay",
    shortLabel: "RP",
    description: "Immersive roleplay with characters, game state tracking, and world simulation.",
    logoModeClass: "mari-chat-logo-mode--roleplay",
  },
  game: {
    icon: <ChatModeIcon mode="game" size="0.875rem" className="mari-rgb-static-icon" />,
    label: "Game",
    shortLabel: "GM",
    description: "AI-managed singleplayer RPG with a Game Master, party, dice, maps, and quests.",
    logoModeClass: "mari-chat-logo-mode--game",
  },
};

function ChatSidebarTitleIcon() {
  return (
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[linear-gradient(135deg,#4de5dd_0%,#eb8951_52%,#e15c8c_100%)] text-white shadow-sm">
      <MessageSquareText size="0.875rem" strokeWidth={2.35} />
    </div>
  );
}

export function ChatSidebar() {
  const chatRowMenu = useContextMenu<{ name: string; items: ContextMenuItem[] }>();
  // ponytail: the Home feed carries only recent chats' last messages; older rows show none until the list sends them.
  const homeFeed = useHomeFeed();
  const latestByChatId = new Map(
    (homeFeed.data?.recentChats ?? []).map((entry) => [entry.chat.id, entry.latestMessage?.content ?? ""]),
  );
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const { data: chats, isError: chatsError, isLoading, isFetching, refetch: refetchChats } = useChats();
  const { data: connections } = useConnections();
  const createChat = useCreateChat();
  const prefetchChatMessages = usePrefetchChatMessages();
  const { data: chatPresetsData } = useChatPresets();
  const applyChatPreset = useApplyChatPreset();
  const deleteChat = useDeleteChat();
  const deleteChatGroup = useDeleteChatGroup();
  const bulkExportChats = useBulkExportChats();
  const activeChatId = useChatStore((s) => s.activeChatId);
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  // Liveness signals for the rows. All three are already maintained per-chat by the store,
  // so a backgrounded chat can show what it is doing without any extra fetching.
  // `inputDrafts` writes are debounced (ConversationInput handleInput), so subscribing to
  // the whole Map does not re-render the list on every keystroke.
  // Not `streamingChatId` — that one is recomputed for the newly active chat on every
  // switch (chat.store setActiveChatId), so it goes null the moment you navigate away from
  // a generating chat. `abortControllers` is the per-chat truth and is what that same code
  // reads to decide whether a generation is live.
  const abortControllers = useChatStore((s) => s.abortControllers);
  const perChatTyping = useChatStore((s) => s.perChatTyping);
  const inputDrafts = useChatStore((s) => s.inputDrafts);
  const chatNotifications = useChatStore((s) => s.chatNotifications);
  const chatListRef = useRef<HTMLDivElement>(null);
  // One interval for the whole list: a 60s-cadence clock so schedule/override-derived
  // status dots refresh when time alone changes them, without per-row timers.
  const presenceNow = usePresenceClock();
  const chatListBackgrounds = useUIStore((s) => s.chatListBackgrounds);
  const hasAnyDetailOpen = useUIStore((s) => s.hasAnyDetailOpen);
  const editorDirty = useUIStore((s) => s.editorDirty);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const sidebarIsOpen = useUIStore(selectSidebarShown);
  // In its floating window the window's header stands in for this one (#10065).
  const inWindow = useContext(PanelInWindowContext);
  const floatAvailable = usePanelFloatAvailable();
  const phone = useMatchMedia(PHONE_LAYOUT_QUERY);
  const headerMenu = useHeaderMenu(
    floatAvailable ? localizeUi("ui.layout.panelFloat.float", { panel: localize("Chats") }) : null,
    () => floatFromSidebar("chats"),
  );
  const sidebarNavRef = useRef<HTMLElement>(null);
  const closeSidebarByHand = useCallback(() => setSidebarOpen(false), [setSidebarOpen]);
  const sidebarKeyboard = usePanelKeyboardFocus({
    open: sidebarIsOpen,
    containerRef: sidebarNavRef,
    // On a phone Chats is a row of the top bar's More menu, so focus goes back to More.
    toggleSelector: '[data-component="TopBar"] [data-tour="sidebar-toggle"], [data-topbar-more]',
    onClose: closeSidebarByHand,
  });
  const chatModeShortcutRequest = useUIStore((s) => s.chatModeShortcutRequest);
  const setPendingNewChatMode = useChatStore((s) => s.setPendingNewChatMode);

  // Folder hooks
  const { data: folders, isPending: foldersPending } = useChatFolders();
  const createFolderMut = useCreateFolder();
  const updateFolderMut = useUpdateFolder();
  // Stable across renders, unlike the mutation object itself — safe as an effect dep.
  const mutateFolder = updateFolderMut.mutate;
  const deleteFolderMut = useDeleteFolder();
  const reorderFoldersMut = useReorderFolders();
  const moveChatMut = useMoveChat();
  const renameChatMut = useUpdateChat();
  const exportChat = useExportChat();

  const [searchQuery, setSearchQuery] = useState("");
  const manualOrder = useLibraryOrder("chat");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  const [sort, setSort] = useState<ChatSortOption>("recent");
  const [includedTags, setIncludedTags] = useState<string[]>([]);
  const [excludedTags, setExcludedTags] = useState<string[]>([]);
  const [tagMode, setTagMode] = useState<TagMatchMode>("all");
  const [activeTab, setModeTab] = useState<"conversation" | "roleplay" | "game">("conversation");
  // The All, Unread and Drafts chips list chats of every mode; a mode chip clears them.
  const [scope, setScope] = useState<"all" | "unread" | "drafts" | null>("all");
  const view = scope ?? activeTab;
  const setActiveTab = useCallback((tab: "conversation" | "roleplay" | "game") => {
    setScope(null);
    setModeTab(tab);
  }, []);
  const coarsePointer = useMatchMedia(COARSE_POINTER_QUERY);
  const swipeTipDismissed = useUIStore((s) => s.rowSwipeTipDismissed);
  const dismissSwipeTip = useUIStore((s) => s.dismissRowSwipeTip);
  const [newFolderMenu, setNewFolderMenu] = useState<{ x: number; y: number; doc: Document } | null>(null);
  const [newChatMenu, setNewChatMenu] = useState<{ x: number; y: number; doc: Document } | null>(null);
  const [scheduleManagerOpen, setScheduleManagerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    chatId: string;
    chatName: string;
    groupId: string | null;
    branchCount: number;
  } | null>(null);

  // Which branch groups are open. Component-local per the client state rules: a view toggle does not
  // earn a store field or a server round trip. ponytail: it resets on remount; upgrade path is a
  // ui.store field if someone asks for it to stick.
  const [expandedBranchGroups, setExpandedBranchGroups] = useState<Set<string>>(new Set());

  const [draggedChatId, setDraggedChatId] = useState<string | null>(null);
  const [isRootDropTarget, setIsRootDropTarget] = useState(false);
  const suppressTouchDragClickRef = useRef(false);

  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedChatIds, setSelectedChatIds] = useState<Set<string>>(new Set());
  const [isImportingChat, setIsImportingChat] = useState(false);

  const toggleSelectChat = useCallback((chatId: string) => {
    setSelectedChatIds((prev) => {
      const next = new Set(prev);
      if (next.has(chatId)) next.delete(chatId);
      else next.add(chatId);
      return next;
    });
  }, []);

  const multiSelectSessionRef = useRef(0);

  const exitMultiSelect = useCallback(() => {
    multiSelectSessionRef.current += 1;
    setMultiSelectMode(false);
    setSelectedChatIds(new Set());
  }, []);

  // The list keeps one instance and pauses while hidden (PanelHome, #10065); its effects run again when it shows, so
  // a request is applied once, not on every return.
  const handledShortcutRef = useRef<typeof chatModeShortcutRequest>(null);
  useEffect(() => {
    if (!chatModeShortcutRequest || handledShortcutRef.current === chatModeShortcutRequest) return;
    handledShortcutRef.current = chatModeShortcutRequest;
    setActiveTab(chatModeShortcutRequest.mode);
    setSearchQuery("");
    setIncludedTags([]);
    setExcludedTags([]);
    exitMultiSelect();
  }, [chatModeShortcutRequest, exitMultiSelect, setActiveTab]);

  // Exit multi-select when switching tabs: an actual switch, not the list showing again (PanelHome, #10065).
  const shownTabRef = useRef(view);
  useEffect(() => {
    if (shownTabRef.current === view) return;
    shownTabRef.current = view;
    exitMultiSelect();
    setIncludedTags([]);
    setExcludedTags([]);
  }, [view, exitMultiSelect]);

  const modeChats = useMemo(
    () =>
      (chats ?? []).filter((chat) => {
        if (chat.mode === "conversation" && chat.metadata?.gameId) return false;
        if (scope === "unread") return (unreadCounts.get(chat.id) ?? 0) > 0;
        if (scope === "drafts") return Boolean(inputDrafts.get(chat.id)?.trim());
        return scope === "all" || chat.mode === activeTab;
      }),
    [chats, activeTab, scope, unreadCounts, inputDrafts],
  );
  const sidebarCharacterIds = useMemo(() => {
    const ids = new Set<string>();
    for (const chat of chats ?? []) {
      for (const id of normalizeChatCharacterIds((chat as { characterIds?: unknown }).characterIds)) ids.add(id);
    }
    return Array.from(ids);
  }, [chats]);
  const { data: characterSummaries } = useCharacterSummaries(sidebarCharacterIds);

  // Build character lookup: id → { name, avatarUrl, avatarCrop, conversationStatus }
  const charLookup = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        avatarUrl: string | null;
        avatarCrop?: AvatarCrop | null;
        conversationStatus?: string;
      }
    >();
    if (!characterSummaries) return map;
    for (const character of characterSummaries) {
      map.set(character.id, {
        name: character.name,
        avatarUrl: character.avatarUrl,
        avatarCrop: normalizeAvatarCrop(character.avatarCrop),
        conversationStatus: character.conversationStatus,
      });
    }
    return map;
  }, [characterSummaries]);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    for (const chat of modeChats) {
      for (const tag of getChatTags(chat)) tags.add(tag);
    }
    return [...tags].sort((a, b) => a.localeCompare(b));
  }, [modeChats]);

  useEffect(() => {
    const tagSet = new Set(allTags);
    setIncludedTags((prev) => {
      const next = prev.filter((tag) => tagSet.has(tag));
      return next.length === prev.length ? prev : next;
    });
    setExcludedTags((prev) => {
      const next = prev.filter((tag) => tagSet.has(tag));
      return next.length === prev.length ? prev : next;
    });
  }, [allTags]);

  const hasTagFilter = includedTags.length > 0 || excludedTags.length > 0;

  const filtered = useMemo(() => {
    const query = normalizeTextForMatch(searchQuery);

    return modeChats.filter((chat) => {
      const tags = getChatTags(chat);
      if (hasTagFilter && !matchesTagFilter(tags, includedTags, excludedTags, tagMode)) return false;
      if (!query) return true;

      const characterNames = normalizeChatCharacterIds((chat as { characterIds?: unknown }).characterIds)
        .map((characterId) => charLookup.get(characterId)?.name ?? "")
        .filter(Boolean);

      // A branch is labelled by its own display name, but the thread name is still what someone may
      // remember, so both match.
      const names = [toSearchText(chat.name), toSearchText(getChatDisplayName(chat))];
      return (
        names.some((name) => includesTextForMatch(name, query)) ||
        tags.some((tag) => includesTextForMatch(tag, query)) ||
        characterNames.some((name) => includesTextForMatch(name, query))
      );
    });
  }, [modeChats, searchQuery, hasTagFilter, includedTags, excludedTags, tagMode, charLookup]);

  // Branch trees
  // A group's branches already know their parents (metadata.branchParentChatId), so this only decides
  // which groups get a tree. A group with no recorded lineage keeps today's single row and count:
  // inventing a parent there would be a lie about the data.
  const branchTreesByGroup = useMemo(() => {
    const members = new Map<string, Chat[]>();
    for (const chat of chats ?? []) {
      if (!chat.groupId) continue;
      const group = members.get(chat.groupId);
      if (group) group.push(chat);
      else members.set(chat.groupId, [chat]);
    }
    const trees = new Map<string, BranchTreeRow<Chat>[]>();
    for (const [groupId, groupChats] of members) {
      // Game groups are numbered sessions, not branches. Their row has to stay the session the mode
      // resolver picks (getCurrentGameGroupRepresentative), which a lineage-rooted tree would demote
      // to the group's eldest, so those groups keep today's single row and count.
      if (groupChats.length < 2 || groupChats.some((member) => member.mode === "game")) continue;
      if (!hasChatBranchLineage(groupChats)) continue;
      // Siblings follow the list's own recency order, so a busy branch floats up inside its level.
      trees.set(groupId, buildChatBranchRows(groupChats, compareChatsByActivityDesc));
    }
    return trees;
  }, [chats]);

  const toggleBranchGroup = useCallback((groupId: string) => {
    setExpandedBranchGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  // Collapse chats that share a groupId into one entry
  const displayChats = useMemo(() => {
    if (!filtered) return [];

    // Total group sizes from unfiltered chats (for accurate branch count)
    const totalGroupSizes = new Map<string, number>();
    if (chats) {
      for (const chat of chats) {
        if (chat.groupId) {
          totalGroupSizes.set(chat.groupId, (totalGroupSizes.get(chat.groupId) ?? 0) + 1);
        }
      }
    }

    const sorted = [...filtered].sort((a, b) => {
      switch (sort) {
        case "oldest":
          return compareChatsByCreatedAtAsc(a, b);
        case "name-asc":
          return toSearchText(a.name).localeCompare(toSearchText(b.name));
        case "name-desc":
          return toSearchText(b.name).localeCompare(toSearchText(a.name));
        case "newest":
          return compareChatsByCreatedAtDesc(a, b);
        case "recent":
        default:
          return compareChatsByActivityDesc(a, b);
      }
    });

    const seenGroups = new Set<string>();
    const result: ChatListEntry[] = [];

    for (const chat of sorted) {
      if (chat.groupId) {
        if (seenGroups.has(chat.groupId)) continue;
        seenGroups.add(chat.groupId);
        // Root the row on the group's lineage root when there is one, so the tree does not re-root
        // itself every time a different branch is the one most recently spoken to.
        const branchRows = branchTreesByGroup.get(chat.groupId);
        result.push({
          chat: branchRows?.[0]?.chat ?? getCurrentGameGroupRepresentative(chat, chats ?? filtered),
          branchCount: totalGroupSizes.get(chat.groupId) ?? 1,
          branchRows,
        });
      } else {
        result.push({ chat, branchCount: 1 });
      }
    }

    return orderLibraryItems(result, (entry) => entry.chat.groupId ?? entry.chat.id);
  }, [chats, filtered, sort, orderLibraryItems, branchTreesByGroup]);

  // Detect if active chat belongs to a group so its group row highlights and stays mounted.
  const activeChat = chats?.find((c) => c.id === activeChatId);
  const activeGroupId = activeChat?.groupId ?? null;

  // A branch that becomes active (branch switch, notification, reload) has to be visible: open its
  // group, or the list highlights a row that is not rendered at all. Once per activation only — a
  // background refetch rebuilds branchTreesByGroup, and re-expanding then would reopen a group the
  // user had just collapsed.
  const autoExpandedBranchChatRef = useRef<string | null>(null);
  useEffect(() => {
    const groupId = activeChat?.groupId;
    if (!activeChatId || !groupId) return;
    if (autoExpandedBranchChatRef.current === activeChatId) return;
    const branchRows = branchTreesByGroup.get(groupId);
    if (!branchRows?.some((row) => row.chat.id === activeChatId && row.depth > 0)) return;
    // Mark only once the branch is known to be nested, so a list that is still loading gets retried.
    autoExpandedBranchChatRef.current = activeChatId;
    setExpandedBranchGroups((previous) => (previous.has(groupId) ? previous : new Set(previous).add(groupId)));
  }, [activeChatId, activeChat?.groupId, branchTreesByGroup]);

  // Folder grouping
  const modeFolders = useMemo(() => {
    const list = sortPanelFolders(
      (folders ?? []).filter((f) => scope === "all" || (!scope && f.mode === activeTab)),
      sort === "recent" ? "name-asc" : sort,
    );
    if (sort !== "recent") return list;
    const ownActivity = new Map(list.map((folder) => [folder.id, getChatActivityTime(folder)]));
    for (const chat of modeChats) {
      if (chat.folderId)
        ownActivity.set(chat.folderId, Math.max(ownActivity.get(chat.folderId) ?? 0, getChatActivityTime(chat)));
    }
    // A folder ranks with the chats of its subfolders too (#10402).
    const activity = new Map(
      list.map((folder) => [
        folder.id,
        Math.max(...[...withFolderDescendants(list, [folder.id])].map((id) => ownActivity.get(id) ?? 0)),
      ]),
    );
    return list.sort((a, b) => activity.get(b.id)! - activity.get(a.id)!);
  }, [folders, activeTab, scope, sort, modeChats]);

  const { unfiledChats, folderChatsMap } = useMemo(() => {
    if (!displayChats.length)
      return { unfiledChats: displayChats, folderChatsMap: new Map<string, typeof displayChats>() };
    const unfiled: typeof displayChats = [];
    const map = new Map<string, typeof displayChats>();
    for (const entry of displayChats) {
      const fid = scope && scope !== "all" ? null : entry.chat.folderId;
      if (!fid) {
        unfiled.push(entry);
        continue;
      }
      if (!map.has(fid)) map.set(fid, []);
      map.get(fid)!.push(entry);
    }
    return { unfiledChats: unfiled, folderChatsMap: map };
  }, [displayChats, scope]);
  const folderChatCounts = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const chat of modeChats) {
      const folderId = chat.folderId;
      if (!folderId) continue;
      const key = chat.groupId ?? chat.id;
      const ids = map.get(folderId) ?? new Set<string>();
      ids.add(key);
      map.set(folderId, ids);
    }
    return new Map(Array.from(map, ([folderId, ids]) => [folderId, ids.size]));
  }, [modeChats]);
  const chatListFilterActive = searchQuery.trim().length > 0 || hasTagFilter;

  const [localFolderOrder, setLocalFolderOrder] = useState<string[]>([]);
  useEffect(() => {
    setLocalFolderOrder(
      sortPanelFolders(
        (folders ?? []).filter((f) => scope === "all" || (!scope && f.mode === activeTab)),
        "custom",
      ).map((f) => f.id),
    );
  }, [folders, activeTab, scope]);
  const folderOrder = sort === "custom" ? localFolderOrder : modeFolders.map((folder) => folder.id);
  // Nested folders (#10402): the tab's folders as a tree, siblings at every level in the list's folder order.
  const chatFolderTree = useMemo(() => {
    const byId = new Map(modeFolders.map((folder) => [folder.id, folder]));
    return folderTree(folderOrder.flatMap((id) => byId.get(id) ?? []));
  }, [modeFolders, folderOrder]);
  // The chats each folder shows, counted with its subfolders': a folder with a match anywhere inside stays.
  const folderShownCounts = useMemo(
    () =>
      new Map(
        modeFolders.map((folder) => [
          folder.id,
          [...chatFolderTree.subtreeOf(folder.id)].reduce((sum, id) => sum + (folderChatsMap.get(id)?.length ?? 0), 0),
        ]),
      ),
    [modeFolders, chatFolderTree, folderChatsMap],
  );

  // Unread counts and bubbles come from the server's list in AppShell (useChatUnreadHydration, #10065).

  // Sync sidebar tab + folder with the currently active chat
  // Covers: recent-chat clicks, page refresh, connected-chat switch,
  // scene navigation, notification bubbles, branch switch, import, etc.
  //
  // Uses a structured ref so each concern (tab, folder, scroll) resolves
  // independently — folder expansion retries when folders load late, and
  // scroll waits until both tab and folder are settled.
  const syncRef = useRef<{
    chatId: string | null;
    tabSynced: boolean;
    folderSynced: boolean;
    /** Folders we already asked to expand — the mutation is in flight, don't ask again. */
    expandRequestedFolderIds: Set<string>;
    /** The active chat's row still has to be scrolled into view. Survives re-runs, which cancel the timer. */
    scrollPending: boolean;
  }>({
    chatId: null,
    tabSynced: false,
    folderSynced: false,
    expandRequestedFolderIds: new Set(),
    scrollPending: false,
  });
  // When true the next sync skips clearing the search query — set by
  // the sidebar's own click handler so clicking a search result doesn't
  // wipe the filter the user is actively browsing.
  const internalNavRef = useRef(false);
  useEffect(() => {
    if (!activeChatId || !chats?.length) return;

    const chat = chats.find((c) => c.id === activeChatId);
    if (!chat) return;

    const s = syncRef.current;
    const isNewChat = s.chatId !== activeChatId;

    if (isNewChat) {
      s.chatId = activeChatId;
      s.tabSynced = false;
      s.folderSynced = false;
      s.expandRequestedFolderIds = new Set();
    }

    // 1. Tab sync — once per chat switch
    if (!s.tabSynced) {
      const chatMode = chat.mode;
      if (chatMode === "conversation" || chatMode === "roleplay" || chatMode === "game") {
        setModeTab(chatMode);
      }
      // Clear search so the active chat isn't hidden by a stale filter.
      // Skip when the navigation originated from a sidebar click (the
      // user is actively browsing search results and shouldn't lose them).
      if (!internalNavRef.current) {
        setSearchQuery("");
        setIncludedTags([]);
        setExcludedTags([]);
      }
      internalNavRef.current = false;
      s.tabSynced = true;
      s.scrollPending = true;
    }

    // 2. Folder expansion — waits for folders data; if the folder is
    //    collapsed we fire a mutation and stay !folderSynced so the effect
    //    re-runs after the query delivers the expanded state.
    if (!s.folderSynced) {
      if (!chat.folderId) {
        // The folders sit above the unfiled chats: scrolled before they arrive, the row ends up below the view.
        if (!foldersPending) s.folderSynced = true;
      } else if (folders) {
        // A chat in a subfolder needs every folder above it open too (#10402).
        const collapsed = [chat.folderId, ...folderAncestorIds(folderParents(folders), chat.folderId)].filter(
          (id) => folders.find((f) => f.id === id)?.collapsed,
        );
        if (collapsed.length > 0) {
          // Once per folder: this effect re-runs on every render (the mutation object
          // identity changes), and mutating re-renders — firing again here is an
          // infinite update loop (React #185) until the folders query comes back.
          for (const id of collapsed) {
            if (s.expandRequestedFolderIds.has(id)) continue;
            s.expandRequestedFolderIds.add(id);
            mutateFolder({ id, collapsed: false });
          }
          // folderSynced stays false — re-runs after query invalidation
        } else {
          s.folderSynced = true;
          s.scrollPending = true;
        }
      }
      // else: folders not loaded yet — effect re-runs when they arrive
    }

    // 3. Scroll active chat row into view once both tab + folder are settled.
    //    Chats or folders landing re-run this and cancel the timer; the pending flag schedules it again.
    if (s.scrollPending && s.tabSynced && s.folderSynced) {
      const timer = setTimeout(() => {
        s.scrollPending = false;
        // Look in the list: the chat's composer carries the same data-chat-id and comes first in the page.
        const el = chatListRef.current?.querySelector(`[data-chat-id="${activeChatId}"]`);
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [activeChatId, chats, folders, foldersPending, mutateFolder, setActiveTab]);

  const handleNewChat = useCallback(
    (mode: ChatMode) => {
      if (createChat.isPending) return;
      const connectionRows = ((connections ?? []) as Array<{ id: string }>).filter((connection) => !!connection.id);
      if (connectionRows.length === 0 && !introductionMakesChat(useUIStore.getState().aiIntroduction)) {
        setPendingNewChatMode(mode, "sidebar");
        if (isMobileShellViewport()) setSidebarOpen(false);
        return;
      }

      // Close any open detail editors so the chat area is visible. A floating one stays over it (#10447) and
      // forgets where it would go back to once the new chat opens.
      if (hasAnyDetailOpen() && !isEditorFloating(useUIStore.getState(), isMobileShellViewport())) {
        useUIStore.getState().revealChat();
      }
      // Resolve the user's starred default settings profile for this mode.
      const presets = chatPresetsData ?? [];
      const presetMode: ChatMode | null = mode === "conversation" || mode === "roleplay" ? mode : null;
      const starred = presetMode
        ? (presets.find((p) => p.mode === presetMode && p.isActive && !p.isDefault) ?? null)
        : null;
      createChat.mutate(
        {
          name: `New ${MODE_CONFIG[mode]?.label ?? mode}`,
          mode,
          characterIds: [],
          connectionId: starred?.settings.connectionId ?? undefined,
          promptPresetId: starred?.settings.promptPresetId ?? undefined,
        },
        {
          onSuccess: async (chat) => {
            const ui = useUIStore.getState();
            const chatBefore = useChatStore.getState().activeChatId;
            if (ui.hasAnyDetailOpen()) {
              // Floating, the editor stays over the new chat. Docked back to a full page while the chat was being
              // created, it closes behind the unsaved-changes guard like any other.
              if (isEditorFloating(ui, isMobileShellViewport())) ui.revealChat();
              // Kept editing: the new chat stays in the list, unopened, and nothing queues behind the editor.
              else if (!(await requestCloseAllSurfaces())) return;
              // Another chat picked while the editor saved is the newer choice: the new one stays in the list.
              if (useChatStore.getState().activeChatId !== chatBefore) return;
            }
            setActiveChatId(chat.id);
            if (isMobileShellViewport()) setSidebarOpen(false);
            useChatStore.getState().setShouldOpenSettings(true);
            useChatStore.getState().setShouldOpenWizard(true);
            if (starred) {
              void applyChatPreset
                .mutateAsync({ presetId: starred.id, chatId: chat.id, initialSetupProfile: starred })
                .catch(() => {
                  /* non-fatal — chat still opens with system defaults */
                });
            }
          },
        },
      );
    },
    [
      connections,
      createChat,
      setActiveChatId,
      setPendingNewChatMode,
      setSidebarOpen,
      hasAnyDetailOpen,
      chatPresetsData,
      applyChatPreset,
    ],
  );

  const handleNewChatFromTab = useCallback(() => {
    handleNewChat(activeTab);
  }, [handleNewChat, activeTab]);

  const [chatImportModalOpen, setChatImportModalOpen] = useState(false);
  const [chatImportExportOpen, setChatImportExportOpen] = useState(false);
  const [chatMoreMenu, setChatMoreMenu] = useState<{ x: number; y: number; keyboard: boolean } | null>(null);

  const importChatFiles = useCallback(
    async (files: File[]): Promise<ImportFileResult[]> => {
      setIsImportingChat(true);
      const nextResults: ImportFileResult[] = [];
      const expandedFiles: File[] = [];
      for (const file of files) {
        if (isZipFile(file)) {
          try {
            const unpacked = await readFilesFromZip(file, [".jsonl"]);
            if (unpacked.length === 0) {
              nextResults.push({
                filename: file.name,
                success: false,
                message: localizeUi("ui.modals.import.zipNoMatchingFiles"),
              });
            } else {
              expandedFiles.push(...unpacked);
            }
          } catch (error) {
            nextResults.push({
              filename: file.name,
              success: false,
              message: formatZipReadError(error, localizeUi),
            });
          }
        } else {
          expandedFiles.push(file);
        }
      }

      let lastMode: "conversation" | "roleplay" | "game" | undefined;
      let lastChatId: string | undefined;
      let anySuccess = false;
      try {
        for (const file of expandedFiles) {
          try {
            const formData = new FormData();
            formData.append("file", file);
            const data = await api.upload<{
              success?: boolean;
              chatId?: string;
              mode?: "conversation" | "roleplay" | "game";
              characterName?: string;
              error?: string;
              messagesImported?: number;
              importNotes?: STChatImportNote[];
            }>("/import/st-chat", formData);
            if (data.success === false || data.error) {
              nextResults.push({
                filename: file.name,
                success: false,
                message: data.error ?? localizeUi("ui.layout.chatsidebar.unknownError"),
              });
              continue;
            }
            anySuccess = true;
            if (data.mode) lastMode = data.mode;
            if (data.chatId) lastChatId = data.chatId;
            const notes = describeChatImportNotes(data.importNotes, localizeUi);
            nextResults.push({
              filename: file.name,
              success: true,
              message: localizeUi("ui.modals.importcharactermodal.importedName", {
                name: data.characterName || file.name.replace(/\.jsonl$/i, ""),
              }),
              details: [
                localizeUi("ui.layout.chatsidebar.importedValue1Messages", { value1: data.messagesImported ?? 0 }),
                ...notes,
              ],
              // What did not come over as it was: the reader fixes it in the chat, so the sheet stays to say so.
              partial: (data.importNotes ?? []).some((note) =>
                ["personaMissing", "authorsNoteOff", "authorsNotePlacement", "groupIndividual"].includes(note.kind),
              ),
            });
          } catch (error) {
            nextResults.push({
              filename: file.name,
              success: false,
              message: error instanceof Error ? error.message : localizeUi("chat.branches.importFailed"),
            });
          }
        }
        if (anySuccess) {
          await refetchChats();
          if (lastMode) setModeTab(lastMode);
          if (lastChatId) setActiveChatId(lastChatId);
        }
      } finally {
        setIsImportingChat(false);
      }
      return nextResults;
    },
    [refetchChats, setActiveChatId, localizeUi, setActiveTab],
  );

  const activeModeConfig = MODE_CONFIG[activeTab] ?? MODE_CONFIG.conversation;
  const activeModeHasChats = modeChats.length > 0;

  // Folder handlers
  const handleCreateFolder = useCallback(
    async (mode: "conversation" | "roleplay" | "game" = activeTab) => {
      const name = await promptNewFolderName(localizeUi);
      if (!name) return;
      createFolderMut.mutate({ name, mode });
    },
    [activeTab, createFolderMut, localizeUi],
  );

  const handleToggleCollapse = useCallback(
    (folder: ChatFolder) => {
      updateFolderMut.mutate({ id: folder.id, collapsed: !folder.collapsed });
    },
    [updateFolderMut],
  );

  const handleRenameFolder = useCallback(
    (id: string, name: string) => {
      if (!name.trim()) return;
      updateFolderMut.mutate({ id, name: name.trim() });
    },
    [updateFolderMut],
  );

  // What it holds and its subfolders move to its parent (the top level for a top-level folder); the delete refreshes
  // the chat list.
  const handleDeleteFolder = useCallback(
    async (folder: ChatFolder, chatCount: number) => {
      const parent = modeFolders.find((f) => f.id === chatFolderTree.parentOf(folder.id));
      const subfolderCount = chatFolderTree.childrenOf(folder.id).length;
      const message = parent
        ? localizeUi("ui.folders.deleteNestedMessage", { name: folder.name, parent: parent.name })
        : subfolderCount > 0
          ? localizeUi("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name })
          : localizeUi("ui.folders.deleteChatsMessage", { name: folder.name, count: chatCount });
      const ok = await confirmNonEmptyFolderDelete(chatCount + subfolderCount, {
        title: localizeUi("ui.folders.deleteTitle"),
        message,
        confirmLabel: localizeUi("ui.folders.delete"),
        tone: "destructive",
      });
      if (ok) {
        deleteFolderMut.mutate(folder.id);
      }
    },
    [chatFolderTree, deleteFolderMut, localizeUi, modeFolders],
  );

  // Opens a folder and every folder above it, so what went into it shows.
  const expandFolderPath = useCallback(
    (id: string) => {
      for (let at: string | null = id; at; at = chatFolderTree.parentOf(at)) {
        if (folders?.find((f) => f.id === at)?.collapsed) updateFolderMut.mutate({ id: at, collapsed: false });
      }
    },
    [chatFolderTree, folders, updateFolderMut],
  );

  const toastFolderSaveFailed = (error: unknown) =>
    toast.error(localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));

  // Nested folders (#10402): a drag or Move folder saves the new parents and, once saved, opens the folder they went
  // into. Returns false when a move failed the checks, so a drag skips its reorder.
  const nestChatFolders = (ids: string[], parentId: string | null) => {
    // mutateAsync: a mutate call's own callbacks only fire for the hook's latest call.
    const saves: Promise<unknown>[] = [];
    const mode = modeFolders.find((folder) => folder.id === ids[0])?.mode;
    if (parentId && modeFolders.find((folder) => folder.id === parentId)?.mode !== mode) return false;
    const nested = nestFolders(modeFolders, ids, parentId, (id, next) => {
      saves.push(updateFolderMut.mutateAsync({ id, parentId: next }));
    });
    if (saves.length > 0) {
      Promise.all(saves).then(() => {
        if (parentId) expandFolderPath(parentId);
      }, toastFolderSaveFailed);
    }
    return nested;
  };

  const handleCreateSubfolder = async (parent: ChatFolder) => {
    const name = await promptNewSubfolderName(parent.name);
    if (!name) return;
    try {
      await createFolderMut.mutateAsync({ name, mode: parent.mode, parentId: parent.id });
    } catch (error) {
      toastFolderSaveFailed(error);
      return;
    }
    expandFolderPath(parent.id);
  };

  const handleMoveFolder = async (folder: ChatFolder) => {
    const parentId = await promptFolderParent({
      folders: modeFolders.filter((candidate) => candidate.mode === folder.mode),
      folderId: folder.id,
      folderName: folder.name,
    });
    if (parentId !== undefined) nestChatFolders([folder.id], parentId);
  };

  const handleFolderReorder = useCallback(
    (newOrder: string[]) => {
      setSort("custom");
      setLocalFolderOrder(newOrder);
      reorderFoldersMut.mutate(newOrder);
    },
    [reorderFoldersMut],
  );
  const folderDrag = useLibraryFolderDrag(
    "chat",
    (ids, target, edge) => {
      handleFolderReorder(insertLibraryItems(folderOrder, ids, target, edge));
    },
    { parentOf: chatFolderTree.parentOf, onNest: nestChatFolders },
  );

  const getDragChatIds = useCallback(
    (chatId: string) => (multiSelectMode && selectedChatIds.has(chatId) ? Array.from(selectedChatIds) : [chatId]),
    [multiSelectMode, selectedChatIds],
  );

  const handleDropChatsToFolder = useCallback(
    (chatIds: string[], folderId: string | null) => {
      // Unread and Drafts show no folders, so a drop there must not move a chat between them.
      if (scope === "unread" || scope === "drafts") return;
      const folderMode = folderId ? folders?.find((folder) => folder.id === folderId)?.mode : null;
      if (folderMode && chatIds.some((id) => chats?.find((chat) => chat.id === id)?.mode !== folderMode)) return;
      const uniqueIds = Array.from(new Set(chatIds.filter(Boolean)));
      for (const chatId of uniqueIds) {
        if ((chats?.find((chat) => chat.id === chatId)?.folderId ?? null) === folderId) continue;
        moveChatMut.mutate({ chatId, folderId });
      }
      setDraggedChatId(null);
      setIsRootDropTarget(false);
    },
    [scope, chats, moveChatMut, folders],
  );

  const resetTouchDrag = () => {
    setDraggedChatId(null);
    setIsRootDropTarget(false);
    window.setTimeout(() => {
      suppressTouchDragClickRef.current = false;
    }, 0);
  };

  const { startTouchDrag, startMouseDrag } = useTouchFolderDrag({
    getDragIds: getDragChatIds,
    onReorder: (ids, target, edge, visibleIds) => {
      const key = (id: string) => chats?.find((chat) => chat.id === id)?.groupId ?? id;
      manualOrder.reorder(ids.map(key), key(target), edge, visibleIds.map(key));
    },
    onActivate: (chatId) => {
      setDraggedChatId(chatId);
      suppressTouchDragClickRef.current = true;
    },
    onDrop: (_chatId, x, y, dragIds) => {
      const target = document.elementFromPoint(x, y);
      const folderId = target?.closest<HTMLElement>("[data-chat-folder-id]")?.dataset.chatFolderId;
      if (folderId) {
        handleDropChatsToFolder(dragIds, folderId);
      } else if (target?.closest('[data-drag-kind="chat"]')) {
        const row = target.closest<HTMLElement>('[data-drag-kind="chat"]')!;
        handleDropChatsToFolder(dragIds, row.dataset.dragFolder || null);
      } else if (target?.closest("[data-chat-root-drop-zone]")) {
        handleDropChatsToFolder(dragIds, null);
      }
      resetTouchDrag();
    },
    onCancel: resetTouchDrag,
  });

  // Batch actions
  const handleBatchDelete = useCallback(async () => {
    if (selectedChatIds.size === 0) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.layout.chatsidebar.deleteChats"),
        message: localizeUi("ui.layout.chatsidebar.deleteValue1ChatValue2", {
          value1: selectedChatIds.size,
          value2: selectedChatIds.size > 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "accent",
      }))
    ) {
      return;
    }
    for (const id of selectedChatIds) {
      deleteChat.mutate({ id, force: true });
    }
    if (activeChatId && selectedChatIds.has(activeChatId)) setActiveChatId(null);
    exitMultiSelect();
  }, [selectedChatIds, deleteChat, activeChatId, setActiveChatId, exitMultiSelect, localizeUi]);

  const handleBatchExport = useCallback(
    async (overrideIds?: string[]) => {
      const chatIds = overrideIds ?? [...selectedChatIds];
      if (chatIds.length === 0) return;
      try {
        await bulkExportChats.mutateAsync({
          chatIds,
          format: "jsonl",
          scope: "selected",
        });
        if (!overrideIds) exitMultiSelect();
      } catch (err) {
        toast.error(
          err instanceof Error
            ? localizeUi("ui.layout.chatsidebar.exportFailedValue1", { value1: err.message })
            : localizeUi("ui.layout.chatsidebar.exportFailed"),
          { id: EXPORT_FAILED_TOAST_ID },
        );
      }
    },
    [selectedChatIds, bulkExportChats, exitMultiSelect, localizeUi],
  );

  const [movingSelected, setMovingSelected] = useState(false);

  const handleRenameChat = async (id: string, current: string) => {
    const name = (
      await showPromptDialog({
        title: localizeUi("ui.layout.chatsidebar.renameChat"),
        message: "",
        defaultValue: current,
      })
    )?.trim();
    if (name && name !== current) renameChatMut.mutate({ id, name });
  };

  const handleMoveOneChat = async (chatId: string, mode: string) => {
    const folderId = await promptMoveToFolder({
      folders: (folders ?? []).filter((folder) => folder.mode === mode),
      message: localizeUi("ui.folders.chooseFolderForItems", { count: 1 }),
    });
    if (folderId === undefined) return;
    moveChatMut.mutate({ chatId, folderId }, { onError: () => toast.error(localizeUi("ui.folders.moveFailed")) });
  };

  const handleMoveSelected = useCallback(async () => {
    const ids = [...selectedChatIds];
    if (ids.length === 0 || movingSelected) return;

    const session = multiSelectSessionRef.current;
    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        // A folder belongs to one mode, so a selection across modes has none to offer.
        folders: modeFolders.filter((folder) =>
          (chats ?? []).every((chat) => !selectedChatIds.has(chat.id) || chat.mode === folder.mode),
        ),
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined || multiSelectSessionRef.current !== session) return;

      const results = await Promise.allSettled(
        ids.map((chatId) => moveChatMut.mutateAsync({ chatId, folderId: targetFolderId })),
      );
      const failedIds = ids.filter((_, index) => results[index]?.status === "rejected");
      if (failedIds.length > 0) {
        if (multiSelectSessionRef.current === session) {
          setSelectedChatIds(new Set(failedIds));
        }
        toast.error(localizeUi("ui.folders.moveFailed"));
        return;
      }
      if (multiSelectSessionRef.current === session) {
        exitMultiSelect();
      }
    } finally {
      setMovingSelected(false);
    }
  }, [chats, exitMultiSelect, localizeUi, modeFolders, moveChatMut, movingSelected, selectedChatIds]);

  // Bulk "Profile": Conversation and Roleplay only (Game has no profiles). Same list and order as Chat Settings.
  const profileMode = scope || activeTab === "game" ? null : activeTab;
  const { data: bulkProfilesData } = useChatPresets(profileMode, { enabled: profileMode !== null });
  const bulkProfiles = useMemo(() => (bulkProfilesData ?? []) as ChatPreset[], [bulkProfilesData]);
  const bulkProfileItems = useProfilePickerItems(bulkProfiles);
  const [profilePickerOpen, setProfilePickerOpen] = useState(false);
  const [applyingProfile, setApplyingProfile] = useState(false);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);

  const handleApplyProfileSelected = useCallback(
    async (profileId: string) => {
      const ids = [...selectedChatIds];
      if (ids.length === 0 || applyingProfile) return;
      const profileName = bulkProfileItems.find((item) => item.id === profileId)?.label ?? "";

      const session = multiSelectSessionRef.current;
      const choice = await showConfirmWithOptionDialog({
        title: localizeUi("ui.layout.chatsidebar.applyProfileTitle", { profile: profileName, count: ids.length }),
        message: localizeUi("ui.layout.chatsidebar.applyProfileMessage"),
        option: { label: localizeUi("ui.layout.chatsidebar.applyProfileOption") },
        confirmLabel: localizeUi("ui.layout.chatsidebar.applyProfileConfirm"),
        tone: "accent",
      });
      if (!choice || multiSelectSessionRef.current !== session) return;
      setApplyingProfile(true);
      try {
        // One chat at a time: a burst of parallel applies is too heavy.
        const failedIds: string[] = [];
        for (const chatId of ids) {
          try {
            await applyChatPreset.mutateAsync(
              choice.option
                ? { presetId: profileId, chatId }
                : { presetId: profileId, chatId, keepModel: true, keepPromptPreset: true, keepPersona: true },
            );
          } catch {
            failedIds.push(chatId);
          }
        }

        if (failedIds.length > 0) {
          if (multiSelectSessionRef.current === session) setSelectedChatIds(new Set(failedIds));
          toast.error(
            localizeUi("ui.layout.chatsidebar.applyProfilePartial", {
              done: ids.length - failedIds.length,
              total: ids.length,
            }),
          );
          return;
        }
        toast.success(
          localizeUi("ui.layout.chatsidebar.applyProfileDone", { profile: profileName, count: ids.length }),
        );
        if (multiSelectSessionRef.current === session) exitMultiSelect();
      } finally {
        setApplyingProfile(false);
      }
    },
    [applyChatPreset, applyingProfile, bulkProfileItems, exitMultiSelect, localizeUi, selectedChatIds],
  );

  useEffect(() => {
    if (!multiSelectMode) setProfilePickerOpen(false);
  }, [multiSelectMode]);

  const moveSelectedButton = (
    <Button
      onClick={() => void handleMoveSelected()}
      disabled={selectedChatIds.size === 0 || modeFolders.length === 0 || movingSelected || applyingProfile}
      className="flex-1 px-3 py-2 text-xs"
      title={localizeUi("lorebook.editor.batch.move")}
    >
      <FolderInput size="0.75rem" />
      {localizeUi("lorebook.editor.batch.move")}
    </Button>
  );

  // Opening a chat — the row click and the nested branch rows share one path
  const openChat = useCallback(
    async (chatId: string) => {
      if (hasAnyDetailOpen()) {
        const ui = useUIStore.getState();
        // A section editor floating over the chat stays open over the next one (#10447): nothing to discard.
        const floating = isEditorFloating(ui, isMobileShellViewport());
        if (!floating && editorDirty && !hasEditorLeaveHandler(ui)) {
          if (
            !(await showConfirmDialog({
              title: localizeUi("ui.layout.chatsidebar.unsavedChanges"),
              message: localizeUi("ui.layout.chatsidebar.youHaveUnsavedChangesDiscardAndContinue"),
              confirmLabel: localizeUi("ui.agents.agenteditor.discard"),
              tone: "destructive",
            }))
          ) {
            return;
          }
        }
        ui.revealChat();
      }
      internalNavRef.current = true;
      setActiveChatId(chatId);
      if (isMobileShellViewport()) setSidebarOpen(false);
    },
    [hasAnyDetailOpen, editorDirty, setActiveChatId, setSidebarOpen, localizeUi],
  );

  // Chat row renderer (shared between unfiled + folder sections)
  // Deleting one chat (a chat without branches, or a single branch row)
  const confirmDeleteChat = async (chatId: string, name: string) => {
    if (
      await showConfirmDialog({
        title: localizeUi("ui.layout.chatsidebar.deleteChat"),
        message: localizeUi("dialog.delete.namedPermanent", { name }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      })
    ) {
      deleteChat.mutate({ id: chatId, force: true });
      if (activeChatId === chatId) setActiveChatId(null);
    }
  };

  // Branch rows: one compact row per branch, each level hanging from its parent
  // Rows arrive pre-order (a parent, then its whole subtree), so a row's subtree is the run of rows
  // after it that sit deeper. Nesting stops adding indent past MAX_BRANCH_NESTING so a long chain
  // still leaves the name readable on a phone.
  const renderBranchLevel = (rows: BranchTreeRow<Chat>[]): React.ReactNode[] => {
    const nodes: React.ReactNode[] = [];
    for (let index = 0; index < rows.length;) {
      const row = rows[index]!;
      let end = index + 1;
      while (end < rows.length && rows[end]!.depth > row.depth) end += 1;
      const subtree = rows.slice(index + 1, end);
      const name = getChatDisplayName(row.chat);
      nodes.push(
        <BranchRow
          key={row.chat.id}
          chatId={row.chat.id}
          name={name}
          relativeTime={
            row.chat.lastMessageAt ? formatRelativeContact(row.chat.lastMessageAt, presenceNow.getTime()) : null
          }
          isActive={activeChatId === row.chat.id}
          isSelected={selectedChatIds.has(row.chat.id)}
          multiSelectMode={multiSelectMode}
          unread={unreadCounts.get(row.chat.id) ?? 0}
          isBusy={abortControllers.has(row.chat.id) || perChatTyping.has(row.chat.id)}
          deleteLabel={localizeUi("chat.branches.deleteLabel", { name })}
          onSelect={() => void openChat(row.chat.id)}
          onToggleSelect={() => toggleSelectChat(row.chat.id)}
          onDelete={() => void confirmDeleteChat(row.chat.id, name)}
        />,
      );
      if (subtree.length > 0) {
        nodes.push(
          row.depth < MAX_BRANCH_NESTING ? (
            // The line drops from the parent's name, so every child sits visibly right of its parent.
            <div key={`${row.chat.id}:children`} className={BRANCH_LEVEL_CLASS}>
              {renderBranchLevel(subtree)}
            </div>
          ) : (
            <Fragment key={`${row.chat.id}:children`}>{renderBranchLevel(subtree)}</Fragment>
          ),
        );
      }
      index = end;
    }
    return nodes;
  };

  const renderChatRow = (entry: ChatListEntry) => {
    const { chat, branchCount, branchRows } = entry;
    const cfg = MODE_CONFIG[chat.mode] ?? MODE_CONFIG.conversation;
    const isBranchRoot = Boolean(branchRows && branchRows.length > 1);
    const displayName = chat.name;
    // Searching matches branch display names too, so a hit can be a branch below the fold: open the
    // group while a filter is active, the way folder rows force themselves open for a search hit.
    const isExpanded =
      isBranchRoot && (chatListFilterActive || (chat.groupId != null && expandedBranchGroups.has(chat.groupId)));
    // Collapsed, the group row stands in for whichever branch is active. Expanded, exactly one row
    // may look current — otherwise every sibling lights up at once.
    const isGroupActive = !isExpanded && chat.groupId != null && chat.groupId === activeGroupId;
    const isActive = activeChatId === chat.id || isGroupActive;
    const isSelected = selectedChatIds.has(chat.id);
    const charIds = normalizeChatCharacterIds((chat as { characterIds?: unknown }).characterIds);
    const conversationStatusByCharacter = getConversationPresenceState(
      chat.mode,
      chat.metadata,
      charIds,
      charLookup,
      presenceNow,
    );

    // Row liveness
    // Exactly one subtitle, so rows never change height as these states come and go.
    // Precedence: typing > generating > notification > draft.
    // Reuses the list's existing 60s clock, so these tick without per-row timers.
    const relativeTime = chat.lastMessageAt ? formatRelativeContact(chat.lastMessageAt, presenceNow.getTime()) : null;

    // Collapsed, the row speaks for its whole group: the lineage root is not necessarily the branch
    // that is typing, generating or unread.
    const signalRows = !isExpanded && branchRows && branchRows.length > 1 ? branchRows : null;
    const isGenerating = signalRows
      ? signalRows.some((row) => abortControllers.has(row.chat.id))
      : abortControllers.has(chat.id);
    const typingCharacter = signalRows
      ? signalRows.map((row) => perChatTyping.get(row.chat.id)).find(Boolean)
      : perChatTyping.get(chat.id);
    const hasDraft = !isActive && Boolean(inputDrafts.get(chat.id)?.trim());
    // Enrichment only: notifications auto-dismiss on a timer while the unread count badge
    // persists, so the badge stays the durable signal and this just names who/what.
    const notification = isActive ? undefined : chatNotifications.get(chat.id);
    const notificationLabel = !notification
      ? null
      : notification.kind === "call"
        ? notification.reason?.trim() ||
          localizeUi("ui.layout.chatsidebar.incomingCallFromValue1", { value1: notification.characterName })
        : localizeUi("ui.layout.chatsidebar.value1Replied", { value1: notification.characterName });
    const latest = latestByChatId.get(chat.id);
    const preview =
      latest
        ?.replace(/[*_`#>]/g, "")
        .replace(/\s+/g, " ")
        .trim() || null;
    const subtitle = typingCharacter
      ? localizeUi("ui.layout.chatsidebar.value1IsTyping", { value1: typingCharacter })
      : isGenerating
        ? localizeUi("ui.layout.chatsidebar.generating")
        : notificationLabel
          ? notificationLabel
          : hasDraft
            ? inputDrafts.get(chat.id)!.replace(/\s+/g, " ").trim()
            : preview;
    const draftShown = hasDraft && !typingCharacter && !isGenerating && !notificationLabel;
    // Same precedence as the subtitle: whatever the line says is what the icon marks.
    const SubtitleIcon =
      typingCharacter || isGenerating
        ? Loader2
        : notificationLabel && notification?.kind === "call"
          ? PhoneIncoming
          : null;

    // Banner: the chat's own background image, bled across the row and heavily muted.
    // Sits at -z-10 inside the row's own stacking context (see `isolate`), so the
    // unpositioned row content keeps painting above it.
    // Asks for a 320px-wide copy: a full-size background decodes to megabytes of bitmap no
    // matter how small it is painted, and on "always" every row pays that at once.
    // Deliberately no fallback to defaultRoleplayBackground (which ChatArea's restore effect
    // applies): that would paint one identical banner across every roleplay chat.
    const bannerUrl =
      chatListBackgrounds === "off"
        ? null
        : chatBackgroundMetadataToUrl(chat.metadata?.background, BACKGROUND_THUMBNAIL_WIDTH);

    return (
      <div key={chat.groupId ?? chat.id} className="flex flex-col">
        <div
          role="button"
          tabIndex={0}
          data-chat-id={chat.id}
          onContextMenu={(event) => {
            if (multiSelectMode) return;
            const row = event.currentTarget as HTMLElement;
            chatRowMenu.open(event, {
              name: displayName,
              items: [
                { label: localize("Open"), icon: <MessageSquare size="0.75rem" />, onSelect: () => row.click() },
                {
                  label: localizeUi("ui.layout.chatsidebar.renameChat"),
                  icon: <Pencil size="0.75rem" />,
                  dividerBefore: true,
                  onSelect: () => void handleRenameChat(chat.id, chat.name),
                },
                {
                  label: localizeUi("ui.contextMenu.moveToFolder"),
                  icon: <FolderInput size="0.75rem" />,
                  onSelect: () => void handleMoveOneChat(chat.id, chat.mode),
                },
                {
                  label: localizeUi("ui.layout.chatsidebar.exportChat"),
                  icon: <Upload size="0.75rem" />,
                  onSelect: () => exportChat.mutate({ chatId: chat.id }),
                },
                ...(scope && scope !== "all"
                  ? []
                  : [
                      {
                        label: localize("Select chats"),
                        icon: <Check size="0.75rem" />,
                        onSelect: () => {
                          setMultiSelectMode(true);
                          setSelectedChatIds(new Set([chat.id]));
                        },
                      },
                    ]),
                {
                  label: localizeUi("chat.branches.deleteLabel", { name: displayName }),
                  icon: <Trash2 size="0.75rem" />,
                  destructive: true,
                  dividerBefore: true,
                  onSelect: () => {
                    if (branchCount > 1 && chat.groupId) {
                      setDeleteTarget({ chatId: chat.id, chatName: displayName, groupId: chat.groupId, branchCount });
                    } else {
                      void confirmDeleteChat(chat.id, displayName);
                    }
                  },
                },
              ],
            });
          }}
          aria-pressed={multiSelectMode ? isSelected : undefined}
          title={displayName}
          data-drag-id={chat.id}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          data-drag-kind="chat"
          data-drag-order-id={chat.groupId ?? chat.id}
          data-drag-folder={chat.folderId ?? ""}
          onTouchStart={(event) => {
            startTouchDrag(event, chat.id, {
              sourceElement: event.currentTarget.closest<HTMLElement>("[data-chat-id]"),
            });
          }}
          onMouseDown={(event) => startMouseDrag(event, chat.id)}
          onPointerDown={() => prefetchChatMessages(chat.id)}
          draggable
          onDragStart={(event) => {
            const chatIds = getDragChatIds(chat.id);
            setDraggedChatId(chat.id);
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("application/x-marinara-chat-ids", JSON.stringify(chatIds));
            event.dataTransfer.setData("application/x-marinara-chat-id", chat.id);
            event.dataTransfer.setData("text/plain", chat.id);
          }}
          onDragEnd={() => {
            setDraggedChatId(null);
            setIsRootDropTarget(false);
          }}
          onClick={async () => {
            if (suppressTouchDragClickRef.current) {
              suppressTouchDragClickRef.current = false;
              return;
            }
            if (multiSelectMode) {
              toggleSelectChat(chat.id);
              return;
            }
            await openChat(chat.id);
          }}
          // Enter/Space go through the click handler, so multi-select and the touch-drag guard
          // apply to the keyboard too.
          onKeyDown={(event) => {
            const row = event.currentTarget;
            activateRowFromKey(event, () => row.click());
          }}
          className={cn(
            "mp-surface group relative isolate flex min-h-16 w-full touch-pan-y cursor-grab active:cursor-grabbing items-center gap-3 overflow-hidden px-2.5 py-2 text-left transition-all duration-150",
            !multiSelectMode && "pr-13 max-md:pr-12",
            multiSelectMode && isSelected
              ? "mari-chrome-accent-surface mari-accent-animated bg-[var(--mp-selected)]!"
              : isActive &&
                  "bg-[var(--mp-selected)]! ring-1 ring-[var(--marinara-chat-chrome-button-border-active)] shadow-sm",
            draggedChatId === chat.id && "opacity-50",
          )}
        >
          {multiSelectMode && (
            <div className="mari-chrome-accent-icon mari-accent-animated shrink-0">
              {isSelected ? (
                <CheckSquare size="0.875rem" />
              ) : (
                <SquareIcon size="0.875rem" className="text-[var(--muted-foreground)]" />
              )}
            </div>
          )}

          {/* Chat background banner — active/hovered only, behind everything */}
          {bannerUrl && (
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-200",
                // "hover" on a touch device means the active row only — no hover event ever fires.
                chatListBackgrounds === "always" || isActive ? "opacity-100" : "group-hover:opacity-100",
              )}
            >
              {/* Muted twice over: the image is faint, and a scrim still sits on top. Keeping
                the scrim means text contrast does not depend on how light the image is. */}
              {/* Full-size chat background squeezed into a 40px row: keep the decode off the
                main thread and let offscreen rows skip it entirely. */}
              <img
                src={bannerUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover opacity-[0.14] saturate-50"
              />
              <span className="absolute inset-0 bg-gradient-to-r from-[var(--sidebar-background)]/80 to-[var(--sidebar-background)]/40" />
            </span>
          )}

          {/* Active indicator — generation is shown by the subtitle spinner instead. */}
          {isActive && (
            <span
              // left-0, not -left-0.5: the row now clips (overflow-hidden, for the banner).
              className="mari-chrome-accent-progress mari-accent-animated absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full"
            />
          )}

          {/* Chat avatar(s) or mode icon fallback — with unread badge overlay */}
          <div className="relative flex-shrink-0">
            {(() => {
              const avatars = charIds
                .slice(0, 3)
                .map((id) => {
                  const base = charLookup.get(id);
                  if (!base) return null;
                  const chatStatus = conversationStatusByCharacter.get(id);
                  return chatStatus ? { ...base, conversationStatus: chatStatus } : base;
                })
                .filter(Boolean) as {
                name: string;
                avatarUrl: string | null;
                avatarCrop?: AvatarCrop | null;
                conversationStatus?: string;
              }[];

              const isConvoMode = chat.mode === "conversation";
              const statusDot = (status?: string) => {
                if (!isConvoMode) return null;
                return (
                  <span
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-[1.5px] ring-[var(--sidebar-background)]",
                      conversationStatusDotClass(status),
                    )}
                  />
                );
              };
              const multiAvatarStatus = avatars.reduce<ConversationPresenceStatus | undefined>(
                (worstStatus, avatar) => {
                  const nextStatus = asConversationStatus(avatar.conversationStatus) ?? "online";
                  if (!worstStatus) return nextStatus;
                  return CONVERSATION_STATUS_PRIORITY[nextStatus] > CONVERSATION_STATUS_PRIORITY[worstStatus]
                    ? nextStatus
                    : worstStatus;
                },
                undefined,
              );
              if (avatars.length === 0) {
                return (
                  <div
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-(--mp-radius-control) text-xs transition-transform group-active:scale-90",
                      "mari-chat-mode-avatar",
                      cfg.logoModeClass,
                      isActive && "shadow-sm",
                    )}
                  >
                    {cfg.icon}
                  </div>
                );
              }

              if (avatars.length === 1) {
                const a = avatars[0]!;
                return (
                  <div className="relative h-9 w-9 flex-shrink-0 transition-transform group-active:scale-90">
                    <Avatar
                      src={a.avatarUrl ? avatarPreviewSrc(a.avatarUrl) : null}
                      alt={a.name}
                      crop={a.avatarCrop}
                      shape="circle"
                      className="h-9 w-9"
                      fallbackFrameClassName="bg-[var(--secondary)]"
                      fallbackClassName="text-[0.625rem] font-bold text-[var(--muted-foreground)]"
                      fallback={a.name[0]}
                    />
                    {statusDot(a.conversationStatus)}
                  </div>
                );
              }

              // Multiple characters — stacked avatars
              return (
                <div className="relative h-9 w-9 flex-shrink-0 transition-transform group-active:scale-90">
                  {avatars.slice(0, 2).map((a, i) => (
                    <Avatar
                      key={i}
                      src={a.avatarUrl ? avatarPreviewSrc(a.avatarUrl) : null}
                      alt={a.name}
                      crop={a.avatarCrop}
                      size="sm"
                      shape="circle"
                      className={cn(
                        "absolute ring-2 ring-[var(--sidebar-background)]",
                        i === 0 ? "top-0 left-0 z-10" : "bottom-0 right-0",
                      )}
                      fallbackFrameClassName="bg-[var(--secondary)]"
                      fallbackClassName="text-[0.5rem] font-bold text-[var(--muted-foreground)]"
                      fallback={a.name[0]}
                    />
                  ))}
                  {statusDot(multiAvatarStatus)}
                </div>
              );
            })()}

            {/* Unread count badge */}
            {(() => {
              const count = signalRows
                ? signalRows.reduce((sum, row) => sum + (unreadCounts.get(row.chat.id) ?? 0), 0)
                : unreadCounts.get(chat.id) || 0;
              if (count === 0 || isActive) return null;
              return (
                <span className="absolute -top-1 -right-1 z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[0.5625rem] font-bold leading-none text-white shadow-sm ring-2 ring-[var(--sidebar-background)]">
                  {count > 99 ? "99+" : count}
                </span>
              );
            })()}
          </div>

          {/* Name */}
          <div className="min-w-0 flex-1">
            <span
              className={cn(
                "block truncate text-[0.8125rem] font-semibold",
                isActive ? "mari-chrome-text-strong" : "mari-chrome-text",
              )}
            >
              {displayName}
            </span>
            {chat.metadata?.multiplayer && (
              <span className="mari-chrome-accent-text-muted block truncate text-[0.6875rem]">
                {localizeUi(
                  (chat.metadata.multiplayer as { role?: string; status?: string }).role === "host"
                    ? (chat.metadata.multiplayer as { status?: string }).status === "ended"
                      ? "multiplayer.sidebar.stopped"
                      : "multiplayer.sidebar.hosting"
                    : (chat.metadata.multiplayer as { status?: string }).status === "joined"
                      ? "multiplayer.sidebar.joined"
                      : "multiplayer.sidebar.disconnected",
                )}
              </span>
            )}
            {subtitle && (
              <span className="mari-chrome-accent-text-muted flex items-center gap-1 truncate text-[0.6875rem] leading-snug">
                {SubtitleIcon && (
                  <SubtitleIcon
                    className={cn("h-2.5 w-2.5 shrink-0", SubtitleIcon === Loader2 ? "animate-spin" : "animate-pulse")}
                  />
                )}
                <span className="truncate">
                  {draftShown && (
                    <span className="font-semibold text-[var(--destructive)]">
                      {localizeUi("ui.layout.chatsidebar.draftPrefix")}{" "}
                    </span>
                  )}
                  {subtitle}
                </span>
              </span>
            )}
          </div>

          {/* Last-activity time — conversation chats only */}
          {relativeTime && (
            <span className="mari-chrome-accent-text-muted shrink-0 text-[0.6875rem] tabular-nums">{relativeTime}</span>
          )}

          {/* Branch count badge. With recorded lineage it is also the toggle for the tree: the badge
              is already the row's "this has branches" signal, so it opens them rather than a separate
              chevron gutter that would cost every row in the list its width. */}
          {isBranchRoot ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={localizeUi(
                isExpanded ? "ui.layout.chatsidebar.collapseBranches" : "ui.layout.chatsidebar.expandBranches",
                { name: chat.name },
              )}
              onClick={(event) => {
                event.stopPropagation();
                if (chat.groupId) toggleBranchGroup(chat.groupId);
              }}
              // On touch the pseudo-element widens the tap target to ~44px without growing the pill.
              className={cn(
                "mari-chrome-muted-badge relative flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.625rem] transition-colors hover:bg-[var(--mp-surface-hover)] hover:border-[var(--marinara-chat-chrome-button-border-active)]",
                "after:absolute after:inset-0 after:content-[''] max-md:after:-inset-x-1 max-md:after:-inset-y-3 [@media(pointer:coarse)]:after:-inset-x-1 [@media(pointer:coarse)]:after:-inset-y-3",
                isExpanded && "border-[var(--marinara-chat-chrome-button-border-active)]",
              )}
            >
              <GitBranch size="0.625rem" />
              {branchCount}
              <ChevronDown
                size="0.625rem"
                className={cn("transition-transform duration-200 ease-out", isExpanded && "rotate-180")}
              />
            </button>
          ) : (
            branchCount > 1 && (
              <span className="mari-chrome-muted-badge flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.625rem]">
                <GitBranch size="0.625rem" />
                {branchCount}
              </span>
            )
          )}

          {!multiSelectMode && (
            <LibraryRowActions>
              <LibraryDeleteButton
                label={localizeUi("chat.branches.deleteLabel", { name: displayName })}
                onDelete={() => {
                  if (branchCount > 1 && chat.groupId) {
                    setDeleteTarget({ chatId: chat.id, chatName: displayName, groupId: chat.groupId, branchCount });
                  } else {
                    void confirmDeleteChat(chat.id, displayName);
                  }
                }}
              />
            </LibraryRowActions>
          )}
        </div>

        {isBranchRoot && branchRows && (
          // The guide line hangs from the centre of the chat's avatar (px-3 + half of the 28px
          // avatar = 26px; one more column with the multi-select checkbox), and branch names start
          // under the chat's name. One line per level, like a folder's children: per-row connector
          // elbows read as noise in a sidebar this narrow.
          <SmoothFolderContent open={isExpanded}>
            <div
              className={cn(
                "mt-2 flex flex-col gap-2 border-l border-[var(--marinara-chat-chrome-accent)]/45 pl-4",
                multiSelectMode ? "ml-[3.0625rem]" : "ml-[1.5625rem]",
              )}
            >
              {renderBranchLevel(branchRows.slice(1))}
            </div>
          </SmoothFolderContent>
        )}
      </div>
    );
  };

  // A folder, its subfolders inside its content above its chats, and theirs in turn (#10402).
  const renderChatFolder = (folder: ChatFolder): React.ReactNode => {
    const shownCount = folderShownCounts.get(folder.id) ?? 0;
    if (chatListFilterActive && shownCount === 0) return null;
    const entries = folderChatsMap.get(folder.id) ?? [];
    const subfolders = chatFolderTree.childrenOf(folder.id).map(renderChatFolder).filter(Boolean);
    return (
      <FolderRow
        folderDragBindings={folderDrag.bind(folder.id)}
        key={folder.id}
        folder={folder}
        entries={entries}
        faces={
          <FolderFaces
            urls={entries.slice(0, 6).map((entry) => {
              const id = normalizeChatCharacterIds((entry.chat as { characterIds?: unknown }).characterIds)[0];
              const url = id ? charLookup.get(id)?.avatarUrl : null;
              return url ? avatarPreviewSrc(url) : null;
            })}
          />
        }
        shownCount={shownCount}
        chatCount={folderChatCounts.get(folder.id) ?? entries.length}
        forceExpanded={chatListFilterActive && shownCount > 0}
        canAddSubfolder={chatFolderTree.depthOf(folder.id) < MAX_FOLDER_DEPTH - 1}
        subfolders={
          subfolders.length > 0 ? (
            // Every level shares the folder order: Reorder writes a group's new order into its own folders' slots.
            <Reorder.Group
              axis="y"
              values={folderOrder}
              onReorder={handleFolderReorder}
              as="div"
              className="flex flex-col gap-2"
            >
              {subfolders}
            </Reorder.Group>
          ) : null
        }
        renderChatRow={renderChatRow}
        onToggleCollapse={handleToggleCollapse}
        onRename={handleRenameFolder}
        onDelete={handleDeleteFolder}
        onNewSubfolder={handleCreateSubfolder}
        onMoveFolder={handleMoveFolder}
        draggedChatId={draggedChatId}
        activeChatId={activeChatId}
        activeGroupId={activeGroupId}
        onDropChat={handleDropChatsToFolder}
      />
    );
  };

  const newChatButton = (
    <IconButton
      onClick={(event) => {
        if (!scope) return handleNewChatFromTab();
        const box = event.currentTarget.getBoundingClientRect();
        setNewChatMenu({ x: box.right, y: box.bottom, doc: event.currentTarget.ownerDocument });
      }}
      disabled={createChat.isPending}
      variant="primary"
      className={cn(
        "mari-chat-mode-action h-[var(--mp-height)] w-[var(--mp-height)] shrink-0 justify-center rounded-(--mp-radius-control) p-0!",
        activeModeConfig.logoModeClass,
      )}
      label={scope ? t("navigation.chatSidebar.scope.new") : t(`navigation.chatSidebar.new.${activeTab}`)}
      data-tour="new-chat"
    >
      <Plus size="1.125rem" />
    </IconButton>
  );
  const searchRow = (
    <div className="flex gap-2">
      <SearchInput
        value={searchQuery}
        onChange={setSearchQuery}
        label={t(`navigation.chatSidebar.search.${view}`)}
        placeholder={t(`navigation.chatSidebar.search.${view}`)}
        size="compact"
        className="h-(--mp-height) min-w-0 flex-1"
      />
      <div className="relative" title={localize("Sort chats")}>
        {/* The sort icon below stands in for the Select's own chevron, so that one is hidden. */}
        <Select<"manual" | ChatSortOption>
          value={manualOrderActive ? "manual" : sort}
          options={[
            { value: "custom", label: localizeUi("ui.layout.chatsidebar.customOrder") },
            {
              value: "manual",
              label: localizeUi("dragDrop.manualOrder"),
              description: localizeUi("dragDrop.manualOrderHelp"),
            },
            { value: "recent", label: localizeUi("ui.layout.chatsidebar.recent") },
            ...librarySortOptions<ChatSortOption>(localizeUi, {
              newest: "newest",
              oldest: "oldest",
              az: "name-asc",
              za: "name-desc",
            }),
          ]}
          searchable={false}
          onChange={(value) => {
            manualOrder.setActive(value === "manual");
            if (value !== "manual") setSort(value);
          }}
          className="mari-chrome-field mari-chrome-sort-field mari-accent-animated h-[var(--mp-height)] !w-[var(--mp-height)] !px-0 py-0 [&>span]:sr-only [&>svg]:hidden"
          label={localize("Sort chats")}
        />
        <ArrowUpDown
          size="0.875rem"
          className="mari-chrome-field-icon mari-accent-animated pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        />
      </div>
    </div>
  );

  return (
    <nav
      ref={sidebarNavRef}
      data-component="ChatSidebar"
      aria-label={localize("Chat navigation")}
      tabIndex={-1}
      // In its window, Escape is the window's: it closes the window (PanelFloatHost), not the sidebar's list.
      onKeyDown={inWindow ? undefined : sidebarKeyboard.onKeyDown}
      className="mari-chat-sidebar mari-chrome-token-scope flex h-full flex-col outline-none"
    >
      {/* Header. In the sidebar it pulls Chats out like the panels' headers do (#10021); in its window, the window's
          own header stands in for it (#10065). */}
      {!inWindow && (
        <div
          className={cn(
            "mari-sidebar-header relative flex h-12 items-center justify-between px-3",
            floatAvailable && "cursor-grab select-none",
          )}
          data-tour={floatAvailable ? "sidebar-float" : undefined}
          onPointerDown={floatAvailable ? (event) => sidebarPullFor("chats")?.(event) : undefined}
          onContextMenu={headerMenu.onContextMenu}
        >
          {headerMenu.menu}
          <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
          <div className="flex min-w-0 items-center gap-2">
            {phone && (
              <IconButton size="tool" onClick={closeSidebarByHand} label={localize("Close chats")} className="-ml-2.5">
                <ChevronLeft size="1.5rem" />
              </IconButton>
            )}
            <ChatSidebarTitleIcon />
            <h2 className="mari-chrome-text-strong truncate text-sm font-semibold">{localize("Chats")}</h2>
            <HelpTooltip
              text={t("navigation.sidebarHelp.chats")}
              ariaLabel={t("navigation.sidebarHelp.button", { sidebar: localize("Chats") })}
              side="bottom"
              wide
              className="shrink-0 [@media(pointer:coarse)]:-ml-3"
              buttonClassName="justify-center [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9"
            />
          </div>
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <PersonalExtensionContributionSlot surface="chats" position="header" className="max-w-28" />
            <IconButton
              size="tool"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setChatMoreMenu({ x: rect.right, y: rect.bottom + 4, keyboard: event.detail === 0 });
              }}
              selected={multiSelectMode}
              label={localizeUi("ui.librarytoolbar.moreActions")}
              aria-haspopup="menu"
              aria-expanded={Boolean(chatMoreMenu)}
            >
              <MoreHorizontal size="0.875rem" aria-hidden="true" />
            </IconButton>
            {chatRowMenu.menu && (
              <ContextMenu
                x={chatRowMenu.menu.x}
                y={chatRowMenu.menu.y}
                title={chatRowMenu.menu.data.name}
                items={chatRowMenu.menu.data.items}
                targetDocument={chatRowMenu.menu.targetDocument}
                onClose={chatRowMenu.close}
              />
            )}
            {chatMoreMenu && (
              <ContextMenu
                x={chatMoreMenu.x}
                y={chatMoreMenu.y}
                align="end"
                autoFocus={chatMoreMenu.keyboard}
                onClose={() => setChatMoreMenu(null)}
                items={[
                  ...(["unread", "drafts"] as const).map((id) => ({
                    label: localizeUi(
                      id === "unread"
                        ? "navigation.chatSidebar.showOnlyUnread"
                        : "navigation.chatSidebar.showOnlyDrafts",
                    ),
                    icon: scope === id ? <Check size="0.75rem" /> : <span className="block h-3 w-3" />,
                    onSelect: () => setScope(scope === id ? "all" : id),
                  })),
                  {
                    label: localizeUi("chatInsights.search.open"),
                    icon: <TextSearch size="0.75rem" />,
                    onSelect: () => openGlobalSearch(searchQuery.trim()),
                  },
                  {
                    label: localizeUi("ui.modals.importExport.chatsTitle"),
                    icon: <ArrowUpDown size="0.75rem" />,
                    disabled: isImportingChat,
                    onSelect: () => setChatImportExportOpen(true),
                  },
                  ...(activeModeHasChats && !scope
                    ? [
                        {
                          label: localize("New Folder"),
                          icon: <FolderPlus size="0.75rem" />,
                          onSelect: () => void handleCreateFolder(),
                        },
                      ]
                    : []),
                  {
                    label: localize(multiSelectMode ? "Cancel selection" : "Select chats"),
                    icon: <Check size="0.75rem" />,
                    // Leaving select mode mid-apply would drop the chats a failed apply keeps selected.
                    disabled: (Boolean(scope) && scope !== "all") || displayChats.length === 0 || applyingProfile,
                    onSelect: () => (multiSelectMode ? exitMultiSelect() : setMultiSelectMode(true)),
                  },
                ]}
              />
            )}
            {!phone && newChatButton}
            {!phone && (
              <Button
                size="tool"
                onClick={closeSidebarByHand}
                className="mari-accent-animated"
                title={localize("Close")}
                aria-label={localize("Close chats")}
              >
                <X size="0.875rem" />
              </Button>
            )}
          </div>
        </div>
      )}

      <PersonalExtensionContributionSlot
        surface="chats"
        position="before-content"
        className="shrink-0 border-b border-[var(--border)]/40"
      />

      {/* One list; the segments narrow it to a mode. */}
      <div className="flex flex-col gap-2 px-3 pt-2">
        <Tabs
          variant="pill"
          inlineIcons
          label={t("navigation.chatSidebar.mode")}
          value={scope ? "all" : activeTab}
          onChange={(id) => (id === "all" ? setScope("all") : setActiveTab(id))}
          items={(["all", "conversation", "roleplay", "game"] as const).map((id) => {
            const mode = id === "all" ? null : id;
            const unread = (chats ?? [])
              .filter((c) => c.mode === mode)
              .reduce((sum, c) => sum + (unreadCounts.get(c.id) || 0), 0);
            return {
              id,
              label: mode ? localize(MODE_CONFIG[mode].shortLabel) : t("navigation.chatSidebar.scope.all"),
              badge:
                unread > 0 && view !== id ? (
                  <span className="absolute -right-0.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-md bg-red-500 px-0.5 text-[0.5rem] font-bold leading-none text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : undefined,
              buttonProps: mode ? { "data-chat-mode-tab": mode, "data-tour": `chat-mode-${mode}` } : undefined,
            };
          })}
        />
        {(scope === "unread" || scope === "drafts") && (
          <Button variant="accent" size="panel" className="self-start" onClick={() => setScope("all")}>
            {t(`navigation.chatSidebar.scope.${scope}`)}
            <X size="0.75rem" aria-label={t("navigation.chatSidebar.clearScope")} />
          </Button>
        )}
      </div>

      {/* Search + filters */}
      <div className="space-y-2 px-3 py-2">
        {!phone && searchRow}

        {allTags.length > 0 && (
          <div className="space-y-2">
            <div className="flex max-w-full flex-wrap items-center gap-2">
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
                triggerData={{ "data-chat-tag-filter-trigger": "" }}
                triggerClassName={cn(
                  "mari-chrome-control mari-chrome-control--panel",
                  hasTagFilter && "mari-chrome-control mari-chrome-control--accent",
                )}
              />
            </div>
            <TagFilterActiveChips
              includedTags={includedTags}
              excludedTags={excludedTags}
              matchMode={tagMode}
              onChange={(next) => {
                setIncludedTags(next.includedTags);
                setExcludedTags(next.excludedTags);
              }}
            />
          </div>
        )}
      </div>

      <div
        ref={chatListRef}
        data-chat-root-drop-zone
        className={cn(
          "flex-1 overflow-y-auto px-3 pb-2 pt-0 transition-colors",
          isRootDropTarget && "bg-[var(--marinara-chat-chrome-highlight-bg)]",
        )}
        onDragEnter={(event) => {
          if (!draggedChatId) return;
          event.preventDefault();
          setIsRootDropTarget(true);
        }}
        onDragOver={(event) => {
          if (!draggedChatId) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setIsRootDropTarget(false);
          }
        }}
        onDrop={(event) => {
          if (!draggedChatId) return;
          event.preventDefault();
          const target = event.target as Element | null;
          if (target?.closest("[data-chat-folder-id]")) {
            setIsRootDropTarget(false);
            return;
          }
          const chatId =
            event.dataTransfer.getData("application/x-marinara-chat-id") ||
            event.dataTransfer.getData("text/plain") ||
            draggedChatId;
          const chatIdsPayload = event.dataTransfer.getData("application/x-marinara-chat-ids");
          const chatIds = chatIdsPayload ? (JSON.parse(chatIdsPayload) as string[]) : [chatId];
          if (chatIds.length > 0) handleDropChatsToFolder(chatIds, null);
          setIsRootDropTarget(false);
        }}
      >
        {coarsePointer && !swipeTipDismissed && displayChats.length > 0 && (
          <div className="mb-2 flex items-center gap-2 rounded-[var(--mp-radius-surface)] bg-[var(--mp-surface)] py-1 pl-3 pr-1 text-xs text-[var(--muted-foreground)]">
            <span className="min-w-0 flex-1">{t("navigation.chatSidebar.swipeTip")}</span>
            <IconButton size="tool" label={t("navigation.chatSidebar.dismissTip")} onClick={dismissSwipeTip}>
              <X size="0.875rem" />
            </IconButton>
          </div>
        )}
        <ChatRowPeek containerRef={chatListRef} activeChatId={activeChatId} disabled={multiSelectMode} />
        {isLoading && <PanelListSkeleton />}

        {chatsError && !isLoading && (
          <PanelErrorState
            message={localizeUi("ui.layout.chatsidebar.marinaraIsStillWakingUpChatsShouldAppearIn")}
            onRetry={() => void refetchChats()}
            retrying={isFetching}
          />
        )}

        {displayChats.length === 0 && !isLoading && !chatsError && (
          <EmptyState
            className="py-12"
            icon={<ChatModeIcon mode={activeTab} size="1.25rem" />}
            tileClassName="mari-chrome-accent-soft-tile mari-accent-animated"
            message={t(
              `navigation.chatSidebar.empty.${searchQuery.trim() || hasTagFilter ? "filtered" : "initial"}.${view}`,
            )}
            action={
              searchQuery.trim() || hasTagFilter ? (
                <Button
                  size="panel"
                  onClick={() => {
                    setSearchQuery("");
                    setIncludedTags([]);
                    setExcludedTags([]);
                  }}
                >
                  {t("navigation.chatSidebar.clearFilters")}
                </Button>
              ) : scope ? undefined : (
                <Button
                  onClick={handleNewChatFromTab}
                  disabled={createChat.isPending}
                  className={cn(
                    "mari-chat-mode-action mt-1 min-h-[var(--mp-height)] rounded-[var(--mp-radius-control)] px-3 text-xs",
                    activeModeConfig.logoModeClass,
                  )}
                  data-tour="new-chat-empty"
                >
                  <span>+</span>
                  {t(`navigation.chatSidebar.new.${activeTab}`)}
                </Button>
              )
            }
          />
        )}

        <div className="stagger-children flex flex-col gap-2">
          {((activeModeHasChats && !scope) || (scope === "all" && displayChats.length > 0)) && (
            <LibrarySectionHeader
              title={localizeUi("ui.library.section.chats")}
              onNewFolder={(event) => {
                if (!scope) return void handleCreateFolder();
                const box = event.currentTarget.getBoundingClientRect();
                setNewFolderMenu({ x: box.left, y: box.bottom, doc: event.currentTarget.ownerDocument });
              }}
            />
          )}
          {/* Folders (drag-to-reorder) */}
          {folderOrder.length > 0 && (
            <Reorder.Group
              axis="y"
              values={folderOrder}
              onReorder={handleFolderReorder}
              as="div"
              className="flex flex-col gap-2"
            >
              {chatFolderTree.roots.map(renderChatFolder)}
            </Reorder.Group>
          )}
          {newFolderMenu && (
            <ContextMenu
              x={newFolderMenu.x}
              y={newFolderMenu.y}
              targetDocument={newFolderMenu.doc}
              autoFocus
              onClose={() => setNewFolderMenu(null)}
              items={(["conversation", "roleplay", "game"] as const).map((mode) => ({
                label: localize(MODE_CONFIG[mode].shortLabel),
                onSelect: () => void handleCreateFolder(mode),
              }))}
            />
          )}

          <PanelVirtualList
            listKey={`chat-sidebar:${view}:unfiled`}
            count={unfiledChats.length}
            getItemKey={(i) => unfiledChats[i]!.chat.groupId ?? unfiledChats[i]!.chat.id}
            renderRow={(i) => renderChatRow(unfiledChats[i]!)}
            estimateSize={52}
            gap={8}
            pinnedIndex={unfiledChats.findIndex((entry) => entry.chat.id === draggedChatId)}
            scrollToIndex={(() => {
              // Waits for the folders above: arriving after this scroll, they push the open chat below the view.
              if (foldersPending) return undefined;
              const i = unfiledChats.findIndex(
                (entry) =>
                  entry.chat.id === activeChatId || (activeGroupId != null && entry.chat.groupId === activeGroupId),
              );
              return i >= 0 ? i : undefined;
            })()}
          />
        </div>
      </div>

      {multiSelectMode && (
        <SelectionActionBar
          selectedCount={selectedChatIds.size}
          allSelected={modeChats.length > 0 && modeChats.every((chat) => selectedChatIds.has(chat.id))}
          onToggleSelectAll={() => {
            if (modeChats.length > 0 && modeChats.every((chat) => selectedChatIds.has(chat.id))) {
              setSelectedChatIds(new Set());
            } else {
              setSelectedChatIds(new Set(modeChats.map((chat) => chat.id)));
            }
          }}
          extraAction={profileMode === null ? moveSelectedButton : undefined}
          secondaryActions={
            profileMode === null ? undefined : (
              <>
                {moveSelectedButton}
                <Button
                  ref={profileTriggerRef}
                  data-bulk-profile-trigger=""
                  aria-haspopup="dialog"
                  aria-expanded={profilePickerOpen}
                  onClick={() => setProfilePickerOpen((open) => !open)}
                  disabled={selectedChatIds.size === 0 || applyingProfile || bulkProfiles.length === 0}
                  className="flex-1 px-3 py-2 text-xs"
                  title={localizeUi("chat.settingsProfile.label")}
                >
                  <SlidersHorizontal size="0.75rem" />
                  {applyingProfile
                    ? localizeUi("ui.layout.chatsidebar.applyingProfile")
                    : localizeUi("chat.settingsProfile.label")}
                </Button>
              </>
            )
          }
          onExport={() => void handleBatchExport()}
          onDelete={handleBatchDelete}
          onDone={exitMultiSelect}
          deleteTone="accent"
          busy={applyingProfile}
          exportDisabled={applyingProfile}
          deleteDisabled={applyingProfile}
          exporting={bulkExportChats.isPending}
          className="static mx-0"
        />
      )}
      {multiSelectMode && profilePickerOpen && !applyingProfile && selectedChatIds.size > 0 && (
        <PickerWindow
          title={localizeUi("chat.settingsProfile.label")}
          anchorRef={profileTriggerRef}
          onClose={() => setProfilePickerOpen(false)}
        >
          <PickerFolderList
            items={bulkProfileItems}
            folders={[]}
            selectedIds={[]}
            onToggle={(id) => {
              setProfilePickerOpen(false);
              void handleApplyProfileSelected(id);
            }}
            searchLabel={localizeUi("chat.wizard.select.search")}
            emptyLabel={localizeUi("ui.characters.characterlibraryview.loading")}
            noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
          />
        </PickerWindow>
      )}

      <ImportExportModal
        open={chatImportExportOpen}
        onClose={() => setChatImportExportOpen(false)}
        title={localizeUi("ui.modals.importExport.chatsTitle")}
        importDescription={localizeUi("ui.modals.importExport.chatsImportDescription")}
        exportDescription={localizeUi("ui.modals.importExport.chatsExportDescription")}
        items={modeChats.map((chat) => {
          const displayName = getChatDisplayName(chat) || localizeUi("ui.chat.swipepicker.untitled");
          return {
            id: chat.id,
            name: displayName,
            subtitle: chat.name && chat.name !== displayName ? chat.name : undefined,
          };
        })}
        folders={modeFolders.map((folder, index): LibraryFolder => ({
          id: folder.id,
          scope: "presets",
          name: folder.name,
          parentId: folder.parentId ?? null,
          sortOrder: folder.sortOrder ?? index,
          collapsed: Boolean(folder.collapsed),
          paused: false,
          itemIds: modeChats.filter((chat) => chat.folderId === folder.id).map((chat) => chat.id),
          createdAt: folder.createdAt ?? 0,
          updatedAt: folder.updatedAt ?? 0,
        }))}
        onImport={() => setChatImportModalOpen(true)}
        onExport={(ids) => void handleBatchExport(ids)}
        exporting={bulkExportChats.isPending}
      />
      <ImportFileModal
        open={chatImportModalOpen}
        onClose={() => setChatImportModalOpen(false)}
        title={localizeUi("ui.modals.importExport.chatsTitle")}
        prompt={localizeUi("ui.modals.import.dropChatFiles")}
        accept=".jsonl,.zip,application/zip"
        badges={[{ label: localizeUi("ui.modals.import.jsonl") }, { label: localizeUi("ui.modals.import.zip") }]}
        onImportFiles={importChatFiles}
      />

      <PersonalExtensionContributionSlot
        surface="chats"
        position="after-content"
        className="shrink-0 border-t border-[var(--border)]/40"
      />

      {phone && !multiSelectMode && (
        <div
          data-panel-dock=""
          className="flex shrink-0 items-center gap-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-2"
        >
          <div className="min-w-0 flex-1">{searchRow}</div>
          {newChatButton}
        </div>
      )}

      {newChatMenu && (
        <ContextMenu
          x={newChatMenu.x}
          y={newChatMenu.y}
          targetDocument={newChatMenu.doc}
          title={t("navigation.chatSidebar.scope.new")}
          autoFocus
          onClose={() => setNewChatMenu(null)}
          items={(["conversation", "roleplay", "game"] as const).map((mode) => ({
            label: t(`navigation.chatSidebar.new.${mode}`),
            icon: <ChatModeIcon mode={mode} size="0.75rem" />,
            onSelect: () => handleNewChat(mode),
          }))}
        />
      )}

      {/* User Status Selector */}
      <UserStatusFooter
        showScheduleManager={activeTab === "conversation"}
        onOpenScheduleManager={() => setScheduleManagerOpen(true)}
      />

      {scheduleManagerOpen && (
        <Suspense fallback={null}>
          <CharacterScheduleManagerModal open onClose={() => setScheduleManagerOpen(false)} />
        </Suspense>
      )}

      {/* Delete Branch Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={localizeUi("ui.layout.chatsidebar.deleteChat")}
        width="max-w-sm"
        pullToClose={false}
      >
        {deleteTarget && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--mp-radius-surface)] bg-[var(--destructive)]/10">
                <AlertTriangle size="1.125rem" className="text-[var(--destructive)]" />
              </div>
              <p className="text-sm text-[var(--muted-foreground)]">
                {localizeUi("chat.delete.branchChoice", {
                  name: deleteTarget.chatName,
                  count: deleteTarget.branchCount,
                })}
              </p>
            </div>
            <div className={SHEET_CHOICE_GROUP_CLASS}>
              <button
                onClick={() => {
                  deleteChat.mutate({ id: deleteTarget.chatId, force: true });
                  if (activeChatId === deleteTarget.chatId) setActiveChatId(null);
                  setDeleteTarget(null);
                }}
                className={`${SHEET_CHOICE_ROW_CLASS} text-[var(--destructive)]`}
              >
                <Trash2 size="0.8125rem" />
                {localizeUi("ui.layout.chatsidebar.deleteThisBranchOnly")}
              </button>
              <button
                onClick={() => {
                  if (deleteTarget.groupId) {
                    deleteChatGroup.mutate({ groupId: deleteTarget.groupId, force: true });
                    if (activeGroupId === deleteTarget.groupId) setActiveChatId(null);
                  }
                  setDeleteTarget(null);
                }}
                className={`${SHEET_CHOICE_ROW_CLASS} font-semibold text-[var(--destructive)]`}
              >
                <Trash2 size="0.8125rem" />
                {localizeUi("ui.characters.spritestab.deleteAll")} {deleteTarget.branchCount}{" "}
                {localizeUi("ui.layout.chatsidebar.branches_f578227")}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </nav>
  );
}

/** Past this depth a branch still renders, but without another step of indent. */
const MAX_BRANCH_NESTING = 4;
/** A nested level: its line sits under the parent branch's name (the row's px-2). */
const BRANCH_LEVEL_CLASS = "ml-2 flex flex-col gap-2 border-l border-[var(--marinara-chat-chrome-accent)]/45 pl-1.5";

// Every branch shares the chat's characters, so a branch row drops the avatar and keeps only what
// tells branches apart: the name, when it was last active, and whether it needs attention. One row
// style at every depth, so the indent alone says who belongs to whom.
function BranchRow({
  chatId,
  name,
  relativeTime,
  isActive,
  isSelected,
  multiSelectMode,
  unread,
  isBusy,
  deleteLabel,
  onSelect,
  onToggleSelect,
  onDelete,
}: {
  chatId: string;
  name: string;
  relativeTime: string | null;
  isActive: boolean;
  isSelected: boolean;
  multiSelectMode: boolean;
  unread: number;
  isBusy: boolean;
  deleteLabel: string;
  onSelect: () => void;
  onToggleSelect: () => void;
  onDelete: () => void;
}) {
  // Same click semantics as every other row: multi-select selects, otherwise it opens the chat.
  const handleClick = multiSelectMode ? onToggleSelect : onSelect;
  const { t } = useTranslation();
  const rowMenu = useContextMenu();
  return (
    <div
      role="button"
      tabIndex={0}
      data-chat-id={chatId}
      onContextMenu={(event) => {
        if (!multiSelectMode) rowMenu.open(event, undefined);
      }}
      aria-pressed={multiSelectMode ? isSelected : undefined}
      title={name}
      onClick={handleClick}
      onKeyDown={(event) => activateRowFromKey(event, handleClick)}
      className={cn(
        "mp-surface group relative flex min-h-[var(--mp-height)] min-w-0 cursor-pointer items-center gap-2 py-1.5 pl-2 transition-colors",
        multiSelectMode ? "pr-3" : "pr-13 max-md:pr-12",
        multiSelectMode && isSelected
          ? "mari-chrome-accent-surface mari-accent-animated bg-[var(--mp-selected)]!"
          : isActive && "bg-[var(--mp-selected)]! ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
      )}
    >
      {multiSelectMode && (
        <span className="mari-chrome-accent-icon mari-accent-animated shrink-0">
          {isSelected ? (
            <CheckSquare size="0.75rem" />
          ) : (
            <SquareIcon size="0.75rem" className="text-[var(--muted-foreground)]" />
          )}
        </span>
      )}
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-[0.8125rem] font-semibold",
          isActive ? "mari-chrome-text-strong" : "mari-chrome-text",
        )}
      >
        {name}
      </span>
      {isBusy && <Spinner size="sm" className="shrink-0 text-[var(--muted-foreground)]" />}
      {!isActive && !multiSelectMode && unread > 0 && (
        <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[0.5625rem] font-bold leading-none text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
      {relativeTime && (
        <span className="mari-chrome-accent-text-muted shrink-0 text-[0.6875rem] tabular-nums">{relativeTime}</span>
      )}
      {!multiSelectMode && (
        <LibraryRowActions>
          <LibraryDeleteButton label={deleteLabel} onDelete={onDelete} />
        </LibraryRowActions>
      )}
      {rowMenu.menu && (
        <ContextMenu
          x={rowMenu.menu.x}
          y={rowMenu.menu.y}
          targetDocument={rowMenu.menu.targetDocument}
          title={name}
          onClose={rowMenu.close}
          items={[
            {
              label: t("lorebook.editor.batch.delete"),
              icon: <Trash2 size="0.75rem" />,
              destructive: true,
              onSelect: onDelete,
            },
          ]}
        />
      )}
    </div>
  );
}

// FolderRow (self-contained state for menu/rename)
/** Whether a drag is over this folder itself rather than one of its subfolders. */
function isInnermostFolder(event: { target: EventTarget; currentTarget: EventTarget }) {
  const node = event.target as Node;
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest("[data-chat-folder-id]") === event.currentTarget;
}

function FolderRow({
  folderDragBindings,
  folder,
  entries,
  shownCount,
  chatCount,
  forceExpanded = false,
  canAddSubfolder,
  subfolders,
  renderChatRow,
  onToggleCollapse,
  onRename,
  onDelete,
  onNewSubfolder,
  onMoveFolder,
  draggedChatId,
  activeChatId,
  activeGroupId,
  onDropChat,
  faces,
}: {
  folderDragBindings: ReturnType<ReturnType<typeof useLibraryFolderDrag>["bind"]>;
  folder: ChatFolder;
  /** The chats directly in this folder, as shown. */
  entries: { chat: any; branchCount: number }[];
  /** The chats shown in this folder and its subfolders. */
  shownCount: number;
  /** The chats directly in this folder, filtered or not. */
  chatCount: number;
  forceExpanded?: boolean;
  /** False at the sixth level (#10402). */
  canAddSubfolder: boolean;
  /** Its subfolders' rows, drawn above its chats. */
  subfolders: React.ReactNode;
  renderChatRow: (entry: any) => React.ReactNode;
  onToggleCollapse: (folder: ChatFolder) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (folder: ChatFolder, chatCount: number) => void;
  onNewSubfolder: (folder: ChatFolder) => void;
  onMoveFolder: (folder: ChatFolder) => void;
  draggedChatId: string | null;
  activeChatId: string | null;
  activeGroupId: string | null;
  onDropChat: (chatIds: string[], folderId: string | null) => void;
  faces: React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(folder.name);
  const [isDropTarget, setIsDropTarget] = useState(false);
  const handleFolderRenameGesture = useFolderRenameGesture();
  const canToggleCollapse = !forceExpanded;
  const isExpanded = forceExpanded || !folder.collapsed;

  useEffect(() => {
    if (!renaming) setRenameValue(folder.name);
  }, [folder.name, renaming]);

  const beginRename = () => {
    setRenameValue(folder.name);
    setRenaming(true);
  };

  return (
    <Reorder.Item
      {...folderDragBindings}
      value={folder.id}
      // framer-motion 14.6+ makes each item a tab stop with its own keys; the folder header is the stop here.
      tabIndex={-1}
      layout="position"
      data-chat-folder-id={folder.id}
      dragListener={false}
      as="div"
      onDragEnter={(event) => {
        if (!draggedChatId) return;
        event.preventDefault();
        setIsDropTarget(isInnermostFolder(event));
      }}
      onDragOver={(event) => {
        if (!draggedChatId) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        // Over a subfolder, the subfolder lights up instead of this one.
        setIsDropTarget(isInnermostFolder(event));
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDropTarget(false);
        }
      }}
      onDrop={(event) => {
        if (!draggedChatId) return;
        event.preventDefault();
        event.stopPropagation();
        const chatId =
          event.dataTransfer.getData("application/x-marinara-chat-id") ||
          event.dataTransfer.getData("text/plain") ||
          draggedChatId;
        const chatIdsPayload = event.dataTransfer.getData("application/x-marinara-chat-ids");
        const chatIds = chatIdsPayload ? (JSON.parse(chatIdsPayload) as string[]) : [chatId];
        if (chatIds.length > 0) onDropChat(chatIds, folder.id);
        setIsDropTarget(false);
      }}
      className={cn(
        "flex flex-col rounded-[var(--mp-radius-surface)] transition-colors",
        isDropTarget &&
          "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
      )}
    >
      {/* Folder header */}
      <div className="group relative flex min-h-[var(--mp-height)] items-center gap-2 rounded-[var(--mp-radius-surface)] px-2 hover:bg-[var(--mp-surface-hover)]!">
        <div
          data-drag-surface
          role="button"
          tabIndex={0}
          aria-expanded={isExpanded}
          aria-label={localizeUi("ui.layout.folderrow.value1FolderValue2DoubleTapOrPressF2To", {
            value1: isExpanded
              ? localizeUi("ui.panels.ttsconfigcard.collapse")
              : localizeUi("ui.panels.ttsconfigcard.expand"),
            value2: folder.name,
          })}
          title={localizeUi("ui.panels.backgroundpicker.doubleClickDoubleTapOrPressF2ToRename")}
          onClick={(e) =>
            handleFolderRenameGesture(folder.id, e, {
              onSingleClick: () => {
                if (canToggleCollapse) onToggleCollapse(folder);
              },
              onRename: beginRename,
            })
          }
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            handleFolderRenameKeyDown(e, {
              onSingleClick: () => {
                if (canToggleCollapse) onToggleCollapse(folder);
              },
              onRename: beginRename,
            });
          }}
          className="flex min-h-[var(--mp-height)] min-w-0 flex-1 items-center gap-2 rounded-[var(--mp-radius-control)]"
        >
          <FolderTile />
          {renaming ? (
            <input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  onRename(folder.id, renameValue);
                  setRenaming(false);
                }
                if (e.key === "Escape") {
                  setRenaming(false);
                  setRenameValue(folder.name);
                }
              }}
              onBlur={(e) => {
                e.stopPropagation();
                onRename(folder.id, renameValue);
                setRenaming(false);
              }}
              className="flex-1 bg-transparent text-xs font-semibold text-[var(--foreground)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/40 min-w-0"
            />
          ) : (
            <span className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-1.5">
              <span className="mari-chrome-text truncate text-sm font-bold">{folder.name}</span>
              <FolderCount count={shownCount} />
            </span>
          )}
        </div>
        {!isExpanded && faces}
        <LibraryFolderActions
          expanded={isExpanded}
          onToggle={() => canToggleCollapse && onToggleCollapse(folder)}
          onStartRename={beginRename}
          canAddSubfolder={canAddSubfolder}
          onCreateSubfolder={() => onNewSubfolder(folder)}
          onMove={() => onMoveFolder(folder)}
          onDelete={() => onDelete(folder, chatCount)}
          deleteLabel={localizeUi("ui.folders.deleteTitle")}
        />
      </div>
      {/* Folder contents: its subfolders, then its chats */}
      <SmoothFolderContent
        open={isExpanded && (entries.length > 0 || subfolders != null)}
        className="ml-4 border-l border-[var(--border)]/20 pl-1"
        innerClassName="flex flex-col gap-2 pt-2"
      >
        {subfolders}
        <PanelVirtualList
          listKey={`chat-sidebar:folder:${folder.id}`}
          count={entries.length}
          getItemKey={(i) => entries[i]!.chat.groupId ?? entries[i]!.chat.id}
          renderRow={(i) => renderChatRow(entries[i]!)}
          estimateSize={52}
          gap={8}
          pinnedIndex={entries.findIndex((entry) => entry.chat.id === draggedChatId)}
          scrollToIndex={(() => {
            const i = entries.findIndex(
              (entry) =>
                entry.chat.id === activeChatId || (activeGroupId != null && entry.chat.groupId === activeGroupId),
            );
            return i >= 0 ? i : undefined;
          })()}
        />
      </SmoothFolderContent>
    </Reorder.Item>
  );
}

// Status config
const STATUS_OPTIONS: Array<{
  value: UserStatus;
  label: string;
  description: string;
  color: string;
  icon: React.ReactNode;
}> = [
  {
    value: "active",
    label: "Active",
    description: "You're online and available",
    color: "bg-green-500",
    icon: <Circle size="0.625rem" className="fill-green-500 text-green-500" />,
  },
  {
    value: "idle",
    label: "Idle",
    description: "Automatic when you're away",
    color: "bg-yellow-500",
    icon: <Moon size="0.625rem" className="text-yellow-500" />,
  },
  {
    value: "dnd",
    label: "Do Not Disturb",
    description: "Suppress auto messages",
    color: "bg-red-500",
    icon: <MinusCircle size="0.625rem" className="text-red-500" />,
  },
  {
    value: "invisible",
    label: "Invisible",
    description: "Hide your status from models",
    color: "bg-gray-400",
    icon: <Circle size="0.625rem" className="fill-gray-400 text-gray-400" />,
  },
];

function UserStatusFooter({
  showScheduleManager,
  onOpenScheduleManager,
}: {
  showScheduleManager: boolean;
  onOpenScheduleManager: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const userStatus = useUIStore((s) => s.userStatus);
  const userActivity = useUIStore((s) => s.userActivity);
  const recentUserActivities = useUIStore((s) => s.recentUserActivities);
  const setUserStatusManual = useUIStore((s) => s.setUserStatusManual);
  const setUserActivity = useUIStore((s) => s.setUserActivity);
  const rememberUserActivity = useUIStore((s) => s.rememberUserActivity);
  const forgetUserActivity = useUIStore((s) => s.forgetUserActivity);
  const [open, setOpen] = useState(false);
  const [activityFocused, setActivityFocused] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);
  const activityInputRef = useRef<HTMLInputElement>(null);

  // A press outside the footer, or Escape, closes the status menu. Escape closes it before the sidebar: with Escape off,
  // the open menu would sit on top of the phone sheet's layer and the press would close nothing.
  useDismiss(ref, open, () => setOpen(false), { back: false });

  // The arrow keys work from a row, so opening focuses the current status, like the right-click menus. Closing hands
  // focus back to the button, unless a press has already moved it elsewhere.
  useEffect(() => {
    if (!open) return;
    const menu = statusMenuRef.current;
    const button = statusButtonRef.current;
    (menu?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu?.querySelector("button"))?.focus({
      preventScroll: true,
    });
    return () => {
      const active = document.activeElement;
      if (!active || active === document.body || menu?.contains(active)) button?.focus({ preventScroll: true });
    };
  }, [open]);

  const current = STATUS_OPTIONS.find((s) => s.value === userStatus) ?? STATUS_OPTIONS[0]!;
  const recentActivitySuggestions = useMemo(() => {
    const currentActivity = userActivity.replace(/\s+/g, " ").trim().toLowerCase();
    return recentUserActivities
      .filter((activity) => activity.trim() && activity.trim().toLowerCase() !== currentActivity)
      .slice(0, 3);
  }, [recentUserActivities, userActivity]);

  const commitCurrentActivity = useCallback(() => {
    const normalized = userActivity.replace(/\s+/g, " ").trim().slice(0, 120);
    if (normalized !== userActivity) setUserActivity(normalized);
    if (normalized) rememberUserActivity(normalized);
  }, [rememberUserActivity, setUserActivity, userActivity]);

  const applyRecentActivity = useCallback(
    (activity: string) => {
      setUserActivity(activity);
      rememberUserActivity(activity);
      activityInputRef.current?.focus();
      setActivityFocused(false);
    },
    [rememberUserActivity, setUserActivity],
  );

  return (
    <div ref={ref} className="relative border-t border-[var(--border)]/30 px-3 py-2">
      {/* Popup */}
      {open && (
        <div
          ref={statusMenuRef}
          role="menu"
          aria-label={localizeUi("ui.layout.userstatusfooter.changeActivityStatus")}
          onKeyDown={handleMenuKeyDown}
          className="mari-menu absolute bottom-full left-2 right-2 mb-1 overflow-hidden py-1"
        >
          <MenuItems
            items={STATUS_OPTIONS.map((opt) => ({
              label: opt.label,
              hint: opt.description,
              icon: <span className={`block h-2 w-2 rounded-full ${opt.color}`} />,
              checked: userStatus === opt.value,
              onSelect: () => setUserStatusManual(opt.value),
            }))}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <Button
          size="panel"
          ref={statusButtonRef}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="min-w-0 shrink-0"
          title={localizeUi("ui.layout.userstatusfooter.changeActivityStatus")}
          aria-label={localizeUi("ui.layout.userstatusfooter.changeActivityStatus")}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${current.color}`} />
          <span className="mari-chrome-text max-w-20 truncate text-xs">{current.label}</span>
        </Button>
        <div
          className="flex min-w-0 flex-1"
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) return;
            commitCurrentActivity();
            setActivityFocused(false);
          }}
        >
          <Input
            ref={activityInputRef}
            value={userActivity}
            onChange={(event) => setUserActivity(event.target.value)}
            onFocus={() => setActivityFocused(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                event.preventDefault();
                setActivityFocused(false);
                event.currentTarget.blur();
              }
            }}
            maxLength={120}
            placeholder={localizeUi("ui.layout.userstatusfooter.whatAreYouDoing")}
            aria-label={localizeUi("ui.layout.userstatusfooter.customActivity")}
            compact
            className="h-[var(--mp-height)] min-w-0 flex-1 px-3 py-0 text-xs"
          />
          {activityFocused && !open && recentActivitySuggestions.length > 0 && (
            <div className="mari-menu absolute bottom-full left-2 right-2 mb-1 p-1.5">
              <div className="mp-label px-2">{localizeUi("ui.layout.userstatusfooter.recentStatus")}</div>
              {recentActivitySuggestions.map((activity) => {
                const removeLabel = localizeUi("ui.layout.userstatusfooter.removeRecentStatus", { activity });
                return (
                  <div
                    key={activity}
                    className="relative flex rounded-[var(--mp-radius-control)] transition-colors focus-within:bg-[var(--accent)] hover:bg-[var(--accent)]"
                  >
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => applyRecentActivity(activity)}
                      className="min-h-[var(--mp-height)] min-w-0 flex-1 truncate py-1.5 ps-2 pe-8 rounded-[var(--mp-radius-control)] text-start text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:pe-9"
                    >
                      {activity}
                    </button>
                    <button
                      type="button"
                      aria-label={removeLabel}
                      title={removeLabel}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        activityInputRef.current?.focus();
                        forgetUserActivity(activity);
                      }}
                      className={cn(
                        "absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-(--mp-radius-control) text-[var(--muted-foreground)] transition-colors max-md:w-9 rtl:left-0 rtl:right-auto",
                        "hover:text-[var(--foreground)] focus-visible:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
                      )}
                    >
                      <X size="0.75rem" className="mari-rgb-static-icon" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <IconButton size="tool" onClick={openActivityOverview} label={localizeUi("chatInsights.activity.open")}>
          <Activity className="shrink-0" size="1rem" strokeWidth={2.25} />
        </IconButton>
        {showScheduleManager && (
          <IconButton
            size="tool"
            onClick={onOpenScheduleManager}
            label={localizeUi("ui.layout.chatsidebar.characterScheduleManager")}
          >
            <CalendarClock className="shrink-0" size="1rem" strokeWidth={2.25} />
          </IconButton>
        )}
      </div>
    </div>
  );
}
