import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { useLibraryOrder } from "../../hooks/use-library-order";
// ──────────────────────────────────────────────
// Panel: Agents
// ──────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  Sparkles,
  Copy,
  Plus,
  ChevronDown,
  ChevronRight,
  Trash2,
  PenLine,
  Radar,
  Puzzle,
  LayoutGrid,
  BookOpen,
  Compass,
  ImageIcon,
  Drama,
  Camera,
  Download,
  Check,
  ShieldCheck,
  TriangleAlert,
  Dices,
  Grid3x3,
  Upload,
  Store,
  MessageSquare,
  SlidersHorizontal,
  FolderInput,
  FolderPlus,
} from "lucide-react";
import { toast } from "sonner";
import { NeedsModelChip, agentModelNeed } from "../connections/NeedsModelChip";
import { useUIStore, type ResourcePanelSort } from "../../stores/ui.store";
import {
  useAgentConfigs,
  useAgentModelSummaries,
  useCreateAgent,
  useDeleteAgent,
  useAgentImportPolicy,
  useImportAgent,
  useUploadAgentImage,
  type AgentConfigRow,
} from "../../hooks/use-agents";
import {
  isAppCapabilityPackage,
  useCapabilityAgentRegistry,
  useCapabilityCatalog,
  useImportRuleset,
  useImportRulesetPackage,
  readRulesetPackage,
  rulesetPacksForPage,
  type RulesetPickedPack,
  useInstalledCapabilityPackages,
  useInstalledRulesets,
  useRemoveRuleset,
  useUninstallCapabilityPackage,
} from "../../hooks/use-capability-packages";
import {
  BUILT_IN_AGENTS,
  DEFAULT_AGENT_TOOLS,
  communityRulesetId,
  containsDecisionStatements,
  getDefaultBuiltInAgentSettings,
  getFolderImportEntries,
  isAgentConfigDeleted,
  isAgentAvailableInChatMode,
  isRetiredBuiltInAgentId,
  isRulesetLocalePackFile,
  isRulesetPackageFile,
  normalizeAgentPhaseForType,
  parseRulesetDefinition,
  RULESET_LOCAL_NAMESPACE,
  RULESET_MAX_BYTES,
  RULESET_LOCALE_MAX_BYTES,
  RULESET_PACKAGE_FILE_MAX_BYTES,
  type CustomAgentCapability,
  type AgentCategory,
  type AgentModelSummary,
  type RulesetDefinition,
} from "@marinara-engine/shared";
import {
  confirmNonEmptyFolderDelete,
  promptFolderParent,
  promptMoveToFolder,
  promptNewFolderName,
  promptNewSubfolderName,
  showConfirmDialog,
} from "../../lib/app-dialogs";
import { folderTree, MAX_FOLDER_DEPTH, nestFolders } from "../../lib/folder-tree";
import { cn } from "../../lib/utils";
import { usePanelListColumns } from "../layout/panel-layout";
import { notifyDecisionImport } from "../../lib/decision-import-notice";
import { rulesetRepositoryLabel } from "../../lib/ruleset-source";
import { sortBasicPanelItems, sortPanelFolders } from "../../lib/panel-sort";
import { downloadZipFile } from "../../lib/download-zip";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import {
  createDuplicateAgentInput,
  countSkippedAgentImportFunctions,
  createAgentFolderPackageFilename,
  createAgentFolderPackageFiles,
  normalizeAgentImportEntry,
  sanitizeAgentSettingsForTransfer,
  type AgentTransferConfig,
} from "../../lib/agent-transfer";
import {
  collectFolderPackageEntries,
  readTextFilesFromFileList,
  type FolderPackageImportEntry,
} from "../../lib/folder-package-transfer";
import { formatZipReadError, isZipFile, readTextFilesFromZip } from "../../lib/read-zip-text";
import { ImportFileModal, type ImportFileResult } from "../modals/ImportFileModal";
import { ImportExportModal } from "../modals/ImportExportModal";
import { SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import {
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useLibraryFolders,
  useMoveLibraryItem,
  useUpdateLibraryFolder,
  type LibraryFolder,
} from "../../hooks/use-library-folders";
import { handleFolderRenameKeyDown, useFolderRenameGesture } from "../../hooks/use-folder-rename-gesture";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { buildFolderCollapseActions, LibraryToolbar, useFolderExpansion } from "../ui/LibraryToolbar";
import { AgentArtwork } from "../agents/AgentArtwork";
import { AgentModelMeta } from "../agents/AgentModelMeta";
import { AgentModeFilter, type AgentModeFilterValue } from "../agents/AgentModeFilter";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { TilePack } from "@marinara-engine/shared";
import { ApiError, api } from "../../lib/api-client";
import { downloadJsonFile } from "../../lib/download-json";
import {
  useChooseTilePack,
  useImportTilePack,
  useRemoveTilePack,
  useTilePackLibrary,
} from "../../hooks/use-overworld-view";
import type { TFunction } from "i18next";
import { Modal } from "../ui/Modal";
import { RulesetImportReviewModal } from "../agents/RulesetImportReviewModal";
import { clearActiveChatResourceDrag, writeChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { ChatResourceActionButton } from "../chat/ChatResourceActionButton";
import {
  hasUpdate,
  iconOf,
  ORGANIZER_SECTIONS,
  sectionLabelKey,
  sectionOf,
  taglineOf,
  type OrganizerSectionId,
} from "../agents/organizer/organizer-model";

const STORE_SECTION_ICONS: Record<OrganizerSectionId, ReactNode> = {
  apps: <LayoutGrid size="0.8125rem" />,
  games: <Dices size="0.8125rem" />,
  writing: <PenLine size="0.8125rem" />,
  memory: <BookOpen size="0.8125rem" />,
  trackers: <Radar size="0.8125rem" />,
  adventure: <Compass size="0.8125rem" />,
  media: <ImageIcon size="0.8125rem" />,
  alive: <Drama size="0.8125rem" />,
  more: <Puzzle size="0.8125rem" />,
};
import { useChatStore } from "../../stores/chat.store";
import { requestChatSettingsSectionOpen } from "../../lib/chat-floating-ui-events";
import { confirmEditorLeave } from "../../lib/editor-leave";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { useConnections } from "../../hooks/use-connections";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { parseChatMetadata } from "../../lib/chat-display";
import { Checkbox } from "../ui/Checkbox";
import { Select } from "../ui/Select";
import { PanelVirtualList } from "./PanelVirtualList";

type JsonRecord = Record<string, unknown>;
type NormalizedAgentImport = NonNullable<ReturnType<typeof normalizeAgentImportEntry>>;
type PendingAgentImport = {
  agents: NormalizedAgentImport[];
  source: "file" | "folder";
  skippedFunctionCount: number;
};
/** A ruleset file waiting for the user to confirm it. The text is kept verbatim, because the server
 *  stores the bytes the user actually chose, not a re-serialization of the parsed document. */
type PendingRulesetImport = {
  definition: RulesetDefinition;
  rulesetId: string;
  text: string;
  /** A ruleset package file (a parsed `.ruleset.json`), imported whole; with each catalog file's entry count. */
  packageFile?: Record<string, unknown>;
  catalogs?: Record<string, number>;
  /** Language packs picked with the package file, in the page's language (1.811). */
  packs?: RulesetPickedPack[];
  /** Packs were picked, but none in the page's language: the ruleset will read in English. */
  packsOtherLanguage?: boolean;
};
const AGENT_GRADIENT_SURFACE =
  "mari-panel-gradient-surface mari-panel-gradient--agents text-[var(--mari-panel-gradient-text)]";

function isJsonRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseAgentSettings(value: unknown): JsonRecord {
  if (isJsonRecord(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return isJsonRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function getAgentImportEntries(parsed: unknown) {
  return getFolderImportEntries(parsed, ["agents"]);
}

function serializeAgentConfig(agent: AgentConfigRow): AgentTransferConfig {
  const settings = sanitizeAgentSettingsForTransfer(parseAgentSettings(agent.settings));
  if (typeof settings.author !== "string" || !settings.author.trim()) {
    settings.author = "Unknown";
  }
  const resultType = typeof settings.resultType === "string" ? settings.resultType : undefined;
  return {
    type: agent.type,
    name: agent.name,
    description: agent.description,
    phase: normalizeAgentPhaseForType(agent.type, agent.phase),
    enabled: true,
    connectionId: null,
    imagePath: null,
    promptTemplate: agent.promptTemplate,
    settings,
    ...(resultType ? { resultType } : {}),
  };
}

function useTouchSafeAgentDragMode() {
  const readTouchSafeMode = useCallback(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(max-width: 767px)").matches;
  }, []);
  const [touchSafeMode, setTouchSafeMode] = useState(readTouchSafeMode);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarsePointerQuery = window.matchMedia("(pointer: coarse)");
    const mobileViewportQuery = window.matchMedia("(max-width: 767px)");
    const update = () => setTouchSafeMode(readTouchSafeMode());

    update();
    coarsePointerQuery.addEventListener("change", update);
    mobileViewportQuery.addEventListener("change", update);
    return () => {
      coarsePointerQuery.removeEventListener("change", update);
      mobileViewportQuery.removeEventListener("change", update);
    };
  }, [readTouchSafeMode]);

  return touchSafeMode;
}

function createBuiltInAgentConfigRow(
  agent: Pick<(typeof BUILT_IN_AGENTS)[number], "id" | "name" | "description" | "phase">,
  config: AgentConfigRow | null | undefined,
): AgentConfigRow {
  const defaultSettings = {
    ...getDefaultBuiltInAgentSettings(agent.id),
    ...(DEFAULT_AGENT_TOOLS[agent.id]?.length ? { enabledTools: DEFAULT_AGENT_TOOLS[agent.id] } : {}),
  };
  return {
    id: agent.id,
    type: agent.id,
    name: agent.name,
    description: config?.description ?? agent.description,
    phase: normalizeAgentPhaseForType(agent.id, config?.phase ?? agent.phase),
    enabled: "true",
    connectionId: config?.connectionId ?? null,
    imagePath: config?.imagePath ?? null,
    promptTemplate: config?.promptTemplate ?? "",
    settings: config?.settings ?? JSON.stringify(defaultSettings),
    createdAt: config?.createdAt ?? "",
    updatedAt: config?.updatedAt ?? "",
  };
}

function getAgentLibraryDisplayName(agent: AgentConfigRow) {
  return BUILT_IN_AGENTS.find((entry) => entry.id === agent.type)?.name ?? agent.name;
}

export function AgentsPanel() {
  // A wide floating window lays the agent cards out in columns, like the other panels' lists (#10065).
  const listColumns = usePanelListColumns();
  const manualOrder = useLibraryOrder("agent");
  const { data: agentFolders = [] } = useLibraryFolders("agents");
  const agentFolderIds = useMemo(() => agentFolders.map((folder) => folder.id), [agentFolders]);
  const folderExpansion = useFolderExpansion(agentFolderIds);
  const updateAgentFolder = useUpdateLibraryFolder("agents");
  const { t: localizeUi } = useUiTranslation();
  const agentFolderParentOf = useMemo(() => folderTree(agentFolders).parentOf, [agentFolders]);
  // Opens a folder and every folder above it, so what was just put inside it shows.
  const expandFolderPath = (id: string | null) => {
    for (let at = id; at; at = agentFolderParentOf(at)) folderExpansion.expand(at);
  };
  const toastFolderSaveFailed = (error: unknown) =>
    toast.error(localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));
  // Nested folders (#10402): a drag or Move folder saves the new parents one at a time, then opens the folder they
  // went into. Returns false when nestFolders refused a move, so the drag skips its reorder.
  // Only the user's folders nest; the installed agents' categories stay as they are.
  const nestAgentFolders = (ids: string[], parentId: string | null) => {
    const moving: string[] = [];
    const ok = nestFolders(agentFolders, ids, parentId, (id) => {
      moving.push(id);
    });
    if (moving.length) {
      void (async () => {
        try {
          for (const id of moving) await updateAgentFolder.mutateAsync({ id, parentId });
          expandFolderPath(parentId);
        } catch (error) {
          toastFolderSaveFailed(error);
        }
      })();
    }
    return ok;
  };
  const folderDrag = useLibraryFolderDrag("agent", undefined, {
    parentOf: agentFolderParentOf,
    onNest: nestAgentFolders,
  });
  const { data: agentConfigs, isLoading } = useAgentConfigs();
  const { data: capabilityAgents, isLoading: capabilityAgentsLoading } = useCapabilityAgentRegistry();
  const { data: capabilityCatalog } = useCapabilityCatalog();
  const { data: installedPackages } = useInstalledCapabilityPackages();
  const { data: installedRulesets = [], isLoading: rulesetsLoading } = useInstalledRulesets();
  const createAgent = useCreateAgent();
  const importAgent = useImportAgent();
  const importRuleset = useImportRuleset();
  const importRulesetPackage = useImportRulesetPackage();
  const removeRuleset = useRemoveRuleset();
  const { data: agentImportPolicy, isLoading: agentImportPolicyLoading } = useAgentImportPolicy();
  const deleteAgent = useDeleteAgent();
  const uninstallCapabilityPackage = useUninstallCapabilityPackage();
  const uploadAgentImage = useUploadAgentImage();
  const createAgentFolder = useCreateLibraryFolder("agents");
  const deleteAgentFolder = useDeleteLibraryFolder("agents");
  const moveAgentItem = useMoveLibraryItem("agents");
  // Opened from a floating Agents window, the window steps into the sidebar while the editor or catalog is open (#10141).
  const openAgentDetail = useAsideOpener(
    "agents",
    useUIStore((s) => s.openAgentDetail),
  );
  const openAgentCatalog = useAsideOpener(
    "agents",
    useUIStore((s) => s.openAgentCatalog),
  );
  const sort = useUIStore((s) => s.agentPanelSort);
  const setSort = useUIStore((s) => s.setAgentPanelSort);
  const [agentSearch, setAgentSearch] = useState("");
  const [agentModeFilter, setAgentModeFilter] = useState<AgentModeFilterValue>("all");
  const agentImageInputRef = useRef<HTMLInputElement>(null);
  const agentImportInputRef = useRef<HTMLInputElement>(null);
  const agentFolderImportInputRef = useRef<HTMLInputElement>(null);
  const rulesetImportInputRef = useRef<HTMLInputElement>(null);
  const imageTargetAgentIdRef = useRef<string | null>(null);
  const [agentImportError, setAgentImportError] = useState<string | null>(null);
  const [agentImportSuccess, setAgentImportSuccess] = useState<string | null>(null);
  const [agentImportModalOpen, setAgentImportModalOpen] = useState(false);
  const [agentImportLoading, setAgentImportLoading] = useState(false);
  const [agentImportExportOpen, setAgentImportExportOpen] = useState(false);
  const [pendingAgentImport, setPendingAgentImport] = useState<PendingAgentImport | null>(null);
  const [pendingRulesetImport, setPendingRulesetImport] = useState<PendingRulesetImport | null>(null);
  const [rulesetImportFailure, setRulesetImportFailure] = useState<string | null>(null);
  const [approvedImportCapabilities, setApprovedImportCapabilities] = useState<Record<string, CustomAgentCapability[]>>(
    {},
  );
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedAgentIds, setSelectedAgentIds] = useState<Set<string>>(new Set());
  const [exportingSelected, setExportingSelected] = useState(false);
  const [movingSelected, setMovingSelected] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editFolderName, setEditFolderName] = useState("");
  const [draggedAgentId, setDraggedAgentId] = useState<string | null>(null);
  const suppressAgentClickRef = useRef(false);
  const handleFolderRenameGesture = useFolderRenameGesture();
  const touchSafeAgentDragMode = useTouchSafeAgentDragMode();
  const nativeAgentDragEnabled = !touchSafeAgentDragMode;
  const agentImportsEnabled = agentImportPolicy?.enabled === true;
  const agentImportsDisabledHelp = localizeUi("settings.agentImports.enableFirst");

  const openAgentImportPicker = useCallback(
    (kind: "file" | "folder" | "ruleset") => {
      if (!agentImportsEnabled) {
        toast.info(agentImportsDisabledHelp);
        return;
      }
      if (kind === "file") agentImportInputRef.current?.click();
      else if (kind === "folder") agentFolderImportInputRef.current?.click();
      else rulesetImportInputRef.current?.click();
    },
    [agentImportsDisabledHelp, agentImportsEnabled],
  );

  const chooseAgentImportSource = useCallback(() => {
    if (!agentImportsEnabled) {
      openAgentImportPicker("file");
      return;
    }
    setAgentImportModalOpen(true);
  }, [agentImportsEnabled, openAgentImportPicker]);

  const agentConfigRows = useMemo(() => (agentConfigs ?? []) as AgentConfigRow[], [agentConfigs]);
  const availableBuiltInAgents = useMemo(() => {
    if (!capabilityAgents) return [...BUILT_IN_AGENTS];
    const availableIds = new Set(capabilityAgents.map((agent) => agent.id));
    return BUILT_IN_AGENTS.filter((agent) => availableIds.has(agent.id));
  }, [capabilityAgents]);
  const builtInAgentIds = useMemo(
    () => new Set(availableBuiltInAgents.map((agent) => agent.id)),
    [availableBuiltInAgents],
  );
  const packageIdByAgentType = useMemo(
    () =>
      new Map(
        (capabilityAgents ?? []).flatMap((agent) => (agent.packageId ? ([[agent.id, agent.packageId]] as const) : [])),
      ),
    [capabilityAgents],
  );
  const appPackageIds = useMemo(
    () => new Set((installedPackages ?? []).filter((pkg) => isAppCapabilityPackage(pkg.manifest)).map((pkg) => pkg.id)),
    [installedPackages],
  );
  // An app package's agents count as apps everywhere: the root list, folders and filters.
  const builtInCategory = useCallback(
    (agentType: string, category: AgentCategory) =>
      appPackageIds.has(packageIdByAgentType.get(agentType) ?? "") ? ("app" as const) : category,
    [appPackageIds, packageIdByAgentType],
  );
  const capabilityAgentRegistryReady = !capabilityAgentsLoading && capabilityAgents !== undefined;
  const catalogArtworkByAgentId = useMemo(
    () =>
      new Map((capabilityCatalog?.packages ?? []).map((entry) => [entry.manifest.id, iconOf(entry) ?? null] as const)),
    [capabilityCatalog],
  );
  const catalogEntryById = useMemo(
    () => new Map((capabilityCatalog?.packages ?? []).map((entry) => [entry.manifest.id, entry] as const)),
    [capabilityCatalog],
  );
  // Agents not in the catalog (offline, sideloaded) fall back to their built-in category.
  const storeSectionOf = (agent: { id: string; category: string }): OrganizerSectionId => {
    const entry = catalogEntryById.get(packageIdByAgentType.get(agent.id) ?? agent.id);
    if (entry) return sectionOf(entry);
    return agent.category === "writer" ? "writing" : agent.category === "tracker" ? "trackers" : "more";
  };
  const catalogTaglineByAgentId = useMemo(
    () => new Map((capabilityCatalog?.packages ?? []).map((entry) => [entry.manifest.id, taglineOf(entry)] as const)),
    [capabilityCatalog],
  );
  const organizerUpdateCount = useMemo(() => {
    const installedById = new Map((installedPackages ?? []).map((pkg) => [pkg.id, pkg]));
    return (capabilityCatalog?.packages ?? []).filter((entry) => hasUpdate(entry, installedById.get(entry.manifest.id)))
      .length;
  }, [capabilityCatalog, installedPackages]);
  const activeChat = useChatStore((state) => state.activeChat);
  const { dataUpdatedAt: connectionsUpdatedAt } = useConnections();
  const { data: modelSummaries } = useAgentModelSummaries(
    activeChat?.id ?? null,
    connectionsUpdatedAt,
    activeChat?.updatedAt,
  );
  const modelSummaryById = useMemo(
    () => new Map((modelSummaries ?? []).map((summary) => [summary.agentId, summary] as const)),
    [modelSummaries],
  );
  const updateChatMetadata = useUpdateChatMetadata();
  const activeChatAgentIds = useMemo(() => {
    const metadata = activeChat ? parseChatMetadata(activeChat.metadata) : {};
    // Agents switched off for the chat do not run, so none count as in it; + turns them back on.
    const ids = metadata.enableAgents === true ? metadata.activeAgentIds : undefined;
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []);
  }, [activeChat]);
  // A chat stores either the agent's id or its type; built-in rows use the type as id.
  const isInActiveChat = useCallback(
    (agent: { id: string; type: string }) => activeChatAgentIds.has(agent.id) || activeChatAgentIds.has(agent.type),
    [activeChatAgentIds],
  );
  // Same as the Omnibar: drop it from the list and offer Undo. Agent memory stays.
  const removeFromActiveChat = useCallback(
    async (agent: { id: string; type: string; name: string }) => {
      const chat = useChatStore.getState().activeChat;
      if (!chat) return;
      const raw = parseChatMetadata(chat.metadata).activeAgentIds;
      const previous = Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
      const next = previous.filter((id) => id !== agent.id && id !== agent.type);
      try {
        await updateChatMetadata.mutateAsync({ id: chat.id, activeAgentIds: next });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.panels.agentspanel.removeFromChatFailed"));
        return;
      }
      toast.success(localizeUi("commandCenter.actions.removedFromChat", { name: agent.name }), {
        action: {
          label: localizeUi("ui.chat.chatresourcedropoverlay.undo"),
          // Put back only what this action removed, so a later removal stays.
          onClick: () => {
            const current = useChatStore.getState().activeChat;
            if (current?.id !== chat.id) return;
            const ids = parseChatMetadata(current.metadata).activeAgentIds;
            const now = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
            const removed = previous.filter((id) => !next.includes(id) && !now.includes(id));
            updateChatMetadata.mutate({ id: chat.id, activeAgentIds: [...now, ...removed] });
          },
        },
      });
    },
    [localizeUi, updateChatMetadata],
  );
  const visibleAgentConfigs = useMemo(
    () => agentConfigRows.filter((config) => !isAgentConfigDeleted(config.settings)),
    [agentConfigRows],
  );
  const deletedBuiltInTypes = useMemo(
    () =>
      new Set(
        agentConfigRows
          .filter((config) => builtInAgentIds.has(config.type))
          .filter((config) => isAgentConfigDeleted(config.settings))
          .map((config) => config.type),
      ),
    [agentConfigRows, builtInAgentIds],
  );
  const visibleBuiltInAgents = useMemo(
    // The management pane lists every installed package, including feature-only
    // Agents such as Noodle. `libraryHidden` still keeps those manifests out of
    // chat pickers and runtime Agent menus.
    () => availableBuiltInAgents.filter((agent) => !deletedBuiltInTypes.has(agent.id)),
    [availableBuiltInAgents, deletedBuiltInTypes],
  );
  // Custom agents = DB entries whose type doesn't match any built-in
  const customAgents = useMemo(
    () =>
      visibleAgentConfigs.filter(
        (config) => !builtInAgentIds.has(config.type) && !isRetiredBuiltInAgentId(config.type),
      ),
    [builtInAgentIds, visibleAgentConfigs],
  );
  const configByType = useMemo(
    () => new Map(visibleAgentConfigs.map((config) => [config.type, config])),
    [visibleAgentConfigs],
  );
  const visibleBuiltInDisplayAgents = useMemo(
    () =>
      visibleBuiltInAgents.map((agent) => {
        const config = configByType.get(agent.id);
        return {
          ...agent,
          name: agent.name,
          category: builtInCategory(agent.id, agent.category),
          description: config?.description ?? agent.description,
          createdAt: config?.createdAt ?? "",
          updatedAt: config?.updatedAt ?? "",
        };
      }),
    [builtInCategory, configByType, visibleBuiltInAgents],
  );
  const builtInExportRows = useMemo(
    () => visibleBuiltInAgents.map((agent) => createBuiltInAgentConfigRow(agent, configByType.get(agent.id))),
    [configByType, visibleBuiltInAgents],
  );
  const selectableAgents = useMemo(() => [...builtInExportRows, ...customAgents], [builtInExportRows, customAgents]);
  const hasInstalledAgents = selectableAgents.length > 0;
  const selectableAgentById = useMemo(
    () => new Map(selectableAgents.map((agent) => [agent.id, agent])),
    [selectableAgents],
  );
  const folderedAgentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const folder of agentFolders) {
      for (const id of folder.itemIds) ids.add(id);
    }
    return ids;
  }, [agentFolders]);
  // Siblings at every level keep the panel's folder order.
  const orderFolders = folderDrag.orderItems;
  const agentFolderTree = useMemo(
    () => folderTree(orderFolders(sortPanelFolders(agentFolders, sort))),
    [agentFolders, orderFolders, sort],
  );

  const agentSearchQuery = agentSearch.trim().toLowerCase();
  const agentSearchActive = agentSearchQuery.length > 0;
  const agentFilterActive = agentSearchActive || agentModeFilter !== "all";
  const matchesAgentFilters = (agent: { type: string; name: string; description: string; category: string }) => {
    const matchesMode =
      agentModeFilter === "all" ||
      (agent.category !== "app" && isAgentAvailableInChatMode(agentModeFilter, agent.type));
    const matchesSearch =
      !agentSearchQuery ||
      agent.name.toLowerCase().includes(agentSearchQuery) ||
      agent.description.toLowerCase().includes(agentSearchQuery) ||
      agent.category.toLowerCase().includes(agentSearchQuery);
    // Home screen apps open from their Home tab, so the panel lists chat agents only.
    return agent.category !== "app" && matchesMode && matchesSearch;
  };
  const getAgentFilterData = (agent: AgentConfigRow) => ({
    type: agent.type,
    name: agent.name,
    description: agent.description,
    category: builtInAgentIds.has(agent.type)
      ? builtInCategory(agent.type, availableBuiltInAgents.find((entry) => entry.id === agent.type)?.category ?? "misc")
      : "custom",
  });
  const panelBuiltInAgents = visibleBuiltInDisplayAgents.filter(
    (agent) => !folderedAgentIds.has(agent.id) && matchesAgentFilters({ ...agent, type: agent.id }),
  );
  const agentCategorySections: Array<{
    key: string;
    title: string;
    hint?: string;
    icon: ReactNode;
    agents: typeof panelBuiltInAgents;
  }> = (() => {
    // The Agent Organizer's store sections, so an agent sits in the same group in both places.
    const storeSections = (agents: typeof panelBuiltInAgents) =>
      ORGANIZER_SECTIONS.map((section) => ({
        key: section,
        title: localizeUi(sectionLabelKey(section)),
        hint: undefined as string | undefined,
        icon: STORE_SECTION_ICONS[section],
        agents: agents.filter((agent) => storeSectionOf(agent) === section),
      })).filter((section) => section.agents.length > 0);
    if (!activeChat) return storeSections(panelBuiltInAgents);
    // In a chat, the few agents already in it share one section; the rest keep their store groups,
    // so the agents you might add are not one long flat list. The drag hint sits on the first of those.
    const notInChat = storeSections(
      panelBuiltInAgents.filter((agent) => !isInActiveChat({ id: agent.id, type: agent.id })),
    );
    if (notInChat[0]) notInChat[0].hint = localizeUi("ui.panels.agentspanel.notInThisChatHint");
    return [
      {
        key: "in-chat",
        title: localizeUi("ui.panels.agentspanel.inThisChat"),
        hint: activeChat.name,
        icon: <MessageSquare size="0.8125rem" />,
        agents: panelBuiltInAgents.filter((agent) => isInActiveChat({ id: agent.id, type: agent.id })),
      },
      ...notInChat,
    ];
  })();
  const visibleCustomAgents = manualOrder.orderItems(
    sortBasicPanelItems(
      customAgents.filter(
        (agent) =>
          !folderedAgentIds.has(agent.id) &&
          matchesAgentFilters({
            type: agent.type,
            name: agent.name,
            description: agent.description,
            category: "custom",
          }),
      ),
      sort,
      (agent) => agent.name,
      (agent) => agent.createdAt || agent.updatedAt,
    ),
  );
  const hasVisibleFolderAgents = agentFolders.some((folder) =>
    folder.itemIds.some((id) => {
      const agent = selectableAgentById.get(id);
      return agent ? matchesAgentFilters(getAgentFilterData(agent)) : false;
    }),
  );
  const hasVisibleAgents = panelBuiltInAgents.length > 0 || visibleCustomAgents.length > 0 || hasVisibleFolderAgents;
  const selectedAgents = useMemo(
    () => selectableAgents.filter((agent) => selectedAgentIds.has(agent.id)),
    [selectableAgents, selectedAgentIds],
  );

  // A rules package adds no agent, so it is listed in its own section or it would be installed and
  // invisible here. Rulesets are Game Mode only, which is what the mode filter tests. The search and
  // mode controls only render while agents are installed, so without agents nothing is filtered:
  // a filter the user can no longer see or clear must not hide the rulesets.
  const visibleRulesets = installedRulesets.filter(
    ({ definition }) =>
      // The mode filter only shows once agents exist; the search field always shows, so it always applies.
      (!hasInstalledAgents || agentModeFilter === "all" || agentModeFilter === "game") &&
      (!agentSearchQuery ||
        definition.name.toLowerCase().includes(agentSearchQuery) ||
        definition.coverage.summary.toLowerCase().includes(agentSearchQuery)),
  );

  const confirmAndUninstallRuleset = async (packageId: string, name: string) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.agents.agentcatalogview.uninstallValue1", { value1: name }),
      message: localizeUi("ui.panels.agentspanel.uninstallRulesetMessage"),
      confirmLabel: localizeUi("ui.agents.agentcatalogview.uninstall"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await uninstallCapabilityPackage.mutateAsync(packageId);
      toast.success(localizeUi("ui.agents.agentcatalogview.value1Uninstalled", { value1: name }));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.agents.agentcatalogview.agentUninstallFailed"),
      );
    }
  };

  const removeAgentResource = useCallback(
    (agent: AgentConfigRow) => {
      const packageId = packageIdByAgentType.get(agent.type);
      return packageId
        ? uninstallCapabilityPackage.mutateAsync(packageId)
        : deleteAgent.mutateAsync(builtInAgentIds.has(agent.type) ? agent.type : agent.id);
    },
    [builtInAgentIds, deleteAgent, packageIdByAgentType, uninstallCapabilityPackage],
  );

  const confirmAndRemoveAgent = useCallback(
    async (agent: AgentConfigRow) => {
      if (!capabilityAgentRegistryReady) return;
      const name = getAgentLibraryDisplayName(agent);
      const packageId = packageIdByAgentType.get(agent.type);
      const confirmed = await showConfirmDialog({
        title: packageId
          ? localizeUi("ui.agents.agentcatalogview.uninstallValue1", { value1: name })
          : localizeUi("ui.panels.agentspanel.deleteAgent"),
        message: packageId
          ? localizeUi("ui.agents.agentcatalogview.theDownloadedPackageActiveChatSelectionsAndAgentConfiguration")
          : builtInAgentIds.has(agent.type)
            ? localizeUi("ui.panels.agentspanel.deleteBuiltInValue1", { value1: name })
            : localizeUi("ui.panels.agentspanel.deleteValue1", { value1: name }),
        confirmLabel: packageId
          ? localizeUi("ui.agents.agentcatalogview.uninstall")
          : localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      });
      if (!confirmed) return;
      try {
        await removeAgentResource(agent);
        if (packageId) {
          toast.success(localizeUi("ui.agents.agentcatalogview.value1Uninstalled", { value1: name }));
        }
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : packageId
              ? localizeUi("ui.agents.agentcatalogview.agentUninstallFailed")
              : localizeUi("ui.panels.agentspanel.failedToDeleteValue1AgentValue2", { value1: 1, value2: "" }),
        );
      }
    },
    [builtInAgentIds, capabilityAgentRegistryReady, localizeUi, packageIdByAgentType, removeAgentResource],
  );

  const handleCreateAgent = () => {
    // Create a new custom agent immediately in DB then open editor
    openAgentDetail("__new__");
  };

  const selectionSessionRef = useRef(0);

  const exitSelectionMode = useCallback(() => {
    selectionSessionRef.current += 1;
    setSelectionMode(false);
    setSelectedAgentIds(new Set());
  }, []);

  const handleMoveSelected = useCallback(async () => {
    const ids = selectedAgents.map((agent) => agent.id);
    if (ids.length === 0 || movingSelected) return;

    const session = selectionSessionRef.current;
    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders: agentFolders,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined || selectionSessionRef.current !== session) return;

      try {
        await moveAgentItem.mutateAsync({ itemIds: ids, folderId: targetFolderId });
        if (selectionSessionRef.current === session) {
          exitSelectionMode();
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.folders.moveFailed"));
      }
    } finally {
      setMovingSelected(false);
    }
  }, [agentFolders, exitSelectionMode, localizeUi, moveAgentItem, movingSelected, selectedAgents]);

  const toggleAgentSelection = useCallback((agentId: string) => {
    setSelectedAgentIds((prev) => {
      const next = new Set(prev);
      if (next.has(agentId)) next.delete(agentId);
      else next.add(agentId);
      return next;
    });
  }, []);

  const getDraggedAgentIds = useCallback(
    (agentId: string) => (selectionMode && selectedAgentIds.has(agentId) ? Array.from(selectedAgentIds) : [agentId]),
    [selectedAgentIds, selectionMode],
  );
  const getDraggedAgentTypes = useCallback(
    (agentId: string) =>
      getDraggedAgentIds(agentId)
        .map((id) => selectableAgentById.get(id)?.type)
        .filter((type): type is string => Boolean(type)),
    [getDraggedAgentIds, selectableAgentById],
  );

  const handleCreateFolder = useCallback(async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createAgentFolder.mutate(
      { name },
      {
        onSuccess: (folder) => folderExpansion.expand(folder.id),
      },
    );
  }, [createAgentFolder, folderExpansion, localizeUi]);

  const handleCreateSubfolder = async (parent: LibraryFolder) => {
    const name = await promptNewSubfolderName(parent.name);
    if (!name) return;
    try {
      const folder = await createAgentFolder.mutateAsync({ name, parentId: parent.id });
      expandFolderPath(parent.id);
      folderExpansion.expand(folder.id);
    } catch (error) {
      toastFolderSaveFailed(error);
    }
  };

  const handleMoveFolder = async (folder: LibraryFolder) => {
    const parentId = await promptFolderParent({ folders: agentFolders, folderId: folder.id, folderName: folder.name });
    if (parentId !== undefined) nestAgentFolders([folder.id], parentId);
  };

  // What it holds and its subfolders move to its parent (the top level for a top-level folder).
  const handleDeleteFolder = (folder: LibraryFolder) => {
    const parentId = agentFolderTree.parentOf(folder.id);
    const parent = agentFolders.find((entry) => entry.id === parentId);
    const subfolderCount = agentFolderTree.childrenOf(folder.id).length;
    const message = parent
      ? localizeUi("ui.folders.deleteNestedMessage", { name: folder.name, parent: parent.name })
      : subfolderCount > 0
        ? localizeUi("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name })
        : localizeUi("ui.folders.deleteAgentsMessage", { name: folder.name, count: folder.itemIds.length });
    void confirmNonEmptyFolderDelete(folder.itemIds.length + subfolderCount, {
      title: localizeUi("ui.folders.deleteTitle"),
      message,
      confirmLabel: localizeUi("ui.folders.delete"),
      tone: "destructive",
    }).then((ok) => {
      if (!ok) return;
      deleteAgentFolder.mutate(folder.id);
      folderExpansion.collapse(folder.id);
    });
  };

  const handleRenameFolder = useCallback(
    (folderId: string) => {
      const name = editFolderName.trim();
      if (name) updateAgentFolder.mutate({ id: folderId, name });
      setEditingFolderId(null);
      setEditFolderName("");
    },
    [editFolderName, updateAgentFolder],
  );

  const handleAgentDrop = useCallback(
    (folderId: string | null, agentIds?: string[]) => {
      if (!draggedAgentId) return;
      moveAgentItem.mutate({ itemIds: agentIds ?? [draggedAgentId], folderId });
      setDraggedAgentId(null);
    },
    [draggedAgentId, moveAgentItem],
  );

  const finishAgentTouchDrag = useCallback(
    (agentId: string, x: number, y: number, dragIds?: string[]) => {
      const target = document.elementFromPoint(x, y);
      const folderElement = target?.closest("[data-agent-folder-id]") as HTMLElement | null;
      const rootElement = target?.closest("[data-agent-folder-root]") as HTMLElement | null;
      if (folderElement?.dataset.agentFolderId) {
        handleAgentDrop(folderElement.dataset.agentFolderId, dragIds ?? getDraggedAgentIds(agentId));
      } else if (rootElement || target?.closest('[data-drag-kind="agent"]')) {
        handleAgentDrop(null, dragIds ?? getDraggedAgentIds(agentId));
      }
      setDraggedAgentId(null);
      window.setTimeout(() => {
        suppressAgentClickRef.current = false;
      }, 0);
    },
    [getDraggedAgentIds, handleAgentDrop],
  );

  const cancelAgentTouchDrag = useCallback((_agentId: string, wasActive: boolean) => {
    setDraggedAgentId(null);
    if (wasActive) {
      window.setTimeout(() => {
        suppressAgentClickRef.current = false;
      }, 0);
    } else {
      suppressAgentClickRef.current = false;
    }
  }, []);

  const { startTouchDrag: startAgentTouchDrag } = useTouchFolderDrag({
    getDragIds: getDraggedAgentIds,
    onReorder: manualOrder.reorder,
    onActivate: (agentId) => {
      suppressAgentClickRef.current = true;
      setDraggedAgentId(agentId);
    },
    onDrop: finishAgentTouchDrag,
    onCancel: cancelAgentTouchDrag,
  });

  const exportAgentsList = useCallback(
    async (agentsToExport: AgentConfigRow[]) => {
      if (agentsToExport.length === 0) {
        toast.error(localizeUi("ui.panels.agentspanel.selectAtLeastOneAgentToExport"));
        return;
      }

      setExportingSelected(true);
      try {
        const files = createAgentFolderPackageFiles(agentsToExport.map(serializeAgentConfig));
        const firstAgent = agentsToExport[0];
        const filename =
          agentsToExport.length === 1 && firstAgent
            ? createAgentFolderPackageFilename(getAgentLibraryDisplayName(firstAgent), "agent")
            : "marinara-agents.zip";
        const saveStatus = await downloadZipFile(files, filename);
        if (saveStatus === "saved")
          toast.success(
            localizeUi("ui.panels.agentspanel.exportedValue1AgentValue2", {
              value1: agentsToExport.length,
              value2: agentsToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            }),
          );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.panels.agentspanel.failedToExportAgents"));
      } finally {
        setExportingSelected(false);
      }
    },
    [localizeUi],
  );

  const handleExportSelectedAgents = useCallback(
    () => exportAgentsList(selectedAgents),
    [exportAgentsList, selectedAgents],
  );

  const handleDuplicateAgent = useCallback(
    async (agent: AgentConfigRow) => {
      if (!capabilityAgentRegistryReady || builtInAgentIds.has(agent.type) || packageIdByAgentType.has(agent.type))
        return;
      try {
        const created = await createAgent.mutateAsync(createDuplicateAgentInput(agent));
        const createdId = typeof created === "object" && created && "id" in created ? String(created.id) : null;
        toast.success(localizeUi("ui.panels.agentspanel.copiedValue1", { value1: getAgentLibraryDisplayName(agent) }));
        if (createdId) openAgentDetail(createdId);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.panels.agentspanel.failedToCopyAgent"));
      }
    },
    [builtInAgentIds, capabilityAgentRegistryReady, createAgent, openAgentDetail, localizeUi, packageIdByAgentType],
  );

  const handleDeleteSelectedAgents = useCallback(async () => {
    if (!capabilityAgentRegistryReady || selectedAgents.length === 0) return;

    const includesPackageAgents = selectedAgents.some((agent) => packageIdByAgentType.has(agent.type));

    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.panels.agentspanel.removeAgents"),
        message: localizeUi(
          includesPackageAgents
            ? "ui.panels.agentspanel.removeSelectedPackageAgents"
            : "ui.panels.agentspanel.removeSelectedAgents",
          { count: selectedAgents.length },
        ),
        confirmLabel: localizeUi("ui.panels.agentspanel.remove"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    const resources = new Map<string, AgentConfigRow[]>();
    for (const agent of selectedAgents) {
      const packageId = packageIdByAgentType.get(agent.type);
      const key = packageId ? `package:${packageId}` : `agent:${agent.id}`;
      resources.set(key, [...(resources.get(key) ?? []), agent]);
    }
    const operations = [...resources.entries()];
    const results = await Promise.allSettled(operations.map(([, agents]) => removeAgentResource(agents[0]!)));
    const failedIds = operations.flatMap(([, agents], index) =>
      results[index]?.status === "rejected" ? agents.map((agent) => agent.id) : [],
    );
    const removedCount = selectedAgents.length - failedIds.length;

    if (removedCount > 0) {
      toast.success(
        localizeUi("ui.panels.agentspanel.removedValue1AgentValue2", {
          value1: removedCount,
          value2: removedCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
    }
    if (failedIds.length > 0) {
      setSelectedAgentIds(new Set(failedIds));
      toast.error(
        localizeUi("ui.panels.agentspanel.failedToRemoveValue1AgentValue2", {
          value1: failedIds.length,
          value2: failedIds.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
      return;
    }

    exitSelectionMode();
  }, [
    capabilityAgentRegistryReady,
    exitSelectionMode,
    localizeUi,
    packageIdByAgentType,
    removeAgentResource,
    selectedAgents,
  ]);

  const prepareAgentEntries = useCallback(
    (entries: FolderPackageImportEntry[], source: "file" | "folder", skippedFunctionCount = 0) => {
      if (entries.length === 0) throw new Error("No agents found in file");

      const agents = entries
        .map((entry) => normalizeAgentImportEntry(entry.raw, entry.resolveTextFile))
        .filter((agent): agent is NormalizedAgentImport => agent !== null);
      if (agents.length === 0) throw new Error("No valid agents found in file");
      setApprovedImportCapabilities({});
      setPendingAgentImport({ agents, source, skippedFunctionCount });
    },
    [],
  );

  const handleApproveAgentImport = useCallback(async () => {
    if (!pendingAgentImport) return;
    let imported = 0;
    let usesDecisions = false;
    const failed: string[] = [];
    const failedAgents: NormalizedAgentImport[] = [];
    for (const candidate of pendingAgentImport.agents) {
      const { requestedCapabilities: _requestedCapabilities, ...agent } = candidate;
      try {
        await importAgent.mutateAsync({
          agent,
          source: pendingAgentImport.source,
          approvedCapabilities: approvedImportCapabilities[candidate.type] ?? [],
          acknowledgePermissions: true,
        });
        imported++;
        usesDecisions ||= containsDecisionStatements(agent);
      } catch (error) {
        failed.push(error instanceof Error ? error.message : `Failed to import ${candidate.name}`);
        failedAgents.push(candidate);
      }
    }

    void notifyDecisionImport(usesDecisions, localizeUi);
    if (imported > 0) {
      setAgentImportSuccess(
        `${localizeUi("settings.agentImports.import.success", { count: imported })}${
          pendingAgentImport.skippedFunctionCount > 0
            ? ` ${localizeUi("settings.agentImports.review.functionsSkipped", {
                count: pendingAgentImport.skippedFunctionCount,
              })}`
            : ""
        }`,
      );
    }
    if (failed.length > 0) {
      setAgentImportError(
        localizeUi("settings.agentImports.import.failed", {
          count: failed.length,
          error: failed[0],
        }),
      );
    }
    if (failed.length === 0) {
      setPendingAgentImport(null);
    } else {
      const failedAgentTypes = new Set(failedAgents.map((agent) => agent.type));
      setApprovedImportCapabilities((current) =>
        Object.fromEntries(Object.entries(current).filter(([type]) => failedAgentTypes.has(type))),
      );
      setPendingAgentImport({
        ...pendingAgentImport,
        agents: failedAgents,
        skippedFunctionCount: 0,
      });
    }
  }, [approvedImportCapabilities, importAgent, localizeUi, pendingAgentImport]);

  const toggleApprovedImportCapability = useCallback((agentType: string, capability: CustomAgentCapability) => {
    setApprovedImportCapabilities((current) => {
      const selected = new Set(current[agentType] ?? []);
      if (selected.has(capability)) selected.delete(capability);
      else selected.add(capability);
      return { ...current, [agentType]: Array.from(selected) };
    });
  }, []);

  const processRulesetFilesRef = useRef<(files: File[]) => Promise<void>>(async () => undefined);

  const processAgentFiles = useCallback(
    async (files: File[]): Promise<ImportFileResult[] | void> => {
      setAgentImportError(null);
      setAgentImportSuccess(null);
      if (files.length === 0) return;
      if (!agentImportsEnabled) {
        setAgentImportError(agentImportsDisabledHelp);
        return [{ filename: files[0]!.name, success: false, message: agentImportsDisabledHelp }];
      }

      setAgentImportLoading(true);
      try {
        const allAgents: FolderPackageImportEntry[] = [];
        let totalSkippedFunctions = 0;
        const errors: ImportFileResult[] = [];
        const rulesetFiles: File[] = [];

        for (const file of files) {
          try {
            if (!isZipFile(file)) {
              const parsed = JSON.parse(await file.text());
              if (
                isRulesetPackageFile(parsed) ||
                isRulesetLocalePackFile(parsed) ||
                parseRulesetDefinition(parsed).ok
              ) {
                rulesetFiles.push(file);
                continue;
              }
              const entries = getAgentImportEntries(parsed).map((raw): FolderPackageImportEntry => ({
                raw,
                path: file.name,
                basePath: "",
                resolveTextFile: () => null,
              }));
              if (entries.length === 0) {
                errors.push({
                  filename: file.name,
                  success: false,
                  message: localizeUi("ui.panels.agentspanel.noAgentsFound"),
                });
                continue;
              }
              allAgents.push(...entries);
              totalSkippedFunctions += getFolderImportEntries(parsed, ["functions", "customTools", "tools"]).length;
              continue;
            }

            const zipFiles = await readTextFilesFromZip(file);
            const agents = collectFolderPackageEntries(zipFiles, {
              rootFilenames: ["marinara-agents.json", "marinara-agent.json"],
              collectionKeys: ["agents"],
            });
            if (agents.length === 0) {
              errors.push({
                filename: file.name,
                success: false,
                message: localizeUi("ui.panels.agentspanel.noAgentsFound"),
              });
              continue;
            }
            const functions = collectFolderPackageEntries(zipFiles, {
              rootFilenames: ["marinara-agents.json", "marinara-agent.json", "marinara-functions.json"],
              collectionKeys: ["functions", "customTools", "tools"],
            });
            allAgents.push(...agents);
            totalSkippedFunctions += countSkippedAgentImportFunctions(agents, functions);
          } catch (error) {
            const message = isZipFile(file)
              ? formatZipReadError(error, localizeUi)
              : error instanceof Error
                ? error.message
                : localizeUi("ui.modals.importcharactermodal.importFailed");
            errors.push({ filename: file.name, success: false, message });
          }
        }

        if (rulesetFiles.length > 0 && allAgents.length === 0 && errors.length === 0) {
          setAgentImportModalOpen(false);
          await processRulesetFilesRef.current(rulesetFiles);
          return;
        }

        if (rulesetFiles.length > 0) {
          errors.push({
            filename: rulesetFiles.map((file) => file.name).join(", "),
            success: false,
            message: localizeUi("ui.panels.agentspanel.rulesetMixedSkipped", { count: rulesetFiles.length }),
          });
        }

        const hasValidAgent = allAgents.some((entry) => Boolean(normalizeAgentImportEntry(entry.raw)));
        if (hasValidAgent) {
          setAgentImportModalOpen(false);
          prepareAgentEntries(allAgents, "file", totalSkippedFunctions);
          if (errors.length > 0) {
            setAgentImportError(errors.map((err) => `${err.filename}: ${err.message}`).join(" "));
          }
          return;
        }

        if (errors.length === 0) {
          errors.push({
            filename: files[0]!.name,
            success: false,
            message: localizeUi("ui.panels.agentspanel.noValidAgentsFound"),
          });
        }
        return errors;
      } finally {
        setAgentImportLoading(false);
      }
    },
    [agentImportsDisabledHelp, agentImportsEnabled, localizeUi, prepareAgentEntries],
  );

  const handleImportAgents = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      if (files.length === 0) return;
      const results = await processAgentFiles(files);
      if (results && results[0] && !results[0].success) {
        setAgentImportError(results[0].message);
      }
    },
    [processAgentFiles],
  );

  const handleImportAgentFolder = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      setAgentImportError(null);
      setAgentImportSuccess(null);
      if (!agentImportsEnabled) {
        setAgentImportError(agentImportsDisabledHelp);
        event.target.value = "";
        return;
      }
      try {
        const files = await readTextFilesFromFileList(event.target.files);
        const entries = collectFolderPackageEntries(files, {
          rootFilenames: ["marinara-agents.json", "marinara-agent.json"],
          collectionKeys: ["agents"],
        });
        const functionEntries = collectFolderPackageEntries(files, {
          rootFilenames: ["marinara-agents.json", "marinara-agent.json", "marinara-functions.json"],
          collectionKeys: ["functions", "customTools", "tools"],
        });
        const skippedFunctionCount = countSkippedAgentImportFunctions(entries, functionEntries);
        prepareAgentEntries(entries, "folder", skippedFunctionCount);
      } catch (error) {
        setAgentImportError(error instanceof Error ? error.message : "Failed to import agents");
      }
      event.target.value = "";
    },
    [agentImportsDisabledHelp, agentImportsEnabled, prepareAgentEntries],
  );

  // A ruleset is parsed with the SAME shared parser the server stores it through, so a file that
  // cannot work is refused here, with the author's own issues, before anything is sent.
  const processRulesetFiles = useCallback(
    async (files: File[]) => {
      setAgentImportError(null);
      setAgentImportSuccess(null);
      if (!files.length) return;
      if (!agentImportsEnabled) {
        setAgentImportError(agentImportsDisabledHelp);
        return;
      }
      // One ruleset, with the language packs (1.811) published beside its package file if any were picked.
      const picked: Array<{ file: File; text: string; document: unknown }> = [];
      for (const file of files) {
        if (file.size > RULESET_PACKAGE_FILE_MAX_BYTES) {
          setAgentImportError(
            localizeUi("game.ruleset.import.packageTooLarge", {
              limit: RULESET_PACKAGE_FILE_MAX_BYTES / 1024 / 1024,
            }),
          );
          return;
        }
        let text: string;
        try {
          text = await file.text();
        } catch {
          setAgentImportError(localizeUi("game.ruleset.import.unreadable"));
          return;
        }
        try {
          picked.push({ file, text, document: JSON.parse(text) });
        } catch {
          setAgentImportError(localizeUi("game.ruleset.import.notJson"));
          return;
        }
      }
      const packFiles = picked.filter((each) => isRulesetLocalePackFile(each.document));
      const rulesetFiles = picked.filter((each) => !isRulesetLocalePackFile(each.document));
      if (rulesetFiles.length > 1) {
        setAgentImportError(localizeUi("game.ruleset.import.oneAtATime"));
        return;
      }
      const main = rulesetFiles[0];
      // A pack translates a package; on its own, or beside a ruleset file with no package, it has nothing to attach to.
      if (!main || (packFiles.length && !isRulesetPackageFile(main.document))) {
        setAgentImportError(localizeUi("game.ruleset.import.packNeedsPackage"));
        return;
      }
      const oversized = packFiles.find((each) => each.file.size > RULESET_LOCALE_MAX_BYTES);
      if (oversized) {
        setAgentImportError(
          localizeUi("game.ruleset.import.packTooLarge", {
            name: oversized.file.name,
            limit: RULESET_LOCALE_MAX_BYTES / 1024 / 1024,
          }),
        );
        return;
      }
      const { file, text, document } = main;
      // A package file (`.ruleset.json`, with its catalog files) is read by the Engine, keeping nothing,
      // and reviewed like a ruleset file.
      if (isRulesetPackageFile(document)) {
        const packageFile = document as Record<string, unknown>;
        const packs = rulesetPacksForPage(
          packFiles.map((each) => ({ name: each.file.name, document: each.document as Record<string, unknown> })),
        );
        try {
          const read = await readRulesetPackage(packageFile, packs);
          const parsed = parseRulesetDefinition(JSON.parse(read.ruleset ?? ""));
          if (!parsed.ok) throw new Error(parsed.issues.slice(0, 3).join("; "));
          setRulesetImportFailure(null);
          setPendingRulesetImport({
            definition: parsed.definition,
            rulesetId: read.rulesetId,
            text: read.ruleset ?? "",
            packageFile,
            catalogs: read.catalogs,
            packs,
            packsOtherLanguage: packFiles.length > 0 && packs.length === 0,
          });
        } catch (error) {
          setAgentImportError(
            localizeUi("game.ruleset.import.invalid", {
              issues: error instanceof Error ? error.message : localizeUi("game.ruleset.import.failed"),
            }),
          );
        }
        return;
      }
      if (file.size > RULESET_MAX_BYTES) {
        setAgentImportError(
          localizeUi("game.ruleset.import.tooLarge", { limit: Math.round(RULESET_MAX_BYTES / 1024) }),
        );
        return;
      }
      const parsed = parseRulesetDefinition(document);
      if (!parsed.ok) {
        setAgentImportError(
          localizeUi("game.ruleset.import.invalid", { issues: parsed.issues.slice(0, 3).join("; ") }),
        );
        return;
      }
      try {
        setRulesetImportFailure(null);
        setPendingRulesetImport({
          definition: parsed.definition,
          rulesetId: communityRulesetId(RULESET_LOCAL_NAMESPACE, parsed.definition.id),
          text,
        });
      } catch {
        setAgentImportError(localizeUi("game.ruleset.import.unusableId", { id: parsed.definition.id }));
      }
    },
    [agentImportsDisabledHelp, agentImportsEnabled, localizeUi],
  );
  processRulesetFilesRef.current = processRulesetFiles;

  const handleRulesetFileSelected = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      await processRulesetFiles(files);
    },
    [processRulesetFiles],
  );

  const handleConfirmRulesetImport = useCallback(async () => {
    const pending = pendingRulesetImport;
    if (!pending) return;
    setAgentImportError(null);
    setAgentImportSuccess(null);
    setRulesetImportFailure(null);
    try {
      const result = pending.packageFile
        ? await importRulesetPackage.mutateAsync({ file: pending.packageFile, packs: pending.packs })
        : await importRuleset.mutateAsync(pending.text);
      setPendingRulesetImport(null);
      // The same version again, now with its language pack: the pack is what changed.
      const translated =
        result.status === "unchanged" && !!pending.packs?.length && "locales" in result && !!result.locales?.length;
      const imported = localizeUi(
        result.status === "added"
          ? "game.ruleset.import.added"
          : translated
            ? "game.ruleset.import.translationAdded"
            : "game.ruleset.import.unchanged",
        { name: pending.definition.name, version: result.version },
      );
      setAgentImportSuccess(
        pending.packsOtherLanguage ? `${imported} ${localizeUi("game.ruleset.import.packOtherLanguage")}` : imported,
      );
    } catch (error) {
      // The server's refusals are already sentences the author can act on, version conflicts
      // included. The review stays open with the reason in it, so a network hiccup can be retried
      // without picking the file again.
      setRulesetImportFailure(error instanceof Error ? error.message : localizeUi("game.ruleset.import.failed"));
    }
  }, [importRuleset, importRulesetPackage, localizeUi, pendingRulesetImport]);

  const confirmAndRemoveRuleset = useCallback(
    async (rulesetId: string, name: string) => {
      const confirmed = await showConfirmDialog({
        title: localizeUi("game.ruleset.remove.title", { name }),
        message: localizeUi("game.ruleset.remove.message"),
        confirmLabel: localizeUi("game.ruleset.remove.confirm"),
        tone: "destructive",
      });
      if (!confirmed) return;
      const remove = async (force: boolean) => {
        await removeRuleset.mutateAsync({ rulesetId, force });
        toast.success(localizeUi("game.ruleset.remove.done", { name }));
      };
      try {
        await remove(false);
      } catch (error) {
        // Games already playing on it are the one refusal with a way forward, so it asks again
        // naming how many rather than failing.
        const inUse =
          error instanceof ApiError && isJsonRecord(error.payload) && error.payload.code === "ruleset_in_use"
            ? Number(error.payload.games) || 0
            : null;
        if (inUse === null) {
          toast.error(error instanceof Error ? error.message : localizeUi("game.ruleset.remove.failed"));
          return;
        }
        const forced = await showConfirmDialog({
          title: localizeUi("game.ruleset.remove.title", { name }),
          message: localizeUi("game.ruleset.remove.inUseMessage", { count: inUse }),
          confirmLabel: localizeUi("game.ruleset.remove.confirm"),
          tone: "destructive",
        });
        if (!forced) return;
        try {
          await remove(true);
        } catch (retryError) {
          toast.error(retryError instanceof Error ? retryError.message : localizeUi("game.ruleset.remove.failed"));
        }
      }
    },
    [localizeUi, removeRuleset],
  );

  const handlePickAgentImage = useCallback((agentIdOrType: string) => {
    imageTargetAgentIdRef.current = agentIdOrType;
    if (agentImageInputRef.current) {
      agentImageInputRef.current.value = "";
      agentImageInputRef.current.click();
    }
  }, []);

  const renderFolderAgentCard = useCallback(
    (agent: AgentConfigRow) => {
      const builtInMeta = availableBuiltInAgents.find((entry) => entry.id === agent.type);
      const custom = !builtInMeta;
      return renderAgentCard({
        needs: agentModelNeed(agent.type, agent.settings),
        modelSummary: modelSummaryById.get(custom ? agent.id : agent.type),
        localizeUi,
        id: agent.id,
        type: agent.type,
        name: getAgentLibraryDisplayName(agent),
        description: catalogTaglineByAgentId.get(agent.type) ?? agent.description,
        inChat: activeChat ? isInActiveChat({ id: agent.id, type: agent.type }) : undefined,
        onRemoveFromChat: () =>
          void removeFromActiveChat({ id: agent.id, type: agent.type, name: getAgentLibraryDisplayName(agent) }),
        imagePath: agent.imagePath || (builtInMeta ? catalogArtworkByAgentId.get(agent.type) : null) || null,
        storeLogo: !agent.imagePath,
        custom,
        openAgentDetail,
        onDuplicate: custom && capabilityAgentRegistryReady ? () => void handleDuplicateAgent(agent) : undefined,
        onImagePick: () => handlePickAgentImage(custom ? agent.id : agent.type),
        selectionMode,
        selected: selectedAgentIds.has(agent.id),
        onToggleSelected: () => toggleAgentSelection(agent.id),
        isDragging: draggedAgentId === agent.id,
        onDragStart: (event) => {
          const ids = getDraggedAgentIds(agent.id);
          const agentTypes = getDraggedAgentTypes(agent.id);
          setDraggedAgentId(agent.id);
          event.dataTransfer.effectAllowed = "copyMove";
          event.dataTransfer.setData("application/x-marinara-agent-ids", JSON.stringify(ids));
          event.dataTransfer.setData("text/plain", agent.id);
          writeChatResourceDragPayload(event.dataTransfer, {
            version: 1,
            kind: "agent",
            ids: agentTypes,
            label:
              ids.length === 1
                ? getAgentLibraryDisplayName(agent)
                : localizeUi("ui.chat.chatresourcedropoverlay.agentCount", { count: ids.length }),
          });
        },
        onDragEnd: () => {
          setDraggedAgentId(null);
          clearActiveChatResourceDrag();
        },
        onTouchStart: (event) =>
          startAgentTouchDrag(event, agent.id, {
            sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="agent"]'),
            chatResourcePayload: {
              version: 1,
              kind: "agent",
              ids: getDraggedAgentTypes(agent.id),
              label:
                getDraggedAgentIds(agent.id).length === 1
                  ? getAgentLibraryDisplayName(agent)
                  : localizeUi("ui.chat.chatresourcedropoverlay.agentCount", {
                      count: getDraggedAgentIds(agent.id).length,
                    }),
            },
          }),
        nativeDragEnabled: nativeAgentDragEnabled,
        touchSafeDragMode: touchSafeAgentDragMode,
        suppressClickRef: suppressAgentClickRef,
        onDelete: custom && capabilityAgentRegistryReady ? () => void confirmAndRemoveAgent(agent) : undefined,
      });
    },
    [
      activeChat,
      availableBuiltInAgents,
      catalogArtworkByAgentId,
      catalogTaglineByAgentId,
      isInActiveChat,
      removeFromActiveChat,
      capabilityAgentRegistryReady,
      confirmAndRemoveAgent,
      draggedAgentId,
      getDraggedAgentIds,
      getDraggedAgentTypes,
      handlePickAgentImage,
      handleDuplicateAgent,
      modelSummaryById,
      nativeAgentDragEnabled,
      openAgentDetail,
      startAgentTouchDrag,
      selectedAgentIds,
      selectionMode,
      touchSafeAgentDragMode,
      toggleAgentSelection,
      localizeUi,
    ],
  );

  const handleAgentImageSelected = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const agentId = imageTargetAgentIdRef.current;
      if (!file || !agentId) return;

      if (!file.type.startsWith("image/")) {
        imageTargetAgentIdRef.current = null;
        toast.error(localizeUi("ui.panels.agentspanel.chooseAnImageFileForTheAgentPicture"));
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
          await uploadAgentImage.mutateAsync({ id: agentId, image });
          toast.success(localizeUi("ui.panels.agentspanel.agentPictureUpdated"));
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : localizeUi("ui.panels.agentspanel.failedToUploadAgentPicture"),
          );
        } finally {
          imageTargetAgentIdRef.current = null;
        }
      };
      reader.onerror = () => {
        imageTargetAgentIdRef.current = null;
        toast.error(localizeUi("ui.panels.agentspanel.couldNotReadThatImage"));
      };
      reader.readAsDataURL(file);
    },
    [uploadAgentImage, localizeUi],
  );

  // A folder, its subfolders inside its content above its agents, and theirs in turn (#10402).
  const renderAgentFolder = (folder: LibraryFolder): ReactNode => {
    const isVisibleAgent = (id: string) => {
      const agent = selectableAgentById.get(id);
      return agent ? matchesAgentFilters(getAgentFilterData(agent)) : false;
    };
    // The agents of the folder and its subfolders: those shown while filtering, otherwise all it holds.
    const subtreeIds = new Set(
      [...agentFolderTree.subtreeOf(folder.id)].flatMap(
        (id) => agentFolders.find((entry) => entry.id === id)?.itemIds ?? [],
      ),
    );
    const matches = [...subtreeIds].filter(isVisibleAgent).length;
    if (agentFilterActive && matches === 0) return null;
    const folderCount = agentFilterActive ? matches : subtreeIds.size;
    const subfolders = agentFolderTree.childrenOf(folder.id);
    const isEditing = editingFolderId === folder.id;
    const folderAgents = manualOrder.orderItems(
      sortBasicPanelItems(
        folder.itemIds
          .map((id) => selectableAgentById.get(id))
          .filter((agent): agent is AgentConfigRow => Boolean(agent))
          .filter((agent) => matchesAgentFilters(getAgentFilterData(agent))),
        sort,
        (agent) => agent.name,
        (agent) => agent.createdAt || agent.updatedAt,
      ),
    );
    const isExpanded = (agentFilterActive && matches > 0) || folderExpansion.isExpanded(folder.id);
    return (
      <div
        key={folder.id}
        {...folderDrag.bind(folder.id)}
        data-agent-folder-id={folder.id}
        onDragOver={(event) => {
          if (draggedAgentId) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const payload = event.dataTransfer.getData("application/x-marinara-agent-ids");
          handleAgentDrop(folder.id, payload ? (JSON.parse(payload) as string[]) : undefined);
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
                className="w-full rounded bg-transparent px-1 py-0.5 text-xs font-medium outline-none ring-1 ring-[var(--border)]"
              />
            ) : (
              <div className="truncate text-xs font-medium text-[var(--muted-foreground)]">{folder.name}</div>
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
            {agentFolderTree.depthOf(folder.id) < MAX_FOLDER_DEPTH - 1 && (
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
          {subfolders.map(renderAgentFolder)}
          {folderAgents.length === 0
            ? subfolders.length === 0 && (
                <p className="py-2 text-[0.625rem] italic text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.agentspanel.dropAgentsHere")}
                </p>
              )
            : folderAgents.map((agent) => renderFolderAgentCard(agent))}
        </SmoothFolderContent>
      </div>
    );
  };

  return (
    <div className="flex min-h-full flex-col gap-2 p-3">
      <input
        ref={agentImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAgentImageSelected}
      />
      <input
        ref={agentImportInputRef}
        type="file"
        accept="application/json,application/zip,.json,.zip"
        className="hidden"
        onChange={handleImportAgents}
      />
      <input
        ref={agentFolderImportInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleImportAgentFolder}
        webkitdirectory=""
      />
      <input
        ref={rulesetImportInputRef}
        type="file"
        // By extension only: the Agent import input beside this one is the panel's JSON-typed input.
        // A ruleset comes as its file, or as a package file (`.ruleset.json`) with its catalog files.
        accept=".ruleset.json,.json"
        // With its language packs (`<id>-<version>.<lang>.json`), when the ruleset has them.
        multiple
        className="hidden"
        onChange={(event) => void handleRulesetFileSelected(event)}
      />

      <LibraryToolbar
        tone="agents"
        library={{
          download: {
            label: localizeUi("ui.agents.agentcatalogview.downloadAgents"),
            icon: Store,
            onClick: () => openAgentCatalog(),
            badge:
              organizerUpdateCount > 0
                ? localizeUi("ui.panels.agentspanel.updateCount", { count: organizerUpdateCount })
                : undefined,
          },
        }}
        create={{
          label: localizeUi("ui.panels.agentspanel.createAgent"),
          title: localizeUi("ui.lorebooks.lorebookassignmentsection.new"),
          onClick: handleCreateAgent,
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.agentsTitle"),
          title: localizeUi("ui.modals.importExport.agentsTitle"),
          unified: true,
          onClick: () => setAgentImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: selectionMode
            ? localizeUi("ui.panels.agentspanel.exitAgentSelectionMode")
            : localizeUi("ui.panels.agentspanel.selectAgents"),
          title: localizeUi("ui.panels.agentspanel.selectAgents"),
          disabled: selectableAgents.length === 0,
          onToggle: () => {
            if (selectionMode) exitSelectionMode();
            else setSelectionMode(true);
          },
        }}
        search={{ value: agentSearch, placeholder: localizeUi("search.panels.agents"), onChange: setAgentSearch }}
        sort={{
          value: manualOrder.active || folderDrag.active ? "custom" : sort,
          label: localizeUi("ui.panels.agentspanel.sortAgents"),
          onChange: (value) => {
            manualOrder.setActive(value === "custom");
            folderDrag.setActive(value === "custom");
            if (value !== "custom") setSort(value as ResourcePanelSort);
          },
        }}
        moreActions={{
          items: [
            {
              label: localizeUi("ui.panels.agentspanel.exportAllAgents"),
              icon: <Upload size="0.75rem" />,
              disabled: exportingSelected || selectableAgents.length === 0,
              onSelect: () => void exportAgentsList(selectableAgents),
            },
            ...buildFolderCollapseActions(localizeUi, {
              hasFolders: agentFolders.length > 0,
              allCollapsed: folderExpansion.allCollapsed,
              allExpanded: folderExpansion.allExpanded,
              forcedOpen: agentFilterActive,
              onFoldAll: folderExpansion.foldAll,
              onOpenAll: folderExpansion.openAll,
            }),
          ],
        }}
        folder={{
          label: localizeUi("ui.panels.backgroundpicker.newFolder"),
          onCreate: () => void handleCreateFolder(),
          helper:
            agentFolders.length > 0
              ? localizeUi("ui.panels.agentspanel.dragAndDropAgentsToFoldersDoubleClickOr")
              : undefined,
        }}
      >
        {hasInstalledAgents && <AgentModeFilter value={agentModeFilter} onChange={setAgentModeFilter} />}
      </LibraryToolbar>

      {agentImportError && (
        <div role="alert" className="rounded-lg bg-red-500/10 px-2 py-1.5 text-xs text-red-500">
          {agentImportError}
        </div>
      )}
      {agentImportSuccess && (
        <div role="status" className="rounded-lg bg-emerald-500/10 px-2 py-1.5 text-xs text-emerald-500">
          {agentImportSuccess}
        </div>
      )}

      {!isLoading && !rulesetsLoading && !hasInstalledAgents && installedRulesets.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-10 text-center">
          <span className="mari-panel-gradient-surface mari-panel-gradient--agents flex h-12 w-12 items-center justify-center rounded-2xl">
            <Sparkles size="1.25rem" />
          </span>
          <p className="max-w-[16rem] text-sm font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.agentspanel.noAgentsInstalledYetClickDownloadAgentsToAdd")}
          </p>
        </div>
      )}

      {isLoading && (
        <div className="mari-chrome-text-muted py-4 text-center text-xs">
          {localizeUi("ui.characters.characterlibraryview.loading")}
        </div>
      )}

      {/* With no agents installed the search still filters rulesets, so say so when none match. */}
      {(hasInstalledAgents
        ? agentFilterActive && !hasVisibleAgents
        : agentSearchActive && installedRulesets.length > 0 && visibleRulesets.length === 0) && (
        <p className="mari-chrome-text-muted px-1 py-2 text-[0.625rem]">
          {localizeUi(hasInstalledAgents ? "ui.panels.agentspanel.noAgentsMatchFilters" : "search.panels.noMatches")}
        </p>
      )}

      {(hasInstalledAgents || agentFolders.length > 0) && (
        <div className="flex flex-col gap-1.5">
          {draggedAgentId && (
            <div
              data-agent-folder-root
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }}
              onDrop={(event) => {
                event.preventDefault();
                const payload = event.dataTransfer.getData("application/x-marinara-agent-ids");
                handleAgentDrop(null, payload ? (JSON.parse(payload) as string[]) : undefined);
              }}
              className="rounded-xl border border-dashed border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-3 py-2 text-[0.625rem] text-[var(--marinara-chat-chrome-button-text-active)]"
            >
              {localizeUi("ui.panels.agentspanel.dropHereToMoveOutOfFolder")}
            </div>
          )}
          {agentFolderTree.roots.map(renderAgentFolder)}
        </div>
      )}

      {hasInstalledAgents &&
        agentCategorySections.map((section) => {
          const visibleAgents = manualOrder.orderItems(
            sortBasicPanelItems(
              section.agents,
              sort,
              (agent) => agent.name,
              (agent) => agent.createdAt || agent.updatedAt,
            ),
          );
          if (visibleAgents.length === 0) return null;
          return (
            <PanelSection
              key={section.key}
              title={localizeUi("ui.panels.agentspanel.groupTitle", {
                title: section.title,
                count: visibleAgents.length,
              })}
              icon={section.icon}
            >
              {section.hint && (
                <p className="mari-chrome-text-muted truncate px-1 pb-1 text-[0.625rem]">{section.hint}</p>
              )}
              <div className={listColumns ? AGENT_CARD_GRID_CLASS : "contents"}>
                {visibleAgents.map((agent) => {
                  const sourceAgent = createBuiltInAgentConfigRow(agent, configByType.get(agent.id));
                  return renderAgentCard({
                    needs: agentModelNeed(agent.id, sourceAgent.settings),
                    modelSummary: modelSummaryById.get(agent.id),
                    localizeUi,
                    id: agent.id,
                    type: agent.id,
                    name: agent.name,
                    description: catalogTaglineByAgentId.get(agent.id) ?? agent.description,
                    inChat: activeChat ? isInActiveChat({ id: agent.id, type: agent.id }) : undefined,
                    onRemoveFromChat: () =>
                      void removeFromActiveChat({ id: agent.id, type: agent.id, name: agent.name }),
                    imagePath: sourceAgent.imagePath || catalogArtworkByAgentId.get(agent.id) || null,
                    storeLogo: !sourceAgent.imagePath,
                    custom: false,
                    openAgentDetail,
                    onImagePick: () => handlePickAgentImage(agent.id),
                    selectionMode,
                    selected: selectedAgentIds.has(agent.id),
                    onToggleSelected: () => toggleAgentSelection(agent.id),
                    isDragging: draggedAgentId === agent.id,
                    onDragStart: (event) => {
                      const ids = getDraggedAgentIds(agent.id);
                      const agentTypes = getDraggedAgentTypes(agent.id);
                      setDraggedAgentId(agent.id);
                      event.dataTransfer.effectAllowed = "copyMove";
                      event.dataTransfer.setData("application/x-marinara-agent-ids", JSON.stringify(ids));
                      event.dataTransfer.setData("text/plain", agent.id);
                      writeChatResourceDragPayload(event.dataTransfer, {
                        version: 1,
                        kind: "agent",
                        ids: agentTypes,
                        label:
                          ids.length === 1
                            ? agent.name
                            : localizeUi("ui.chat.chatresourcedropoverlay.agentCount", { count: ids.length }),
                      });
                    },
                    onDragEnd: () => {
                      setDraggedAgentId(null);
                      clearActiveChatResourceDrag();
                    },
                    onTouchStart: (event) =>
                      startAgentTouchDrag(event, agent.id, {
                        sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="agent"]'),
                        chatResourcePayload: {
                          version: 1,
                          kind: "agent",
                          ids: getDraggedAgentTypes(agent.id),
                          label:
                            getDraggedAgentIds(agent.id).length === 1
                              ? agent.name
                              : localizeUi("ui.chat.chatresourcedropoverlay.agentCount", {
                                  count: getDraggedAgentIds(agent.id).length,
                                }),
                        },
                      }),
                    nativeDragEnabled: nativeAgentDragEnabled,
                    touchSafeDragMode: touchSafeAgentDragMode,
                    suppressClickRef: suppressAgentClickRef,
                  });
                })}
              </div>
            </PanelSection>
          );
        })}

      {hasInstalledAgents && (visibleCustomAgents.length > 0 || !agentFilterActive) && (
        <PanelSection title={localizeUi("ui.panels.agentspanel.customAgents")} icon={<Sparkles size="0.8125rem" />}>
          {visibleCustomAgents.length === 0 ? (
            <p className="mari-chrome-text-muted px-1 py-2 text-[0.625rem]">
              {localizeUi("ui.panels.agentspanel.noCustomAgentsYet")}
            </p>
          ) : (
            <PanelVirtualList
              listKey="agents:custom"
              count={visibleCustomAgents.length}
              columns={listColumns}
              getItemKey={(index) => visibleCustomAgents[index]!.id}
              estimateSize={96}
              gap={4}
              pinnedIndex={(() => {
                const i = visibleCustomAgents.findIndex((agent) => agent.id === draggedAgentId);
                return i >= 0 ? i : undefined;
              })()}
              renderRow={(index) => {
                const agent = visibleCustomAgents[index]!;
                return renderAgentCard({
                  needs: agentModelNeed(agent.type, agent.settings),
                  modelSummary: modelSummaryById.get(agent.id),
                  localizeUi,
                  id: agent.id,
                  type: agent.type,
                  name: agent.name,
                  description: catalogTaglineByAgentId.get(agent.type) ?? agent.description,
                  inChat: activeChat ? isInActiveChat({ id: agent.id, type: agent.type }) : undefined,
                  onRemoveFromChat: () =>
                    void removeFromActiveChat({ id: agent.id, type: agent.type, name: agent.name }),
                  imagePath: agent.imagePath ?? null,
                  custom: true,
                  openAgentDetail,
                  onDuplicate: capabilityAgentRegistryReady ? () => void handleDuplicateAgent(agent) : undefined,
                  onImagePick: () => handlePickAgentImage(agent.id),
                  selectionMode,
                  selected: selectedAgentIds.has(agent.id),
                  onToggleSelected: () => toggleAgentSelection(agent.id),
                  isDragging: draggedAgentId === agent.id,
                  onDragStart: (event) => {
                    const ids = getDraggedAgentIds(agent.id);
                    const agentTypes = getDraggedAgentTypes(agent.id);
                    setDraggedAgentId(agent.id);
                    event.dataTransfer.effectAllowed = "copyMove";
                    event.dataTransfer.setData("application/x-marinara-agent-ids", JSON.stringify(ids));
                    event.dataTransfer.setData("text/plain", agent.id);
                    writeChatResourceDragPayload(event.dataTransfer, {
                      version: 1,
                      kind: "agent",
                      ids: agentTypes,
                      label:
                        ids.length === 1
                          ? agent.name
                          : localizeUi("ui.chat.chatresourcedropoverlay.agentCount", { count: ids.length }),
                    });
                  },
                  onDragEnd: () => {
                    setDraggedAgentId(null);
                    clearActiveChatResourceDrag();
                  },
                  onTouchStart: (event) =>
                    startAgentTouchDrag(event, agent.id, {
                      sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="agent"]'),
                      chatResourcePayload: {
                        version: 1,
                        kind: "agent",
                        ids: getDraggedAgentTypes(agent.id),
                        label:
                          getDraggedAgentIds(agent.id).length === 1
                            ? agent.name
                            : localizeUi("ui.chat.chatresourcedropoverlay.agentCount", {
                                count: getDraggedAgentIds(agent.id).length,
                              }),
                      },
                    }),
                  nativeDragEnabled: nativeAgentDragEnabled,
                  touchSafeDragMode: touchSafeAgentDragMode,
                  suppressClickRef: suppressAgentClickRef,
                  onDelete: capabilityAgentRegistryReady ? () => void confirmAndRemoveAgent(agent) : undefined,
                });
              }}
            />
          )}
        </PanelSection>
      )}

      {hasInstalledAgents && (capabilityCatalog?.packages.length ?? 0) > 0 && (
        <button
          type="button"
          onClick={() => openAgentCatalog()}
          className="mari-chrome-text-muted border-t border-[var(--border)] px-1 pt-3 text-left text-[0.6875rem] hover:text-[var(--foreground)]"
        >
          {localizeUi("ui.panels.agentspanel.browseOrganizer", { count: capabilityCatalog?.packages.length ?? 0 })}
        </button>
      )}

      {visibleRulesets.length > 0 && (
        <PanelSection title={localizeUi("ui.panels.agentspanel.rules")} icon={<Dices size="0.8125rem" />}>
          {visibleRulesets.map(({ definition, packageId, source, versions }) => {
            // An imported ruleset says where it came from and which versions are stored, because
            // removing it takes every one of them and a game plays on the exact version it pinned.
            const repository = source ? rulesetRepositoryLabel(source) : null;
            return (
              <div
                key={definition.id}
                className="group relative flex items-center gap-2.5 rounded-xl p-2 transition-all hover:bg-[var(--sidebar-accent)]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--secondary)] text-[var(--muted-foreground)]">
                  <Dices size="1rem" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{definition.name}</div>
                  <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)] line-clamp-2">
                    {definition.coverage.summary}
                  </div>
                  <div className="mt-1 text-[0.5625rem] uppercase text-[var(--muted-foreground)]/80">
                    {source
                      ? localizeUi("game.ruleset.panel.importedVersions", {
                          source: repository ?? localizeUi("game.ruleset.panel.importedFile"),
                          versions: (versions ?? [definition.version]).join(", "),
                        })
                      : localizeUi("ui.panels.agentspanel.rulesetVersion", { version: definition.version })}
                  </div>
                </div>
                {source ? (
                  <button
                    className="mari-chrome-control mari-chrome-control--small shrink-0 p-1.5"
                    title={localizeUi("game.ruleset.remove.confirm")}
                    aria-label={localizeUi("game.ruleset.remove.label", { name: definition.name })}
                    onClick={() => void confirmAndRemoveRuleset(definition.id, definition.name)}
                  >
                    <Trash2 size="0.75rem" />
                  </button>
                ) : (
                  packageId && (
                    <button
                      className="mari-chrome-control mari-chrome-control--small shrink-0 p-1.5"
                      title={localizeUi("ui.agents.agentcatalogview.uninstall")}
                      aria-label={localizeUi("ui.panels.agentspanel.uninstallRuleset", { name: definition.name })}
                      onClick={() => void confirmAndUninstallRuleset(packageId, definition.name)}
                    >
                      <Trash2 size="0.75rem" />
                    </button>
                  )
                )}
              </div>
            );
          })}
        </PanelSection>
      )}

      <TilePacksSection />

      {selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedAgents.length}
          allSelected={selectableAgents.length > 0 && selectableAgents.every((agent) => selectedAgentIds.has(agent.id))}
          onToggleSelectAll={() => {
            if (selectableAgents.length > 0 && selectableAgents.every((agent) => selectedAgentIds.has(agent.id))) {
              setSelectedAgentIds(new Set());
            } else {
              setSelectedAgentIds(new Set(selectableAgents.map((agent) => agent.id)));
            }
          }}
          extraAction={
            <button
              type="button"
              onClick={() => void handleMoveSelected()}
              disabled={selectedAgents.length === 0 || agentFolders.length === 0 || movingSelected}
              className="mari-chrome-control flex-1 px-3 py-2 text-xs"
              title={localizeUi("lorebook.editor.batch.move")}
            >
              <FolderInput size="0.75rem" />
              {localizeUi("lorebook.editor.batch.move")}
            </button>
          }
          onExport={() => void handleExportSelectedAgents()}
          onDelete={handleDeleteSelectedAgents}
          onDone={exitSelectionMode}
          deleteDisabled={!capabilityAgentRegistryReady}
          exporting={exportingSelected}
        />
      )}

      <ImportExportModal
        open={agentImportExportOpen}
        onClose={() => setAgentImportExportOpen(false)}
        title={localizeUi("ui.modals.importExport.agentsTitle")}
        importDescription={localizeUi("ui.modals.importExport.agentsImportDescription")}
        exportDescription={localizeUi("ui.modals.importExport.agentsExportDescription")}
        importDisabledReason={!agentImportsEnabled || agentImportPolicyLoading ? agentImportsDisabledHelp : undefined}
        items={selectableAgents.map((agent) => ({ id: agent.id, name: agent.name }))}
        folders={agentFolders}
        onImport={() => void chooseAgentImportSource()}
        onExport={(ids) => {
          const idSet = new Set(ids);
          void exportAgentsList(selectableAgents.filter((agent) => idSet.has(agent.id)));
        }}
        exporting={exportingSelected}
      />

      <ImportFileModal
        open={agentImportModalOpen}
        onClose={() => setAgentImportModalOpen(false)}
        title={localizeUi("ui.panels.agentspanel.importAgents")}
        prompt={localizeUi("ui.modals.import.dropAgentFiles")}
        accept=".json,.zip,.ruleset.json,application/json,application/zip"
        badges={[
          { label: localizeUi("ui.modals.importcharactermodal.json") },
          { label: localizeUi("ui.modals.import.zip") },
          { label: localizeUi("ui.modals.import.ruleset") },
        ]}
        onImportFiles={processAgentFiles}
        extraContent={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={agentImportLoading}
              onClick={() => {
                setAgentImportModalOpen(false);
                openAgentImportPicker("folder");
              }}
              className={`${SHEET_BUTTON_SECONDARY} flex-1 justify-center disabled:opacity-45`}
            >
              {localizeUi("ui.chat.musicdjsetupfields.chooseFolder")}
            </button>
            <button
              type="button"
              disabled={agentImportLoading}
              onClick={() => {
                setAgentImportModalOpen(false);
                openAgentImportPicker("ruleset");
              }}
              className={`${SHEET_BUTTON_SECONDARY} flex-1 justify-center disabled:opacity-45`}
            >
              {localizeUi("game.ruleset.import.choice")}
            </button>
          </div>
        }
      />

      <Modal
        open={pendingAgentImport !== null}
        onClose={() => {
          if (!importAgent.isPending) setPendingAgentImport(null);
        }}
        title={localizeUi("settings.agentImports.review.title")}
        width="max-w-2xl"
        mobileFullscreen
        closeDisabled={importAgent.isPending}
      >
        {pendingAgentImport && (
          <div className="space-y-4">
            <div className="flex gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/45 p-3 text-sm leading-6">
              <TriangleAlert
                className="mt-0.5 shrink-0 text-[var(--marinara-chat-chrome-highlight-text)]"
                size="1rem"
              />
              <p className="text-[var(--muted-foreground)]">{localizeUi("settings.agentImports.review.description")}</p>
            </div>

            {pendingAgentImport.skippedFunctionCount > 0 && (
              <div className="rounded-lg bg-[var(--primary)]/10 px-3 py-2 text-xs text-[var(--primary)]">
                {localizeUi("settings.agentImports.review.functionsSkipped", {
                  count: pendingAgentImport.skippedFunctionCount,
                })}
              </div>
            )}

            <div className="max-h-[55dvh] space-y-3 overflow-y-auto pr-1">
              {pendingAgentImport.agents.map((candidate) => {
                const requestedCapabilities = candidate.requestedCapabilities;
                const selectedCapabilities = new Set(approvedImportCapabilities[candidate.type] ?? []);
                return (
                  <section
                    key={candidate.type}
                    className="rounded-xl border border-[var(--border)] bg-[var(--background)]/45 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold">{candidate.name}</h3>
                        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                          {candidate.description || localizeUi("ui.panels.agentcard.noDescription")}
                        </p>
                      </div>
                      <span className="mari-chrome-tag shrink-0 bg-[var(--secondary)] px-2 py-1 text-[0.625rem] text-[var(--muted-foreground)]">
                        {candidate.phase}
                      </span>
                    </div>

                    <div className="mt-3">
                      <p className="text-xs font-semibold">{localizeUi("settings.agentImports.review.permissions")}</p>
                      {requestedCapabilities.length === 0 ? (
                        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                          {localizeUi("settings.agentImports.review.noPermissions")}
                        </p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {requestedCapabilities.map((capability) => {
                            const checked = selectedCapabilities.has(capability);
                            return (
                              <label
                                key={capability}
                                className={cn(
                                  "flex cursor-pointer items-start gap-2 rounded-lg p-2 ring-1 transition-colors",
                                  checked
                                    ? "bg-[var(--primary)]/10 ring-[var(--primary)]/30"
                                    : "bg-[var(--secondary)]/35 ring-[var(--border)]",
                                )}
                              >
                                <Checkbox
                                  checked={checked}
                                  disabled={importAgent.isPending}
                                  onChange={() => toggleApprovedImportCapability(candidate.type, capability)}
                                  className="mt-0.5 h-3.5 w-3.5 accent-[var(--primary)]"
                                />
                                <span>
                                  <span className="block text-xs font-medium">
                                    {localizeUi(`settings.agentImports.capabilities.${capability}.label`)}
                                  </span>
                                  <span className="block text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                                    {localizeUi(`settings.agentImports.capabilities.${capability}.description`)}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("settings.agentImports.review.deniedPermissions")}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={importAgent.isPending}
                onClick={() => setPendingAgentImport(null)}
                className="mari-chrome-control h-10 px-4 text-sm"
              >
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
              <button
                type="button"
                disabled={importAgent.isPending}
                onClick={() => void handleApproveAgentImport()}
                className="mari-chrome-control mari-chrome-control--primary h-10 px-4 text-sm"
              >
                <ShieldCheck size="0.9rem" />
                {localizeUi("settings.agentImports.review.approve")}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <RulesetImportReviewModal
        definition={pendingRulesetImport?.definition ?? null}
        rulesetId={pendingRulesetImport?.rulesetId ?? ""}
        installedVersions={
          installedRulesets.find((entry) => entry.definition.id === pendingRulesetImport?.rulesetId)?.versions ?? []
        }
        importing={importRuleset.isPending || importRulesetPackage.isPending}
        failure={rulesetImportFailure}
        catalogs={(pendingRulesetImport?.definition.catalogs ?? []).map((catalog) => ({
          label: catalog.label,
          count: catalog.entries?.length ?? pendingRulesetImport?.catalogs?.[catalog.id] ?? 0,
        }))}
        translation={!!pendingRulesetImport?.packs?.length}
        onCancel={() => setPendingRulesetImport(null)}
        onConfirm={() => void handleConfirmRulesetImport()}
      />
    </div>
  );
}

/**
 * The open chat's id when Chat Settings lists per-agent menus for it: local roleplay chats only.
 * ponytail: agents without their own menu (trackers) land at the top of the Agents section;
 * pass a per-agent flag from the drawer's menu list if that is not enough.
 */
function agentChatSettingsChatId(): string | null {
  const chat = useChatStore.getState().activeChat;
  if (!chat) return null;
  const metadata = parseChatMetadata(chat.metadata);
  if (metadata.multiplayerSetup === true || metadata.multiplayer) return null;
  const mode = (chat as { mode?: unknown }).mode;
  return mode === "conversation" || mode === "game" ? null : chat.id;
}

function renderAgentCard({
  localizeUi,
  id,
  type,
  name,
  description,
  imagePath,
  storeLogo = false,
  custom,
  openAgentDetail,
  onDuplicate,
  onImagePick,
  onDelete,
  selectionMode = false,
  selected = false,
  onToggleSelected,
  isDragging = false,
  onDragStart,
  onDragEnd,
  onTouchStart,
  nativeDragEnabled = true,
  touchSafeDragMode = false,
  suppressClickRef,
  needs,
  modelSummary,
  inChat,
  onRemoveFromChat,
}: {
  localizeUi: TFunction;
  id: string;
  type: string;
  name: string;
  description: string;
  imagePath?: string | null;
  /** The image is the store logo, not a picture the user set, so it gets a margin. */
  storeLogo?: boolean;
  custom: boolean;
  openAgentDetail: (id: string) => void;
  onDuplicate?: () => void;
  onImagePick: () => void;
  onDelete?: () => void;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelected?: () => void;
  isDragging?: boolean;
  onDragStart?: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  onTouchStart?: (event: React.TouchEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) => void;
  nativeDragEnabled?: boolean;
  touchSafeDragMode?: boolean;
  suppressClickRef?: { current: boolean };
  /** A model the agent cannot run without; the card shows the chip while none is set. */
  needs?: ReturnType<typeof agentModelNeed>;
  /** The agent's model, fallback and budgets, as its runs resolve them. */
  modelSummary?: AgentModelSummary;
  /** Set only while a chat is open: whether this agent is on in it. */
  inChat?: boolean;
  onRemoveFromChat?: () => void;
}) {
  const chatSettingsChatId = inChat ? agentChatSettingsChatId() : null;
  const iconClasses = cn(
    "relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm",
    imagePath ? "bg-[var(--secondary)]" : AGENT_GRADIENT_SURFACE,
    storeLogo && "[&>img]:h-[68%]! [&>img]:w-[68%]! [&>img]:object-contain!",
  );

  return (
    <div
      key={id}
      data-agent-card
      data-touch-drag-card="agent"
      data-drag-id={id}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
      data-drag-kind="agent"
      data-drag-payload={JSON.stringify({ version: 1, kind: "agent", ids: [type], label: name })}
      onMouseDown={onTouchStart}
      onTouchStart={onTouchStart}
      data-agent-name={name}
      draggable={nativeDragEnabled}
      onContextMenu={(event) => {
        if (!touchSafeDragMode) return;
        event.preventDefault();
      }}
      onDragStart={(event) => {
        if (!nativeDragEnabled) {
          event.preventDefault();
          return;
        }
        onDragStart?.(event);
      }}
      onDragEnd={onDragEnd}
      onClick={() => {
        if (suppressClickRef?.current) return;
        if (selectionMode && onToggleSelected) onToggleSelected();
      }}
      className={cn(
        "group relative flex touch-pan-y cursor-grab active:cursor-grabbing items-center gap-2.5 rounded-xl p-2 transition-all hover:bg-[var(--sidebar-accent)]",
        selectionMode &&
          selected &&
          "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
        isDragging && "opacity-50",
        touchSafeDragMode && "select-none",
      )}
    >
      {selectionMode && (
        <div
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
            selected
              ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]"
              : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
          )}
        >
          {selected && <Check size="0.75rem" />}
        </div>
      )}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          if (suppressClickRef?.current) return;
          if (selectionMode && onToggleSelected) {
            onToggleSelected();
            return;
          }
          onImagePick();
        }}
        className={cn(
          iconClasses,
          "transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]/50",
        )}
        title={
          selectionMode
            ? localizeUi("ui.panels.agentcard.selectAgent")
            : imagePath
              ? localizeUi("ui.panels.agentcard.replacePicture")
              : localizeUi("ui.panels.agentcard.uploadPicture")
        }
        aria-label={
          selectionMode
            ? localizeUi("ui.panels.agentcard.selectAgent")
            : imagePath
              ? localizeUi("ui.panels.agentcard.replacePicture")
              : localizeUi("ui.panels.agentcard.uploadPicture")
        }
      >
        <AgentArtwork imageUrl={imagePath} alt="" iconSize="1rem" />
        {!selectionMode && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
            <Camera size="0.875rem" />
          </span>
        )}
      </button>
      <button
        data-drag-surface
        className={cn(
          "min-w-0 flex-1 cursor-grab text-left active:cursor-grabbing",
          !selectionMode &&
            (custom && onDuplicate
              ? onDelete
                ? "pr-0 max-md:pr-[4.5rem] [@media(pointer:coarse)]:pr-[4.5rem]"
                : "pr-0 max-md:pr-10 [@media(pointer:coarse)]:pr-10"
              : onDelete && "pr-0 max-md:pr-10 [@media(pointer:coarse)]:pr-10"),
        )}
        onClick={(event) => {
          event.stopPropagation();
          if (suppressClickRef?.current) return;
          if (selectionMode && onToggleSelected) {
            onToggleSelected();
            return;
          }
          openAgentDetail(custom ? id : type);
        }}
      >
        <div className="truncate text-sm font-medium">{name}</div>
        <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)] truncate">
          {description || localizeUi("ui.panels.agentcard.noDescription")}
        </div>
        <AgentModelMeta summary={modelSummary} className="mt-1" />
        {needs && !selectionMode && <NeedsModelChip kind={needs.kind} own={needs.own} className="mt-1" />}
      </button>
      {!selectionMode && inChat && chatSettingsChatId && (
        <button
          type="button"
          onClick={async (event) => {
            event.stopPropagation();
            const ui = useUIStore.getState();
            // A detail page (agent, character, ...) replaces the chat view, so leave it first.
            if (!(await confirmEditorLeave(ui, localizeUi("commandCenter.dirtyEditor")))) return;
            ui.closeAllDetails();
            // On phones the panel covers the chat, so close it to show the drawer.
            if (window.matchMedia("(max-width: 767px)").matches) ui.closeRightPanel();
            // Next frame: the chat view has mounted its listener, and the panel's close is done.
            // Custom agents share one menu in Chat Settings.
            requestAnimationFrame(() =>
              requestChatSettingsSectionOpen(chatSettingsChatId, `agent:${custom ? "custom-agents" : type}`),
            );
          }}
          title={localizeUi("ui.panels.agentspanel.chatSettings", { name })}
          aria-label={localizeUi("ui.panels.agentspanel.chatSettings", { name })}
          className="mari-chrome-control mari-chrome-control--small h-7 w-7 shrink-0 p-0"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        </button>
      )}
      {!selectionMode && inChat !== undefined && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center">
          {inChat ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onRemoveFromChat?.();
              }}
              title={localizeUi("ui.panels.agentspanel.removeFromChat", { name })}
              aria-label={localizeUi("ui.panels.agentspanel.removeFromChat", { name })}
              className="mari-chrome-control mari-chrome-control--small h-7 w-7 p-0 text-[var(--marinara-chat-chrome-accent,var(--primary))]"
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : (
            <ChatResourceActionButton
              payload={{ version: 1, kind: "agent", ids: [type], label: name }}
              icon={Plus}
              iconClassName="h-3.5 w-3.5 shrink-0"
              className="h-7 w-7 p-0"
            />
          )}
        </span>
      )}
      {!selectionMode && ((custom && onDuplicate) || onDelete) && (
        <div
          className={cn(
            "pointer-events-none absolute top-1/2 flex -translate-y-1/2 shrink-0 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] px-1 py-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto",
            inChat === undefined ? "right-2" : chatSettingsChatId ? "right-20" : "right-11",
          )}
        >
          {custom && onDuplicate && (
            <button
              className="mari-chrome-control mari-chrome-control--small p-1.5"
              title={localizeUi("ui.panels.agentcard.copyAgent")}
              aria-label={localizeUi("ui.panels.agentcard.copyAgent")}
              onClick={(event) => {
                event.stopPropagation();
                onDuplicate();
              }}
            >
              <Copy size="0.75rem" />
            </button>
          )}
          {onDelete && (
            <button
              className="mari-chrome-control mari-chrome-control--small p-1.5"
              title={localizeUi("ui.panels.agentcard.deleteAgent")}
              aria-label={localizeUi("ui.panels.agentcard.deleteAgent")}
              onClick={(event) => {
                event.stopPropagation();
                void onDelete();
              }}
            >
              <Trash2 size="0.75rem" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Collapsible section ──
/**
 * The built-in agents' cards in a wide floating window: as many columns as fit cards of about the sidebar's width,
 * matching the virtual lists' two and three columns (usePanelListColumns).
 */
const AGENT_CARD_GRID_CLASS = "grid gap-1 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]";

function PanelSection({
  title,
  icon,
  action,
  defaultOpen = true,
  children,
}: {
  title: string;
  icon: ReactNode;
  action?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="mt-1">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 px-1 py-1 text-left text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]"
        >
          <ChevronDown
            size="0.75rem"
            className={cn("text-[var(--muted-foreground)] transition-transform", open && "rotate-180")}
          />
          <span className="text-[var(--muted-foreground)]">{icon}</span>
          {title}
        </button>
        {action}
      </div>
      {open && <div className="mt-1 flex flex-col gap-1">{children}</div>}
    </div>
  );
}

// ── Tile packs (worldgen W9a): what each setting family's overworld and towns are drawn with ──

const TILE_PACK_FAMILIES = new Set(["fantasy", "wuxia", "modern", "jazz_age", "scifi", "wasteland"]);

function TilePacksSection() {
  const { t } = useUiTranslation();
  const { data: library } = useTilePackLibrary();
  const choose = useChooseTilePack();
  const importPack = useImportTilePack();
  const removePack = useRemoveTilePack();
  const fileRef = useRef<HTMLInputElement>(null);
  if (!library) return null;
  const families = [...new Set([...library.builtIn, ...library.packs.map((pack) => pack.family)])];
  const familyLabel = (family: string) =>
    TILE_PACK_FAMILIES.has(family) ? t(`game.tilePacks.family.${family}`) : family;
  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const result = await importPack.mutateAsync(await file.text());
      toast.success(
        result.status === "unchanged"
          ? t("game.tilePacks.importUnchanged", { name: result.pack.name })
          : t("game.tilePacks.imported", { name: result.pack.name }),
      );
      for (const note of result.notes.slice(0, 3)) toast.info(note);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("game.tilePacks.importFailed"));
    }
  };
  const onExport = async (packId: string, name: string) => {
    try {
      const { pack } = await api.get<{ pack: TilePack }>(`/game-tile-packs/pack?id=${encodeURIComponent(packId)}`);
      downloadJsonFile(pack, `${name.replace(/[^\w.-]+/g, "_")}.tilepack.json`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("game.tilePacks.exportFailed"));
    }
  };
  const onRemove = async (packId: string, name: string) => {
    const confirmed = await showConfirmDialog({
      title: t("game.tilePacks.removeNamed", { name }),
      message: t("game.tilePacks.removeConfirm", { name }),
      confirmLabel: t("game.tilePacks.remove"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await removePack.mutateAsync(packId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("game.tilePacks.removeFailed"));
    }
  };

  return (
    <PanelSection
      title={t("game.tilePacks.title")}
      icon={<Grid3x3 size="0.8125rem" />}
      action={
        <button
          className="mari-chrome-control mari-chrome-control--small shrink-0 p-1.5"
          title={t("game.tilePacks.import")}
          aria-label={t("game.tilePacks.import")}
          disabled={importPack.isPending}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size="0.75rem" />
        </button>
      }
    >
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
      {families.map((family) => (
        <div key={family} className="flex items-center gap-2.5 rounded-xl p-2">
          <span className="min-w-0 flex-1 truncate text-sm">{familyLabel(family)}</span>
          <Select
            label={t("game.tilePacks.chooseFor", { family: familyLabel(family) })}
            value={library.selection[family] ?? ""}
            onChange={(next) => choose.mutate({ family, packId: next || null })}
            className="mari-chrome-field h-8 max-w-[55%] py-0 pl-2.5 pr-7 text-[0.6875rem]"
            options={[
              {
                value: "",
                label: library.builtIn.includes(family) ? t("game.tilePacks.builtIn") : t("game.tilePacks.plain"),
              },
              ...library.packs
                .filter((pack) => pack.family === family)
                .map((pack) => ({
                  value: pack.id,
                  label: t("game.tilePacks.packVersion", { name: pack.name, version: pack.version }),
                })),
            ]}
          />
        </div>
      ))}
      {library.packs.map((pack) => (
        <div
          key={pack.id}
          className="group relative flex items-center gap-2.5 rounded-xl p-2 transition-all hover:bg-[var(--sidebar-accent)]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--secondary)] text-[var(--muted-foreground)]">
            <Grid3x3 size="1rem" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{pack.name}</div>
            <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
              {t(pack.tilePackVersion === 2 ? "game.tilePacks.imagePackFor" : "game.tilePacks.packFor", {
                family: familyLabel(pack.family),
                version: pack.version,
              })}
            </div>
          </div>
          <button
            className="mari-chrome-control mari-chrome-control--small shrink-0 p-1.5"
            title={t("game.tilePacks.export")}
            aria-label={t("game.tilePacks.exportNamed", { name: pack.name })}
            onClick={() => void onExport(pack.id, pack.name)}
          >
            <Download size="0.75rem" />
          </button>
          <button
            className="mari-chrome-control mari-chrome-control--small shrink-0 p-1.5"
            title={t("game.tilePacks.remove")}
            aria-label={t("game.tilePacks.removeNamed", { name: pack.name })}
            onClick={() => void onRemove(pack.id, pack.name)}
          >
            <Trash2 size="0.75rem" />
          </button>
        </div>
      ))}
    </PanelSection>
  );
}
