// Panel: Connections. One header row (Search once there are enough Models, Add, ⋯ with
// Import, Export, sort and the filters); then the Jobs summary, one folding block per Connection with its Models of
// every kind, and the engines set up on this device. The Jobs page, a device or the other Models open as a second
// column on a wide panel; a narrow one drills in. Search narrows the blocks in place: a Connection that matches
// shows all its Models, and its fold still works. With no Connection yet the panel teaches the first step and shows
// the Jobs summary.
import { LibrarySectionHeader } from "../ui/LibrarySectionHeader";
import { PanelListSkeleton } from "../ui/PanelStates";
import { Select } from "../ui/Select";
import { isConnectionFlagTrue } from "../../lib/connection-filters";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CloudOff,
  FolderInput,
  HardDrive,
  Link,
  RefreshCw,
  Upload,
  ListFilter,
} from "lucide-react";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { useTranslation } from "react-i18next";
import {
  IMAGE_GENERATION_SOURCES,
  VIDEO_GENERATION_SOURCES,
  IMAGE_SOURCE_VENDOR,
  PROVIDERS,
  isChatProvider,
  parsePinnedModels,
  type APIProvider,
} from "@marinara-engine/shared";
import {
  useConnections,
  useDeleteConnection,
  useMoveConnection,
  useLocalServers,
  type CachedCatalogFacts,
  useTestConnection,
} from "../../hooks/use-connections";
import { useConnectionAccounts, useFeatureModels } from "../../hooks/use-connection-accounts";
import { useConnectionViewItems } from "../../hooks/use-connection-view-items";
import { starAnchorOf, useHiddenModelIds, useModelStar } from "../../hooks/use-model-star";
import { useDeviceSetup, type DeviceItem } from "../../hooks/use-device-setup";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { useChatStore } from "../../stores/chat.store";
import { selectPanelShown, useUIStore } from "../../stores/ui.store";
import { showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { cn } from "../../lib/utils";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { downloadZipFile } from "../../lib/download-zip";
import { createConnectionExportEnvelope, type ConnectionTransferRow } from "../../lib/connection-transfer";
import {
  connectionGroupFolder,
  groupModelsByAccount,
  orderAccountGroups,
  knownPrefixName,
  reorderConnectionGroups,
  sortByModelId,
  sortConnectionGroups,
  upstreamOf,
} from "../../lib/connection-groups";
import { sortPanelFolders } from "../../lib/panel-sort";
import { folderPathLabel, folderTree, folderTreeRows, nestFolders } from "../../lib/folder-tree";
import { insertLibraryItems, type InsertEdge } from "../../lib/library-order";
import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { isLanguageGenerationConnection } from "../../lib/connection-filters";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { modelSubtitle } from "../../lib/connection-identity";
import {
  useConnectionFolders,
  useCreateConnectionFolder,
  useAccountMovePending,
  useMoveConnectionAccountToFolder,
  useMoveConnectionToFolder,
  useReorderConnectionFolders,
  useReorderConnections,
  useUpdateConnectionFolder,
} from "../../hooks/use-connection-folders";
import { ConnectionRow, type ConnectionRowData } from "../connections/ConnectionRow";
import { ModelRow, mediaService } from "../connections/ModelRow";
import {
  ConnectionGroup,
  GROUP_SURFACE,
  dropKindFor,
  hostOf,
  moveBlockedKey,
  moveRowsTo,
  moveTargetsFor,
} from "../connections/ConnectionGroup";
import { ServiceRow } from "../connections/ServiceRow";
import { ConnectionJobsPage, useJobsHasAttention } from "../connections/ConnectionDefaults";
import { ConnectionFolderGroup, useFolderChooser } from "../connections/ConnectionFolderGroup";
import { DeviceDetail, SMALL_ACTION, useDeviceEngines, useLocalModelUsedBy } from "../connections/DeviceDetail";
import { ProviderIcon } from "../connections/ProviderIcon";
import { ServiceTile, type ServiceId } from "../modals/create-connection/shared";
import { openAddConnection } from "../../lib/add-connection";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { newLocalServers } from "../../lib/local-servers";
import { useChatModelPick } from "../connections/ConnectionSwitcherBody";
import { PanelSection } from "../ui/PanelSection";
import { LibraryToolbar, SegmentedButtons } from "../ui/LibraryToolbar";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { ImportExportModal } from "../modals/ImportExportModal";
import { Checkbox } from "../ui/Checkbox";
import { PictureMenu } from "../connections/PictureMenu";
import { MoveConnectionDialog } from "../connections/MoveConnectionDialog";
import type { ConnectionPanelSort, ConnectionsPanelTab } from "../../stores/ui.store";
import { Button } from "../ui/Button";

type ConnectionGroupData = {
  account: ComponentProps<typeof ConnectionGroup>["account"];
  rows: ConnectionRowData[];
  visibleRows?: ConnectionRowData[];
};

/**
 * A Model filed in a folder of its own shows there on a split copy of its account card (#10799). The copy drags as
 * `split:<accountId>:<folderId>` (empty folder id: no folder), so a drop moves only its Models.
 */
const splitDragId = (accountId: string, folderId: string | null) => `split:${accountId}:${folderId ?? ""}`;
function readSplitDragId(id: string): { accountId: string; folderId: string | null } | null {
  const match = /^split:([^:]+):(.*)$/.exec(id);
  return match ? { accountId: match[1]!, folderId: match[2] || null } : null;
}

/** Two columns from this panel width; below it a row drills in. */
const WIDE_PANEL_PX = 768;
/** First run: the providers a new user is most likely to know, each one tap from its key step. */
const FIRST_RUN_SERVICES = (["nanogpt", "openrouter", "openai", "anthropic", "google", "local_model"] as const).filter(
  (service) => service !== "local_model" || !RUNS_ON_PHONE,
);
const FIRST_RUN_TAGS: Partial<Record<ServiceId, string>> = {
  openrouter: "connections.add.tag.free",
  local_model: "connections.add.tag.offline",
};

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";

function connectionMatchesSearch(conn: ConnectionRowData, query: string, categoryLabel?: string) {
  if (!query) return true;
  const haystack = [
    categoryLabel,
    conn.name,
    conn.provider,
    conn.model,
    conn.baseUrl,
    conn.imageService,
    conn.imageGenerationSource,
    conn.videoService,
    conn.videoGenerationSource,
    conn.audioSource,
    conn.audioGenerationSource,
    conn.audioSoundEffectsModel,
    conn.openrouterProvider,
    conn.embeddingModel,
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

/** A Connection that works: on, with its key, and no failed test this session (the card shows that failure too). */
function accountReady(account: ConnectionGroupData["account"], testFailures: Record<string, string>) {
  return account.state === "ok" && !testFailures[account.id];
}

/**
 * The Connections a search and the attention filter keep, each with the Models it shows: a Connection that matches
 * by its own name, service or host shows all its Models, and an empty one shows only while it matches (or with no
 * search). Both views, by Connection and by folder, read it.
 */
function narrowGroups<G extends { account: ConnectionGroupData["account"]; rows: ConnectionRowData[] }>(
  groups: G[],
  query: string,
  needsAttention: boolean,
  testFailures: Record<string, string>,
): (G & { visibleRows: ConnectionRowData[] })[] {
  return groups.flatMap((group) => {
    const { account, rows } = group;
    if (needsAttention && accountReady(account, testFailures)) return [];
    const accountHit =
      !!query &&
      [account.name, PROVIDERS[account.provider as APIProvider]?.name ?? account.provider, hostOf(account.baseUrl)]
        .join(" ")
        .toLowerCase()
        .includes(query);
    const visibleRows = accountHit ? rows : rows.filter((row) => connectionMatchesSearch(row, query));
    const showEmpty = rows.length === 0 && (!query || accountHit);
    return visibleRows.length > 0 || showEmpty ? [{ ...group, visibleRows }] : [];
  });
}

export function ConnectionsPanel() {
  const { t } = useTranslation();
  const connectionsQuery = useConnections();
  const accountsQuery = useConnectionAccounts();
  const { data: featureModels } = useFeatureModels();
  const { data: connections, isLoading } = connectionsQuery;
  const { data: accounts } = accountsQuery;
  const { data: localServers } = useLocalServers();
  const loadFailed = connectionsQuery.isError || accountsQuery.isError;
  const activeChat = useChatStore((s) => s.activeChat);
  const chatPick = useChatModelPick(activeChat?.id ?? null);
  const modelStar = useModelStar();
  const hiddenIds = useHiddenModelIds();
  const openModal = useUIStore((s) => s.openModal);
  // The panel stays mounted while closed, so a page's Back layer needs it on screen: in the sidebar or its window.
  const panelShowing = useUIStore((s) => selectPanelShown(s, "connections"));
  const collapsedConnections = useUIStore((s) => s.connectionsCollapsed);
  const accountManualOrder = useUIStore((s) => s.libraryManualOrders?.connection);
  const toggleConnectionCollapsed = useUIStore((s) => s.toggleConnectionCollapsed);
  const viewItems = useConnectionViewItems();
  const byFolder = useUIStore((s) => s.connectionsGroupBy) === "folder";
  const setGroupBy = useUIStore((s) => s.setConnectionsGroupBy);
  const { data: folders } = useConnectionFolders();
  const createFolder = useCreateConnectionFolder();
  const updateFolder = useUpdateConnectionFolder();
  const deleteConnection = useDeleteConnection();
  const chooseFolder = useFolderChooser();
  const sort = useUIStore((s) => s.connectionPanelSort);
  const setSort = useUIStore((s) => s.setConnectionPanelSort);
  const savedTab = useUIStore((s) => s.connectionsPanelTab);
  const setActiveTab = useUIStore((s) => s.setConnectionsPanelTab);
  const reorderFolders = useReorderConnectionFolders();
  const reorderConnections = useReorderConnections();
  const moveAccount = useMoveConnectionAccountToFolder();
  const accountMovePending = useAccountMovePending();
  const testFailures = useUIStore((s) => s.connectionTestFailures);

  const [search, setSearch] = useState("");
  /** Connections folded while a search runs; a new query unfolds every match again. */
  const [searchFolded, setSearchFolded] = useState<string[]>([]);
  /** Only Connections that are Off or need a key (panel ⋯ menu). */
  const [needsAttention, setNeedsAttention] = useState(false);
  const [providerFilter, setProviderFilter] = useState("all");
  const testConnection = useTestConnection();
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const selectionSessionRef = useRef(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [wide, setWide] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  /** The row a narrow panel's "‹ Connections" returns focus to. */
  const returnKeyRef = useRef<string | null>(null);
  const [moving, setMoving] = useState<Omit<ComponentProps<typeof MoveConnectionDialog>, "onClose" | "rowsOf"> | null>(
    null,
  );
  const [pictureMenu, setPictureMenu] = useState<Omit<ComponentProps<typeof PictureMenu>, "onClose"> | null>(null);
  const closePictureMenu = useCallback(() => setPictureMenu(null), []);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWide((entry?.contentRect.width ?? 0) >= WIDE_PANEL_PX));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Rows wait for their Undo while hidden.
  const connectionsList = useMemo(
    () => ((connections as ConnectionRowData[] | undefined) ?? []).filter((row) => !hiddenIds.has(row.id)),
    [connections, hiddenIds],
  );
  const engines = useDeviceEngines();
  const deviceSetup = useDeviceSetup();
  const localModelUsedBy = useLocalModelUsedBy();
  // Found servers need nothing yet; hidden before both lists load so existing connections aren't duplicated.
  const servers =
    !accountsQuery.isSuccess || !connectionsQuery.isSuccess
      ? []
      : newLocalServers(localServers ?? [], [
          ...(accounts ?? []),
          ...((connections as ConnectionRowData[] | undefined) ?? []),
        ]);
  // Nothing is built in on a phone, so its tab shows only for a voice or model server found or in use there, and while
  // the voice page is open: a half-typed address takes the voice off `engines` for a moment (validKey below).
  const showBuiltin =
    !RUNS_ON_PHONE || engines.length > 0 || servers.length > 0 || (selected === "device:tts" && deviceSetup.tts.setUp);
  const activeTab = savedTab === "builtin" && !showBuiltin ? "accounts" : savedTab;
  const grouped = useMemo(() => {
    const { groups, standalone } = groupModelsByAccount(connectionsList, accounts ?? []);
    const sorted = sortConnectionGroups(groups, sort);
    return {
      all: sorted,
      // Until the Connections load, every Model would look standalone.
      standalone: accounts ? standalone : [],
    };
  }, [accounts, connectionsList, sort]);
  const accountById = useMemo(() => new Map((accounts ?? []).map((account) => [account.id, account])), [accounts]);

  const activeProvider = grouped.all.some((group) => group.account.provider === providerFilter)
    ? providerFilter
    : "all";
  const ofProvider = useCallback(
    (group: { account: { provider: string } }) => activeProvider === "all" || group.account.provider === activeProvider,
    [activeProvider],
  );
  const query = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const shown = grouped.all.filter(ofProvider);
    const groups = narrowGroups(shown, query, needsAttention, testFailures);
    return {
      groups,
      // Models without a Connection and on-device engines have no key to miss.
      standalone: needsAttention ? [] : grouped.standalone.filter((row) => connectionMatchesSearch(row, query)),
      engines: needsAttention
        ? []
        : query
          ? engines.filter((engine) => engine.name.toLowerCase().includes(query))
          : engines,
    };
  }, [engines, grouped, needsAttention, ofProvider, query, testFailures]);

  // Group by folder: the user's folders in their order, then the Models in none. A folder's subfolders (#10402) sit
  // inside it, above its Models, in the same order, and its count takes in theirs. A search or the attention filter
  // narrows the rows and keeps a folder while it or a subfolder holds a match; an empty folder shows only without them.
  const sortedFolders = useMemo(() => sortPanelFolders(folders ?? [], sort), [folders, sort]);
  const connectionFolderTree = useMemo(() => folderTree(sortedFolders), [sortedFolders]);
  // Where each account card lives (#10799), and each Model's own folder; a folder that is gone counts as none.
  const knownFolderIds = useMemo(() => new Set(sortedFolders.map((folder) => folder.id)), [sortedFolders]);
  const cardHome = useMemo(
    () =>
      new Map(
        grouped.all.map((group) => {
          const id = connectionGroupFolder(group);
          return [group.account.id, id && knownFolderIds.has(id) ? id : null] as const;
        }),
      ),
    [grouped.all, knownFolderIds],
  );
  const accountRowsOf = useMemo(
    () => new Map(grouped.all.map((group) => [group.account.id, group.rows])),
    [grouped.all],
  );
  const folderGroups = useMemo(() => {
    if (!byFolder) return [];
    const known = knownFolderIds;
    const own = new Map(
      [...sortedFolders, null].map((folder) => {
        const rowsWithoutAccount = sortByModelId(
          connectionsList.filter(
            (row) =>
              !row.accountId && (folder ? row.folderId === folder.id : !row.folderId || !known.has(row.folderId)),
          ),
        );
        // A card lists the Models filed in this folder: on its home folder the ones that follow it, elsewhere a split
        // copy with the Models filed there on their own (#10799).
        const here = folder?.id ?? null;
        const groups = sortConnectionGroups(
          grouped.all.flatMap((group) => {
            const rows = group.rows.filter(
              (row) => (row.folderId && known.has(row.folderId) ? row.folderId : null) === here,
            );
            return cardHome.get(group.account.id) === here || rows.length ? [{ ...group, rows }] : [];
          }),
          sort,
          accountManualOrder?.ids,
        );
        const visibleGroups = narrowGroups(groups.filter(ofProvider), query, needsAttention, testFailures);
        const visibleStandalone = needsAttention
          ? []
          : rowsWithoutAccount.filter((row) => connectionMatchesSearch(row, query));
        const key = `folder:${folder?.id ?? "none"}`;
        return [folder?.id ?? null, { folder, key, groups, visibleGroups, rowsWithoutAccount, visibleStandalone }];
      }),
    );
    // Tree order: each folder, then the folders inside it; "Not in a folder" last.
    return [...folderTreeRows(connectionFolderTree).map(({ folder }) => folder), null].flatMap((folder) => {
      const ids: Array<string | null> = folder ? [...connectionFolderTree.subtreeOf(folder.id)] : [null];
      const subtree = ids.flatMap((id) => own.get(id) ?? []);
      const matches = subtree.reduce(
        (total, group) => total + group.visibleGroups.length + group.visibleStandalone.length,
        0,
      );
      if (matches === 0 && (query || needsAttention || !folder)) return [];
      const rows = subtree.flatMap((group) => [
        ...group.groups.flatMap((item) => item.rows),
        ...group.rowsWithoutAccount,
      ]);
      return [{ ...own.get(folder?.id ?? null)!, rows }];
    });
  }, [
    accountManualOrder?.ids,
    byFolder,
    cardHome,
    connectionFolderTree,
    connectionsList,
    grouped.all,
    knownFolderIds,
    needsAttention,
    ofProvider,
    query,
    sort,
    sortedFolders,
    testFailures,
  ]);
  const folderGroupOf = useMemo(
    () => new Map(folderGroups.map((group) => [group.folder?.id ?? null, group])),
    [folderGroups],
  );

  // Provider families are visual only: separate endpoints and keys keep their account actions and rows.
  const providerGroups = useMemo(() => {
    const families = new Map<string, { key: string; name: string; groups: typeof visible.groups }>();
    for (const group of visible.groups) {
      const service = isChatProvider(group.account.provider) ? null : group.rows.map(mediaService).find(Boolean);
      const vendor = service ? (IMAGE_SOURCE_VENDOR[service] ?? service) : group.account.provider;
      const custom = vendor === "custom";
      const unknownMedia = !service && !isChatProvider(group.account.provider);
      const key = unknownMedia
        ? `account:${group.account.id}`
        : custom
          ? `custom:${group.account.baseUrl || group.account.id}`
          : vendor;
      const name = unknownMedia
        ? group.account.name
        : custom
          ? hostOf(group.account.baseUrl) || group.account.name
          : (PROVIDERS[vendor as APIProvider]?.name ??
            [...IMAGE_GENERATION_SOURCES, ...VIDEO_GENERATION_SOURCES].find((source) => source.id === vendor)?.name ??
            ({ elevenlabs: "ElevenLabs", pockettts: "PocketTTS" } as Record<string, string>)[vendor] ??
            vendor);
      const family = families.get(key) ?? { key, name, groups: [] };
      family.groups.push(group);
      families.set(key, family);
    }
    return [...families.values()]
      .map((family) => ({
        ...family,
        name:
          family.key.startsWith("custom:") && family.groups.length === 1 ? family.groups[0].account.name : family.name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [visible]);
  const providerNameByAccount = useMemo(
    () =>
      new Map(
        providerGroups.flatMap((provider) =>
          provider.groups.map((group) => [group.account.id, provider.name] as const),
        ),
      ),
    [providerGroups],
  );

  const reorderAccountCards = useCallback(
    (ids: string[], target: string, edge: InsertEdge, _visibleIds: string[]) => {
      const sourceGroup = grouped.all.find((group) => group.account.id === ids[0]);
      const targetGroup = grouped.all.find((group) => group.account.id === target);
      if (!sourceGroup || !targetGroup || connectionGroupFolder(sourceGroup) !== connectionGroupFolder(targetGroup))
        return;
      const folderId = connectionGroupFolder(sourceGroup);
      const bucket = sortConnectionGroups(
        grouped.all.filter((group) => connectionGroupFolder(group) === folderId),
        sort,
        accountManualOrder?.ids,
      );
      const orderedIds = insertLibraryItems(
        bucket.map((group) => group.account.id),
        ids,
        target,
        edge,
      );
      const orderedConnectionIds = reorderConnectionGroups(
        grouped.all.filter((group) => connectionGroupFolder(group) === folderId),
        orderedIds,
        orderedIds,
      )
        // A Model filed in a folder of its own stays there (#10799): only the rows in this folder are reordered.
        .filter((row) => (row.folderId ?? null) === folderId)
        .map((row) => row.id);
      setSort("custom");
      if (orderedConnectionIds.length) reorderConnections.mutate({ orderedConnectionIds, folderId });
    },
    [accountManualOrder?.ids, grouped.all, reorderConnections, setSort, sort],
  );
  /** A computed sort becomes Custom, starting from the order on screen. */
  const seedCustomOrder = () => {
    const state = useUIStore.getState();
    if (state.connectionPanelSort === "custom") return;
    state.setLibraryManualOrder("connection", {
      active: true,
      ids: sortConnectionGroups(grouped.all, state.connectionPanelSort).map((group) => group.account.id),
    });
  };
  const accountOrder = useLibraryOrder("connection", (ids, target, edge, visibleIds) => {
    seedCustomOrder();
    const state = useUIStore.getState();
    const raw = state.libraryManualOrders?.connection;
    const base = raw?.active
      ? Array.from(new Set([...raw.ids, ...visibleIds]))
      : Array.from(new Set([...visibleIds, ...(raw?.ids ?? [])]));
    state.setLibraryManualOrder("connection", { active: true, ids: insertLibraryItems(base, ids, target, edge) });
    reorderAccountCards(ids, target, edge, visibleIds);
  });
  const orderedAllGroups = useMemo(
    () => orderAccountGroups(grouped.all, sort, accountManualOrder),
    [accountManualOrder, grouped.all, sort],
  );
  const visibleAccountGroups = useMemo(() => {
    const visibleIds = new Set(visible.groups.map((group) => group.account.id));
    return orderedAllGroups.filter((group) => visibleIds.has(group.account.id));
  }, [orderedAllGroups, visible.groups]);
  const moveAccountToFolder = useCallback(
    (accountId: string, folderId: string | null) => {
      const group = grouped.all.find((item) => item.account.id === accountId);
      // An account without Models moves too (#10799): its own folder places the card.
      if (!group) return;
      const targetGroups = sortConnectionGroups(
        grouped.all.filter((item) => connectionGroupFolder(item) === folderId && item.account.id !== accountId),
        sort,
        accountManualOrder?.ids,
      );
      const insertedAccountIds = [
        ...targetGroups.filter((item) => item.account.id !== accountId).map((item) => item.account.id),
        accountId,
      ];
      const orderedRows = reorderConnectionGroups([...targetGroups, group], insertedAccountIds, insertedAccountIds);
      setSort("custom");
      moveAccount.mutate(
        { accountId, folderId, orderedConnectionIds: orderedRows.map((row) => row.id) },
        { onError: (error) => toastError(error, t("connections.accounts.editor.saveFailed")) },
      );
    },
    [accountManualOrder?.ids, grouped.all, moveAccount, setSort, sort, t],
  );
  /** A split card's drop: its Models go to the folder (back onto the main card when it is the account's own). */
  const moveToFolder = useMoveConnectionToFolder();
  // Each drop's batch runs after the one before, so two quick drops can't interleave their rows.
  const splitMoves = useRef(Promise.resolve());
  const moveSplitRows = useCallback(
    (accountId: string, from: string | null, folderId: string | null) => {
      const rows = (accountRowsOf.get(accountId) ?? []).filter(
        (row) => (row.folderId && knownFolderIds.has(row.folderId) ? row.folderId : null) === from,
      );
      splitMoves.current = splitMoves.current.then(async () => {
        try {
          for (const row of rows) await moveToFolder.mutateAsync({ connectionId: row.id, folderId });
        } catch (error) {
          toastError(error, t("connections.accounts.editor.saveFailed"));
        }
      });
      return splitMoves.current;
    },
    [accountRowsOf, knownFolderIds, moveToFolder, t],
  );
  const dragAccount = useTouchFolderDrag({
    getDragIds: (id) => [id],
    onReorder: (ids, target, edge, visibleIds) => {
      // Split cards don't take part in the card order.
      if ([...ids, target].some((id) => readSplitDragId(id))) return;
      seedCustomOrder();
      accountOrder.reorder(ids, target, edge, visibleIds);
      reorderAccountCards(ids, target, edge, visibleIds);
    },
    onActivate: () => {},
    onDrop: (accountId, x, y) => {
      const hit = document.elementFromPoint(x, y);
      const folder = hit?.closest<HTMLElement>("[data-connection-folder-id]");
      const root = hit?.closest("[data-connection-folder-root]");
      const folderId = folder?.dataset.connectionFolderId || null;
      const split = readSplitDragId(accountId);
      if (split) {
        if ((folder || root) && split.folderId !== folderId)
          void moveSplitRows(split.accountId, split.folderId, folderId);
        return;
      }
      const group = grouped.all.find((item) => item.account.id === accountId);
      if ((folder || root) && group && (connectionGroupFolder(group) !== folderId || accountMovePending(accountId)))
        moveAccountToFolder(accountId, folderId);
    },
  });
  const startAccountDrag = (event: React.MouseEvent<HTMLElement> | React.TouchEvent<HTMLElement>, id: string) =>
    dragAccount.startTouchDrag(event, id);
  // Model rows drag through the same hook as character rows (mouse and touch). It also feeds chat drop; an
  // account card under the point moves the picked Models (same service) or opens the Move dialog (other).
  const moveModel = useMoveConnection();
  const [draggedModelIds, setDraggedModelIds] = useState<string[] | null>(null);
  const modelPickRef = useRef<string[] | null>(null);
  const modelDragIds = (id: string) => (modelPickRef.current?.includes(id) ? modelPickRef.current : [id]);
  const modelDrag = useTouchFolderDrag({
    getDragIds: modelDragIds,
    onActivate: (id) => setDraggedModelIds(modelDragIds(id)),
    onCancel: () => setDraggedModelIds(null),
    onDrop: (_id, x, y, ids) => {
      setDraggedModelIds(null);
      const targetId = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-connection-account-id]")
        ?.dataset.connectionAccountId;
      const target = accounts?.find((item) => item.id === targetId);
      const rows = ids.flatMap((rowId) => connectionsList.find((row) => row.id === rowId) ?? []);
      if (!target || !rows.length) return;
      const kinds = rows.map((row) => dropKindFor(row, target, accounts ?? [], connectionsList));
      if (rows.length === 1 && kinds[0] === "other") {
        const { same, other } = moveTargetsFor(
          rows[0]!,
          accounts?.find((item) => item.id === rows[0]!.accountId),
          accounts ?? [],
          connectionsList,
        );
        setMoving({ row: rows[0]!, same, other, initialTarget: target });
        return;
      }
      if (!kinds.every((kind) => kind === "same")) return;
      void moveRowsTo(rows, target, moveModel.mutateAsync, t);
    },
  });
  const modelDragProps = (row: ConnectionRowData, pick: string[] | null = null) => {
    const start = (event: React.MouseEvent<HTMLElement> | React.TouchEvent<HTMLElement>) => {
      // The Connection card around the row starts an account drag; this row's drag wins.
      event.stopPropagation();
      modelPickRef.current = pick;
      const ids = modelDragIds(row.id);
      const picked = ids.flatMap((rowId) => connectionsList.find((item) => item.id === rowId) ?? []);
      modelDrag.startTouchDrag(event, row.id, {
        chatResourcePayload: {
          version: 1,
          kind: "connection",
          ids,
          label: picked.map((item) => item.name || item.model).join(", "),
          ...(picked.every(isLanguageGenerationConnection) ? {} : { unsupported: "connection-kind" as const }),
        },
      });
    };
    return { "data-drag-id": row.id, "data-drag-kind": "connection-model", onMouseDown: start, onTouchStart: start };
  };
  /** Opens a folder card and every folder above it, in the list and among a search's results. */
  const expandFolder = useCallback(
    (folderId: string) => {
      const keys: string[] = [];
      for (let at: string | null = folderId; at; at = connectionFolderTree.parentOf(at)) keys.push(`folder:${at}`);
      setSearchFolded((ids) => ids.filter((id) => !keys.includes(id)));
      const collapsed = useUIStore.getState().connectionsCollapsed;
      for (const key of keys) if (collapsed.includes(key)) toggleConnectionCollapsed(key);
    },
    [connectionFolderTree, toggleConnectionCollapsed],
  );
  // Nested folders (#10402): a drag saves the new parents and, once they are saved, opens the folder they went into.
  // False when the move is refused, so the drag keeps the order as it was.
  const nestConnectionFolders = (ids: string[], parentId: string | null) => {
    const saves: Array<Promise<unknown>> = [];
    const ok = nestFolders(sortedFolders, ids, parentId, (id, next) => {
      saves.push(updateFolder.mutateAsync({ id, parentId: next }));
    });
    if (ok) {
      void Promise.all(saves).then(
        () => {
          if (parentId) expandFolder(parentId);
        },
        (error: unknown) =>
          toast.error(t("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) })),
      );
    }
    return ok;
  };
  const folderDrag = useLibraryFolderDrag(
    "connection",
    (ids, target, edge) => {
      setSort("custom");
      const orderedIds = insertLibraryItems(
        sortedFolders.map((folder) => folder.id),
        ids,
        target,
        edge,
      );
      reorderFolders.mutate(orderedIds);
    },
    { parentOf: connectionFolderTree.parentOf, onNest: nestConnectionFolders },
  );

  const validKey = (key: string | null) => {
    if (!key) return false;
    if (key === "other") return activeTab === "accounts" && grouped.standalone.length > 0;
    // Text to speech stays open while it is on: its page saves the Base URL as it is typed, and a half-typed
    // address can read as a cloud voice for a moment, which takes its row off On this device (#8921).
    if (key === "device:tts" && activeTab === "builtin" && deviceSetup.tts.setUp) return true;
    if (key.startsWith("device:"))
      return activeTab === "builtin" && engines.some((engine) => `device:${engine.item}` === key);
    return false;
  };
  const current = validKey(selected) ? selected : null;

  const select = useCallback(
    (key: string | null) => {
      setSelected(key);
      if (!wide && key) rootRef.current?.scrollIntoView({ block: "start" });
    },
    [wide],
  );
  const switchTab = useCallback(
    (tab: ConnectionsPanelTab) => {
      if (tab !== activeTab) {
        setSelected(null);
        selectionSessionRef.current += 1;
        setSelectionMode(false);
        setSelectedIds(new Set());
      }
      setActiveTab(tab);
    },
    [activeTab, setActiveTab],
  );
  // A button elsewhere (Memories, Jobs) asked for one of this panel's pages. "#Name" after the key scrolls to
  // that part of the page (data-component="Name"), such as the embedding model further down the built-in model page.
  const requestedPage = useUIStore((s) => s.connectionsPanelPage);
  // The running scroll loop, if any: a newer request or unmounting the panel stops it.
  const stopPageScrollRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPageScrollRef.current?.(), []);
  useEffect(() => {
    if (!requestedPage) return;
    stopPageScrollRef.current?.();
    const [key, part] = requestedPage.split("#");
    if (key === "jobs") {
      setActiveTab("jobs");
      select(null);
    } else if (key?.startsWith("device:")) {
      setActiveTab("builtin");
      select(key);
    } else if (key === "other") {
      setActiveTab("accounts");
      select("other");
    } else {
      select(key ?? null);
    }
    useUIStore.getState().clearConnectionsPanelPage();
    if (!part) return;
    // The page can still be loading and growing, so keep it in view until it stops moving (or about 8 s pass),
    // unless the person starts scrolling or typing themselves.
    let tries = 0;
    let lastTop: number | null = null;
    let still = 0;
    const timer = window.setInterval(() => {
      const target = document.querySelector<HTMLElement>(`[data-component="${CSS.escape(part)}"]`);
      if (target) {
        const top = target.getBoundingClientRect().top;
        if (lastTop !== null && Math.abs(top - lastTop) < 2) still += 1;
        else {
          still = 0;
          target.scrollIntoView({ block: "start" });
          lastTop = target.getBoundingClientRect().top;
        }
      }
      if (still >= 5 || ++tries > 80) stop();
    }, 100);
    const userEvents = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    function stop() {
      window.clearInterval(timer);
      for (const name of userEvents) window.removeEventListener(name, stop, true);
      if (stopPageScrollRef.current === stop) stopPageScrollRef.current = null;
    }
    for (const name of userEvents) window.addEventListener(name, stop, { capture: true, passive: true });
    stopPageScrollRef.current = stop;
    // No cleanup here: clearing the request above re-runs this effect, and the page still has to be scrolled.
  }, [requestedPage, select, setActiveTab]);
  // Drill-in moves focus to "‹ Connections", so a keyboard user lands on the new page; going back focuses its row.
  useEffect(() => {
    if (wide) return;
    if (current) backRef.current?.focus({ preventScroll: true });
    else if (returnKeyRef.current) {
      // The Jobs page opens from the Jobs summary's title row, which keeps its older "defaults" name.
      const row = returnKeyRef.current === "jobs" ? "defaults" : returnKeyRef.current;
      rootRef.current?.querySelector<HTMLElement>(`[data-connections-row="${CSS.escape(row)}"]`)?.focus();
      returnKeyRef.current = null;
    }
  }, [current, wide]);

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const exitSelectionMode = useCallback(() => {
    selectionSessionRef.current += 1;
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleCreateFolder = useCallback(
    async ({ switchToFolderView = false }: { switchToFolderView?: boolean } = {}) => {
      const name = (
        await showPromptDialog({
          title: t("connections.folders.newTitle"),
          message: t("connections.folders.newMessage"),
          placeholder: t("connections.folders.namePlaceholder"),
          confirmLabel: t("connections.folders.create"),
          cancelLabel: t("connections.accounts.editor.cancel"),
        })
      )?.trim();
      if (!name) return;
      try {
        await createFolder.mutateAsync({ name });
        if (switchToFolderView && !byFolder) setGroupBy("folder");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      }
    },
    [byFolder, createFolder, setGroupBy, t],
  );

  const deleteSelectedRows = useCallback(async () => {
    const rows = connectionsList.filter((row) => selectedIds.has(row.id));
    if (rows.length === 0 || bulkBusy) return;
    const confirmed = await showConfirmDialog({
      title: t("connections.accounts.select.deleteTitle", { count: rows.length }),
      message: t("connections.accounts.select.deleteMessage", {
        count: rows.length,
        models: rows.map((row) => row.name?.trim() || row.model || row.id).join(", "),
      }),
      confirmLabel: t("connections.accounts.select.delete"),
      tone: "destructive",
    });
    if (!confirmed) return;
    const session = selectionSessionRef.current;
    setBulkBusy(true);
    const failedIds = new Set<string>();
    const failedNames: string[] = [];
    try {
      for (const row of rows) {
        try {
          await deleteConnection.mutateAsync(row.id);
        } catch {
          failedIds.add(row.id);
          failedNames.push(row.name?.trim() || row.model || row.id);
        }
      }
      if (selectionSessionRef.current !== session) return;
      if (failedIds.size > 0) {
        setSelectedIds(failedIds);
        toast.error(t("connections.accounts.select.partialFailed", { names: failedNames.join(", ") }));
      } else {
        exitSelectionMode();
      }
    } finally {
      setBulkBusy(false);
    }
  }, [bulkBusy, connectionsList, deleteConnection, exitSelectionMode, selectedIds, t]);

  const exportConnections = async (
    connectionsToExport: ConnectionRowData[],
    options?: { includeUnreferencedAccounts?: boolean },
  ) => {
    if (connectionsToExport.length === 0) return;

    const confirmed = await showConfirmDialog({
      title: t("ui.panels.connectionspanel.exportConnectionData"),
      message: t("connections.transfer.exportWarning"),
      confirmLabel: t("ui.characters.spritestab.export"),
      cancelLabel: t("common.close"),
    });
    if (!confirmed) return;

    const selectedAccountIds = new Set(
      connectionsToExport.map((row) => row.accountId).filter((id): id is string => Boolean(id)),
    );
    const accountsToExport = options?.includeUnreferencedAccounts
      ? (accounts ?? [])
      : (accounts ?? []).filter((account) => selectedAccountIds.has(account.id));

    const envelope = createConnectionExportEnvelope(
      connectionsToExport as ConnectionTransferRow[],
      accountsToExport,
      featureModels ?? {},
    );
    const saveStatus =
      connectionsToExport.length > 1
        ? await downloadZipFile(
            [{ path: "marinara-connections.json", content: JSON.stringify(envelope, null, 2) }],
            "marinara-connections.zip",
          )
        : await downloadJsonFile(
            envelope,
            `${sanitizeExportFilenamePart(connectionsToExport[0]?.name, "connection")}.connection.json`,
          );
    if (saveStatus === "saved")
      toast.success(t("connections.transfer.exported", { count: connectionsToExport.length }));
  };

  const renderRow = (
    row: ConnectionRowData,
    subtitle?: string,
    connectionName?: string,
    catalog?: CachedCatalogFacts,
  ) => {
    const account = row.accountId ? accountById.get(row.accountId) : undefined;
    const chatModel = isChatProvider(row.provider);
    // A Connection's stars live on its anchor Model; a standalone Model keeps its own.
    const anchor =
      (row.accountId && starAnchorOf(connectionsList.filter((other) => other.accountId === row.accountId))) || row;
    const starred = !!row.model && parsePinnedModels(anchor.pinnedModels).includes(row.model);
    const { same: sameTargets, other: otherTargets } = moveTargetsFor(row, account, accounts ?? [], connectionsList);
    // A Connection with more than one Model can give one to a copy of itself (same key), to split a grouping.
    const splitFrom =
      account &&
      !row.credentialsFromConnectionId &&
      connectionsList.filter((candidate) => candidate.accountId === account.id).length > 1
        ? account
        : null;
    const blockedKey = moveBlockedKey(row);
    const moveTargets = [...sameTargets, ...otherTargets];
    return (
      <ConnectionRow
        key={row.id}
        row={row}
        account={account}
        subtitle={subtitle}
        connectionName={connectionName}
        catalog={catalog}
        dragProps={modelDragProps(row)}
        current={activeChat?.connectionId === row.id}
        starred={starred}
        selectionMode={selectionMode}
        selected={selectedIds.has(row.id)}
        onToggleSelect={() => {
          if (!bulkBusy) toggleSelected(row.id);
        }}
        onToggleStar={
          chatModel && row.model && row.accountId
            ? () =>
                void modelStar.toggle(
                  { accountId: row.accountId!, model: row.model, name: row.name, anchorId: anchor.id },
                  starred,
                )
            : undefined
        }
        onUseInChat={
          activeChat && chatModel
            ? () =>
                void chatPick
                  .apply({ connectionId: row.id })
                  .catch((error: unknown) => toastError(error, t("connections.row.useInChatFailed")))
            : undefined
        }
        moveTargets={[
          ...moveTargets.map((item) => item.name),
          ...(splitFrom ? [t("connections.move.newConnection")] : []),
        ]}
        onMove={() => setMoving({ row, same: sameTargets, other: otherTargets, splitFrom })}
        moveBlocked={moveTargets.length || !blockedKey ? undefined : t(blockedKey)}
        folderName={(row.folderId && folderPathLabel(folders ?? [], row.folderId)) || t("connections.folders.noFolder")}
        onChooseFolder={() => void chooseFolder([row])}
        onPictureClick={(at) =>
          setPictureMenu({
            target: { kind: "model", id: row.id },
            name: row.name,
            icon: row.icon,
            imagePath: row.imagePath,
            at,
          })
        }
      />
    );
  };

  // List rows
  // In a folder a row names where it runs: its Connection, then the gateway route for a proxy Model.
  const folderRow = (row: ConnectionRowData, catalog?: CachedCatalogFacts) => {
    const account = row.accountId ? accountById.get(row.accountId) : undefined;
    const upstream = account?.provider === "custom" ? upstreamOf(row.model) : null;
    const where = [
      account?.name,
      upstream && t("connections.accounts.section.via", { service: knownPrefixName(upstream) ?? upstream }),
    ]
      .filter(Boolean)
      .join(" · ");
    return renderRow(row, modelSubtitle(row, upstream, !!account?.loadedModel), where || undefined, catalog);
  };
  /** `split`: the folder of a split copy (#10799); undefined for the card on its home folder. */
  const accountRow = (
    { account, rows, visibleRows = rows }: ConnectionGroupData,
    providerName: string,
    split?: string | null,
  ) => (
    <ConnectionGroup
      key={account.id}
      account={account}
      // All of the account's Models pick the anchor, the stars and Add model; the card lists `visibleRows`.
      rows={accountRowsOf.get(account.id) ?? rows}
      visibleRows={visibleRows}
      folderLabel={(() => {
        const home = cardHome.get(account.id) ?? null;
        return (home && folderPathLabel(folders ?? [], home)) || t("connections.folders.noFolder");
      })()}
      onChooseFolder={() => void chooseFolder.account(account, cardHome.get(account.id) ?? null)}
      providerName={providerName}
      draggedIds={draggedModelIds}
      modelDragProps={modelDragProps}
      panelSelectionMode={selectionMode}
      dragBindings={
        split === undefined
          ? {
              "data-drag-id": account.id,
              "data-drag-order-id": account.id,
              "data-drag-kind": "connection",
              "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown",
              onMouseDown: (event) => startAccountDrag(event, account.id),
              onTouchStart: (event) => startAccountDrag(event, account.id),
            }
          : {
              "data-drag-id": splitDragId(account.id, split),
              "data-drag-kind": "connection",
              onMouseDown: (event) => startAccountDrag(event, splitDragId(account.id, split)),
              onTouchStart: (event) => startAccountDrag(event, splitDragId(account.id, split)),
            }
      }
      open={query ? !searchFolded.includes(account.id) : !collapsedConnections.includes(account.id)}
      onToggle={() =>
        query
          ? setSearchFolded((ids) =>
              ids.includes(account.id) ? ids.filter((id) => id !== account.id) : [...ids, account.id],
            )
          : toggleConnectionCollapsed(account.id)
      }
      renderRow={(row, subtitle, catalog) => renderRow(row, subtitle, undefined, catalog)}
      onPictureClick={(at) =>
        setPictureMenu({
          target: { kind: "account", id: account.id },
          name: account.name,
          icon: account.icon,
          imagePath: account.imagePath,
          at,
        })
      }
      tile={
        <ProviderIcon
          size="sm"
          provider={account.provider}
          baseUrl={account.baseUrl}
          service={rows[0] && mediaService(rows[0])}
          name={account.name}
          icon={account.icon}
          imagePath={account.imagePath}
          dim={account.state === "off"}
        />
      }
    />
  );

  // A folder card: its subfolders' cards, then its Connections and the Models of none (#10402).
  const renderFolderGroup = ({
    folder,
    key,
    rows,
    visibleGroups,
    visibleStandalone,
  }: (typeof folderGroups)[number]): ReactNode => (
    <ConnectionFolderGroup
      key={key}
      folder={folder}
      rows={rows}
      visibleRows={[...visibleGroups.flatMap((group) => group.visibleRows), ...visibleStandalone]}
      open={query ? !searchFolded.includes(key) : !collapsedConnections.includes(key)}
      dragBindings={folder ? folderDrag.bind(folder.id) : undefined}
      onToggle={() =>
        query
          ? setSearchFolded((ids) => (ids.includes(key) ? ids.filter((id) => id !== key) : [...ids, key]))
          : toggleConnectionCollapsed(key)
      }
      onExpand={expandFolder}
      renderRow={folderRow}
    >
      <div className="flex min-w-0 flex-col gap-2">
        {folder &&
          connectionFolderTree.childrenOf(folder.id).flatMap((child) => {
            const group = folderGroupOf.get(child.id);
            return group ? [renderFolderGroup(group)] : [];
          })}
        {visibleGroups.map((group) =>
          accountRow(
            group,
            PROVIDERS[group.account.provider as APIProvider]?.name ?? group.account.provider,
            cardHome.get(group.account.id) === (folder?.id ?? null) ? undefined : (folder?.id ?? null),
          ),
        )}
        {visibleStandalone.map((row) => renderRow(row))}
      </div>
    </ConnectionFolderGroup>
  );

  // An engine without its page yet (its state still loading) opens its set-up screen instead.
  const openDevice = (item: DeviceItem) => {
    setActiveTab("builtin");
    select(`device:${item}`);
  };
  const jobsHasAttention = useJobsHasAttention(connectionsList);
  const deviceTitle = t("connections.accounts.section.device");
  const builtinList = (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label={deviceTitle}
        data-connection-device-card
        className="mari-connection-group !rounded-(--mp-radius-surface) flex min-w-0 flex-col gap-2"
      >
        <span className="mp-label">{deviceTitle}</span>
        <div id="connection-device-engines" className="mari-connection-model-well min-w-0">
          {engines.map((engine) => {
            const key = `device:${engine.item}`;
            return (
              <div key={key} className="mari-connection-model-slot min-w-0">
                <ModelRow
                  data-connections-row={key}
                  tile={<ProviderIcon provider={engine.item} size="model" />}
                  title={engine.name}
                  subtitle={[engine.state, engine.detail].filter(Boolean).join(" · ")}
                  roles={engine.item === "local-model" && !engine.fix ? localModelUsedBy : []}
                  // Its own name needs the room: one job shows, the rest fold into "+N".
                  roleSlots={1}
                  status={engine.tone === "warn" ? { label: engine.state } : null}
                  current={wide && current === key}
                  aria-label={t("connections.list.rowLabel", { name: engine.name, state: engine.state })}
                  onClick={() => select(key)}
                  end={
                    engine.fix && (
                      <button
                        type="button"
                        onClick={engine.fix.run}
                        aria-label={t("connections.list.fixFor", { action: engine.fix.label, name: engine.name })}
                        className={cn(SMALL_ACTION, "shrink-0")}
                      >
                        {engine.fix.label}
                      </button>
                    )
                  }
                />
              </div>
            );
          })}
          {servers.map((server) => (
            <div key={server.baseUrl} className="mari-connection-model-slot min-w-0">
              <ModelRow
                data-connections-row={`server:${server.baseUrl}`}
                tile={<ProviderIcon provider="custom" baseUrl={server.baseUrl} name={server.name} size="model" />}
                title={server.name}
                subtitle={t("connections.device.foundServer", {
                  count: server.models,
                  address: hostOf(server.baseUrl),
                })}
                end={
                  <button
                    type="button"
                    onClick={() =>
                      openAddConnection({ provider: "custom", baseUrl: server.baseUrl, name: server.name })
                    }
                    aria-label={t("connections.device.addServer", { name: server.name })}
                    className={cn(SMALL_ACTION, "shrink-0")}
                  >
                    {t("connections.list.add")}
                  </button>
                }
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const noConnections = !isLoading && !loadFailed && connectionsList.length === 0 && (accounts?.length ?? 0) === 0;
  // Only a search can hide everything; the full list is never "no match".
  const foldIds = byFolder ? folderGroups.map((group) => group.key) : grouped.all.map((group) => group.account.id);
  const nothingShown =
    (!!query || needsAttention) &&
    (byFolder ? folderGroups.length === 0 : visible.groups.length === 0 && visible.standalone.length === 0);
  // The attention filter is offered only while it has something to show, or while it is on.
  const anyNotReady = grouped.all.some((group) => !accountReady(group.account, testFailures));
  const attentionCount = byFolder
    ? folderGroups.reduce((total, group) => total + group.visibleGroups.length, 0)
    : visible.groups.length;
  const selectableRows = useMemo(
    () =>
      byFolder
        ? folderGroups.flatMap((group) => [
            ...group.visibleGroups.flatMap((item) => item.visibleRows),
            ...group.visibleStandalone,
          ])
        : [...visible.groups.flatMap((group) => group.visibleRows), ...visible.standalone],
    [byFolder, folderGroups, visible.groups, visible.standalone],
  );
  const selectedRows = useMemo(
    () => connectionsList.filter((row) => selectedIds.has(row.id)),
    [connectionsList, selectedIds],
  );
  const list = (
    <div className="flex flex-col gap-2">
      {loadFailed ? (
        // A failed load never looks like an empty list.
        <div className="rounded-(--mp-radius-surface) bg-(--mp-surface) p-3" role="alert">
          <div className="flex items-start gap-2.5">
            <CloudOff size="1rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--foreground)]">{t("connections.list.loadFailed")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void connectionsQuery.refetch();
              void accountsQuery.refetch();
            }}
            className={cn(SMALL_ACTION, "mt-2.5")}
          >
            <RefreshCw size="0.75rem" />
            {t("connections.list.tryAgain")}
          </button>
        </div>
      ) : isLoading ? (
        <PanelListSkeleton />
      ) : noConnections ? (
        <>
          {/* First run: one question, the providers people already know, one tap to the key step. */}
          <section aria-labelledby="connections-empty-title" className="mari-connection-empty flex flex-col gap-4 p-3">
            <h3 id="connections-empty-title" className="text-[0.9375rem] font-semibold text-[var(--foreground)]">
              {t("connections.list.emptyTitle")}
            </h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
              {FIRST_RUN_SERVICES.map((service) => (
                <button
                  key={service}
                  type="button"
                  data-add-connection-service={service}
                  onClick={() =>
                    service === "local_model"
                      ? openModal("device-detail", { item: "local-model" })
                      : openModal("create-connection", { service })
                  }
                  className="mp-surface flex min-h-[3.25rem] min-w-0 items-center gap-2 px-2 py-1.5 text-left"
                >
                  <ServiceTile service={service} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[0.8125rem] font-semibold [overflow-wrap:anywhere]">
                      {service === "local_model" ? t("connections.add.device.local_model") : PROVIDERS[service].name}
                    </span>
                    {FIRST_RUN_TAGS[service] && (
                      <span className="text-[0.6875rem] text-[color-mix(in_srgb,var(--color-emerald-500)_80%,var(--foreground)_20%)]">
                        {t(FIRST_RUN_TAGS[service])}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button size="panel" onClick={() => openModal("create-connection")} data-tour="all-connection-services">
                {t("connections.list.allProviders")}
                <ChevronRight size="0.875rem" aria-hidden />
              </Button>
              <Button size="panel" onClick={() => openModal("import-connection")}>
                {t("connections.list.importConnections")}
              </Button>
            </div>
          </section>
        </>
      ) : (
        <>
          {selectionMode && (
            <label className="flex min-h-(--mp-height) cursor-pointer items-center gap-2 rounded-(--mp-radius-control) px-3 text-xs font-semibold transition-colors hover:bg-(--mp-surface)">
              <Checkbox
                checked={selectableRows.length > 0 && selectableRows.every((row) => selectedIds.has(row.id))}
                disabled={bulkBusy || selectableRows.length === 0}
                onChange={(event) =>
                  setSelectedIds(new Set(event.target.checked ? selectableRows.map((row) => row.id) : []))
                }
                className="h-4 w-4 accent-[var(--primary)]"
              />
              {t("connections.accounts.select.all")}
            </label>
          )}
          <p
            className={nothingShown ? "px-2 py-6 text-center text-xs text-[var(--muted-foreground)]" : "sr-only"}
            role="status"
          >
            {nothingShown
              ? query
                ? t("connections.list.noMatch", { query: search.trim() })
                : t("connections.list.allReady")
              : needsAttention && !query
                ? t("connections.list.attentionCount", { count: attentionCount })
                : null}
          </p>
          {needsAttention && (
            <p
              data-connections-attention-filter
              className="flex items-center justify-between gap-2 text-[0.6875rem] text-[var(--muted-foreground)]"
            >
              {t("connections.list.attentionOnly")}
              <Button size="panel" onClick={() => setNeedsAttention(false)}>
                {t("connections.list.showAll")}
              </Button>
            </p>
          )}
          <LibrarySectionHeader
            title={t("connections.tabs.accounts")}
            onNewFolder={() => void handleCreateFolder({ switchToFolderView: !byFolder })}
          />
          {byFolder &&
            folderGroups
              .filter(({ folder }) => !folder || !connectionFolderTree.parentOf(folder.id))
              .map(renderFolderGroup)}
          {!byFolder && (
            <div className="flex min-w-0 flex-col gap-3">
              {visibleAccountGroups.map((group) =>
                accountRow(group, providerNameByAccount.get(group.account.id) ?? group.account.provider),
              )}
            </div>
          )}
          {!byFolder && visible.standalone.length > 0 && (
            <PanelSection title={t("connections.accounts.section.other")} icon={<Link size="0.75rem" />}>
              {query || selectionMode ? (
                // A search or selection mode lists the Models here; otherwise they wait on their own page.
                <div className={cn(GROUP_SURFACE, "flex flex-col gap-0.5 p-1")}>
                  {visible.standalone.map((row) => renderRow(row))}
                </div>
              ) : (
                <div className="mari-connection-group !rounded-(--mp-radius-surface)">
                  <ServiceRow
                    account={{ name: t("connections.accounts.section.other"), provider: "custom" }}
                    rows={[]}
                    count={t("connections.list.models", { count: grouped.standalone.length })}
                    tile={<ProviderIcon provider="custom" />}
                    current={wide && current === "other"}
                    data-connections-row="other"
                    aria-current={(wide && current === "other") || undefined}
                    aria-label={t("connections.accounts.section.other")}
                    onClick={() => select("other")}
                    trailing={
                      <ChevronRight size="1rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden />
                    }
                  />
                </div>
              )}
            </PanelSection>
          )}
        </>
      )}
    </div>
  );

  let detail: ReactNode = null;
  if (current?.startsWith("device:")) {
    detail = <DeviceDetail key={current} item={current.slice("device:".length) as DeviceItem} />;
  } else if (current === "other") {
    detail = (
      <div className="flex flex-col gap-0.5">
        <p className="mp-label">{t("connections.accounts.section.other")}</p>
        {grouped.standalone.map((row) => renderRow(row))}
      </div>
    );
  }

  const providers = [...new Set(grouped.all.map((group) => group.account.provider))];
  const mainRow = connectionsList.find((row) => isConnectionFlagTrue((row as { isDefault?: unknown }).isDefault));
  const mainAccount = mainRow?.accountId ? accountById.get(mainRow.accountId) : undefined;

  const header = !isLoading && !loadFailed && !noConnections && (
    <LibraryToolbar
      tone="connections"
      create={{
        label: t("connections.list.addConnection"),
        title: t("connections.list.addConnection"),
        onClick: () => openModal("create-connection"),
      }}
      importAction={{
        label: t("ui.modals.importExport.connectionsTitle"),
        title: t("ui.modals.importExport.connectionsTitle"),
        unified: true,
        onClick: () => setImportExportOpen(true),
      }}
      select={{
        active: selectionMode,
        label: t(selectionMode ? "connections.accounts.select.exit" : "connections.accounts.select.start"),
        title: t("settings.common.select"),
        disabled: connectionsList.length === 0,
        onToggle: () => {
          if (selectionMode) exitSelectionMode();
          else setSelectionMode(true);
        },
      }}
      search={{
        value: search,
        placeholder: t("connections.list.searchModels", { count: connectionsList.length }),
        onChange: (value) => {
          setSearch(value);
          setSearchFolded([]);
        },
      }}
      sort={{
        value: sort,
        label: t("connections.list.sortLabel"),
        onChange: (value) => setSort(value as ConnectionPanelSort),
      }}
      folder={{
        label: t("ui.panels.backgroundpicker.newFolder"),
        onCreate: () => void handleCreateFolder({ switchToFolderView: !byFolder }),
      }}
      moreActions={{
        label: t("connections.accounts.header.more"),
        items: [
          {
            label: t("connections.list.exportAll"),
            icon: <Upload size="0.75rem" />,
            disabled: connectionsList.length === 0,
            onSelect: () => void exportConnections(connectionsList, { includeUnreferencedAccounts: true }),
          },
          {
            label: t("connections.list.foldAll"),
            icon: <ChevronsDownUp size="0.75rem" />,
            disabled: foldIds.every((id) => collapsedConnections.includes(id)),
            onSelect: () => {
              for (const id of foldIds) if (!collapsedConnections.includes(id)) toggleConnectionCollapsed(id);
            },
          },
          {
            label: t("connections.list.openAll"),
            icon: <ChevronsUpDown size="0.75rem" />,
            disabled: !foldIds.some((id) => collapsedConnections.includes(id)),
            onSelect: () => {
              for (const id of foldIds) if (collapsedConnections.includes(id)) toggleConnectionCollapsed(id);
            },
          },
          ...viewItems.groupBy,
          ...(needsAttention || anyNotReady
            ? [
                {
                  label: t("connections.list.attentionFilter"),
                  icon: <ListFilter size="0.75rem" />,
                  toggle: true,
                  checked: needsAttention,
                  onSelect: () => setNeedsAttention(!needsAttention),
                },
              ]
            : []),
          ...viewItems.badges,
        ],
      }}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={needsAttention}
          onClick={() => setNeedsAttention(!needsAttention)}
          className={cn(
            "flex h-8 items-center rounded-(--mp-radius-control) px-3 text-xs font-semibold transition-[color,background-color,transform] active:scale-95 [@media(pointer:coarse)]:h-9",
            needsAttention
              ? "!bg-[var(--marinara-chat-chrome-accent,var(--primary))] text-[var(--primary-foreground)]"
              : "bg-(--mp-surface) text-[var(--foreground)] hover:bg-(--mp-surface-hover)",
            FOCUS,
          )}
        >
          {t("connections.list.attentionChip")}
        </button>
        {providers.length > 1 && (
          <Select
            value={activeProvider}
            onChange={setProviderFilter}
            label={t("connections.list.providerFilter")}
            searchable={false}
            className="mari-chrome-field h-8 !min-h-8 w-auto !rounded-(--mp-radius-control) px-3 text-xs font-semibold [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:!min-h-9"
            options={[
              { value: "all", label: t("connections.list.allProviders") },
              ...providers.map((id) => ({ value: id, label: PROVIDERS[id as APIProvider]?.name ?? id })),
            ]}
          />
        )}
      </div>
      {mainRow && (
        <div
          data-connections-main=""
          className="flex shrink-0 items-center gap-3 rounded-(--mp-radius-surface) bg-(--mp-surface) p-3"
        >
          <div className="min-w-0 flex-1">
            <div className="text-[0.6875rem] font-semibold text-(--mp-accent)">{t("connections.list.mainModel")}</div>
            <div className="truncate text-[0.8125rem] font-semibold">{mainRow.name}</div>
            <div className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
              {[mainAccount?.name, mainRow.model].filter(Boolean).join(" · ")}
            </div>
            <div className="text-[0.6875rem] text-[var(--muted-foreground)]" role="status">
              {testConnection.isPending
                ? t("connections.list.testing")
                : testFailures[mainRow.id] || (mainAccount && !accountReady(mainAccount, testFailures))
                  ? t("connections.list.notReady")
                  : t("connections.list.ready")}
            </div>
          </div>
          <Button
            variant="accent"
            size="panel"
            className="shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={testConnection.isPending}
            onClick={() => testConnection.mutate(mainRow.id)}
          >
            {t("connections.list.test")}
          </Button>
        </div>
      )}
    </LibraryToolbar>
  );

  // One step back for the "‹ Connections" button and the phone's back gesture: focus returns to the row it left.
  const showList = () => {
    returnKeyRef.current = current;
    setSelected(null);
  };
  useBackDismiss(panelShowing && !wide && !!current && !!detail, showList);

  const tabsBar = (
    <SegmentedButtons
      groupLabel={t("connections.tabs.groupLabel")}
      dataComponent="ConnectionsTabs"
      mode="tabs"
      buttons={[
        {
          id: "connections-tab-accounts",
          panelId: "connections-tabpanel-accounts",
          label: t("connections.tabs.accounts"),
          icon: Link,
          pressed: activeTab === "accounts",
          onClick: () => switchTab("accounts"),
        },
        {
          id: "connections-tab-jobs",
          panelId: "connections-tabpanel-jobs",
          label: t("connections.tabs.jobs"),
          title: jobsHasAttention ? t("connections.tabs.jobsAttention") : t("connections.tabs.jobs"),
          icon: Briefcase,
          pressed: activeTab === "jobs",
          attention: jobsHasAttention,
          onClick: () => switchTab("jobs"),
        },
        ...(showBuiltin
          ? [
              {
                id: "connections-tab-builtin",
                panelId: "connections-tabpanel-builtin",
                label: t("connections.tabs.builtin"),
                icon: HardDrive,
                pressed: activeTab === "builtin",
                onClick: () => switchTab("builtin"),
              },
            ]
          : []),
      ]}
    />
  );

  const activeList = activeTab === "builtin" ? builtinList : list;
  const activeHeader = activeTab === "accounts" ? header : null;
  const backLabel = activeTab === "builtin" ? t("connections.tabs.builtin") : t("connections.list.back");

  const body =
    activeTab === "jobs" ? (
      <ConnectionJobsPage connectionsList={connectionsList} onOpenDevice={openDevice} />
    ) : wide && detail ? (
      <>
        {activeHeader}
        <div className="flex min-h-0 gap-3">
          <div className="w-80 shrink-0">{activeList}</div>
          <div className="min-w-0 flex-1 border-l border-[var(--border)]/50 pl-3">{detail}</div>
        </div>
      </>
    ) : !wide && current && detail ? (
      <>
        {/* Pinned: the page can be long, and the way back stays in reach (the root's padding is pulled out so the row meets the panel edge). */}
        <div className="sticky top-0 z-10 -mx-3 -mt-3 bg-[var(--background)] px-3 pb-1 pt-3">
          <Button size="panel" ref={backRef} data-connections-back onClick={showList} className="w-fit">
            <ChevronLeft size="0.875rem" />
            {backLabel}
          </Button>
        </div>
        {detail}
      </>
    ) : (
      <>
        {activeHeader}
        {activeList}
      </>
    );

  return (
    <div
      ref={rootRef}
      className="mari-connection-scope flex min-h-full flex-col gap-2 p-3"
      data-connections-panel={wide ? "wide" : "narrow"}
      // How many Models the list holds once loaded: the search box shows from 8 (tests read it).
      data-connections-models={isLoading ? undefined : connectionsList.length}
    >
      {tabsBar}
      <div
        role="tabpanel"
        id={`connections-tabpanel-${activeTab}`}
        aria-labelledby={`connections-tab-${activeTab}`}
        className="flex min-h-0 flex-1 flex-col gap-2"
      >
        {body}
      </div>
      {activeTab === "accounts" && selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedRows.length}
          allSelected={selectableRows.length > 0 && selectableRows.every((row) => selectedIds.has(row.id))}
          onToggleSelectAll={() => {
            if (selectableRows.length > 0 && selectableRows.every((row) => selectedIds.has(row.id))) {
              setSelectedIds(new Set());
            } else {
              setSelectedIds(new Set(selectableRows.map((row) => row.id)));
            }
          }}
          extraAction={
            <Button
              onClick={() => void chooseFolder(selectedRows)}
              disabled={selectedRows.length === 0 || bulkBusy}
              className="flex-1 px-3 py-2 text-xs"
              title={t("lorebook.editor.batch.move")}
            >
              <FolderInput size="0.75rem" />
              {t("lorebook.editor.batch.move")}
            </Button>
          }
          onExport={() => void exportConnections(selectedRows)}
          onDelete={() => void deleteSelectedRows()}
          onDone={exitSelectionMode}
          exporting={bulkBusy}
          busy={bulkBusy}
          deleteDisabled={bulkBusy}
        />
      )}
      <ImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        title={t("ui.modals.importExport.connectionsTitle")}
        importDescription={t("ui.modals.importExport.connectionsImportDescription")}
        exportDescription={t("ui.modals.importExport.connectionsExportDescription")}
        items={connectionsList.map((row) => ({
          id: row.id,
          name: String(row.name || row.model || row.provider || row.id),
          subtitle: row.provider ? String(row.provider) : undefined,
        }))}
        onImport={() => openModal("import-connection")}
        onExport={(ids) => {
          const idSet = new Set(ids);
          void exportConnections(connectionsList.filter((row) => idSet.has(row.id)));
        }}
        exporting={bulkBusy}
      />
      {chooseFolder.dialog}
      {pictureMenu && (
        <PictureMenu
          key={`${pictureMenu.target.kind}:${pictureMenu.target.id}`}
          {...pictureMenu}
          onClose={closePictureMenu}
        />
      )}
      {moving && (
        <MoveConnectionDialog
          {...moving}
          rowsOf={(accountId) => connectionsList.filter((candidate) => candidate.accountId === accountId)}
          onClose={() => setMoving(null)}
        />
      )}
    </div>
  );
}
