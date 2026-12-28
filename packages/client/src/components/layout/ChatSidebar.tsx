import { scrollBehavior } from "../../lib/reduced-motion";
import { Select } from "../ui/Select";
import { InlineModalContext } from "../ui/modal-context";
import { insertLibraryItems } from "../../lib/library-order";
import { preloadChatSurface } from "../chat/chat-surface-preload";
import { scheduleBackgroundPreload } from "../../lib/background-preload";
import { beginSplitDrag, dropSplitAt, endSplitDrag } from "../overhaul/split-view";
import {
  isOverhaulActive,
  isOverhaulLook,
  isOverhaulMobile,
  useOverhaulActive,
  useOverhaulStore,
  useOverhaulMobile,
  useOverhaulTouchMessages,
} from "../../stores/overhaul.store";
import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { useSegmentedFit } from "../../hooks/use-segmented-fit";
// ──────────────────────────────────────────────
// Layout: Chat Sidebar (polished with rich buttons)
// ──────────────────────────────────────────────
import { hasEditorLeaveHandler } from "../../lib/editor-leave";
import {
  MessageCircle,
  MessageSquareText,
  Search,
  Trash2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Check,
  Download,
  GitBranch,
  AlertTriangle,
  X,
  Circle,
  Moon,
  MinusCircle,
  FolderPlus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CheckSquare,
  Square as SquareIcon,
  ArrowUpDown,
  Tag,
  Loader2,
  MessageSquare,
  PhoneIncoming,
  CalendarClock,
  TextSearch,
  Activity,
  MoreHorizontal,
  RefreshCw,
  ArrowDown,
  FolderInput,
  Folder as FolderIcon,
  Archive,
  ArchiveRestore,
  Upload,
  SlidersHorizontal,
} from "lucide-react";
import { openDeletedChatsPage } from "../overhaul/library-navigation";
import { RecentlyDeletedIcon } from "../ui/RecentlyDeletedIcon";
import { useQueryClient } from "@tanstack/react-query";
import { usePullToRefresh } from "../../hooks/use-pull-to-refresh";
import { openActivityOverview, openGlobalSearch, searchAllChatsOffer } from "../../lib/chat-insights";
import { chatRowTagsText, normalizeChatTags } from "../../lib/chat-tags";
import {
  chatKeys,
  conversationStatusKeys,
  useBulkExportChats,
  useChats,
  useExportChat,
  useChatRowPreviews,
  useCreateChat,
  useDeleteChat,
  useDeleteChatGroup,
  useUpdateChat,
  useUpdateChatMetadata,
  useSetChatArchived,
  usePrefetchChatMessages,
  offerChatsDeleteUndo,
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
  folderKeys,
} from "../../hooks/use-chat-folders";
import { useCharacterSummaries } from "../../hooks/use-characters";
import { handleFolderRenameKeyDown, useFolderRenameGesture } from "../../hooks/use-folder-rename-gesture";
import { useChatStore } from "../../stores/chat.store";
import {
  confirmNonEmptyFolderDelete,
  promptFolderParent,
  promptMoveToFolder,
  showConfirmDialog,
  showPromptDialog,
  showConfirmWithOptionDialog,
} from "../../lib/app-dialogs";
import { confirmSoftDelete } from "../../lib/soft-delete-confirm";
import { quotedName } from "../../lib/library-trash";
import { folderTree, MAX_FOLDER_DEPTH, nestFolders, withFolderDescendants } from "../../lib/folder-tree";
import { requestCloseAllSurfaces } from "../../lib/back-layers";
import {
  isMobileShellViewport,
  selectSidebarShown,
  useUIStore,
  type ChatListSort,
  type UserStatus,
} from "../../stores/ui.store";
import { chatRowMessageTotal, formatMessageTotal, groupMessageTotals } from "../../lib/chat-message-total";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { chatBackgroundMetadataToUrl } from "../../lib/backgrounds";
import { formatRelativeContact } from "../../lib/relative-time";
import { isSetupKeptForLater, isUnfinishedSetup } from "../../hooks/use-setup-drafts";
import { ChatRowPeek } from "./ChatRowPeek";
import { useMenuKeyboard } from "../../hooks/use-menu-keyboard";
import {
  Fragment,
  lazy,
  memo,
  startTransition,
  Suspense,
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { usePresenceClock } from "../../hooks/use-presence-clock";
import { useDismiss } from "../../hooks/use-dismiss";
import { usePanelKeyboardFocus } from "./use-panel-keyboard-focus";
import { PanelErrorState, PanelListSkeleton } from "../ui/PanelStates";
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
import {
  parseChatMetadata,
  getChatDisplayName,
  getChatDisplayParts,
  splitAtDisplaySuffix,
  stripChatDateSuffix,
} from "../../lib/chat-display";
import { buildChatBranchRows, hasChatBranchLineage, type BranchTreeRow } from "../../lib/chat-branch-tree";
import {
  compareChatsByActivityDesc,
  compareChatsByCreatedAtAsc,
  compareChatsByCreatedAtDesc,
  getChatActivityTime,
} from "../../lib/chat-recency";
import { sortPanelFolders } from "../../lib/panel-sort";
import { getCurrentGameGroupRepresentative } from "../../lib/game-session-resolution";
import { api } from "../../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import type { STChatImportNote } from "../../lib/st-import-report";
import { showChatImportReport } from "../../lib/show-chat-import-report";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { PickerWindow } from "../ui/PickerWindow";
import { PickerFolderList } from "../ui/PickerFolderList";
import { useProfilePickerItems } from "../chat/ProfilePickerField";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { HelpTooltip } from "../ui/HelpTooltip";
import { MobileChatsHomeButton, MobileLibraryButton } from "../overhaul/MobileTopBar";
import { useMatchMedia } from "../../hooks/use-match-media";
import { SwipeActionsRow, type SwipeAction } from "../overhaul/SwipeActionsRow";
import { RowActionSheet } from "../overhaul/RowActionSheet";
import { KitMoreButton, useKitMenu, type KitAction } from "../overhaul/LibraryKit";
import { orderRowMenu } from "../overhaul/row-menu-order";
import { useChatRowPreviewSlot } from "../../lib/theme-slots";
import { TagFilter, countItemTags, matchesPickedTags } from "../overhaul/TagFilter";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { PersonalExtensionContributionSlot } from "../extensions/PersonalExtensionContributionSlot";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { ImportChatModal, type ImportChatMode } from "../modals/ImportChatModal";
import { appendImportTags, DEFAULT_IMPORT_TAGS, type ImportTagChoice } from "../modals/ImportTagChecks";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { introductionMakesChat } from "../../lib/ai-introduction-state";
import { Spinner } from "../ui/Spinner";
import { Button } from "../ui/Button";
import { handleMenuKeyDown, MenuItems } from "../ui/Popover";
import { Input } from "../ui/Input";

// Opened from a menu only, so it loads on first use instead of weighing on the AppShell chunk.
const CharacterScheduleManagerModal = lazy(async () => ({
  default: (await import("../chat/CharacterScheduleManagerModal")).CharacterScheduleManagerModal,
}));

type ChatSortOption = ChatListSort;

/** One row of the list: the chat, plus its branches when the group has recorded lineage. */
type ChatListEntry = {
  chat: Chat;
  branchCount: number;
  branchRows?: BranchTreeRow<Chat>[];
};
// 40 rows at a time, the next 40 joining as you scroll near the end: every row is ~45 elements, and 100 of
// them made each sidebar toggle and chat switch re-style ~4,500 elements (1-2 s on an iPad, Nov 14).
const CHAT_LIST_PAGE_SIZE = 40;

/** "Load more", pressed for you when it scrolls within reach (you can still press it). */
function LoadMoreChatsButton({ onLoadMore, children }: { onLoadMore: () => void; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const latest = useRef(onLoadMore);
  latest.current = onLoadMore;
  useEffect(() => {
    const button = ref.current;
    if (!button || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) latest.current();
      },
      { rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => latest.current()}
      className="mari-chrome-control mari-chrome-control--primary justify-center text-xs"
    >
      {children}
    </button>
  );
}

const CONVERSATION_STATUS_PRIORITY: Record<ConversationPresenceStatus, number> = {
  online: 0,
  idle: 1,
  offline: 2,
  dnd: 3,
};

const CONVERSATION_STATUS_DOT_CLASS: Record<ConversationPresenceStatus, string> = {
  online: "bg-[var(--mari-status-online)]",
  idle: "bg-[var(--mari-status-idle)]",
  offline: "bg-[var(--mari-status-offline)]",
  dnd: "bg-[var(--mari-status-dnd)]",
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

function normalizeChatCharacterIds(value: unknown): string[] {
  const parsed = (() => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value.trim() ? [value] : [];
    }
  })();

  return Array.isArray(parsed)
    ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map((id) => id.trim())
    : [];
}

/** "New folder", or "New folder 2" and on when that is taken (it was "unnamed", QC panel 4 #44). */
function getNextUnnamedFolderName(existingFolders: Array<{ name: string }>, base: string): string {
  const names = new Set(existingFolders.map((folder) => folder.name.trim().toLowerCase()).filter(Boolean));
  if (!names.has(base.toLowerCase())) return base;
  let index = 2;
  while (names.has(`${base} ${index}`.toLowerCase())) index += 1;
  return `${base} ${index}`;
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

/**
 * The open chat, as the list marks it. The list follows a chat switch in a transition, right after the switch's first
 * frame, instead of drawing all its rows before the new chat shows (a tablet held sideways, QC Nov 28).
 */
function useActiveChatIdAfterSwitch() {
  const [activeChatId, setActiveChatId] = useState(() => useChatStore.getState().activeChatId);
  useEffect(() => {
    // A switch between the first render and this subscription.
    setActiveChatId(useChatStore.getState().activeChatId);
    return useChatStore.subscribe((state, previous) => {
      if (state.activeChatId !== previous.activeChatId) startTransition(() => setActiveChatId(state.activeChatId));
    });
  }, []);
  return activeChatId;
}

/** No tag picked. One shared array, so clearing an empty pick (every chat switch does) draws nothing again. */
const NO_TAGS: string[] = [];

/** Memo: it takes no props, so the shell redrawing for a new chat leaves the list to its own store reads. */
export const ChatSidebar = memo(function ChatSidebar() {
  const { t: localizeUi, i18n } = useUiTranslation();
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const overhaulDesktop = useOverhaulActive();
  const overhaulMobile = useOverhaulMobile();
  // Library side = Left: the list's own Library button sits on the left too, as in the top bar (owner, Dec 6).
  const libraryLeft = useUIStore((s) => s.sidebarSide === "left");
  // Touch screens in the new layout (phones, and tablets held sideways): swipe a row left for Pin,
  // Rename and Delete, or long-press it for the same actions in a sheet (panel 3, PP2, PT2, PT6).
  const overhaulTouch = useOverhaulTouchMessages();
  const swipeGesturesOn = useUIStore((s) => s.swipeGestures);
  const swipeRows = overhaulTouch && swipeGesturesOn;
  const [swipeOpenChatId, setSwipeOpenChatId] = useState<string | null>(null);
  const rowActionsRef = useRef(new Map<string, { title: string; actions: SwipeAction[] }>());
  const [rowSheet, setRowSheet] = useState<{ title: string; actions: SwipeAction[] } | null>(null);
  // Right-click, Shift+F10 or the menu key on a row (computer, new layout): the row's actions as a menu.
  // The list header ⋯ keeps its own order; chat rows are put in the shared row order where they are built.
  const rowMenu = useKitMenu({ keepOrder: true });
  const closeRowSheet = useCallback(() => setRowSheet(null), []);
  const updateChatMetadata = useUpdateChatMetadata();
  const setChatArchived = useSetChatArchived();
  // The overhaul look (compact rows, previews, mode counts) applies to phones too.
  const overhaulActive = overhaulDesktop || overhaulMobile;
  const { data: chats, isError: chatsError, isLoading, isFetching, refetch: refetchChats } = useChats();
  // A Game chat opens a much larger surface than the others. Its code comes in the background once the list holds a
  // Game chat (tier 1), and first in line once the Game tab is picked (panel 4 #12: 7 s and 44 loads on an iPad).
  const hasGameChat = !!chats?.some((chat) => chat.mode === "game");
  useEffect(() => {
    if (hasGameChat) scheduleBackgroundPreload("chat-surface:game", () => preloadChatSurface("game"));
  }, [hasGameChat]);
  // Conversation / Roleplay / Game in a narrow sidebar: the icons step aside first, then the counts, and only then
  // does "Conversation" become "Convo", so nothing spills out of its pill (data-fit 1-3, overhaul.css).
  const modeTabsRef = useSegmentedFit<HTMLDivElement>(3, overhaulActive, [chats?.length, localize]);
  const chatRowPreviewSlot = useChatRowPreviewSlot();
  const { data: chatRowPreviews } = useChatRowPreviews(chats, chatRowPreviewSlot);
  const { data: connections } = useConnections();
  const createChat = useCreateChat();
  const prefetchChatMessages = usePrefetchChatMessages();
  const { data: chatPresetsData } = useChatPresets();
  const applyChatPreset = useApplyChatPreset();
  const deleteChat = useDeleteChat();
  const renameChat = useUpdateChat();
  const exportChat = useExportChat();
  const deleteChatGroup = useDeleteChatGroup();
  const bulkExportChats = useBulkExportChats();
  const activeChatId = useActiveChatIdAfterSwitch();
  // The row lit as "on screen" follows the main side: with Professor Mari, the Docs, a Library page or an app in
  // front of the chat (Ctrl+J from a chat), no chat is lit (QC panel 4 #20). The chat itself stays open behind it.
  const mainShowsOtherPage = useOverhaulStore(
    (s) =>
      s.enabled &&
      !!(s.activeMari || s.activeDocsTab || s.activeSchedules || s.activePromptViewer || s.activeApp || s.libraryPage),
  );
  const shownChatId = mainShowsOtherPage ? null : activeChatId;
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const unreadCounts = useChatStore((s) => s.unreadCounts);
  const hydrateUnread = useChatStore((s) => s.hydrateUnread);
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
  // The list loads chats from other devices only when it is told to: pull it down on a touch screen, or press
  // Refresh (the computer's header, the phone's ⋯ menu).
  const queryClient = useQueryClient();
  const [listRefreshing, setListRefreshing] = useState(false);
  const refreshChatList = useCallback(async () => {
    setListRefreshing(true);
    try {
      await Promise.all([
        queryClient.refetchQueries({ queryKey: chatKeys.list() }),
        queryClient.refetchQueries({ queryKey: folderKeys.list() }),
        queryClient.invalidateQueries({ queryKey: conversationStatusKeys.all }),
      ]);
    } finally {
      setListRefreshing(false);
    }
  }, [queryClient]);
  const listPull = usePullToRefresh(chatListRef, { enabled: overhaulTouch, onRefresh: refreshChatList });
  // One interval for the whole list: a 60s-cadence clock so schedule/override-derived
  // status dots refresh when time alone changes them, without per-row timers.
  const presenceNow = usePresenceClock();
  const chatListBackgrounds = useUIStore((s) => s.chatListBackgrounds);
  const chatListShowTime = useUIStore((s) => s.chatListShowTime);
  const chatListShowMessages = useUIStore((s) => s.chatListShowMessages);
  // Hover-only row parts (background peek, pencil and tag buttons) are left out on touch screens:
  // never seen there, yet every one of them was restyled on each tab switch (Nov 15, iPad).
  const canHover = useMatchMedia("(hover: hover)");
  const hasAnyDetailOpen = useUIStore((s) => s.hasAnyDetailOpen);
  const editorDirty = useUIStore((s) => s.editorDirty);
  const setSidebarOpen = useUIStore((s) => s.setSidebarOpen);
  const sidebarIsOpen = useUIStore(selectSidebarShown);
  const sidebarNavRef = useRef<HTMLElement>(null);
  const closeSidebarFromKeyboard = useCallback(() => setSidebarOpen(false), [setSidebarOpen]);
  const sidebarKeyboard = usePanelKeyboardFocus({
    open: sidebarIsOpen,
    containerRef: sidebarNavRef,
    // On a phone Chats is a row of the top bar's More menu, so focus goes back to More.
    toggleSelector: '[data-component="TopBar"] [data-tour="sidebar-toggle"], [data-topbar-more]',
    onClose: closeSidebarFromKeyboard,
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

  const [searchQuery, setSearchQuery] = useState("");
  const searchAllOffer = searchAllChatsOffer(searchQuery);
  const manualOrder = useLibraryOrder("chat");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  // Remembered and the same on every device (Settings sync), like the Library pages' sorts.
  const sort = useUIStore((s) => s.chatListSort);
  const setSort = useUIStore((s) => s.setChatListSort);
  // Picked tags: the classic layout picks one chip at a time, the new layout's Tags selector several
  // (chats carrying all of them, or "Untagged").
  const [pickedTags, setPickedTags] = useState<string[]>(NO_TAGS);
  // The "Archived" filter (owner call 18): the list shows only archived chats while it is on, and none of them
  // otherwise.
  const [showArchived, setShowArchived] = useState(false);
  const activeTag = pickedTags[0] ?? null;
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"conversation" | "roleplay" | "game">("conversation");
  const [scheduleManagerOpen, setScheduleManagerOpen] = useState(false);
  const [visibleChatLimit, setVisibleChatLimit] = useState(CHAT_LIST_PAGE_SIZE);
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
  const chatImportInputRef = useRef<HTMLInputElement>(null);
  const suppressTouchDragClickRef = useRef(false);

  const [multiSelectMode, setMultiSelectMode] = useState(false);
  // New layout on phones: sort, select, new folder, import and message search live in one ⋯ menu.
  const [ovmListMenuOpen, setOvmListMenuOpen] = useState(false);
  // A11Y3: same keys as every other menu (arrows, Escape back to ⋯).
  const ovmListMenuKeys = useMenuKeyboard({
    open: ovmListMenuOpen,
    onOpen: () => setOvmListMenuOpen(true),
    onClose: () => setOvmListMenuOpen(false),
  });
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

  useEffect(() => {
    if (!chatModeShortcutRequest) return;
    setActiveTab(chatModeShortcutRequest.mode);
    setSearchQuery("");
    setPickedTags(NO_TAGS);
    setTagsExpanded(false);
    exitMultiSelect();
  }, [chatModeShortcutRequest, exitMultiSelect]);

  // Exit multi-select when switching tabs
  useEffect(() => {
    exitMultiSelect();
    setPickedTags(NO_TAGS);
    setTagsExpanded(false);
  }, [activeTab, exitMultiSelect]);

  useEffect(() => {
    setVisibleChatLimit(CHAT_LIST_PAGE_SIZE);
  }, [activeTab, searchQuery, pickedTags, sort]);

  // The open chat stays in the list while it is archived (opened from search), marked Archived, so its row is there.
  const openArchivedGroup = useMemo(() => {
    const open = activeChatId ? chats?.find((chat) => chat.id === activeChatId) : undefined;
    return open?.archivedAt ? (open.groupId ?? open.id) : null;
  }, [chats, activeChatId]);
  const modeChats = useMemo(
    () =>
      (chats ?? []).filter(
        (chat) =>
          chat.mode === activeTab &&
          !(chat.mode === "conversation" && chat.metadata?.gameId) &&
          // A new chat still in its setup is a draft, not a chat yet: it joins the list once set up
          // (or kept as "Setup not finished"). It showed as a stray "New Conversation" (Nov 15).
          !isUnfinishedSetup(chat) &&
          (Boolean(chat.archivedAt) === showArchived ||
            (!showArchived && openArchivedGroup !== null && (chat.groupId ?? chat.id) === openArchivedGroup)),
      ),
    [chats, activeTab, showArchived, openArchivedGroup],
  );
  // With no chat open, the list first opens on the mode of the most recent chat, not always on Conversation: someone
  // with only Roleplay chats saw "No conversations yet" next to Home's three recent chats (QC panel Dec 1, #7). An open
  // chat picks its own mode (the sync below), and a mode picked here is kept.
  const initialModePickedRef = useRef(false);
  useEffect(() => {
    if (initialModePickedRef.current || !chats) return;
    initialModePickedRef.current = true;
    if (activeChatId && chats.some((chat) => chat.id === activeChatId)) return;
    const latest = chats
      .filter(
        (chat) =>
          (chat.mode === "conversation" || chat.mode === "roleplay" || chat.mode === "game") &&
          !(chat.mode === "conversation" && chat.metadata?.gameId) &&
          !isUnfinishedSetup(chat),
      )
      .sort(compareChatsByActivityDesc)[0];
    if (latest) setActiveTab(latest.mode as "conversation" | "roleplay" | "game");
  }, [activeChatId, chats]);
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

  // Counted per row the list shows: a chat's branches share one row, so they count once.
  const tagCounts = useMemo(() => {
    const threads = new Map<string, Set<string>>();
    for (const chat of modeChats) {
      const key = chat.groupId ?? chat.id;
      const tags = threads.get(key) ?? new Set<string>();
      for (const tag of getChatTags(chat)) tags.add(tag);
      threads.set(key, tags);
    }
    return countItemTags([...threads.values()].map((tags) => ({ tags: [...tags] })));
  }, [modeChats]);

  // Drop picked tags no chat in this mode carries any more ("Untagged" stays while it still matches).
  useEffect(() => {
    if (!pickedTags.length) return;
    const known = new Set(allTags.map((tag) => tag.toLowerCase()));
    const kept = pickedTags.filter((tag) => (tag ? known.has(tag.toLowerCase()) : tagCounts.untagged > 0));
    if (kept.length !== pickedTags.length) setPickedTags(kept);
  }, [pickedTags, allTags, tagCounts.untagged]);

  const filtered = useMemo(() => {
    const query = normalizeTextForMatch(searchQuery);

    return modeChats.filter((chat) => {
      const tags = getChatTags(chat);
      if (!matchesPickedTags(tags, pickedTags)) return false;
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
  }, [modeChats, searchQuery, pickedTags, charLookup]);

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

  // Messages column: each group's total, every message counted once (branches included).
  const groupTotals = useMemo(() => groupMessageTotals(chats ?? []), [chats]);

  // ── Collapse chats that share a groupId into one entry ──
  const displayChats = useMemo(() => {
    if (!filtered) return [];
    const messageSortKey = (chat: Chat) =>
      (chatRowMessageTotal(chat, groupTotals, Boolean(chat.groupId)) ?? -1) as number;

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
        case "messages-desc":
          return messageSortKey(b) - messageSortKey(a) || compareChatsByActivityDesc(a, b);
        case "messages-asc":
          return messageSortKey(a) - messageSortKey(b) || compareChatsByActivityDesc(a, b);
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

    const ordered = orderLibraryItems(result, (entry) => entry.chat.groupId ?? entry.chat.id);
    // Pinned chats (phone row swipe > Pin) lead the list, in the list's own order.
    const pinned = ordered.filter((entry) => isChatPinned(entry.chat));
    return pinned.length ? [...pinned, ...ordered.filter((entry) => !isChatPinned(entry.chat))] : ordered;
  }, [chats, filtered, sort, orderLibraryItems, branchTreesByGroup, groupTotals]);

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
  const activeDisplayChatIndex = useMemo(
    () =>
      displayChats.findIndex(
        (entry) => activeChatId === entry.chat.id || (activeGroupId != null && entry.chat.groupId === activeGroupId),
      ),
    [activeChatId, activeGroupId, displayChats],
  );
  const effectiveVisibleChatLimit =
    activeDisplayChatIndex >= 0 ? Math.max(visibleChatLimit, activeDisplayChatIndex + 1) : visibleChatLimit;
  const visibleDisplayChats = useMemo(
    () => displayChats.slice(0, effectiveVisibleChatLimit),
    [displayChats, effectiveVisibleChatLimit],
  );
  const hasMoreDisplayChats = visibleDisplayChats.length < displayChats.length;

  // Folder grouping
  const modeFolders = useMemo(() => {
    const list = sortPanelFolders(
      (folders ?? []).filter((f) => f.mode === activeTab),
      // Folders have no messages of their own: by name under the Messages sorts.
      sort === "recent" || sort === "messages-desc" || sort === "messages-asc" ? "name-asc" : sort,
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
  }, [folders, activeTab, sort, modeChats]);

  const { unfiledChats, folderChatsMap } = useMemo(() => {
    if (!visibleDisplayChats.length)
      return { unfiledChats: visibleDisplayChats, folderChatsMap: new Map<string, typeof displayChats>() };
    const unfiled: typeof displayChats = [];
    const map = new Map<string, typeof displayChats>();
    for (const entry of visibleDisplayChats) {
      const fid = entry.chat.folderId;
      if (!fid) {
        unfiled.push(entry);
        continue;
      }
      if (!map.has(fid)) map.set(fid, []);
      map.get(fid)!.push(entry);
    }
    return { unfiledChats: unfiled, folderChatsMap: map };
  }, [visibleDisplayChats]);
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
  const chatListFilterActive = searchQuery.trim().length > 0 || pickedTags.length > 0;

  const [localFolderOrder, setLocalFolderOrder] = useState<string[]>([]);
  useEffect(() => {
    setLocalFolderOrder(
      sortPanelFolders(
        (folders ?? []).filter((f) => f.mode === activeTab),
        "custom",
      ).map((f) => f.id),
    );
  }, [folders, activeTab]);
  // Manual order is the one hand-arranged order: chats as dragged and folders as dragged. A separate "Custom"
  // choice kept only the folders' order, and the menu listed both (mobile QC m3 L8).
  const folderOrder = manualOrderActive ? localFolderOrder : modeFolders.map((folder) => folder.id);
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

  useEffect(() => {
    const allChats = chats ?? [];
    const unread = allChats
      .map((chat) => {
        const metadata = parseChatMetadata(chat.metadata);
        const count = typeof metadata.autonomousUnreadCount === "number" ? metadata.autonomousUnreadCount : 0;
        if (count <= 0) return null;
        const characterId =
          (Array.isArray(metadata.autonomousUnreadCharacterIds)
            ? metadata.autonomousUnreadCharacterIds.find((id): id is string => typeof id === "string")
            : null) ?? normalizeChatCharacterIds(chat.characterIds)[0];
        const character = characterId ? charLookup.get(characterId) : null;
        return {
          chatId: chat.id,
          count,
          characterName: character?.name ?? "Someone",
          avatarUrl: character?.avatarUrl ?? null,
          avatarCrop: character?.avatarCrop ?? null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    hydrateUnread(
      unread,
      allChats.map((chat) => chat.id),
    );
  }, [chats, charLookup, hydrateUnread]);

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
        setActiveTab(chatMode);
      }
      // Clear search so the active chat isn't hidden by a stale filter.
      // Skip when the navigation originated from a sidebar click (the
      // user is actively browsing search results and shouldn't lose them).
      if (!internalNavRef.current) {
        setSearchQuery("");
        setPickedTags(NO_TAGS);
        setTagsExpanded(false);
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
        el?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [activeChatId, chats, folders, foldersPending, mutateFolder]);

  const handleNewChat = useCallback(
    (mode: ChatMode) => {
      if (createChat.isPending) return;
      const connectionRows = ((connections ?? []) as Array<{ id: string }>).filter((connection) => !!connection.id);
      if (connectionRows.length === 0 && !introductionMakesChat(useUIStore.getState().aiIntroduction)) {
        setPendingNewChatMode(mode, "sidebar");
        if (isMobileShellViewport()) setSidebarOpen(false);
        return;
      }

      // Close any open detail editors so the chat area is visible
      if (hasAnyDetailOpen()) {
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
          setupPending: true,
        },
        {
          onSuccess: async (chat) => {
            const ui = useUIStore.getState();
            const chatBefore = useChatStore.getState().activeChatId;
            if (ui.hasAnyDetailOpen()) {
              // An editor opened while the chat was being created closes behind the unsaved-changes guard; kept
              // editing, the new chat stays in the list, unopened.
              if (!(await requestCloseAllSurfaces())) return;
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

  const importChatFile = useCallback(
    async (file: File, importTags: ImportTagChoice = DEFAULT_IMPORT_TAGS, mode?: ImportChatMode) => {
      setIsImportingChat(true);
      try {
        const formData = new FormData();
        appendImportTags(formData, importTags);
        // The file's own type wins on the server; this is only for a plain SillyTavern log (Roleplay unless picked).
        if (mode) formData.append("mode", mode);
        formData.append("file", file);
        const data = await api.upload<{
          success?: boolean;
          chatId?: string;
          mode?: "conversation" | "roleplay" | "game";
          error?: string;
          messagesImported?: number;
          importNotes?: STChatImportNote[];
        }>("/import/st-chat", formData);
        if (data.success === false || data.error) {
          toast.error(
            localizeUi("ui.layout.chatsidebar.importFailedValue1", {
              value1: data.error ?? localizeUi("ui.layout.chatsidebar.unknownError"),
            }),
          );
          return;
        }

        // What came along (Author's Note, persona) and what didn't, so nothing is lost silently.
        showChatImportReport(data);
        await refetchChats();
        // Show the tab the chat landed in, so it is in the list.
        if (data.mode) setActiveTab(data.mode);
        if (data.chatId) setActiveChatId(data.chatId);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? localizeUi("ui.layout.chatsidebar.importFailedValue1", { value1: error.message })
            : localizeUi("chat.branches.importFailed"),
        );
      } finally {
        setIsImportingChat(false);
      }
    },
    [refetchChats, setActiveChatId, localizeUi],
  );
  const handleImportChatFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void importChatFile(file);
    },
    [importChatFile],
  );
  // The new layout opens a small Import strip (drop row + "Tag imported" / "Tag source"); the classic one
  // keeps the straight file picker, which tags with both.
  const [importChatOpen, setImportChatOpen] = useState(false);
  const openChatImport = useCallback(() => {
    if (overhaulDesktop || overhaulMobile) setImportChatOpen(true);
    else chatImportInputRef.current?.click();
  }, [overhaulDesktop, overhaulMobile]);

  const activeModeConfig = MODE_CONFIG[activeTab] ?? MODE_CONFIG.conversation;
  const activeModeHasChats = modeChats.length > 0;

  // ── Folder handlers ──
  // A new folder opens with its name box, like Rename, instead of sitting there as "unnamed" (QC panel 2, p5-12).
  const [namingFolderId, setNamingFolderId] = useState<string | null>(null);
  const handleCreateFolder = useCallback(() => {
    createFolderMut.mutate(
      { name: getNextUnnamedFolderName(modeFolders, localize("New folder")), mode: activeTab },
      { onSuccess: (folder) => setNamingFolderId(folder?.id ?? null) },
    );
  }, [activeTab, createFolderMut, localize, modeFolders]);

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

  // Like New folder: it's made as "New folder" inside the parent, opened, and its name box opens (no name window).
  const handleCreateSubfolder = async (parent: ChatFolder) => {
    let created: ChatFolder | undefined;
    try {
      created = await createFolderMut.mutateAsync({
        name: getNextUnnamedFolderName(modeFolders, localize("New folder")),
        mode: parent.mode,
        parentId: parent.id,
      });
    } catch (error) {
      toastFolderSaveFailed(error);
      return;
    }
    expandFolderPath(parent.id);
    setNamingFolderId(created?.id ?? null);
  };

  const handleMoveFolder = async (folder: ChatFolder) => {
    const parentId = await promptFolderParent({ folders: modeFolders, folderId: folder.id, folderName: folder.name });
    if (parentId !== undefined) nestChatFolders([folder.id], parentId);
  };

  const handleFolderReorder = useCallback(
    (newOrder: string[]) => {
      if (!manualOrderActive) manualOrder.setActive(true);
      setLocalFolderOrder(newOrder);
      reorderFoldersMut.mutate(newOrder);
    },
    [manualOrder, manualOrderActive, reorderFoldersMut],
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
      const uniqueIds = Array.from(new Set(chatIds.filter(Boolean)));
      for (const chatId of uniqueIds) {
        if ((chats?.find((chat) => chat.id === chatId)?.folderId ?? null) === folderId) continue;
        moveChatMut.mutate({ chatId, folderId });
      }
      setDraggedChatId(null);
      setIsRootDropTarget(false);
    },
    [chats, moveChatMut],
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
      // New layout on a computer: a chat dragged far to a side of the page opens there (split view).
      if (isOverhaulActive()) beginSplitDrag({ kind: "chat", id: chatId });
    },
    onDrop: (_chatId, x, y, dragIds) => {
      if (dropSplitAt(x, y)) {
        resetTouchDrag();
        return;
      }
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
    onCancel: () => {
      endSplitDrag();
      resetTouchDrag();
    },
    // New layout: a still long-press opens the row's actions; moving the finger after pickup still drags.
    onHoldRelease: (chatId) => {
      if (!overhaulActive || multiSelectMode) return;
      const entry = rowActionsRef.current.get(chatId);
      if (entry) setRowSheet(entry);
    },
  });

  // Batch actions
  const handleBatchDelete = useCallback(async () => {
    if (selectedChatIds.size === 0) return;
    if (
      !(await confirmSoftDelete({
        name: localizeUi("libraryTrash.chatCount", { count: selectedChatIds.size }),
        count: selectedChatIds.size,
      }))
    ) {
      return;
    }
    // One shared Undo for the whole selection, like a single delete (QC panel 3, p5-02).
    const wait = offerChatsDeleteUndo(selectedChatIds.size);
    for (const id of selectedChatIds) {
      deleteChat.mutate({ id, force: true, undo: { name: "", reopen: activeChatId === id, wait } });
    }
    if (activeChatId && selectedChatIds.has(activeChatId)) setActiveChatId(null);
    exitMultiSelect();
  }, [selectedChatIds, deleteChat, activeChatId, setActiveChatId, exitMultiSelect, localizeUi]);

  const handleBatchExport = useCallback(async () => {
    if (selectedChatIds.size === 0) return;
    try {
      await bulkExportChats.mutateAsync({
        chatIds: [...selectedChatIds],
        format: "jsonl",
        scope: "selected",
      });
      exitMultiSelect();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? localizeUi("ui.layout.chatsidebar.exportFailedValue1", { value1: err.message })
          : localizeUi("ui.layout.chatsidebar.exportFailed"),
        { id: EXPORT_FAILED_TOAST_ID },
      );
    }
  }, [selectedChatIds, bulkExportChats, exitMultiSelect, localizeUi]);

  const [movingSelected, setMovingSelected] = useState(false);

  const handleMoveSelected = useCallback(async () => {
    const ids = [...selectedChatIds];
    if (ids.length === 0 || movingSelected) return;

    const session = multiSelectSessionRef.current;
    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders: modeFolders,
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
  }, [exitMultiSelect, localizeUi, modeFolders, moveChatMut, movingSelected, selectedChatIds]);

  // Bulk "Profile": Conversation and Roleplay only (Game has no profiles). Same list and order as Chat Settings.
  const profileMode = activeTab === "game" ? null : activeTab;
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
        if (editorDirty && !hasEditorLeaveHandler(ui)) {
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
      // New layout: picking a chat (even the open one) leaves any Library, Docs or app page for it.
      if (isOverhaulLook()) {
        const overhaul = useOverhaulStore.getState();
        overhaul.leaveDocs();
        overhaul.setLibraryPage(null);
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
    if (await confirmSoftDelete({ name: quotedName(name) })) {
      deleteChat.mutate({ id: chatId, force: true, undo: { name, reopen: activeChatId === chatId } });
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
      const name = stripChatDateSuffix(getChatDisplayName(row.chat));
      nodes.push(
        <BranchRow
          key={row.chat.id}
          chatId={row.chat.id}
          name={name}
          nameSuffix={getChatDisplayParts(row.chat).suffix}
          relativeTime={
            chatListShowTime && row.chat.lastMessageAt
              ? formatRelativeContact(row.chat.lastMessageAt, presenceNow.getTime())
              : null
          }
          messageTotal={
            overhaulActive && chatListShowMessages && typeof row.chat.messageCount === "number"
              ? row.chat.messageCount
              : null
          }
          isActive={shownChatId === row.chat.id}
          isSelected={selectedChatIds.has(row.chat.id)}
          multiSelectMode={multiSelectMode}
          unread={unreadCounts.get(row.chat.id) ?? 0}
          isBusy={abortControllers.has(row.chat.id) || perChatTyping.has(row.chat.id)}
          deleteLabel={localizeUi("chat.branches.deleteLabel", { name })}
          onSelect={() => void openChat(row.chat.id)}
          onToggleSelect={() => toggleSelectChat(row.chat.id)}
          onDelete={() => void confirmDeleteChat(row.chat.id, name)}
          showDelete={!overhaulActive}
          // A branch gets the same right-click / ⋯ menu as a chat row, with what applies to one branch.
          onMenu={
            overhaulActive && !multiSelectMode
              ? (event, anchor) =>
                  rowMenu.openFromEvent(
                    event,
                    name,
                    [
                      {
                        key: "rename",
                        label: localizeUi("ui.layout.chatsidebar.renameShort"),
                        icon: <Pencil size="1rem" />,
                        onSelect: () => void renameChatWithSheet(row.chat.id, row.chat.name),
                      },
                      {
                        key: "delete",
                        label: localizeUi("lorebook.editor.batch.delete"),
                        icon: <Trash2 size="1rem" />,
                        danger: true,
                        onSelect: () => void confirmDeleteChat(row.chat.id, name),
                      },
                    ],
                    anchor,
                  )
              : undefined
          }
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

  // ── Renaming a chat in place (desktop new layout: the hover pencil beside the name) ──
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  // Tags are edited in the row too (comma-separated, like the Chat settings field), never in a window.
  const [taggingChatId, setTaggingChatId] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  // Leaving the inline box by Enter or Escape puts focus back on the row, not on the page (QC Nov 22 K8).
  const focusChatRow = (chatId: string) => {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      // Focus already went somewhere on purpose (a click elsewhere): leave it there.
      if (active && active !== document.body && !active.matches("main, #mari-main")) return;
      document
        .querySelector<HTMLElement>(`[data-chat-row][data-chat-id="${CSS.escape(chatId)}"] > [data-chat-row-main]`)
        ?.focus();
    });
  };
  const commitRename = (chatId: string, currentName: string) => {
    if (renamingChatId !== chatId) return;
    setRenamingChatId(null);
    focusChatRow(chatId);
    const next = renameDraft.trim();
    if (!next || next === currentName) return;
    renameChat.mutate(
      { id: chatId, name: next.slice(0, 200) },
      {
        onError: () =>
          toast.error(localizeUi("ui.layout.chatsidebar.renameFailed", { defaultValue: "Couldn't rename the chat." })),
      },
    );
  };

  const renameChatWithSheet = async (chatId: string, currentName: string) => {
    const next = (
      await showPromptDialog({
        title: localizeUi("ui.layout.chatsidebar.renameChat"),
        message: "",
        defaultValue: currentName,
        confirmLabel: localizeUi("ui.layout.chatsidebar.renameShort"),
      })
    )?.trim();
    if (!next || next === currentName) return;
    renameChat.mutate(
      { id: chatId, name: next.slice(0, 200) },
      {
        onError: () =>
          toast.error(localizeUi("ui.layout.chatsidebar.renameFailed", { defaultValue: "Couldn't rename the chat." })),
      },
    );
  };

  // "Tags": comma-separated, used by the tag filter and by themes (data-chat-tags). Edited in the row, like a
  // rename; started after a menu or sheet has closed and handed focus back, so the field keeps it.
  const startTagEdit = (chat: Chat) =>
    window.setTimeout(() => {
      setRenamingChatId(null);
      setTagDraft(getChatTags(chat).join(", "));
      setTaggingChatId(chat.id);
    }, 0);
  const commitTags = (chat: Chat) => {
    if (taggingChatId !== chat.id) return;
    setTaggingChatId(null);
    focusChatRow(chat.id);
    const next = normalizeChatTags(tagDraft.split(","));
    const current = getChatTags(chat);
    if (next.length === current.length && next.every((tag, index) => tag === current[index])) return;
    updateChatMetadata.mutate(
      { id: chat.id, tags: next },
      {
        onError: () => toast.error(localizeUi("theming.tags.saveFailed", { defaultValue: "Couldn't save the tags." })),
      },
    );
  };

  const renderChatRow = (entry: ChatListEntry) => {
    const { chat, branchCount, branchRows } = entry;
    const cfg = MODE_CONFIG[chat.mode] ?? MODE_CONFIG.conversation;
    const isBranchRoot = Boolean(branchRows && branchRows.length > 1);
    // An imported "Name - 2025-11-25@19h22m33s" reads "Name" in the list, like its tab.
    const displayName = stripChatDateSuffix(chat.name);
    // Searching matches branch display names too, so a hit can be a branch below the fold: open the
    // group while a search is active, the way folder rows force themselves open for a search hit.
    // A tag filter matches the whole thread, so its branches stay folded.
    const isExpanded =
      isBranchRoot &&
      (searchQuery.trim().length > 0 || (chat.groupId != null && expandedBranchGroups.has(chat.groupId)));
    // Collapsed, the group row stands in for whichever branch is active. Expanded, exactly one row
    // may look current — otherwise every sibling lights up at once.
    const isGroupActive = !isExpanded && shownChatId != null && chat.groupId != null && chat.groupId === activeGroupId;
    const isActive = shownChatId === chat.id || isGroupActive;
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
    // Conversation chats only — roleplay/game rows are already busy enough.
    const relativeTime =
      (chat.mode === "conversation" || overhaulActive) && chat.lastMessageAt
        ? formatRelativeContact(chat.lastMessageAt, presenceNow.getTime())
        : null;
    // Messages: collapsed, a row with branches (or a game's sessions) counts its whole group, each message once.
    const messageTotal = overhaulActive ? chatRowMessageTotal(chat, groupTotals, branchCount > 1 && !isExpanded) : null;
    const messageTotalLabel =
      messageTotal === null
        ? null
        : localizeUi(
            branchCount > 1 && !isExpanded
              ? "ui.layout.chatsidebar.messageCountGroup"
              : "ui.layout.chatsidebar.messageCount",
            { count: messageTotal },
          );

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
    const subtitle = typingCharacter
      ? localizeUi("ui.layout.chatsidebar.value1IsTyping", { value1: typingCharacter })
      : isGenerating
        ? localizeUi("ui.layout.chatsidebar.generating")
        : notificationLabel
          ? notificationLabel
          : hasDraft
            ? localizeUi("ui.layout.chatsidebar.unsentDraft")
            : isSetupKeptForLater(chat)
              ? localizeUi("ui.layout.chatsidebar.setupNotFinished", { defaultValue: "Setup not finished" })
              : null;
    // Theme slot: the newest line under the name ("You: …", or the speaker in a group chat).
    const rowPreview = chatRowPreviewSlot ? chatRowPreviews?.[chat.id] : undefined;
    const rowPreviewWho = !rowPreview
      ? null
      : rowPreview.role === "user"
        ? localizeUi("ui.layout.chatsidebar.previewYou", { defaultValue: "You:" })
        : charIds.length > 1 && rowPreview.characterId && charLookup.get(rowPreview.characterId)?.name
          ? `${charLookup.get(rowPreview.characterId)!.name}:`
          : null;
    // New layout: "Generating…" stands in for the time on the same line, so a row doesn't grow 6px and push
    // the list down and back for every reply (audit H14). Typing and the rest keep their own line.
    const liveInTimeSlot = overhaulActive && isGenerating && !typingCharacter;
    const unreadCount = signalRows
      ? signalRows.reduce((sum, row) => sum + (unreadCounts.get(row.chat.id) ?? 0), 0)
      : unreadCounts.get(chat.id) || 0;
    const multiplayer = chat.metadata?.multiplayer as { role?: string; status?: string } | undefined;
    const multiplayerLabel = multiplayer
      ? localizeUi(
          multiplayer.role === "host"
            ? multiplayer.status === "ended"
              ? "multiplayer.sidebar.stopped"
              : "multiplayer.sidebar.hosting"
            : multiplayer.status === "joined"
              ? "multiplayer.sidebar.joined"
              : "multiplayer.sidebar.disconnected",
        )
      : null;
    // Tags on the row (QC panel 4 #44, owner's call): muted, at most two then "+n", not on phones (filter by tag there).
    const rowTags = overhaulMobile ? [] : getChatTags(chat);
    const rowTagsText = chatRowTagsText(rowTags);
    // What the row shows besides its name, read as the row button's description (QC panel 3 AX15).
    const rowDescription = [
      isChatPinned(chat) ? localizeUi("ui.layout.chatsidebar.pinned") : null,
      chat.archivedAt && !showArchived ? localizeUi("ui.layout.chatsidebar.archived") : null,
      multiplayerLabel,
      subtitle,
      rowPreview && !(subtitle && !liveInTimeSlot)
        ? `${rowPreviewWho ? `${rowPreviewWho} ` : ""}${rowPreview.text}`
        : null,
      messageTotalLabel,
      !liveInTimeSlot ? relativeTime : null,
      rowTags.length ? rowTags.join(", ") : null,
      unreadCount > 0 && !isActive ? localizeUi("ui.layout.chatsidebar.unreadCount", { count: unreadCount }) : null,
    ]
      .filter(Boolean)
      .join(", ");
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

    const chatFolderId = chat.folderId ?? null;
    const folderMoveActions: SwipeAction[] = [
      ...modeFolders
        .filter((folder) => folder.id !== chatFolderId)
        .map((folder) => ({
          key: `folder:${folder.id}`,
          label: folder.name,
          icon: <FolderIcon size="1rem" />,
          onSelect: () => handleDropChatsToFolder([chat.id], folder.id),
        })),
      ...(chatFolderId
        ? [
            {
              key: "folder:none",
              label: localizeUi("ui.layout.chatsidebar.noFolder"),
              icon: <FolderInput size="1rem" />,
              onSelect: () => handleDropChatsToFolder([chat.id], null),
            },
          ]
        : []),
    ];
    const exportFormats: SwipeAction[] = (
      [
        ["jsonl", "ui.chat.chatbranchselector.jsonl"],
        ["text", "ui.chat.chatbranchselector.text"],
        ["markdown", "chatInsights.export.markdown"],
        ["html", "chatInsights.export.html"],
      ] as const
    ).map(([format, labelKey]) => ({
      key: `export:${format}`,
      label: localizeUi(labelKey),
      icon: <Upload size="1rem" />,
      onSelect: () => exportChat.mutate({ chatId: chat.id, format }),
    }));
    const rowActions: SwipeAction[] = [
      {
        key: "pin",
        label: isChatPinned(chat)
          ? localizeUi("ui.layout.chatsidebar.unpinChat")
          : localizeUi("ui.layout.chatsidebar.pinChat"),
        icon: isChatPinned(chat) ? <PinOff size="1rem" /> : <Pin size="1rem" />,
        onSelect: () => updateChatMetadata.mutate({ id: chat.id, pinned: !isChatPinned(chat) }),
      },
      {
        key: "rename",
        label: localizeUi("ui.layout.chatsidebar.renameShort"),
        icon: <Pencil size="1rem" />,
        // A sheet with a proper field, not the small inline box (panel 3, PP10).
        onSelect: () => void renameChatWithSheet(chat.id, chat.name),
      },
      {
        key: "tags",
        label: localizeUi("theming.tags.short", { defaultValue: "Tags" }),
        icon: <Tag size="1rem" />,
        onSelect: () => startTagEdit(chat),
      },
      // Export from the row, with the same formats as Chat settings > Chat Branches (QC panel 6, p2-04).
      {
        key: "export",
        label: localizeUi("ui.layout.chatsidebar.exportChat"),
        icon: <Upload size="1rem" />,
        onSelect: () => setRowSheet({ title: localizeUi("ui.layout.chatsidebar.exportChat"), actions: exportFormats }),
      },
      // A click and keyboard way to file a chat; dragging was the only one (QC panel 2, p5-11).
      ...(folderMoveActions.length > 0
        ? [
            {
              key: "move",
              label: localizeUi("ui.layout.chatsidebar.moveToFolder"),
              icon: <FolderInput size="1rem" />,
              onSelect: () =>
                setRowSheet({ title: localizeUi("ui.layout.chatsidebar.moveToFolder"), actions: folderMoveActions }),
            } satisfies SwipeAction,
          ]
        : []),
      // Archive puts a chat away without deleting it (owner call 18).
      {
        key: "archive",
        label: chat.archivedAt
          ? localizeUi("ui.layout.chatsidebar.unarchiveChat")
          : localizeUi("ui.layout.chatsidebar.archiveChat"),
        icon: chat.archivedAt ? <ArchiveRestore size="1rem" /> : <Archive size="1rem" />,
        onSelect: () => setChatArchived.mutate({ id: chat.id, archived: !chat.archivedAt, name: displayName }),
      },
      {
        key: "delete",
        label: localizeUi("lorebook.editor.batch.delete"),
        icon: <Trash2 size="1rem" />,
        tone: "danger",
        onSelect: () => {
          if (branchCount > 1 && chat.groupId) {
            setDeleteTarget({ chatId: chat.id, chatName: displayName, groupId: chat.groupId, branchCount });
          } else {
            void confirmDeleteChat(chat.id, displayName);
          }
        },
      },
    ];
    // The long-press sheet and the ⋯ menu list them in the shared row order (QC panel 7, p2-08); the swipe tray
    // keeps its own.
    rowActionsRef.current.set(chat.id, { title: displayName, actions: orderRowMenu(rowActions) });
    // One menu for the row (tester, Dec 6): right-click, the ⋯ button and, on touch, the same actions as a sheet.
    const rowMenuOn = overhaulActive && !multiSelectMode && renamingChatId !== chat.id && taggingChatId !== chat.id;
    const openRowMenu = (event: React.MouseEvent<HTMLElement>, anchor: "pointer" | "button") => {
      const actions = orderRowMenu(rowActions).map((action): KitAction => ({
        key: action.key,
        label: action.label,
        icon: action.icon,
        danger: action.tone === "danger",
        // Move to folder › and Export › open their list in the same place, as on every Library row.
        ...(action.key === "move" || action.key === "export"
          ? {
              submenu: (action.key === "move" ? folderMoveActions : exportFormats).map((move) => ({
                key: move.key,
                label: move.label,
                icon: move.icon,
                onSelect: move.onSelect,
              })),
            }
          : {}),
        // On a computer, Rename edits the name in place. Started after the menu has handed
        // focus back to the row, so the box keeps it.
        onSelect:
          action.key === "rename" && overhaulDesktop
            ? () =>
                window.setTimeout(() => {
                  setRenameDraft(chat.name);
                  setRenamingChatId(chat.id);
                }, 0)
            : action.onSelect,
      }));
      rowMenu.openFromEvent(event, displayName, actions, anchor);
    };

    return (
      <div key={chat.groupId ?? chat.id} className="flex flex-col">
        <SwipeActionsRow
          enabled={swipeRows && !multiSelectMode && renamingChatId !== chat.id && taggingChatId !== chat.id}
          open={swipeOpenChatId === chat.id}
          onOpenChange={(open) => setSwipeOpenChatId(open ? chat.id : null)}
          // Move to folder and Export live in the long-press sheet; the swipe tray keeps its four.
          actions={rowActions.filter((action) => action.key !== "move" && action.key !== "export")}
        >
          <div
            data-chat-id={chat.id}
            title={displayName}
            data-drag-id={chat.id}
            data-drag-kind="chat"
            data-drag-order-id={chat.groupId ?? chat.id}
            data-drag-folder={chat.folderId ?? ""}
            onTouchStart={(event) => {
              startTouchDrag(event, chat.id, {
                sourceElement: event.currentTarget.closest<HTMLElement>("[data-chat-id]"),
              });
            }}
            onMouseDown={(event) => startMouseDrag(event, chat.id)}
            onPointerEnter={() => void preloadChatSurface(chat.mode)}
            onPointerDown={() => {
              // Touch has no hover: the surface's code starts with the tap.
              void preloadChatSurface(chat.mode);
              prefetchChatMessages(chat.id);
            }}
            draggable={renamingChatId !== chat.id && taggingChatId !== chat.id}
            onDragStart={(event) => {
              const chatIds = getDragChatIds(chat.id);
              setDraggedChatId(chat.id);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("application/x-marinara-chat-ids", JSON.stringify(chatIds));
              event.dataTransfer.setData("application/x-marinara-chat-id", chat.id);
              event.dataTransfer.setData("text/plain", chat.id);
              // New layout on a computer: a chat dragged far to a side of the page opens there (split view).
              if (isOverhaulActive()) beginSplitDrag({ kind: "chat", id: chat.id });
            }}
            onDragEnd={() => {
              endSplitDrag();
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
            onContextMenu={
              rowMenuOn && canHover
                ? (event) => {
                    if (event.target !== event.currentTarget && (event.target as HTMLElement).closest("input")) return;
                    openRowMenu(event, "pointer");
                  }
                : undefined
            }
            data-chat-row="true"
            data-selected={isActive && !(multiSelectMode && isSelected) ? "true" : undefined}
            className={cn(
              "group relative isolate flex w-full touch-pan-y cursor-grab active:cursor-grabbing items-center gap-2.5 overflow-hidden rounded-lg px-3 text-left transition-all duration-150",
              overhaulActive ? "py-1.5" : "py-2.5",
              multiSelectMode && isSelected
                ? "mari-chrome-accent-surface mari-accent-animated"
                : isActive
                  ? "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)] shadow-sm"
                  : "hover:bg-[var(--marinara-chat-chrome-highlight-bg)]",
              draggedChatId === chat.id && "opacity-50",
            )}
          >
            {/* The row's one button (QC panel 3 AX15). It lies under the row's text, over its whole area, so
                Rename, Tags and the branch toggle are its neighbours, not buttons inside a button. A click
                anywhere on the row still reaches the row's own click handler; Enter and Space click this
                button, so multi-select and the touch-drag guard apply to the keyboard too. */}
            <button
              type="button"
              data-chat-row-main=""
              aria-label={displayName}
              aria-describedby={`chat-row-desc-${chat.id}`}
              aria-current={isActive ? "true" : undefined}
              aria-pressed={multiSelectMode ? isSelected : undefined}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              tabIndex={renamingChatId === chat.id || taggingChatId === chat.id ? -1 : 0}
              className="ov-chat-row-main absolute inset-0 -z-[5] cursor-[inherit] rounded-[inherit] border-0 bg-transparent p-0"
            />
            <span id={`chat-row-desc-${chat.id}`} hidden>
              {rowDescription}
            </span>
            {/* Multi-select checkbox */}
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
            {bannerUrl && (canHover || chatListBackgrounds === "always" || isActive) && (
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
                  data-mari-part="chat-row-art"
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

            {/* Chat avatar(s) or mode icon fallback — with unread badge overlay. Read through the row button. */}
            <div className="relative flex-shrink-0" aria-hidden="true">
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
                        "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-[0.1875rem] ring-[1.5px] ring-[var(--sidebar-background)]",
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
                        "flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-transform group-active:scale-90",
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
                  return a.avatarUrl ? (
                    <div className="relative h-7 w-7 flex-shrink-0 transition-transform group-active:scale-90">
                      <span className="relative block h-7 w-7 overflow-hidden rounded-lg">
                        <img
                          src={avatarPreviewSrc(a.avatarUrl, "row")}
                          alt={a.name}
                          className="h-full w-full object-cover"
                          style={getAvatarCropStyle(a.avatarCrop)}
                        />
                      </span>
                      {statusDot(a.conversationStatus)}
                    </div>
                  ) : (
                    <div className="relative h-7 w-7 flex-shrink-0 transition-transform group-active:scale-90">
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--secondary)] text-[0.625rem] font-bold text-[var(--muted-foreground)]"
                        data-mari-part="avatar-placeholder"
                        data-role="assistant"
                      >
                        {a.name[0]}
                      </div>
                      {statusDot(a.conversationStatus)}
                    </div>
                  );
                }

                // Multiple characters — stacked avatars
                return (
                  <div className="relative h-7 w-7 flex-shrink-0 transition-transform group-active:scale-90">
                    {avatars.slice(0, 2).map((a, i) =>
                      a.avatarUrl ? (
                        <span
                          key={i}
                          className={cn(
                            "absolute h-5 w-5 overflow-hidden rounded-md ring-2 ring-[var(--sidebar-background)]",
                            i === 0 ? "top-0 left-0 z-10" : "bottom-0 right-0",
                          )}
                        >
                          <img
                            src={avatarPreviewSrc(a.avatarUrl, "row")}
                            alt={a.name}
                            className="h-full w-full object-cover"
                            style={getAvatarCropStyle(a.avatarCrop)}
                          />
                        </span>
                      ) : (
                        <div
                          key={i}
                          className={cn(
                            "absolute flex h-5 w-5 items-center justify-center rounded-md bg-[var(--secondary)] text-[0.5rem] font-bold text-[var(--muted-foreground)] ring-2 ring-[var(--sidebar-background)]",
                            i === 0 ? "top-0 left-0 z-10" : "bottom-0 right-0",
                          )}
                          data-mari-part="avatar-placeholder"
                          data-role="assistant"
                        >
                          {a.name[0]}
                        </div>
                      ),
                    )}
                    {statusDot(multiAvatarStatus)}
                  </div>
                );
              })()}

              {/* Unread count badge */}
              {(() => {
                const count = unreadCount;
                if (count === 0 || isActive) return null;
                return (
                  <span className="absolute -top-1 -right-1 z-20 flex h-4 min-w-4 items-center justify-center rounded-md bg-red-500 px-1 text-[0.5625rem] font-bold leading-none text-white shadow-sm ring-2 ring-[var(--sidebar-background)]">
                    {count > 99 ? "99+" : count}
                  </span>
                );
              })()}
            </div>

            {/* Name (desktop: the pencil at the row's end renames in place) */}
            <div className="min-w-0 flex-1">
              {renamingChatId === chat.id ? (
                <input
                  autoFocus
                  value={renameDraft}
                  aria-label={localizeUi("ui.layout.chatsidebar.renameChat", { defaultValue: "Rename chat" })}
                  onChange={(event) => setRenameDraft(event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  onMouseDown={(event) => event.stopPropagation()}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitRename(chat.id, chat.name);
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      setRenamingChatId(null);
                      focusChatRow(chat.id);
                    }
                  }}
                  onBlur={() => commitRename(chat.id, chat.name)}
                  onFocus={(event) => event.currentTarget.select()}
                  // Same height as the name it replaces, so the row doesn't grow while you type.
                  style={{ height: "1.25rem", minHeight: 0, paddingTop: 0, paddingBottom: 0 }}
                  className="mari-chrome-field ov-chat-rename block w-full rounded px-1 text-sm"
                />
              ) : (
                <span className="flex min-w-0 items-center gap-1">
                  {/* One line before "…", so rows keep one height (QC panel 6, p5-01, p9-16); the full name is the
                      row's tooltip and the open button's label. A phone at Large text or bigger gives it two lines
                      (globals.css, .mari-chat-row-name), as two chats named alike cut at "Rosie the …" there. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mari-chat-row-name min-w-0 truncate text-sm",
                      isActive ? "mari-chrome-text-strong font-medium" : "mari-chrome-text",
                    )}
                  >
                    {displayName}
                  </span>
                  {isChatPinned(chat) ? (
                    <Pin size="0.6875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                  ) : null}
                  {chat.archivedAt && !showArchived ? (
                    <Archive size="0.6875rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                  ) : null}
                </span>
              )}
              {taggingChatId === chat.id ? (
                <input
                  autoFocus
                  value={tagDraft}
                  aria-label={localizeUi("theming.tags.editTitle", { defaultValue: "Chat tags" })}
                  title={localizeUi("theming.tags.editHelp", {
                    defaultValue: "Separate tags with commas. Themes can style a chat by its tags.",
                  })}
                  placeholder={localizeUi("theming.tags.placeholder", { defaultValue: "horror, slow burn" })}
                  onChange={(event) => setTagDraft(event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  onMouseDown={(event) => event.stopPropagation()}
                  onTouchStart={(event) => event.stopPropagation()}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitTags(chat);
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      setTaggingChatId(null);
                      focusChatRow(chat.id);
                    }
                  }}
                  onBlur={() => commitTags(chat)}
                  onFocus={(event) => event.currentTarget.select()}
                  data-chat-tags-field=""
                  className="mari-chrome-field ov-chat-tags-field mt-0.5 block w-full rounded px-1 text-xs"
                />
              ) : null}
              {chat.metadata?.multiplayer && (
                <span className="mari-chrome-accent-text-muted block truncate text-[0.6875rem]" aria-hidden="true">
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
              {subtitle && !liveInTimeSlot && taggingChatId !== chat.id && (
                <span
                  className="mari-chrome-accent-text-muted flex items-center gap-1 truncate text-[0.6875rem] leading-tight"
                  aria-hidden="true"
                >
                  {SubtitleIcon && (
                    <SubtitleIcon
                      className={cn(
                        "h-2.5 w-2.5 shrink-0",
                        SubtitleIcon === Loader2 ? "animate-spin" : "animate-pulse",
                      )}
                    />
                  )}
                  <span className="truncate">{subtitle}</span>
                </span>
              )}
              {rowPreview && !(subtitle && !liveInTimeSlot) && taggingChatId !== chat.id && (
                <span
                  aria-hidden="true"
                  data-mari-part="chat-row-preview"
                  data-role={rowPreview.role}
                  className="mari-chrome-accent-text-muted block truncate text-[0.6875rem] leading-tight"
                >
                  {rowPreviewWho ? <span data-mari-part="chat-row-preview-who">{rowPreviewWho} </span> : null}
                  {rowPreview.text}
                </span>
              )}
              {rowTagsText && taggingChatId !== chat.id ? (
                <span
                  aria-hidden="true"
                  data-mari-part="chat-row-tags"
                  className="block truncate text-[0.625rem] leading-tight text-[var(--muted-foreground)]"
                >
                  {rowTagsText}
                </span>
              ) : null}
            </div>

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
                  "mari-chrome-muted-badge relative flex shrink-0 items-center gap-0.5 px-1.5 py-0.5 text-[0.625rem] transition-colors hover:border-[var(--marinara-chat-chrome-button-border-active)]",
                  "after:absolute after:inset-0 after:content-[''] max-md:after:-inset-x-1 max-md:after:-inset-y-3 touch:after:-inset-x-1 touch:after:-inset-y-3",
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
                <span
                  className="mari-chrome-muted-badge flex shrink-0 items-center gap-0.5 px-1.5 py-0.5 text-[0.625rem]"
                  aria-hidden="true"
                >
                  <GitBranch size="0.625rem" />
                  {branchCount}
                </span>
              )
            )}

            {/* Last-activity time, after the branch badge so the dates line up down the list. */}
            {liveInTimeSlot ? (
              <span
                className="mari-chrome-accent-text-muted flex shrink-0 items-center gap-1 text-[0.625rem]"
                title={subtitle ?? undefined}
                aria-hidden="true"
              >
                <Loader2 className="h-2.5 w-2.5 shrink-0 animate-spin" aria-hidden="true" />
                {subtitle}
              </span>
            ) : relativeTime && chatListShowTime ? (
              <span
                // A narrow drawer gives the time's place to the ⋯ on hover (overhaul.css).
                data-chat-row-time={rowMenuOn && canHover ? "hover-hide" : ""}
                // A set width ("now" and "12m ago" alike), so the name beside it doesn't rewrap as the time ticks
                // (QC panel 6, p9-16).
                className="mari-chrome-accent-text-muted min-w-[4em] shrink-0 text-right text-[0.625rem] tabular-nums"
                aria-hidden="true"
              >
                {relativeTime}
              </span>
            ) : null}

            {/* Messages (tester, Dec 5): last on the row, in a narrow right-aligned column so the numbers line up
                down the list whether or not a row has a time. */}
            {messageTotal !== null && chatListShowMessages ? (
              <span
                data-chat-row-messages=""
                title={messageTotalLabel ?? undefined}
                className="ov-chat-row-messages flex shrink-0 items-center justify-end gap-0.5 text-[0.625rem] tabular-nums text-[var(--muted-foreground)]"
                aria-hidden="true"
              >
                <MessageSquare size="0.5625rem" aria-hidden="true" />
                {formatMessageTotal(messageTotal, i18n.resolvedLanguage)}
              </span>
            ) : null}

            {/* ⋯ opens the right-click menu, like every Library list (tester, Dec 6); a sheet on touch. */}
            {rowMenuOn ? (
              <KitMoreButton
                className="ov-chat-row-more"
                label={localizeUi("ui.overhaul.text.moreActionsForValue1", { value1: displayName })}
                title={localize("More actions")}
                onOpen={(event) => openRowMenu(event, "button")}
              />
            ) : null}

            {/* Delete button (phones with swipe gestures delete from the row swipe instead) */}
            {/* The new layout has no row trash can: one stray click shouldn't delete a chat. Delete
                lives in Select chats, the right-click menu and the phone's swipe/long-press. */}
            {!multiSelectMode && !swipeRows && !overhaulActive && (
              <button
                aria-label={localizeUi("chat.branches.deleteLabel", { name: displayName })}
                onClick={async (e) => {
                  e.stopPropagation();
                  if (branchCount > 1 && chat.groupId) {
                    setDeleteTarget({
                      chatId: chat.id,
                      chatName: displayName,
                      groupId: chat.groupId,
                      branchCount,
                    });
                  } else {
                    await confirmDeleteChat(chat.id, displayName);
                  }
                }}
                data-chat-row-delete
                className="shrink-0 rounded-md p-1 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100 max-md:opacity-100"
              >
                <Trash2 size="0.75rem" />
              </button>
            )}
          </div>
        </SwipeActionsRow>

        {isBranchRoot && branchRows && (
          // The guide line hangs from the centre of the chat's avatar (px-3 + half of the 28px
          // avatar = 26px; one more column with the multi-select checkbox), and branch names start
          // under the chat's name. One line per level, like a folder's children: per-row connector
          // elbows read as noise in a sidebar this narrow.
          <SmoothFolderContent open={isExpanded}>
            <div
              className={cn(
                "flex flex-col gap-0.5 border-l border-[var(--marinara-chat-chrome-accent)]/45 mb-1 pl-4",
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
              className="flex flex-col gap-0.5"
            >
              {subfolders}
            </Reorder.Group>
          ) : null
        }
        renderChatRow={renderChatRow}
        onToggleCollapse={handleToggleCollapse}
        onRename={handleRenameFolder}
        startRenaming={namingFolderId === folder.id}
        onRenameStarted={() => setNamingFolderId(null)}
        onDelete={handleDeleteFolder}
        openMenu={overhaulActive && !multiSelectMode ? rowMenu.openFromEvent : undefined}
        onNewSubfolder={handleCreateSubfolder}
        onMoveFolder={handleMoveFolder}
        draggedChatId={draggedChatId}
        onDropChat={handleDropChatsToFolder}
      />
    );
  };

  // The empty list has its own "+ New Game" button: the toolbar's "+ New" steps aside while it shows, so there is one
  // (QC panel 7, p3-25).
  const showEmptyListCta = displayChats.length === 0 && !isLoading && !chatsError;
  const archivedInMode = showEmptyListCta
    ? new Set(
        (chats ?? [])
          .filter((chat) => chat.mode === activeTab && chat.archivedAt && !isUnfinishedSetup(chat))
          .map((chat) => chat.groupId ?? chat.id),
      ).size
    : 0;

  return (
    <nav
      ref={sidebarNavRef}
      data-component="ChatSidebar"
      aria-label={localize("Chat navigation")}
      tabIndex={-1}
      onKeyDown={sidebarKeyboard.onKeyDown}
      className="mari-chat-sidebar mari-chrome-token-scope flex h-full flex-col outline-none"
    >
      {/* Header */}
      <div className="mari-sidebar-header relative flex h-12 items-center justify-between px-4">
        <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
        <div className="flex min-w-0 items-center gap-2.5">
          {overhaulMobile ? (
            // Same spot as the top bar's left button, so the same tap closes the list.
            <button
              type="button"
              className="ovm-icon-btn is-on"
              aria-pressed="true"
              aria-label={localize("Hide chat list")}
              title={localize("Chats")}
              onClick={() => setSidebarOpen(false)}
            >
              <MessageCircle size={22} />
            </button>
          ) : (
            <ChatSidebarTitleIcon />
          )}
          {overhaulMobile && libraryLeft ? <MobileLibraryButton tour={false} /> : null}
          <h2 className="mari-chrome-text-strong truncate text-sm font-semibold">{localize("Chats")}</h2>
          {overhaulMobile ? null : (
            <HelpTooltip
              text={t("navigation.sidebarHelp.chats")}
              ariaLabel={t("navigation.sidebarHelp.button", { sidebar: localize("Chats") })}
              side="bottom"
              wide
              className="shrink-0 touch:-ml-3"
              buttonClassName="justify-center touch:h-9 touch:w-9"
            />
          )}
        </div>
        {overhaulMobile ? <MobileChatsHomeButton /> : null}
        <div className="flex min-w-0 shrink-0 items-center gap-1">
          <PersonalExtensionContributionSlot surface="chats" position="header" className="max-w-28" />
          {overhaulMobile && !libraryLeft ? <MobileLibraryButton tour={false} /> : null}
          {overhaulDesktop ? (
            <>
              {/* A touch screen's narrow sidebar folds these four into ⋯ (CSS), so the row stays one line. */}
              <button
                type="button"
                className="ov-chats-fold-more ov-icon-btn ov-icon-btn--sm"
                aria-label={localize("More actions")}
                title={localize("More actions")}
                aria-haspopup="menu"
                onClick={(event) =>
                  rowMenu.openFromEvent(
                    event,
                    localize("Chats"),
                    [
                      {
                        key: "import",
                        label: localize(
                          isImportingChat ? "Importing chat" : "Import SillyTavern or Marinara chat JSONL",
                        ),
                        icon: <Download size="1rem" />,
                        disabled: isImportingChat,
                        onSelect: openChatImport,
                      },
                      ...(activeModeHasChats
                        ? [
                            {
                              key: "folder",
                              label: localize("New folder"),
                              icon: <FolderPlus size="1rem" />,
                              onSelect: handleCreateFolder,
                            },
                          ]
                        : []),
                      {
                        key: "refresh",
                        label: localizeUi("chatList.refresh"),
                        icon: <RefreshCw size="1rem" />,
                        disabled: listRefreshing,
                        onSelect: () => void refreshChatList(),
                      },
                      {
                        key: "archived",
                        label: localizeUi(
                          showArchived ? "ui.layout.chatsidebar.hideArchived" : "ui.layout.chatsidebar.showArchived",
                        ),
                        icon: <Archive size="1rem" />,
                        onSelect: () => setShowArchived((on) => !on),
                      },
                      {
                        key: "trash",
                        label: localizeUi("chat.trash.title"),
                        icon: <RecentlyDeletedIcon size="1rem" />,
                        onSelect: () => openDeletedChatsPage(),
                      },
                    ],
                    "button",
                  )
                }
              >
                <MoreHorizontal size="0.8125rem" aria-hidden="true" />
              </button>
              <button
                onClick={openChatImport}
                disabled={isImportingChat}
                className="ov-chats-fold ov-icon-btn ov-icon-btn--sm"
                title={localize(isImportingChat ? "Importing chat" : "Import SillyTavern or Marinara chat JSONL")}
                aria-label={localize(isImportingChat ? "Importing chat" : "Import SillyTavern or Marinara chat JSONL")}
              >
                <Download size="0.8125rem" />
              </button>
              {activeModeHasChats ? (
                <button
                  onClick={handleCreateFolder}
                  className="ov-chats-fold ov-icon-btn ov-icon-btn--sm"
                  title={localize("New folder")}
                  aria-label={localize("New folder")}
                >
                  <FolderPlus size="0.8125rem" />
                </button>
              ) : null}
              <button
                onClick={() => void refreshChatList()}
                disabled={listRefreshing}
                className="ov-chats-fold ov-icon-btn ov-icon-btn--sm"
                title={localizeUi("chatList.refresh")}
                aria-label={localizeUi("chatList.refresh")}
              >
                <RefreshCw size="0.8125rem" className={cn(listRefreshing && "animate-spin")} />
              </button>
              <button
                onClick={() => (multiSelectMode ? exitMultiSelect() : setMultiSelectMode(true))}
                disabled={displayChats.length === 0}
                aria-pressed={multiSelectMode}
                className={cn("ov-icon-btn ov-icon-btn--sm", multiSelectMode && "is-on")}
                title={localize(multiSelectMode ? "Cancel selection" : "Select chats")}
                aria-label={localize(multiSelectMode ? "Cancel selection" : "Select chats")}
              >
                <CheckSquare size="0.8125rem" />
              </button>
              <button
                type="button"
                onClick={() => setShowArchived((on) => !on)}
                aria-pressed={showArchived}
                className={cn("ov-chats-fold ov-icon-btn ov-icon-btn--sm", showArchived && "is-on")}
                title={localizeUi("ui.layout.chatsidebar.archivedFilter")}
                aria-label={localizeUi("ui.layout.chatsidebar.archivedFilter")}
              >
                <Archive size="0.8125rem" />
              </button>
              {/* A bin, so it doesn't read as the archive beside it (QC panel 7, p8-05), with a restore arrow, so it
                  doesn't read as Delete (QC panel 8, V-89). */}
              <button
                type="button"
                onClick={() => openDeletedChatsPage()}
                className="ov-chats-fold ov-icon-btn ov-icon-btn--sm"
                title={localizeUi("chat.trash.title")}
                aria-label={localizeUi("chat.trash.title")}
              >
                <RecentlyDeletedIcon size="0.8125rem" />
              </button>
              {showEmptyListCta ? null : (
                <button
                  onClick={handleNewChatFromTab}
                  disabled={createChat.isPending}
                  className="ov-new-pill"
                  data-tour="new-chat"
                  title={t(`navigation.chatSidebar.new.${activeTab}`)}
                  aria-label={t(`navigation.chatSidebar.new.${activeTab}`)}
                >
                  <Plus size="0.8125rem" aria-hidden="true" />
                  <span>{localize("New")}</span>
                </button>
              )}
            </>
          ) : null}
          {/* New layout on phones: the top bar's left button closes the list, as on desktop. */}
          {overhaulMobile ? null : (
            <button
              onClick={() => setSidebarOpen(false)}
              className={cn(
                "mari-chrome-control mari-chrome-control--small mari-accent-animated p-1.5 active:scale-90 md:hidden max-md:h-9 max-md:w-9 touch:h-9 touch:w-9",
                overhaulActive && "!hidden",
              )}
              title={localize("Close")}
              aria-label={localize("Close chats")}
            >
              <X size="0.875rem" />
            </button>
          )}
        </div>
      </div>

      <PersonalExtensionContributionSlot
        surface="chats"
        position="before-content"
        className="shrink-0 border-b border-[var(--border)]/40"
      />

      {/* Tabs */}
      <div className="ov-chats-modes px-3 pt-3">
        <div ref={modeTabsRef} className="mari-chrome-segmented" data-tour="chat-modes">
          {(["conversation", "roleplay", "game"] as const).map((tab) => {
            const cfg = MODE_CONFIG[tab];
            const isActive = activeTab === tab;
            const tabUnread =
              chats
                ?.filter((c) => c.mode === tab && !c.archivedAt)
                .reduce((sum, c) => sum + (unreadCounts.get(c.id) || 0), 0) ?? 0;
            return (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  if (tab === "game")
                    scheduleBackgroundPreload("chat-surface:game", () => preloadChatSurface("game"), 0);
                }}
                aria-pressed={isActive}
                data-chat-mode-tab={tab}
                data-tour={`chat-mode-${tab}`}
                className={cn(
                  "mari-chrome-segmented__button gap-1 overflow-visible px-1.5 py-2 text-[0.625rem] leading-normal",
                  isActive && "mari-chrome-segmented__button--selected",
                )}
              >
                <span className="shrink-0 leading-none" data-fit-part="icon">
                  {cfg.icon}
                </span>
                <span
                  className="inline-flex min-h-[1rem] items-center whitespace-nowrap pb-px leading-normal"
                  data-fit-part="label"
                >
                  {localize(overhaulActive ? cfg.label : cfg.shortLabel)}
                </span>
                {overhaulActive && tab === "conversation" ? (
                  <span
                    className="inline-flex min-h-[1rem] items-center whitespace-nowrap pb-px leading-normal"
                    data-fit-part="short-label"
                  >
                    {localize("Convo")}
                  </span>
                ) : null}
                {overhaulActive ? (
                  <small className="ov-mode-count" data-fit-part="count">
                    {chats?.filter(
                      (c) => c.mode === tab && !isUnfinishedSetup(c) && Boolean(c.archivedAt) === showArchived,
                    ).length ?? 0}
                  </small>
                ) : null}
                {tabUnread > 0 && !isActive && (
                  <span className="absolute -top-1 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-md bg-red-500 px-0.5 text-[0.5rem] font-bold leading-none text-white">
                    {tabUnread > 99 ? "99+" : tabUnread}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className={cn("flex gap-2 px-3 pt-2", (overhaulDesktop || overhaulMobile) && "hidden")}>
        <input
          ref={chatImportInputRef}
          type="file"
          accept=".jsonl"
          className="hidden"
          onChange={handleImportChatFile}
        />
        <button
          onClick={handleNewChatFromTab}
          disabled={createChat.isPending}
          className={cn(
            "mari-chrome-control mari-chrome-control--primary mari-chat-mode-action flex-1 text-xs",
            activeModeConfig.logoModeClass,
            overhaulMobile && "!hidden",
          )}
          title={t(`navigation.chatSidebar.new.${activeTab}`)}
          aria-label={t(`navigation.chatSidebar.new.${activeTab}`)}
          data-tour="new-chat"
        >
          <Plus size="0.8125rem" className="mari-rgb-static-icon" />
        </button>
        <button
          onClick={openChatImport}
          disabled={isImportingChat}
          className="mari-chrome-control mari-chrome-control--primary flex-1 text-xs"
          title={localize(isImportingChat ? "Importing chat" : "Import SillyTavern or Marinara chat JSONL")}
          aria-label={localize(isImportingChat ? "Importing chat" : "Import SillyTavern or Marinara chat JSONL")}
        >
          <Download size="0.8125rem" />
        </button>
        {overhaulMobile && activeModeHasChats ? (
          <button
            onClick={handleCreateFolder}
            className="mari-chrome-control mari-chrome-control--primary flex-1 text-xs"
            title={localize("New folder")}
            aria-label={localize("New folder")}
          >
            <FolderPlus size="0.8125rem" />
          </button>
        ) : null}
        <button
          onClick={() => (multiSelectMode ? exitMultiSelect() : setMultiSelectMode(true))}
          disabled={displayChats.length === 0}
          className={cn(
            "mari-chrome-control mari-chrome-control--primary flex-1 text-xs",
            multiSelectMode && "mari-chrome-control--selected",
          )}
          title={localize(multiSelectMode ? "Cancel selection" : "Select chats")}
          aria-label={localize(multiSelectMode ? "Cancel selection" : "Select chats")}
        >
          <CheckSquare size="0.8125rem" />
        </button>
      </div>

      {/* Search + filters */}
      <div className="ov-chats-tools space-y-1.5 px-3 py-2">
        {/* At large text the buttons move to a second line instead of cutting the search box to "S…". */}
        <div className="flex flex-wrap gap-1.5">
          <div className="relative min-w-[min(100%,9rem)] flex-1">
            <Search
              size="0.8125rem"
              className="mari-chrome-field-icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <Input
              type="text"
              // The mode tabs right above say what is searched, so the box just says "Search": "Search conversations"
              // was cut to "Search conv…" beside the sort on a tablet (QC panel 7, p1-17). Its name keeps the mode.
              placeholder={localize("Search")}
              aria-label={t(`navigation.chatSidebar.search.${activeTab}`)}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !event.nativeEvent.isComposing && searchQuery) {
                  event.preventDefault();
                  setSearchQuery("");
                }
              }}
              className="h-10 w-full py-0 pl-8 pr-3 text-xs md:h-9"
            />
          </div>
          {/* New layout: one search box, then the same Tags selector as the Library pages, right beside it
              on every screen size (message search stays on Ctrl+Shift+F, the omnibar and the phone's ⋯ menu). */}
          {overhaulActive ? (
            <TagFilter
              tags={tagCounts.tags}
              untagged={tagCounts.untagged}
              picked={pickedTags}
              onChange={setPickedTags}
              compact
              className="mari-chrome-control mari-chrome-control--small h-10 min-w-10 shrink-0 justify-center gap-1 px-2.5 md:h-9 md:min-w-9"
            />
          ) : null}
          {overhaulActive ? (
            // The overhaul's sort is the app's own dropdown, like every Library page's (QC panel 7, p9-06).
            <div className={cn("relative", overhaulMobile && "hidden")} title={localize("Sort chats")}>
              <Select<string>
                value={manualOrderActive ? "manual" : sort}
                onChange={(value) => {
                  manualOrder.setActive(value === "manual");
                  if (value !== "manual") setSort(value as ChatSortOption);
                }}
                label={localize("Sort chats")}
                searchable={false}
                className="ov-select ov-chats-sort"
                options={[
                  {
                    value: "manual",
                    label: localizeUi("dragDrop.manualOrder"),
                    description: localizeUi("dragDrop.manualOrderHelp"),
                  },
                  { value: "recent", label: localizeUi("ui.layout.chatsidebar.recent") },
                  { value: "newest", label: localize("Newest") },
                  { value: "oldest", label: localize("Oldest") },
                  { value: "name-asc", label: localize("A to Z") },
                  { value: "name-desc", label: localize("Z to A") },
                  { value: "messages-desc", label: localizeUi("ui.layout.chatsidebar.sortMessagesDesc") },
                  { value: "messages-asc", label: localizeUi("ui.layout.chatsidebar.sortMessagesAsc") },
                ]}
              />
            </div>
          ) : (
            <div className="relative">
              <select
                value={manualOrderActive ? "manual" : sort}
                onChange={(e) => {
                  manualOrder.setActive(e.target.value === "manual");
                  if (e.target.value !== "manual") setSort(e.target.value as ChatSortOption);
                }}
                className="mari-chrome-field mari-chrome-sort-field mari-accent-animated h-10 appearance-none py-0 pl-2.5 pr-7 text-[0.6875rem] md:h-9"
                title={localize("Sort chats")}
                aria-label={localize("Sort chats")}
              >
                <option value="manual" title={localizeUi("dragDrop.manualOrderHelp")}>
                  {localizeUi("dragDrop.manualOrder")}
                </option>
                <option value="recent">{localizeUi("ui.layout.chatsidebar.recent")}</option>
                <option value="newest">{localize("Newest")}</option>
                <option value="oldest">{localize("Oldest")}</option>
                <option value="name-asc">{localize("A to Z")}</option>
                <option value="name-desc">{localize("Z to A")}</option>
                {/* Offered in both layouts: the sort follows you, so a device on the classic layout can be showing it. */}
                <option value="messages-desc">{localizeUi("ui.layout.chatsidebar.sortMessagesDesc")}</option>
                <option value="messages-asc">{localizeUi("ui.layout.chatsidebar.sortMessagesAsc")}</option>
              </select>
              <ArrowUpDown
                size="0.625rem"
                className="mari-chrome-field-icon mari-chrome-sort-icon mari-accent-animated pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => openGlobalSearch(searchQuery.trim())}
            className={cn(
              "mari-chrome-control mari-chrome-control--small h-10 w-10 shrink-0 justify-center p-0! md:h-9 md:w-9",
              overhaulActive && "!hidden",
            )}
            title={localizeUi("chatInsights.search.open")}
            aria-label={localizeUi("chatInsights.search.open")}
          >
            <TextSearch size="0.875rem" />
          </button>
          {overhaulMobile && !showEmptyListCta ? (
            // "+ New" lives with the list's own tools, as on the Library pages (panel 3, PV7).
            <button
              type="button"
              onClick={handleNewChatFromTab}
              disabled={createChat.isPending}
              className="ov-new-pill ovm-chats-new"
              data-tour="new-chat"
              title={t(`navigation.chatSidebar.new.${activeTab}`)}
              aria-label={t(`navigation.chatSidebar.new.${activeTab}`)}
            >
              <Plus size="1rem" aria-hidden="true" />
              <span>{localize("New")}</span>
            </button>
          ) : null}
          {overhaulMobile ? (
            <div className="ov-menu-wrap ovm-chats-more">
              <button
                type="button"
                className="mari-chrome-control ovm-chats-more__btn"
                aria-label={localize("More chat list options")}
                {...ovmListMenuKeys.triggerProps}
                onClick={(event) => {
                  ovmListMenuKeys.noteOpener(event);
                  setOvmListMenuOpen((open) => !open);
                }}
              >
                <MoreHorizontal size={20} />
              </button>
              {ovmListMenuOpen ? (
                <div
                  ref={ovmListMenuKeys.menuRef}
                  className="ov-menu ovm-chats-menu"
                  role="menu"
                  aria-label={localize("Chat list options")}
                  onClick={(event) => {
                    if (event.target === event.currentTarget) setOvmListMenuOpen(false);
                  }}
                >
                  <p className="ovm-chats-menu__label">{localize("Sort")}</p>
                  {(
                    [
                      ["manual", localizeUi("dragDrop.manualOrder")],
                      ["recent", localizeUi("ui.layout.chatsidebar.recent")],
                      ["newest", localize("Newest")],
                      ["oldest", localize("Oldest")],
                      ["name-asc", localize("A to Z")],
                      ["name-desc", localize("Z to A")],
                      ["messages-desc", localizeUi("ui.layout.chatsidebar.sortMessagesDesc")],
                      ["messages-asc", localizeUi("ui.layout.chatsidebar.sortMessagesAsc")],
                    ] as const
                  ).map(([value, label]) => {
                    const checked = (manualOrderActive ? "manual" : sort) === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={checked}
                        onClick={() => {
                          manualOrder.setActive(value === "manual");
                          if (value !== "manual") setSort(value as ChatSortOption);
                          setOvmListMenuOpen(false);
                        }}
                      >
                        <span className="ovm-chats-menu__text">{label}</span>
                        {checked ? <Check size={18} className="ovm-chats-menu__check" /> : null}
                      </button>
                    );
                  })}
                  <hr className="ovm-chats-menu__rule" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={displayChats.length === 0}
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      if (multiSelectMode) exitMultiSelect();
                      else setMultiSelectMode(true);
                    }}
                  >
                    <CheckSquare size={18} />
                    {localize(multiSelectMode ? "Cancel selection" : "Select chats")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      handleCreateFolder();
                    }}
                  >
                    <FolderPlus size={18} />
                    {localize("New folder")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={listRefreshing}
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      void refreshChatList();
                    }}
                  >
                    <RefreshCw size={18} />
                    {localizeUi("chatList.refresh")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isImportingChat}
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      openChatImport();
                    }}
                  >
                    <Download size={18} />
                    {localize("Import chat")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      openGlobalSearch(searchQuery.trim());
                    }}
                  >
                    <TextSearch size={18} />
                    {localizeUi("chatInsights.search.open")}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showArchived}
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      setShowArchived((on) => !on);
                    }}
                  >
                    <Archive size={18} />
                    <span className="ovm-chats-menu__text">{localizeUi("ui.layout.chatsidebar.archivedFilter")}</span>
                    {showArchived ? <Check size={18} className="ovm-chats-menu__check" /> : null}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOvmListMenuOpen(false);
                      setSidebarOpen(false);
                      openDeletedChatsPage();
                    }}
                  >
                    <RecentlyDeletedIcon size={18} />
                    {localizeUi("chat.trash.title")}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {!overhaulActive && allTags.length > 0 && (
          <div className="flex max-w-full flex-wrap items-center gap-1">
            <button
              onClick={() => setTagsExpanded((prev) => !prev)}
              className={cn(
                "flex max-w-full items-center gap-1 rounded-lg px-1.5 py-1 text-[0.625rem] transition-colors",
                activeTag
                  ? "mari-chrome-accent-surface mari-accent-animated"
                  : "mari-chrome-text-muted hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]",
              )}
              title={localize(tagsExpanded ? "Collapse tags" : "Expand tags")}
            >
              <Tag size="0.6875rem" className="shrink-0" />
              <span className="max-w-full truncate">
                {activeTag
                  ? localizeUi("ui.layout.chatsidebar.tagValue1", { value1: activeTag })
                  : localizeUi("ui.layout.chatsidebar.tagsValue1", { value1: allTags.length })}
              </span>
              {tagsExpanded ? (
                <ChevronUp size="0.625rem" className="shrink-0" />
              ) : (
                <ChevronDown size="0.625rem" className="shrink-0" />
              )}
            </button>
            {activeTag && (
              <button
                onClick={() => setPickedTags(NO_TAGS)}
                className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--danger"
              >
                {localize("Clear")}
              </button>
            )}
            {(tagsExpanded ? allTags : allTags.slice(0, 4)).map((tag) => (
              <button
                key={tag}
                onClick={() => setPickedTags((prev) => (prev[0] === tag ? [] : [tag]))}
                className={cn(
                  "max-w-full truncate rounded-lg px-2 py-1 text-[0.625rem] font-medium transition-all",
                  activeTag === tag
                    ? "mari-chrome-accent-surface mari-accent-animated"
                    : "mari-chrome-muted-badge hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]",
                )}
                title={tag}
              >
                {tag}
              </button>
            ))}
            {!tagsExpanded && allTags.length > 4 && (
              <button
                onClick={() => setTagsExpanded(true)}
                className="mari-chrome-control mari-chrome-control--compact"
              >
                +{allTags.length - 4} {localizeUi("ui.layout.chatsidebar.more")}
              </button>
            )}
          </div>
        )}
      </div>

      <div
        ref={chatListRef}
        data-chat-root-drop-zone
        className={cn(
          "ov-chats-list flex-1 overflow-y-auto px-2 pb-1 pt-0.5 transition-colors",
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
        {listPull.distance > 0 || listPull.refreshing ? (
          <div
            className="ov-pull-refresh"
            style={{ height: listPull.distance }}
            data-armed={listPull.armed ? "true" : undefined}
            data-refreshing={listPull.refreshing ? "true" : undefined}
            role={listPull.refreshing ? "status" : undefined}
            aria-label={listPull.refreshing ? localizeUi("chatList.refreshing") : undefined}
          >
            <span className="ov-pull-refresh__dot">
              {listPull.refreshing ? (
                <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <ArrowDown size={16} aria-hidden="true" />
              )}
            </span>
          </div>
        ) : null}
        {/* The new layout imports a chat in a strip at the top of the list, not a floating window. It scrolls
            with the list, so search, tags and sort stay in reach on short windows. */}
        {importChatOpen ? (
          <InlineModalContext.Provider value>
            <ImportChatModal
              open
              onClose={() => setImportChatOpen(false)}
              busy={isImportingChat}
              onImport={importChatFile}
            />
          </InlineModalContext.Provider>
        ) : null}
        <ChatRowPeek containerRef={chatListRef} activeChatId={activeChatId} disabled={multiSelectMode} />
        {isLoading && <PanelListSkeleton />}

        {chatsError && !isLoading && (
          <PanelErrorState
            message={localizeUi("ui.layout.chatsidebar.marinaraIsStillWakingUpChatsShouldAppearIn")}
            onRetry={() => void refetchChats()}
            retrying={isFetching}
          />
        )}

        {showArchived ? (
          // The Archived filter says it is on, and how to leave it, above the list (owner call 18).
          <div className="ov-chats-archived" role="status">
            <Archive size="0.8125rem" aria-hidden="true" />
            <span className="ov-chats-archived__text">
              {showEmptyListCta
                ? localizeUi("ui.layout.chatsidebar.noArchived")
                : localizeUi("ui.layout.chatsidebar.archivedOnly")}
            </span>
            <button type="button" className="ov-chats-archived__back" onClick={() => setShowArchived(false)}>
              {localizeUi("ui.layout.chatsidebar.hideArchived")}
            </button>
          </div>
        ) : null}

        {showEmptyListCta && !showArchived && (
          <div className="flex flex-col items-center gap-2 px-3 py-12 text-center">
            <div className="mari-chrome-accent-soft-tile mari-accent-animated animate-float flex h-12 w-12 items-center justify-center rounded-2xl">
              <ChatModeIcon mode={activeTab} size="1.25rem" />
            </div>
            <p className="mari-chrome-text-muted text-xs">
              {t(
                `navigation.chatSidebar.empty.${searchQuery.trim() || pickedTags.length ? "filtered" : "initial"}.${activeTab}`,
              )}
            </p>
            <button
              onClick={handleNewChatFromTab}
              disabled={createChat.isPending}
              // New layout: the same filled button as "+ New" above it, in the theme's colours and at its height;
              // the mode's logo gradient read as a stray cyan pill (mobile QC m3 L6).
              className={
                overhaulActive
                  ? "ov-btn ov-btn--primary mt-1"
                  : cn(
                      "mari-chrome-control mari-chrome-control--compact mari-chat-mode-action mt-1",
                      activeModeConfig.logoModeClass,
                    )
              }
              data-tour="new-chat-empty"
            >
              <span>+</span>
              {t(`navigation.chatSidebar.new.${activeTab}`)}
            </button>
            {/* Every chat of this mode is archived: the way to them, rather than only "no chats yet". */}
            {archivedInMode > 0 ? (
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className={overhaulActive ? "ov-btn mt-1" : "mari-chrome-control mari-chrome-control--compact mt-1"}
              >
                <Archive size="0.875rem" aria-hidden="true" />
                {localizeUi("ui.layout.chatsidebar.showArchivedCount", { count: archivedInMode })}
              </button>
            ) : null}
            {/* The list matches names only: a word from inside the chats is one tap from searching their messages
                (QC panel 3, p5-08). */}
            {searchAllOffer ? (
              <button
                type="button"
                onClick={() => openGlobalSearch(searchAllOffer)}
                className={overhaulActive ? "ov-btn mt-1" : "mari-chrome-control mari-chrome-control--compact mt-1"}
              >
                <TextSearch size="0.875rem" aria-hidden="true" />
                {t("chatInsights.search.openFor", { query: searchAllOffer })}
              </button>
            ) : null}
          </div>
        )}

        <div className="ov-chats-rows stagger-children flex flex-col gap-0.5 px-1">
          {activeModeHasChats && !overhaulActive && (
            <div className="flex items-center gap-1">
              <Button
                onClick={() => void handleCreateFolder()}
                size="small"
                className="flex-1 justify-center text-[0.6875rem]"
              >
                <FolderPlus size="0.75rem" />
                {localize("New folder")}
              </Button>
            </div>
          )}

          {modeFolders.length > 0 && activeModeHasChats && (
            <p className="mari-folder-helper">{localizeUi("ui.overhaul.text.dragAndDropChatsToFoldersDoubleClick")}</p>
          )}

          {/* Folders (drag-to-reorder) */}
          {folderOrder.length > 0 && (
            <Reorder.Group
              axis="y"
              values={folderOrder}
              onReorder={handleFolderReorder}
              as="div"
              className="flex flex-col gap-0.5 mt-1"
            >
              {chatFolderTree.roots.map(renderChatFolder)}
            </Reorder.Group>
          )}

          {/* Unfiled chats */}
          {unfiledChats.map(renderChatRow)}

          {hasMoreDisplayChats && (
            <LoadMoreChatsButton
              key={visibleDisplayChats.length}
              onLoadMore={() => setVisibleChatLimit((limit) => limit + CHAT_LIST_PAGE_SIZE)}
            >
              {t("navigation.chatSidebar.loadMore", { count: visibleDisplayChats.length })}
            </LoadMoreChatsButton>
          )}
        </div>
      </div>

      {multiSelectMode && (
        <SelectionActionBar
          selectedCount={selectedChatIds.size}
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

      <PersonalExtensionContributionSlot
        surface="chats"
        position="after-content"
        className="shrink-0 border-t border-[var(--border)]/40"
      />

      {/* User Status Selector */}
      <UserStatusFooter
        // New layout: always there, so the footer doesn't shift when the mode filter changes (audit D19).
        showScheduleManager={activeTab === "conversation" || isOverhaulLook()}
        onOpenScheduleManager={() => {
          // Overhaul: the schedules are a page with its own tab, not a dialog.
          if (isOverhaulLook()) {
            useUIStore.getState().closeAllDetails();
            useOverhaulStore.getState().openSchedules();
            // On a phone or tablet the Library page closes too, as opening a chat from it does (game panel 6, L1).
            if (isOverhaulMobile()) {
              setSidebarOpen(false);
              useOverhaulStore.getState().setMobileSidePageOpen(false);
            }
          } else setScheduleManagerOpen(true);
        }}
      />

      {scheduleManagerOpen && (
        <Suspense fallback={null}>
          <CharacterScheduleManagerModal open onClose={() => setScheduleManagerOpen(false)} />
        </Suspense>
      )}

      {rowSheet ? <RowActionSheet title={rowSheet.title} actions={rowSheet.actions} onClose={closeRowSheet} /> : null}
      {rowMenu.node}

      {/* ── Delete Branch Modal ── */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={localizeUi("ui.layout.chatsidebar.deleteChat")}
        width="max-w-sm"
        confirm
        pullToClose={false}
      >
        {deleteTarget && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--destructive)]/10">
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
                  deleteChat.mutate({
                    id: deleteTarget.chatId,
                    force: true,
                    undo: { name: deleteTarget.chatName, reopen: activeChatId === deleteTarget.chatId },
                  });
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
});

/** Past this depth a branch still renders, but without another step of indent. */
const MAX_BRANCH_NESTING = 4;
/** A nested level: its line sits under the parent branch's name (the row's px-2). */
const BRANCH_LEVEL_CLASS = "ml-2 flex flex-col gap-0.5 border-l border-[var(--marinara-chat-chrome-accent)]/45 pl-1.5";

// Every branch shares the chat's characters, so a branch row drops the avatar and keeps only what
// tells branches apart: the name, when it was last active, and whether it needs attention. One row
// style at every depth, so the indent alone says who belongs to whom.
function BranchRow({
  chatId,
  name,
  nameSuffix = "",
  relativeTime,
  messageTotal = null,
  isActive,
  isSelected,
  multiSelectMode,
  unread,
  isBusy,
  deleteLabel,
  onSelect,
  onToggleSelect,
  onDelete,
  showDelete = true,
  onMenu,
}: {
  chatId: string;
  name: string;
  nameSuffix?: string;
  relativeTime: string | null;
  messageTotal?: number | null;
  isActive: boolean;
  isSelected: boolean;
  multiSelectMode: boolean;
  unread: number;
  isBusy: boolean;
  deleteLabel: string;
  onSelect: () => void;
  onToggleSelect: () => void;
  onDelete: () => void;
  showDelete?: boolean;
  /** Right-click and the ⋯ button (new layout). */
  onMenu?: (event: React.MouseEvent<HTMLElement>, anchor: "pointer" | "button") => void;
}) {
  // Same click semantics as every other row: multi-select selects, otherwise it opens the chat.
  const handleClick = multiSelectMode ? onToggleSelect : onSelect;
  const [nameHead, nameTail] = splitAtDisplaySuffix(name, nameSuffix);
  const { t, i18n } = useUiTranslation();
  const messageLabel = messageTotal === null ? null : t("ui.layout.chatsidebar.messageCount", { count: messageTotal });
  const description = [messageLabel, relativeTime].filter(Boolean).join(", ");
  return (
    <div
      data-chat-id={chatId}
      title={name}
      onClick={handleClick}
      onContextMenu={onMenu ? (event) => onMenu(event, "pointer") : undefined}
      className={cn(
        "group relative isolate flex min-w-0 cursor-pointer items-center gap-2 rounded-md py-1.5 pr-3 pl-2 transition-colors max-md:min-h-11 touch:min-h-11",
        multiSelectMode && isSelected
          ? "mari-chrome-accent-surface mari-accent-animated"
          : isActive
            ? "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]"
            : "hover:bg-[var(--marinara-chat-chrome-highlight-bg)]",
      )}
    >
      {/* The row's button lies under its text (QC panel 3 AX15), so Delete is a neighbour, not nested. */}
      <button
        type="button"
        data-chat-row-main=""
        aria-label={name}
        aria-describedby={description ? `chat-branch-desc-${chatId}` : undefined}
        aria-current={isActive ? "true" : undefined}
        aria-pressed={multiSelectMode ? isSelected : undefined}
        className="ov-chat-row-main absolute inset-0 -z-[5] cursor-[inherit] rounded-[inherit] border-0 bg-transparent p-0"
      />
      {description ? (
        <span id={`chat-branch-desc-${chatId}`} hidden>
          {description}
        </span>
      ) : null}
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
        aria-hidden="true"
        className={cn(
          "flex min-w-0 flex-1 gap-[0.25em] text-[0.8125rem]",
          isActive ? "mari-chrome-text-strong font-medium" : "mari-chrome-text",
        )}
      >
        {/* A long name gives way on one line; its "· branch N" end stays right after it (QC panel 3, F3; panel 6,
            p5-01: two lines left "Wren -", a gap, "· branch 2" and the rest of the name under it). */}
        <span className="min-w-0 truncate">{nameHead}</span>
        {nameTail ? <span className="shrink-0 whitespace-nowrap">{nameTail}</span> : null}
      </span>
      {isBusy && <Spinner size="sm" className="shrink-0 text-[var(--muted-foreground)]" />}
      {!isActive && !multiSelectMode && unread > 0 && (
        <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-md bg-red-500 px-1 text-[0.5625rem] font-bold leading-none text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
      {relativeTime && (
        <span
          data-chat-row-time=""
          className="mari-chrome-accent-text-muted min-w-[4em] shrink-0 text-right text-[0.625rem] tabular-nums"
          aria-hidden="true"
        >
          {relativeTime}
        </span>
      )}
      {messageTotal !== null ? (
        <span
          data-chat-row-messages=""
          title={messageLabel ?? undefined}
          className="ov-chat-row-messages flex shrink-0 items-center justify-end gap-0.5 text-[0.625rem] tabular-nums text-[var(--muted-foreground)]"
          aria-hidden="true"
        >
          <MessageSquare size="0.5625rem" aria-hidden="true" />
          {formatMessageTotal(messageTotal, i18n.resolvedLanguage)}
        </span>
      ) : null}
      {onMenu ? (
        <KitMoreButton
          className="ov-chat-row-more"
          label={t("ui.overhaul.text.moreActionsForValue1", { value1: name })}
          title={t("editor.actions.more")}
          onOpen={(event) => onMenu(event, "button")}
        />
      ) : null}
      {!multiSelectMode && showDelete && (
        <button
          type="button"
          aria-label={deleteLabel}
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
          data-chat-row-delete
          className="shrink-0 rounded-md p-1 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
        >
          <Trash2 size="0.75rem" />
        </button>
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

const FOLDER_ACTION_BUTTON_CLASS =
  "shrink-0 rounded-md p-1 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100";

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
  startRenaming = false,
  onRenameStarted,
  onDelete,
  openMenu,
  onNewSubfolder,
  onMoveFolder,
  draggedChatId,
  onDropChat,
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
  /** A folder just made opens its name box once. */
  startRenaming?: boolean;
  onRenameStarted?: () => void;
  onDelete: (folder: ChatFolder, chatCount: number) => void;
  /** New layout: Rename and Delete sit in a ⋯ / right-click menu, like Library folders. */
  openMenu?: ReturnType<typeof useKitMenu>["openFromEvent"];
  onNewSubfolder: (folder: ChatFolder) => void;
  onMoveFolder: (folder: ChatFolder) => void;
  draggedChatId: string | null;
  onDropChat: (chatIds: string[], folderId: string | null) => void;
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
  useEffect(() => {
    if (!startRenaming) return;
    setRenameValue(folder.name);
    setRenaming(true);
    onRenameStarted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRenaming]);
  const openFolderMenu = openMenu
    ? (event: React.MouseEvent<HTMLElement>, anchor: "pointer" | "button") =>
        openMenu(
          event,
          folder.name,
          [
            {
              key: "rename",
              label: localizeUi("ui.layout.chatsidebar.renameShort"),
              icon: <Pencil size="1rem" />,
              // After the menu hands focus back, so the name box keeps it.
              onSelect: () => window.setTimeout(beginRename, 0),
            },
            ...(canAddSubfolder
              ? [
                  {
                    key: "new-subfolder",
                    label: localizeUi("ui.folders.newSubfolder"),
                    icon: <FolderPlus size="1rem" />,
                    onSelect: () => onNewSubfolder(folder),
                  },
                ]
              : []),
            {
              key: "move-folder",
              label: localizeUi("ui.folders.moveFolder"),
              icon: <FolderInput size="1rem" />,
              onSelect: () => onMoveFolder(folder),
            },
            {
              key: "delete",
              label: localizeUi("ui.lorebooks.lorebookfolderrow.deleteFolder"),
              icon: <Trash2 size="1rem" />,
              danger: true,
              onSelect: () => onDelete(folder, chatCount),
            },
          ],
          anchor,
        )
    : undefined;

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
        "flex flex-col rounded-lg transition-colors",
        isDropTarget &&
          "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
      )}
    >
      {/* Folder header */}
      <div
        className="group relative flex items-center gap-1.5 rounded-lg px-2 py-1.5 hover:bg-[var(--sidebar-accent)]/40"
        onContextMenu={
          openFolderMenu && !renaming
            ? (event) => {
                if ((event.target as HTMLElement).closest("input")) return;
                openFolderMenu(event, "pointer");
              }
            : undefined
        }
      >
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
          className="flex flex-1 items-center gap-1.5 min-w-0"
        >
          <ChevronRight
            size="0.75rem"
            className={cn(
              "mari-chrome-accent-icon mari-accent-animated shrink-0 transition-transform duration-200 ease-out",
              isExpanded && "rotate-90",
            )}
          />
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
              // The name starts selected, so typing replaces "New folder" instead of adding to it (QC panel 4 #44).
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => {
                e.stopPropagation();
                onRename(folder.id, renameValue);
                setRenaming(false);
              }}
              className="flex-1 rounded bg-transparent text-xs font-medium text-[var(--foreground)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/40 min-w-0"
            />
          ) : (
            <span className="mari-chrome-text flex-1 min-w-0 cursor-pointer truncate text-xs font-medium">
              {folder.name}
            </span>
          )}
        </div>
        {shownCount > 0 && <span className="mari-chrome-text-muted shrink-0 text-[0.5625rem]">{shownCount}</span>}
        {!openFolderMenu && canAddSubfolder && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNewSubfolder(folder);
            }}
            className={FOLDER_ACTION_BUTTON_CLASS}
            title={localizeUi("ui.folders.newSubfolder")}
            aria-label={localizeUi("ui.folders.newSubfolder")}
          >
            <FolderPlus size="0.75rem" />
          </button>
        )}
        {openFolderMenu ? (
          // Rename and Delete in the folder's ⋯ menu, like Library folders (tester, Dec 6).
          <KitMoreButton
            className="ov-chat-row-more"
            label={localizeUi("ui.overhaul.text.folderActions")}
            onOpen={(event) => openFolderMenu(event, "button")}
          />
        ) : (
          <>
            {/* Rename is a button too, not only a double-tap or F2 nobody finds (QC panel 5, p5-07). */}
            <button
              type="button"
              aria-label={localizeUi("ui.layout.folderrow.rename", { name: folder.name })}
              title={localizeUi("ui.layout.folderrow.rename", { name: folder.name })}
              onClick={(e) => {
                e.stopPropagation();
                beginRename();
              }}
              className="shrink-0 rounded-md p-1 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
            >
              <Pencil size="0.75rem" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveFolder(folder);
              }}
              className={FOLDER_ACTION_BUTTON_CLASS}
              title={localizeUi("ui.folders.moveFolder")}
              aria-label={localizeUi("ui.folders.moveFolder")}
            >
              <FolderInput size="0.75rem" />
            </button>
            <button
              type="button"
              aria-label={localizeUi("ui.layout.folderrow.delete", { name: folder.name })}
              title={localizeUi("ui.layout.folderrow.delete", { name: folder.name })}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(folder, chatCount);
              }}
              className="shrink-0 rounded-md p-1 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:opacity-100 group-hover:opacity-100 max-md:opacity-100"
            >
              <Trash2 size="0.75rem" />
            </button>
          </>
        )}
      </div>
      {/* Folder contents. An open empty folder says so, so the chats listed after it don't look like its own. */}
      {isExpanded && entries.length === 0 && subfolders == null && !forceExpanded ? (
        <p className="mari-chrome-text-muted ml-4 border-l border-[var(--border)]/20 py-1 pl-3 text-[0.6875rem]">
          {localizeUi("ui.layout.folderrow.empty")}
        </p>
      ) : null}
      <SmoothFolderContent
        open={isExpanded && (entries.length > 0 || subfolders != null)}
        className="ml-4 border-l border-[var(--border)]/20 pl-1"
        innerClassName="flex flex-col gap-0.5"
      >
        {subfolders}
        {entries.map(renderChatRow)}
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
    color: "bg-[var(--mari-status-online)]",
    icon: <Circle size="0.625rem" className="fill-[var(--mari-status-online)] text-[var(--mari-status-online)]" />,
  },
  {
    value: "idle",
    label: "Idle",
    description: "Automatic when you're away",
    color: "bg-[var(--mari-status-idle)]",
    icon: <Moon size="0.625rem" className="text-[var(--mari-status-idle)]" />,
  },
  {
    value: "dnd",
    label: "Do Not Disturb",
    description: "Suppress auto messages",
    color: "bg-[var(--mari-status-dnd)]",
    icon: <MinusCircle size="0.625rem" className="text-[var(--mari-status-dnd)]" />,
  },
  {
    value: "invisible",
    label: "Invisible",
    description: "Hide your status from models",
    color: "bg-[var(--mari-status-offline)]",
    icon: <Circle size="0.625rem" className="fill-[var(--mari-status-offline)] text-[var(--mari-status-offline)]" />,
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
    <div ref={ref} className="mari-status-footer relative border-t border-[var(--border)]/30 px-3 py-2">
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
      <div className="flex min-w-0 items-center gap-1.5">
        <Button
          ref={statusButtonRef}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="mari-chrome-control mari-chrome-control--small min-w-0 shrink-0 px-1.5 py-1 max-md:h-9 max-md:min-h-9"
          // What it is and who sees it, not only what clicking does (QC panel 7 p3-26).
          title={localizeUi("ui.layout.userstatusfooter.statusHint")}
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
            title={localizeUi("ui.layout.userstatusfooter.activityHint")}
            aria-label={localizeUi("ui.layout.userstatusfooter.customActivity")}
            compact
            className="min-w-0 flex-1 px-2 py-1 text-xs max-md:h-9 max-md:min-h-9"
          />
          {activityFocused && !open && recentActivitySuggestions.length > 0 && (
            <div className="mari-menu absolute bottom-full left-2 right-2 mb-1 p-1.5">
              <div className="px-2 pb-1 pt-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                {localizeUi("ui.layout.userstatusfooter.recentStatus")}
              </div>
              {recentActivitySuggestions.map((activity) => {
                const removeLabel = localizeUi("ui.layout.userstatusfooter.removeRecentStatus", { activity });
                return (
                  <div
                    key={activity}
                    className="relative flex rounded-lg transition-colors focus-within:bg-[var(--accent)] hover:bg-[var(--accent)]"
                  >
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => applyRecentActivity(activity)}
                      className="min-w-0 flex-1 truncate py-1.5 ps-2 pe-8 rounded-lg text-start text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:min-h-9 max-md:pe-9"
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
                        "absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors max-md:w-9 rtl:left-0 rtl:right-auto",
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
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            openActivityOverview();
          }}
          // Your own activity, not the characters' (panel p8-16): it says so, and a rule sets it apart from the
          // characters' status field beside it.
          title={localizeUi("chatInsights.activity.openYours")}
          aria-label={localizeUi("chatInsights.activity.openYours")}
          className="mari-chrome-control mari-chrome-control--small ml-2 h-7 w-7 shrink-0 justify-center p-0! max-md:h-9 max-md:min-h-9 max-md:w-9 before:absolute before:-left-1.5 before:top-1 before:bottom-1 before:w-px before:bg-[var(--border)] relative rtl:before:left-auto rtl:before:-right-1.5"
        >
          <Activity className="shrink-0" size="1rem" strokeWidth={2.25} />
        </button>
        {showScheduleManager && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenScheduleManager();
            }}
            title={localizeUi("ui.layout.chatsidebar.characterScheduleManager")}
            aria-label={localizeUi("ui.layout.chatsidebar.characterScheduleManager")}
            className="mari-chrome-control mari-chrome-control--small ml-1 h-7 w-7 shrink-0 justify-center p-0! max-md:h-9 max-md:min-h-9 max-md:w-9"
          >
            <CalendarClock className="shrink-0" size="1rem" strokeWidth={2.25} />
          </button>
        )}
      </div>
    </div>
  );
}

/** Pinned from the phone row swipe; pinned chats lead the chat list. */
function isChatPinned(chat: Chat): boolean {
  return parseChatMetadata(chat.metadata).pinned === true;
}
