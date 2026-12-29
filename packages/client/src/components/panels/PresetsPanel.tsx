import { LibrarySectionHeader } from "../ui/LibrarySectionHeader";
import { PanelListSkeleton } from "../ui/PanelStates";
import { useLibraryFolderDrag } from "../../hooks/use-library-folder-drag";
import { NoResults } from "../ui/NoResults";
import { deleteWithUndo, usePendingDeletes } from "../../lib/pending-delete";
import { LibraryRowActions } from "../ui/LibraryRowActions";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { PanelVirtualList } from "./PanelVirtualList";
import { usePanelListColumns } from "../layout/panel-layout";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { useContextMenu } from "../../hooks/use-context-menu";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { useState, useMemo, useCallback, useRef, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { activateRowFromKey } from "../../lib/activate-row-from-key";
import {
  usePresets,
  useDeletePreset,
  useDuplicatePreset,
  useSetDefaultPreset,
  useUploadPresetImage,
} from "../../hooks/use-presets";
import { useUpdateChat, useUpdateChatMetadata } from "../../hooks/use-chats";
import {
  useRegexScripts,
  useDeleteRegexScript,
  useImportRegexScript,
  useUpdateRegexScript,
  useReorderRegexScripts,
  useSetRegexScriptsEnabled,
  type RegexScriptRow,
} from "../../hooks/use-regex-scripts";
import {
  useCustomTools,
  useCreateCustomTool,
  useUpdateCustomTool,
  useDeleteCustomTool,
  useCustomToolCapabilities,
  useReorderCustomTools,
  useSetCustomToolsEnabled,
  type CustomToolCapabilities,
  type CustomToolRow,
} from "../../hooks/use-custom-tools";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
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
import { folderTree, nestFolders, withFolderDescendants } from "../../lib/folder-tree";
import { ChoiceSelectionModal } from "../presets/ChoiceSelectionModal";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { buildFolderCollapseActions, LibraryToolbar, SegmentedButtons, useFolderExpansion } from "../ui/LibraryToolbar";
import { LibraryFolderHeader } from "../ui/LibraryFolderHeader";
import { EmptyState } from "../ui/EmptyState";
import {
  FileText,
  Trash2,
  Check,
  Copy,
  Code2,
  Hash,
  Star,
  Regex,
  GripVertical,
  Pencil,
  FolderInput,
  Pause,
  Wrench,
  ShieldCheck,
  Camera,
  SlidersHorizontal,
  Upload,
  Power,
  PowerOff,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { translate } from "../../localization/i18n";
import {
  sortBasicPanelItems,
  sortFoldersByTokens,
  sortItemsByTokens,
  sortPanelFolders,
  type LibrarySort,
} from "../../lib/panel-sort";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { downloadJsonFile } from "../../lib/download-json";
import { downloadZipFile } from "../../lib/download-zip";
import {
  getFolderImportEntries,
  isBuiltInRegexScript,
  isPatternSafe,
  isStockMarinaraUniversalPreset,
  isTokenSort,
} from "@marinara-engine/shared";
import { BuiltInPresetBadge } from "./BuiltInPresetBadge";
import {
  createCustomToolFolderPackageFiles,
  exportableWebhookUrl,
  importCustomToolEntries,
  serializeCustomToolForTransfer,
  type CustomToolImportReview,
} from "../../lib/custom-tool-transfer";
import {
  createRegexScriptExport,
  describeImportError,
  getNextRegexOrderBase,
  getRegexImportEntries,
  getUnsupportedStRegexPlacements,
  normalizeRegexImportEntry,
  parseStringArray,
  regexImportSkipReason,
} from "../../lib/regex-script-transfer";
import { collectFolderPackageEntries, type FolderPackageImportEntry } from "../../lib/folder-package-transfer";
import { formatZipReadError, isZipFile, readFilesFromZip, readTextFilesFromZip } from "../../lib/read-zip-text";
import { ImportFileModal, type ImportFileResult } from "../modals/ImportFileModal";
import { ImportExportModal } from "../modals/ImportExportModal";
import { LIBRARY_ROW_ART, LibraryArt } from "../ui/LibraryPickers";
import { SettingsSwitch } from "./settings/SettingControls";
import {
  PausableLibraryFolder,
  ROW_ICON_ACTION,
  useLibraryMoveMenu,
  type EditingLibraryFolder,
} from "./PausableLibraryFolder";
import {
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useLibraryFolders,
  useMoveLibraryItem,
  useUpdateLibraryFolder,
  type LibraryFolder,
} from "../../hooks/use-library-folders";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { getTouchReorderDropIndex } from "../../lib/touch-reorder";
import { useTranslation as useUiTranslation } from "react-i18next";
import { clearActiveChatResourceDrag, writeChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { ChatResourceActionButton, useChatResourceMenuItems } from "../chat/ChatResourceActionButton";
import { resolvePresetArtwork } from "../../lib/preset-artwork";
import { readBlobAsDataUrl } from "../../lib/read-file";
import { ProfilesSection } from "./ProfilesSection";
import { Checkbox } from "../ui/Checkbox";
import { Button, IconButton } from "../ui/Button";
import { pickFiles } from "../../lib/pick-files";

type PresetRow = {
  id: string;
  name: string;
  description: string;
  imagePath?: string | null;
  wrapFormat?: string;
  isDefault?: string | boolean;
  author?: string;
  systemKey?: string;
  sectionOrder?: string | string[];
  tokenEstimate?: number;
  createdAt?: string;
  updatedAt?: string;
};

// ponytail: rows are pinned only for the dragged id; ceiling = one dragged row
function VirtualRows<T extends { id: string }>({
  listKey,
  items,
  dragId,
  gap,
  estimate,
  render,
}: {
  listKey: string;
  items: T[];
  dragId: string | null;
  gap: number;
  estimate: number;
  render: (item: T, index: number) => ReactNode;
}) {
  const dragged = dragId ? items.findIndex((item) => item.id === dragId) : -1;
  // #10024: a wide floating window lays the rows out in columns.
  const columns = usePanelListColumns();
  return (
    <PanelVirtualList
      columns={columns}
      listKey={listKey}
      count={items.length}
      getItemKey={(index) => items[index]!.id}
      renderRow={(index) => render(items[index]!, index)}
      estimateSize={estimate}
      gap={gap}
      pinnedIndex={dragged >= 0 ? dragged : undefined}
    />
  );
}

export function PresetsPanel() {
  const manualOrder = useLibraryOrder("preset");
  const { active: manualOrderActive, orderItems: orderLibraryItems } = manualOrder;
  // Nested folders (#10402): the tree and the save are set up further down; drags only call them later.
  const folderDrag = useLibraryFolderDrag("preset", undefined, {
    parentOf: (id) => presetFolderTree.parentOf(id),
    onNest: (ids, parentId) => nestPresetFolders(ids, parentId),
  });
  const { t: localizeUi } = useUiTranslation();
  const { data: presets, isLoading } = usePresets();
  const { data: regexScripts } = useRegexScripts();
  const { data: customTools } = useCustomTools();
  const { data: customToolCapabilities } = useCustomToolCapabilities();
  const deletePreset = useDeletePreset();
  const duplicatePreset = useDuplicatePreset();
  const setDefaultPreset = useSetDefaultPreset();
  const uploadPresetImage = useUploadPresetImage();
  const deleteRegex = useDeleteRegexScript();
  const importRegexScript = useImportRegexScript();
  const updateRegex = useUpdateRegexScript();
  const reorderRegexScripts = useReorderRegexScripts();
  const createCustomTool = useCreateCustomTool();
  const updateCustomTool = useUpdateCustomTool();
  const deleteCustomTool = useDeleteCustomTool();
  const reorderCustomTools = useReorderCustomTools();
  const { data: presetFolders = [] } = useLibraryFolders("presets");
  const createPresetFolder = useCreateLibraryFolder("presets");
  const updatePresetFolder = useUpdateLibraryFolder("presets");
  const deletePresetFolder = useDeleteLibraryFolder("presets");
  const movePresetItem = useMoveLibraryItem("presets");
  const openModal = useUIStore((s) => s.openModal);
  const openPresetDetail = useAsideOpener(
    "presets",
    useUIStore((s) => s.openPresetDetail),
  );
  const openRegexDetail = useAsideOpener(
    "presets",
    useUIStore((s) => s.openRegexDetail),
  );
  const openToolDetail = useAsideOpener(
    "presets",
    useUIStore((s) => s.openToolDetail),
  );
  const sort = useUIStore((s) => s.presetPanelSort);
  const setSort = useUIStore((s) => s.setPresetPanelSort);
  const activeChat = useChatStore((s) => s.activeChat);
  const updateChat = useUpdateChat();
  const updateMetadata = useUpdateChatMetadata();
  const [search, setSearch] = useState("");
  const [choiceModalPresetId, setChoiceModalPresetId] = useState<string | null>(null);
  const [tab, setTab] = useState<"presets" | "regex" | "functions" | "profiles">("presets");
  const [selectionTarget, setSelectionTarget] = useState<"presets" | "regex" | "functions" | "profiles" | null>(null);
  const selectionMode = selectionTarget === "presets";
  const chatResourceItems = useChatResourceMenuItems();
  const presetContextMenu = useContextMenu<{ id: string; name: string; isDefault: boolean; isStock: boolean }>({
    surface: "library",
    disabled: selectionMode,
  });
  const [selectedPresetIds, setSelectedPresetIds] = useState<Set<string>>(new Set());
  const [exportingSelected, setExportingSelected] = useState(false);
  const [presetImportExportOpen, setPresetImportExportOpen] = useState(false);
  const [movingSelected, setMovingSelected] = useState(false);
  const [regexImportError, setRegexImportError] = useState<string | null>(null);
  const [regexImportWarning, setRegexImportWarning] = useState<string | null>(null);
  const [regexImportSuccess, setRegexImportSuccess] = useState<string | null>(null);
  const [functionImportError, setFunctionImportError] = useState<string | null>(null);
  const [functionImportSuccess, setFunctionImportSuccess] = useState<string | null>(null);
  const [functionImportReviews, setFunctionImportReviews] = useState<CustomToolImportReview[]>([]);
  const [draggedRegexId, setDraggedRegexId] = useState<string | null>(null);
  const [regexDragReadyId, setRegexDragReadyId] = useState<string | null>(null);
  const [draggedFunctionId, setDraggedFunctionId] = useState<string | null>(null);
  const [functionDragReadyId, setFunctionDragReadyId] = useState<string | null>(null);
  const presetFolderIds = useMemo(() => presetFolders.map((folder) => folder.id), [presetFolders]);
  const presetFolderExpansion = useFolderExpansion(presetFolderIds);
  const [draggedPresetId, setDraggedPresetId] = useState<string | null>(null);
  const imageTargetPresetIdRef = useRef<string | null>(null);
  const suppressPresetClickRef = useRef(false);

  const canAssignToActiveChat = !!activeChat && activeChat.mode !== "conversation";
  const activePresetId = canAssignToActiveChat ? (activeChat?.promptPresetId ?? null) : null;

  const pendingDeletes = usePendingDeletes();
  const filteredPresets = useMemo(() => {
    if (!presets) return [];
    if (!search.trim()) return (presets as unknown as PresetRow[]).filter((p) => !pendingDeletes.has(p.id));
    const q = search.toLowerCase();
    return (presets as unknown as PresetRow[])
      .filter((p) => !pendingDeletes.has(p.id))
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description ?? "").toLowerCase().includes(q) ||
          (p.author ?? "").toLowerCase().includes(q),
      );
  }, [presets, search, pendingDeletes]);
  const sortPresetRows = useCallback(
    (items: readonly PresetRow[]) =>
      isTokenSort(sort)
        ? sortItemsByTokens(
            items,
            sort,
            (preset) => preset.tokenEstimate,
            (preset) => preset.name,
          )
        : sortBasicPanelItems(
            items,
            sort,
            (preset) => preset.name,
            (preset) => preset.createdAt || preset.updatedAt,
          ),
    [sort],
  );
  const sortedPresets = useMemo(
    () => orderLibraryItems(sortPresetRows(filteredPresets)),
    [filteredPresets, sortPresetRows, orderLibraryItems],
  );
  const presetSearchActive = search.trim().length > 0;

  const presetById = useMemo(() => new Map(sortedPresets.map((preset) => [preset.id, preset])), [sortedPresets]);

  const folderedPresetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const folder of presetFolders) {
      for (const id of folder.itemIds) ids.add(id);
    }
    return ids;
  }, [presetFolders]);

  const rootPresets = useMemo(
    () => sortedPresets.filter((preset) => !folderedPresetIds.has(preset.id)),
    [sortedPresets, folderedPresetIds],
  );
  const presetFolderById = new Map(presetFolders.map((folder) => [folder.id, folder]));
  // The presets a folder and its subfolders hold, among those the search shows.
  const presetFolderItems = (folderId: string) =>
    new Set(
      [...withFolderDescendants(presetFolders, [folderId])]
        .flatMap((id) => presetFolderById.get(id)?.itemIds ?? [])
        .filter((id) => presetById.has(id)),
    );
  const presetFolderTree = folderTree(presetFolders, (siblings) =>
    folderDrag.orderItems(
      isTokenSort(sort)
        ? sortFoldersByTokens(siblings, sort, (folder) =>
            [...presetFolderItems(folder.id)].reduce(
              (total, id) => total + (presetById.get(id)?.tokenEstimate ?? 0),
              0,
            ),
          )
        : sortPanelFolders(siblings, sort),
    ),
  );
  const builtInPresets = rootPresets.filter(isStockMarinaraUniversalPreset);
  const otherRootPresets = rootPresets.filter((preset) => !isStockMarinaraUniversalPreset(preset));

  // Presets shows GLOBAL regex scripts only. Character-scoped scripts (non-empty
  // targetCharacterIds) live on the character (Advanced tab) and in a chat's
  // Scoped Regex Scripts settings, so they are filtered out here.
  const sortedRegexScripts = useMemo(
    () =>
      ((regexScripts ?? []) as RegexScriptRow[])
        .filter((script) => parseStringArray(script.targetCharacterIds).length === 0)
        .sort((a, b) => a.order - b.order),
    [regexScripts],
  );

  const customToolRows = useMemo(
    () =>
      ((customTools ?? []) as CustomToolRow[]).slice().sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        if (orderDiff !== 0) return orderDiff;
        const updatedDiff = b.updatedAt.localeCompare(a.updatedAt);
        if (updatedDiff !== 0) return updatedDiff;
        return a.name.localeCompare(b.name);
      }),
    [customTools],
  );

  const selectPreset = useCallback(
    (presetId: string) => {
      if (!activeChat) return;
      if (activeChat.mode === "conversation") {
        toast.error(localizeUi("ui.panels.presetspanel.promptPresetsAreNotAvailableInConversationMode"));
        return;
      }
      const newId = activePresetId === presetId ? null : presetId;
      // Clear stale preset choices from the previous preset before switching
      updateMetadata.mutate({ id: activeChat.id, presetChoices: {} });
      updateChat.mutate(
        { id: activeChat.id, promptPresetId: newId },
        {
          onSuccess: async () => {
            if (!newId) {
              setChoiceModalPresetId(null);
              return;
            }

            try {
              const presetFull = await api.get<{ choiceBlocks?: unknown[] }>(`/prompts/${newId}/full`);
              if ((presetFull.choiceBlocks?.length ?? 0) > 0) {
                setChoiceModalPresetId(newId);
              } else {
                setChoiceModalPresetId(null);
              }
            } catch {
              setChoiceModalPresetId(null);
            }
          },
        },
      );
    },
    [activeChat, activePresetId, updateChat, updateMetadata, localizeUi],
  );

  const getSectionCount = useCallback((preset: PresetRow) => {
    try {
      const order = preset.sectionOrder;
      if (Array.isArray(order)) return order.length;
      return JSON.parse(order ?? "[]").length;
    } catch {
      return 0;
    }
  }, []);

  const selectionSessionRef = useRef(0);

  const exitSelectionMode = () => {
    selectionSessionRef.current += 1;
    setSelectionTarget((target) => (target === "presets" ? null : target));
    setSelectedPresetIds(new Set());
  };

  const toggleSelection = useCallback((presetId: string) => {
    setSelectedPresetIds((prev) => {
      const next = new Set(prev);
      if (next.has(presetId)) next.delete(presetId);
      else next.add(presetId);
      return next;
    });
  }, []);

  const handlePresetImageSelected = useCallback(
    (files: FileList) => {
      const file = files[0];
      const presetId = imageTargetPresetIdRef.current;
      if (!file || !presetId) return;

      if (!file.type.startsWith("image/")) {
        imageTargetPresetIdRef.current = null;
        toast.error(localizeUi("ui.panels.presetspanel.chooseAnImageFileForThePresetPicture"));
        return;
      }

      void readBlobAsDataUrl(file).then(
        async (image) => {
          try {
            await uploadPresetImage.mutateAsync({ id: presetId, image });
            toast.success(localizeUi("ui.panels.presetspanel.presetPictureUpdated"));
          } catch (error) {
            toastError(error, localizeUi("ui.panels.presetspanel.failedToUploadPresetPicture"));
          } finally {
            imageTargetPresetIdRef.current = null;
          }
        },
        () => {
          imageTargetPresetIdRef.current = null;
          toast.error(localizeUi("ui.panels.agentspanel.couldNotReadThatImage"));
        },
      );
    },
    [localizeUi, uploadPresetImage],
  );

  const handlePickPresetImage = useCallback(
    (presetId: string) => {
      imageTargetPresetIdRef.current = presetId;
      pickFiles({ accept: "image/*", onSelect: handlePresetImageSelected });
    },
    [handlePresetImageSelected],
  );

  const exportPresetIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setExportingSelected(true);
    try {
      const saveStatus =
        ids.length === 1
          ? await api.download(`/prompts/${ids[0]}/export`, "preset.marinara.json")
          : await api.downloadPost("/prompts/export-bulk", { ids }, "marinara-presets.zip");
      if (saveStatus === "saved")
        toast.success(
          localizeUi("ui.panels.presetspanel.exportedValue1PresetValue2", {
            value1: ids.length,
            value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("ui.panels.presetspanel.failedToExportPresets"), {
        id: EXPORT_FAILED_TOAST_ID,
      });
    } finally {
      setExportingSelected(false);
    }
  };

  const handleExportSelected = () => exportPresetIds([...selectedPresetIds]);
  const allPresetIds = useMemo(
    () => ((presets as PresetRow[] | undefined) ?? []).map((preset) => preset.id),
    [presets],
  );

  const handleCreateRegex = useCallback(() => {
    openRegexDetail("__new__");
  }, [openRegexDetail]);

  const handleCreateFunction = useCallback(() => {
    openToolDetail("__new__");
  }, [openToolDetail]);

  const handleExportRegex = useCallback(
    (scripts = sortedRegexScripts) => {
      if (scripts.length === 0) {
        toast.error(localizeUi("ui.panels.presetspanel.noRegexesToExport"));
        return;
      }

      void downloadJsonFile(createRegexScriptExport(scripts), "marinara-regexes.json").then((saveStatus) => {
        if (saveStatus === "saved")
          toast.success(
            localizeUi("ui.panels.presetspanel.exportedValue1RegexValue2", {
              value1: scripts.length,
              value2: scripts.length === 1 ? "" : localizeUi("ui.lorebooks.lorebookeditor.es"),
            }),
          );
      });
    },
    [sortedRegexScripts, localizeUi],
  );

  const handleImportRegex = useCallback(
    async (files: File[]): Promise<ImportFileResult[]> => {
      setRegexImportError(null);
      setRegexImportWarning(null);
      setRegexImportSuccess(null);
      const nextResults: ImportFileResult[] = [];
      const expandedFiles: File[] = [];
      for (const file of files) {
        if (isZipFile(file)) {
          try {
            const unpacked = await readFilesFromZip(file, [".json"]);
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

      const allWarnings: string[] = [];
      let orderBase = getNextRegexOrderBase((regexScripts ?? []) as RegexScriptRow[]);
      for (const file of expandedFiles) {
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          const entries = getRegexImportEntries(parsed);
          if (entries.length === 0) throw new Error(localizeUi("ui.panels.regexsection.noScriptsFound"));

          let imported = 0;
          let lastName = "";
          let maxSavedOrder = orderBase - 1;
          const failed: string[] = [];
          const warnings: string[] = [];
          for (const [index, entry] of entries.entries()) {
            const unsupportedPlacements = getUnsupportedStRegexPlacements(entry);
            const normalized = normalizeRegexImportEntry(entry, orderBase + index);
            if (!normalized) {
              const skipReason = regexImportSkipReason(entry);
              failed.push(
                translate("ui.regex.importEntryRejected", {
                  number: index + 1,
                  reason: skipReason ?? translate("ui.regex.importEntryMissingFields"),
                }),
              );
              continue;
            }
            try {
              await importRegexScript.mutateAsync(normalized);
              imported++;
              lastName = normalized.name;
              if (typeof normalized.order === "number" && normalized.order > maxSavedOrder) {
                maxSavedOrder = normalized.order;
              }
              if (!isPatternSafe(normalized.findRegex.replace(/\{\{[^}]*\}\}/g, "x"))) {
                warnings.push(
                  localizeUi("ui.regex.importUnsafePatternWarning", {
                    value1: index + 1,
                    value2: normalized.name,
                  }),
                );
              }
              if (unsupportedPlacements.length > 0) {
                warnings.push(
                  localizeUi("ui.panels.presetspanel.ignoredUnsupportedRegexPlacements", {
                    value1: index + 1,
                    value2: unsupportedPlacements.join(", "),
                  }),
                );
              }
            } catch (error) {
              failed.push(
                localizeUi("ui.panels.regexsection.importEntryFailed", {
                  number: index + 1,
                  name: normalized.name,
                  error: describeImportError(error),
                }),
              );
            }
          }
          orderBase = Math.max(orderBase + entries.length, maxSavedOrder + 1);
          allWarnings.push(...warnings);

          if (imported > 0) {
            nextResults.push({
              filename: file.name,
              success: true,
              message:
                failed.length > 0
                  ? localizeUi("ui.panels.regexsection.importedWithSkipped", { imported, skipped: failed.length })
                  : imported === 1
                    ? localizeUi("ui.modals.importcharactermodal.importedName", { name: lastName })
                    : localizeUi("ui.panels.regexsection.importedCount", { count: imported }),
              details: [...warnings, ...failed],
              count: imported,
              partial: warnings.length > 0 || failed.length > 0,
            });
          } else {
            nextResults.push({
              filename: file.name,
              success: false,
              message: failed[0] ?? localizeUi("ui.panels.regexsection.noValidScriptsFound"),
              details: failed.slice(1),
            });
          }
        } catch (error) {
          nextResults.push({
            filename: file.name,
            success: false,
            message: error instanceof Error ? error.message : localizeUi("ui.panels.regexsection.importFailed"),
          });
        }
      }
      if (allWarnings.length > 0) setRegexImportWarning(allWarnings.join(" "));
      return nextResults;
    },
    [importRegexScript, localizeUi, regexScripts],
  );

  const handleExportFunctions = useCallback(
    async (tools = customToolRows) => {
      if (tools.length === 0) {
        toast.error(localizeUi("ui.panels.presetspanel.noFunctionsToExport"));
        return;
      }

      const includesWebhookCredentials = tools.some((tool) =>
        exportableWebhookUrl(tool.executionType, tool.webhookUrl),
      );
      if (
        includesWebhookCredentials &&
        !(await showConfirmDialog({
          title: localizeUi("ui.panels.presetspanel.exportWebhookCredentials"),
          message: localizeUi("ui.panels.presetspanel.exportWebhookCredentialsWarning"),
          confirmLabel: localizeUi("ui.panels.presetspanel.exportWithCredentials"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      void downloadZipFile(
        createCustomToolFolderPackageFiles(tools.map(serializeCustomToolForTransfer)),
        "marinara-functions.zip",
      ).then((saveStatus) => {
        if (saveStatus === "saved")
          toast.success(
            localizeUi("ui.panels.presetspanel.exportedValue1FunctionValue2", {
              value1: tools.length,
              value2: tools.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            }),
          );
      });
    },
    [customToolRows, localizeUi],
  );

  const handleImportFunctions = useCallback(
    async (files: File[]): Promise<ImportFileResult[]> => {
      setFunctionImportError(null);
      setFunctionImportSuccess(null);
      setFunctionImportReviews([]);
      const nextResults: ImportFileResult[] = [];
      const allReviews: CustomToolImportReview[] = [];

      for (const file of files) {
        try {
          const entries: FolderPackageImportEntry[] = isZipFile(file)
            ? collectFolderPackageEntries(await readTextFilesFromZip(file), {
                rootFilenames: ["marinara-functions.json"],
                collectionKeys: ["functions", "customTools", "tools"],
              })
            : getFolderImportEntries(JSON.parse(await file.text()), ["functions", "customTools", "tools"]).map(
                (raw): FolderPackageImportEntry => ({
                  raw,
                  path: file.name,
                  basePath: "",
                  resolveTextFile: () => null,
                }),
              );
          if (entries.length === 0) {
            throw new Error(localizeUi("ui.panels.functionssection.noFunctionsFoundInFile"));
          }

          const { imported, importedNames, failed, skipped, reviews } = await importCustomToolEntries(
            entries,
            createCustomTool,
          );
          allReviews.push(...reviews);

          if (imported > 0) {
            nextResults.push({
              filename: file.name,
              success: true,
              message:
                imported === 1
                  ? localizeUi("ui.modals.importcharactermodal.importedName", { name: importedNames[0] })
                  : localizeUi("ui.panels.functionssection.importedFunctions", { count: imported }),
              details: [...failed, ...skipped],
              count: imported,
              partial: failed.length > 0 || skipped.length > 0,
            });
          } else {
            nextResults.push({
              filename: file.name,
              success: false,
              message:
                failed.length > 0
                  ? localizeUi("ui.panels.functionssection.failedFunctions", {
                      count: failed.length,
                      error: failed[0],
                    })
                  : localizeUi("ui.panels.functionssection.noValidFunctionsFoundInFile"),
              details: [...failed.slice(1), ...skipped],
            });
          }
        } catch (error) {
          nextResults.push({
            filename: file.name,
            success: false,
            message: isZipFile(file)
              ? formatZipReadError(error, localizeUi)
              : error instanceof Error
                ? error.message
                : localizeUi("ui.panels.functionssection.failedToImportFunctions"),
          });
        }
      }

      setFunctionImportReviews(allReviews);
      return nextResults;
    },
    [createCustomTool, localizeUi],
  );

  const handleRegexReorderToIndex = useCallback(
    (sourceId: string, targetIdx: number) => {
      const nextIds = sortedRegexScripts.map((script) => script.id);
      const from = nextIds.indexOf(sourceId);
      if (from < 0 || targetIdx < 0 || targetIdx > nextIds.length) return;
      let insertAt = targetIdx;
      if (from < insertAt) insertAt--;
      if (from === insertAt) return;
      const [moved] = nextIds.splice(from, 1);
      if (!moved) return;
      nextIds.splice(insertAt, 0, moved);
      reorderRegexScripts.mutate(nextIds);
      setDraggedRegexId(null);
      setRegexDragReadyId(null);
    },
    [reorderRegexScripts, sortedRegexScripts],
  );

  const handleRegexDrop = useCallback(
    (targetId: string) => {
      if (!draggedRegexId || draggedRegexId === targetId) return;
      const targetIdx = sortedRegexScripts.findIndex((script) => script.id === targetId);
      if (targetIdx < 0) return;
      handleRegexReorderToIndex(draggedRegexId, targetIdx);
    },
    [draggedRegexId, handleRegexReorderToIndex, sortedRegexScripts],
  );

  const handleFunctionReorderToIndex = useCallback(
    (sourceId: string, targetIdx: number) => {
      const nextIds = customToolRows.map((tool) => tool.id);
      const from = nextIds.indexOf(sourceId);
      if (from < 0 || targetIdx < 0 || targetIdx > nextIds.length) return;
      let insertAt = targetIdx;
      if (from < insertAt) insertAt--;
      if (from === insertAt) return;
      const [moved] = nextIds.splice(from, 1);
      if (!moved) return;
      nextIds.splice(insertAt, 0, moved);
      reorderCustomTools.mutate(nextIds);
      setDraggedFunctionId(null);
      setFunctionDragReadyId(null);
    },
    [customToolRows, reorderCustomTools],
  );

  const handleFunctionDrop = useCallback(
    (targetId: string) => {
      if (!draggedFunctionId || draggedFunctionId === targetId) return;
      const targetIdx = customToolRows.findIndex((tool) => tool.id === targetId);
      if (targetIdx < 0) return;
      handleFunctionReorderToIndex(draggedFunctionId, targetIdx);
    },
    [customToolRows, draggedFunctionId, handleFunctionReorderToIndex],
  );

  const handleDeleteSelected = useCallback(async () => {
    const ids = [...selectedPresetIds];
    if (ids.length === 0) return;
    const stockPreset = presets?.find(
      (preset) => selectedPresetIds.has(preset.id) && isStockMarinaraUniversalPreset(preset),
    );
    const message = localizeUi("ui.panels.presetspanel.deleteValue1PresetValue2", {
      value1: ids.length,
      value2: ids.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
    });

    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.panels.presetspanel.deletePresets"),
        message: stockPreset
          ? `${message}\n\n${localizeUi("presets.builtIn.deleteRestores", { name: stockPreset.name })}`
          : message,
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    const results = await Promise.allSettled(ids.map((id) => deletePreset.mutateAsync(id)));
    const failedIds = ids.filter((_, index) => results[index]?.status === "rejected");
    const deletedCount = ids.length - failedIds.length;

    if (deletedCount > 0) {
      toast.success(
        localizeUi("ui.panels.presetspanel.deletedValue1PresetValue2", {
          value1: deletedCount,
          value2: deletedCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
    }

    if (failedIds.length > 0) {
      setSelectedPresetIds(new Set(failedIds));
      toast.error(
        localizeUi("ui.panels.presetspanel.failedToDeleteValue1PresetValue2", {
          value1: failedIds.length,
          value2: failedIds.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
        }),
      );
      return;
    }

    exitSelectionMode();
  }, [selectedPresetIds, presets, deletePreset, localizeUi]);

  const handleCreateFolder = useCallback(async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createPresetFolder.mutate(
      { name },
      {
        onSuccess: (folder) => {
          presetFolderExpansion.expand(folder.id);
        },
      },
    );
  }, [createPresetFolder, localizeUi, presetFolderExpansion]);

  const handleMoveSelected = useCallback(async () => {
    const ids = [...selectedPresetIds];
    if (ids.length === 0 || movingSelected) return;

    const session = selectionSessionRef.current;
    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders: presetFolders,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined || selectionSessionRef.current !== session) return;

      try {
        await movePresetItem.mutateAsync({ itemIds: ids, folderId: targetFolderId });
        if (selectionSessionRef.current === session) {
          exitSelectionMode();
        }
      } catch (error) {
        toastError(error, localizeUi("ui.folders.moveFailed"));
      }
    } finally {
      setMovingSelected(false);
    }
  }, [localizeUi, movePresetItem, movingSelected, presetFolders, selectedPresetIds]);

  // Opens a folder and every folder above it, so a folder just put inside shows.
  const openPresetFolderPath = (id: string) => {
    for (let at: string | null = id; at; at = presetFolderTree.parentOf(at)) presetFolderExpansion.expand(at);
  };
  const reportPresetFolderError = (error: unknown) =>
    toast.error(localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));

  // Saves the new parents one at a time, then opens the destination. Returns whether every move passed the checks.
  const nestPresetFolders = (ids: string[], parentId: string | null) => {
    const moving: string[] = [];
    const allowed = nestFolders(presetFolders, ids, parentId, (id) => {
      moving.push(id);
    });
    void (async () => {
      try {
        for (const id of moving) await updatePresetFolder.mutateAsync({ id, parentId });
        if (parentId && moving.length > 0) openPresetFolderPath(parentId);
      } catch (error) {
        reportPresetFolderError(error);
      }
    })();
    return allowed;
  };

  const handleCreatePresetSubfolder = async (parent: LibraryFolder) => {
    const name = await promptNewSubfolderName(parent.name);
    if (!name) return;
    try {
      const folder = await createPresetFolder.mutateAsync({ name, parentId: parent.id });
      openPresetFolderPath(parent.id);
      presetFolderExpansion.expand(folder.id);
    } catch (error) {
      reportPresetFolderError(error);
    }
  };

  const handleMovePresetFolder = async (folder: LibraryFolder) => {
    const parentId = await promptFolderParent({ folders: presetFolders, folderId: folder.id, folderName: folder.name });
    if (parentId !== undefined) nestPresetFolders([folder.id], parentId);
  };

  const handleDeletePresetFolder = async (folder: LibraryFolder) => {
    const parentId = presetFolderTree.parentOf(folder.id);
    const subfolderCount = presetFolderTree.childrenOf(folder.id).length;
    const message = localizeUi("ui.folders.deletePresetsMessage", { name: folder.name, count: folder.itemIds.length });
    const ok = await confirmNonEmptyFolderDelete(folder.itemIds.length + subfolderCount, {
      title: localizeUi("ui.folders.deleteTitle"),
      message: parentId
        ? localizeUi("ui.folders.deleteNestedMessage", {
            name: folder.name,
            parent: presetFolderById.get(parentId)?.name ?? "",
          })
        : subfolderCount > 0
          ? localizeUi("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name })
          : message,
      confirmLabel: localizeUi("ui.folders.delete"),
      tone: "destructive",
    });
    if (!ok) return;
    deletePresetFolder.mutate(folder.id);
    presetFolderExpansion.collapse(folder.id);
  };

  const getDraggedPresetIds = useCallback(
    (presetId: string) =>
      selectionMode && selectedPresetIds.has(presetId) ? Array.from(selectedPresetIds) : [presetId],
    [selectedPresetIds, selectionMode],
  );

  const movePresetsToFolder = useCallback(
    (presetIds: string[], folderId: string | null) => {
      movePresetItem.mutate({ itemIds: presetIds, folderId });
    },
    [movePresetItem],
  );

  const handlePresetDrop = useCallback(
    (folderId: string | null, presetIds?: string[]) => {
      if (!draggedPresetId) return;
      movePresetsToFolder(presetIds ?? [draggedPresetId], folderId);
      setDraggedPresetId(null);
    },
    [draggedPresetId, movePresetsToFolder],
  );

  const finishPresetTouchDrag = useCallback(
    (presetId: string, x: number, y: number, dragIds?: string[]) => {
      const target = document.elementFromPoint(x, y);
      const folderElement = target?.closest("[data-preset-folder-id]") as HTMLElement | null;
      const rootElement = target?.closest("[data-preset-folder-root]") as HTMLElement | null;
      if (folderElement?.dataset.presetFolderId) {
        movePresetsToFolder(dragIds ?? getDraggedPresetIds(presetId), folderElement.dataset.presetFolderId);
      } else if (rootElement || target?.closest('[data-drag-kind="preset"]')) {
        movePresetsToFolder(dragIds ?? getDraggedPresetIds(presetId), null);
      }
      setDraggedPresetId(null);
      window.setTimeout(() => {
        suppressPresetClickRef.current = false;
      }, 0);
    },
    [getDraggedPresetIds, movePresetsToFolder],
  );

  const cancelPresetTouchDrag = useCallback((_presetId: string, wasActive: boolean) => {
    setDraggedPresetId(null);
    if (wasActive) {
      window.setTimeout(() => {
        suppressPresetClickRef.current = false;
      }, 0);
    } else {
      suppressPresetClickRef.current = false;
    }
  }, []);

  const { startTouchDrag: startPresetTouchDrag } = useTouchFolderDrag({
    getDragIds: getDraggedPresetIds,
    onReorder: manualOrder.reorder,
    onActivate: (presetId) => {
      suppressPresetClickRef.current = true;
      setDraggedPresetId(presetId);
    },
    onDrop: finishPresetTouchDrag,
    onCancel: cancelPresetTouchDrag,
  });

  const renderPresetRow = useCallback(
    (preset: PresetRow) => {
      const isSelected = activePresetId === preset.id;
      const isBulkSelected = selectedPresetIds.has(preset.id);
      const sectionCount = getSectionCount(preset);
      const wrapFormat = (preset.wrapFormat ?? "xml") as string;
      const isDefault = String(preset.isDefault) === "true";
      const isStock = isStockMarinaraUniversalPreset(preset);
      const defaultBadge = isDefault && (
        <span className="mari-chrome-muted-badge shrink-0 rounded px-1 py-0.5 text-[0.5625rem]">
          {localizeUi("ui.panels.presetspanel.default")}
        </span>
      );
      const artwork = resolvePresetArtwork(preset);
      const pictureLabel = artwork
        ? localizeUi("ui.panels.presetspanel.replacePresetPicture")
        : localizeUi("ui.panels.presetspanel.uploadPresetPicture");
      const imageContent = artwork ? (
        <img src={artwork} alt="" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <FileText size="1rem" />
      );
      const imageClasses =
        "mari-panel-gradient-surface mari-panel-gradient--presets relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--mp-radius-control)] shadow-sm mari-row-art";

      return (
        <div
          key={preset.id}
          data-touch-drag-card="preset"
          data-drag-id={preset.id}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          data-drag-kind="preset"
          data-drag-payload={JSON.stringify({ version: 1, kind: "preset", ids: [preset.id], label: preset.name })}
          onMouseDown={(event) => {
            startPresetTouchDrag(event, preset.id, {
              chatResourcePayload: { version: 1, kind: "preset", ids: [preset.id], label: preset.name },
              sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="preset"]'),
            });
          }}
          onTouchStart={(event) => {
            startPresetTouchDrag(event, preset.id, {
              chatResourcePayload: { version: 1, kind: "preset", ids: [preset.id], label: preset.name },
              sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-drag-card="preset"]'),
            });
          }}
          className={cn(
            "mp-surface group relative flex touch-pan-y cursor-grab active:cursor-grabbing items-center gap-3 p-2.5 transition-all",
            selectionMode && isBulkSelected && "bg-[var(--mp-selected)]! ring-1 ring-[var(--mp-accent)]",
            isSelected && "bg-[var(--mp-selected)]! ring-1 ring-[var(--mp-accent)]",
            draggedPresetId === preset.id && "opacity-50",
          )}
          draggable
          onDragStart={(event) => {
            const ids = getDraggedPresetIds(preset.id);
            setDraggedPresetId(preset.id);
            event.dataTransfer.effectAllowed = "copyMove";
            event.dataTransfer.setData("application/x-marinara-preset-ids", JSON.stringify(ids));
            event.dataTransfer.setData("text/plain", preset.id);
            writeChatResourceDragPayload(event.dataTransfer, {
              version: 1,
              kind: "preset",
              ids: [preset.id],
              label: preset.name,
            });
          }}
          onDragEnd={() => {
            setDraggedPresetId(null);
            clearActiveChatResourceDrag();
          }}
          onContextMenu={(event) => {
            presetContextMenu.open(event, { id: preset.id, name: preset.name, isDefault, isStock });
          }}
        >
          {!selectionMode && (
            <button
              type="button"
              role="radio"
              aria-checked={isDefault}
              aria-label={localizeUi("ui.panels.presetspanel.setAsDefaultPreset")}
              onClick={(event) => {
                event.stopPropagation();
                if (!isDefault) setDefaultPreset.mutate(preset.id);
              }}
              onTouchStart={(event) => event.stopPropagation()}
              className="-mr-1 flex h-11 w-7 shrink-0 items-center justify-center rounded-(--mp-radius-control) transition-colors hover:bg-[var(--mp-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mp-accent)]"
            >
              <span
                className={cn(
                  "flex h-4.5 w-4.5 items-center justify-center rounded-full border-2",
                  isDefault
                    ? "border-[var(--marinara-chat-chrome-accent,var(--primary))]"
                    : "border-[var(--muted-foreground)]/50",
                )}
              >
                {isDefault && (
                  <span className="h-2 w-2 rounded-full bg-[var(--marinara-chat-chrome-accent,var(--primary))]" />
                )}
              </span>
            </button>
          )}
          <div
            data-drag-surface
            role="button"
            tabIndex={0}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-[var(--mp-radius-control)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mp-accent)]"
            onClick={() => {
              if (suppressPresetClickRef.current) return;
              if (selectionMode) toggleSelection(preset.id);
              else openPresetDetail(preset.id);
            }}
            onKeyDown={(event) =>
              activateRowFromKey(event, () => {
                if (selectionMode) toggleSelection(preset.id);
                else openPresetDetail(preset.id);
              })
            }
          >
            {selectionMode && (
              <div
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                  isBulkSelected
                    ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]"
                    : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
                )}
              >
                {isBulkSelected && <Check size="0.75rem" />}
              </div>
            )}
            {selectionMode ? (
              <div className={cn(imageClasses, "overflow-hidden")}>{imageContent}</div>
            ) : (
              <button
                type="button"
                data-preset-image-action={preset.id}
                onClick={(event) => {
                  event.stopPropagation();
                  handlePickPresetImage(preset.id);
                }}
                className={cn(
                  imageClasses,
                  "group/preset-picture [@media(pointer:coarse)]:pointer-events-none transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[var(--marinara-chat-chrome-focus-ring)]",
                )}
                title={pictureLabel}
                aria-label={pictureLabel}
              >
                <span className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-[inherit]">
                  {imageContent}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover/preset-picture:opacity-100 group-focus-visible/preset-picture:opacity-100">
                    <Camera size="0.875rem" />
                  </span>
                </span>
                {isSelected && (
                  <span
                    data-preset-selected-indicator
                    className="mari-panel-gradient-surface mari-panel-gradient--presets absolute -right-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full shadow-sm"
                  >
                    <Check size="0.625rem" />
                  </span>
                )}
              </button>
            )}
            <div
              data-preset-open-action={preset.id}
              className={cn("min-w-0 flex-1", !selectionMode && "max-md:pr-44 [@media(pointer:coarse)]:pr-11!")}
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    "min-w-0 flex-1 text-[0.8125rem] font-semibold leading-5",
                    isStock ? "break-words" : "truncate",
                  )}
                  title={preset.name}
                >
                  {preset.name}
                </span>
                {!isStock && defaultBadge}
              </div>
              <div
                className={cn(
                  "flex min-w-0 items-center gap-x-2 text-[0.6875rem] leading-4 text-[var(--muted-foreground)]",
                  isStock && "flex-wrap gap-y-0.5",
                )}
              >
                {isStock && <BuiltInPresetBadge />}
                {isStock && defaultBadge}
                <span className="flex shrink-0 items-center gap-0.5">
                  {wrapFormat === "xml" ? <Code2 size="0.5625rem" /> : <Hash size="0.5625rem" />}
                  {wrapFormat.toUpperCase()}
                </span>
                <span className="shrink-0">
                  {sectionCount} {localizeUi("ui.presets.sectionstab.sections")}
                </span>
                <span
                  className="mari-chrome-text-muted flex shrink-0 items-center gap-1"
                  title={localizeUi("ui.panels.presetspanel.tokenEstimateHint")}
                >
                  {formatEstimatedTokens(preset.tokenEstimate ?? 0, localizeUi)}
                </span>
                {preset.author && (
                  <span
                    className="min-w-0 truncate"
                    title={localizeUi("ui.panels.presetspanel.byValue1", { value1: preset.author })}
                  >
                    {localizeUi("ui.panels.presetspanel.by")} {preset.author}
                  </span>
                )}
              </div>
            </div>
          </div>

          {!selectionMode && (
            <LibraryRowActions>
              <ChatResourceActionButton
                payload={{ version: 1, kind: "preset", ids: [preset.id], label: preset.name }}
                className={ROW_ICON_ACTION}
              />
              {canAssignToActiveChat && isSelected && (
                <Button
                  onClick={(event) => {
                    event.stopPropagation();
                    selectPreset(preset.id);
                  }}
                  size="small"
                  selected={isSelected}
                  className={ROW_ICON_ACTION}
                  title={
                    isSelected
                      ? localizeUi("ui.panels.presetspanel.unassignFromChat")
                      : localizeUi("ui.panels.presetspanel.assignToChat")
                  }
                  aria-label={
                    isSelected
                      ? localizeUi("ui.panels.presetspanel.unassignPresetFromChat")
                      : localizeUi("ui.panels.presetspanel.assignPresetToChat")
                  }
                >
                  <Check size="0.75rem" />
                </Button>
              )}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setDefaultPreset.mutate(preset.id);
                }}
                className={cn(
                  "mari-chrome-control",
                  ROW_ICON_ACTION,
                  isDefault ? "text-yellow-500!" : "hover:text-yellow-500!",
                )}
                title={
                  isDefault
                    ? localizeUi("ui.panels.presetspanel.defaultPreset")
                    : localizeUi("ui.panels.presetspanel.setAsDefault")
                }
                aria-label={
                  isDefault
                    ? localizeUi("ui.panels.presetspanel.defaultPreset")
                    : localizeUi("ui.panels.presetspanel.setAsDefaultPreset")
                }
              >
                <Star size="0.75rem" className={isDefault ? "fill-yellow-500" : ""} />
              </button>
              <Button
                onClick={(event) => {
                  event.stopPropagation();
                  duplicatePreset.mutate(preset.id);
                }}
                size="small"
                className={ROW_ICON_ACTION}
                title={localizeUi("ui.presets.sectionstab.duplicate")}
                aria-label={localizeUi("ui.panels.presetspanel.duplicatePreset")}
              >
                <Copy size="0.75rem" />
              </Button>
              <Button
                data-row-delete=""
                onClick={async (event) => {
                  event.stopPropagation();
                  const message = localizeUi("ui.panels.agentspanel.deleteValue1", { value1: preset.name });
                  if (!isStock) {
                    deleteWithUndo(preset.id, preset.name, () => deletePreset.mutateAsync(preset.id));
                  } else if (
                    await showConfirmDialog({
                      title: localizeUi("ui.panels.presetspanel.deletePreset_a513ba6"),
                      // Deleting the built-in preset restores its defaults; its row stays.
                      message: isStock
                        ? `${message}\n\n${localizeUi("presets.builtIn.deleteRestores", { name: preset.name })}`
                        : message,
                      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                      tone: "destructive",
                    })
                  ) {
                    deletePreset.mutate(preset.id);
                  }
                }}
                size="small"
                className={ROW_ICON_ACTION}
                title={localizeUi("lorebook.editor.batch.delete")}
                aria-label={localizeUi("ui.panels.presetspanel.deletePreset")}
              >
                <Trash2 size="0.75rem" />
              </Button>
            </LibraryRowActions>
          )}
        </div>
      );
    },
    [
      activePresetId,
      canAssignToActiveChat,
      deletePreset,
      draggedPresetId,
      duplicatePreset,
      getDraggedPresetIds,
      getSectionCount,
      handlePickPresetImage,
      openPresetDetail,
      presetContextMenu,
      selectedPresetIds,
      selectPreset,
      selectionMode,
      setDefaultPreset,
      startPresetTouchDrag,
      toggleSelection,
      localizeUi,
    ],
  );

  // Nested folders (#10402): a folder's subfolders render inside it, above its presets.
  const renderPresetFolder = (folder: LibraryFolder): ReactNode => {
    const folderItems = orderLibraryItems(
      sortPresetRows(folder.itemIds.map((id) => presetById.get(id)).filter((item): item is PresetRow => Boolean(item))),
    );
    // Its count covers its subfolders too.
    const itemCount = presetFolderItems(folder.id).size;
    if (presetSearchActive && itemCount === 0) return null;
    const isExpanded = (presetSearchActive && itemCount > 0) || presetFolderExpansion.isExpanded(folder.id);
    const subfolders = presetFolderTree.childrenOf(folder.id).map(renderPresetFolder).filter(Boolean);
    return (
      <div
        key={folder.id}
        {...folderDrag.bind(folder.id)}
        data-preset-folder-id={folder.id}
        onDragOver={(event) => {
          if (draggedPresetId) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const payload = event.dataTransfer.getData("application/x-marinara-preset-ids");
          handlePresetDrop(folder.id, payload ? (JSON.parse(payload) as string[]) : undefined);
        }}
        className="flex flex-col rounded-[var(--mp-radius-surface)] transition-colors"
      >
        <LibraryFolderHeader
          tone="presets"
          folder={folder}
          expanded={isExpanded}
          onToggle={() => presetFolderExpansion.toggle(folder.id)}
          count={itemCount}
          depth={presetFolderTree.depthOf(folder.id)}
          onRename={(name) => updatePresetFolder.mutate({ id: folder.id, name })}
          onCreateSubfolder={() => void handleCreatePresetSubfolder(folder)}
          onMove={() => void handleMovePresetFolder(folder)}
          onDelete={() => void handleDeletePresetFolder(folder)}
        />
        <SmoothFolderContent
          open={isExpanded}
          className="ml-4 border-l border-[var(--border)]/20 pb-1 pl-1"
          innerClassName="flex flex-col gap-2"
        >
          {subfolders}
          {folderItems.length > 0 ? (
            <VirtualRows
              listKey={`presets:folder:${folder.id}`}
              items={folderItems}
              dragId={draggedPresetId}
              gap={8}
              estimate={64}
              render={renderPresetRow}
            />
          ) : subfolders.length === 0 ? (
            <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">
              {localizeUi("ui.panels.presetspanel.dropPresetsHere")}
            </p>
          ) : null}
        </SmoothFolderContent>
      </div>
    );
  };

  const presetLibrary = (
    <>
      <LibraryToolbar
        tabActive={tab === "presets"}
        tone="presets"
        create={{
          label: localizeUi("ui.panels.presetspanel.createPreset"),
          title: localizeUi("ui.lorebooks.lorebookassignmentsection.new"),
          onClick: () => openModal("create-preset", { stepAside: true }),
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.presetsTitle"),
          title: localizeUi("ui.modals.importExport.presetsTitle"),
          unified: true,
          onClick: () => setPresetImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: selectionMode
            ? localizeUi("ui.panels.presetspanel.exitPresetSelectionMode")
            : localizeUi("ui.panels.presetspanel.selectPresets"),
          title: localizeUi("settings.common.select"),
          onToggle: () => {
            if (selectionMode) exitSelectionMode();
            else setSelectionTarget("presets");
          },
        }}
        search={{ value: search, placeholder: localizeUi("search.panels.presets"), onChange: setSearch }}
        sort={{
          value: manualOrderActive || folderDrag.active ? "custom" : sort,
          label: localizeUi("ui.panels.presetspanel.sortPresets"),
          onChange: (value) => {
            manualOrder.setActive(value === "custom");
            folderDrag.setActive(value === "custom");
            if (value !== "custom") setSort(value as LibrarySort);
          },
          tokenSort: true,
        }}
        moreActions={{
          items: [
            {
              label: localizeUi("ui.panels.presetspanel.exportAllPresets"),
              icon: <Upload size="0.75rem" />,
              disabled: exportingSelected || allPresetIds.length === 0,
              onSelect: () => void exportPresetIds(allPresetIds),
            },
            ...buildFolderCollapseActions(localizeUi, {
              hasFolders: presetFolders.length > 0,
              allCollapsed: presetFolderExpansion.allCollapsed,
              allExpanded: presetFolderExpansion.allExpanded,
              forcedOpen: presetSearchActive,
              onFoldAll: presetFolderExpansion.foldAll,
              onOpenAll: presetFolderExpansion.openAll,
            }),
          ],
        }}
        folder={{
          label: localizeUi("ui.panels.backgroundpicker.newFolder"),
          onCreate: () => void handleCreateFolder(),
          helper:
            presetFolders.length > 0
              ? localizeUi("ui.panels.presetspanel.dragAndDropPresetsToFoldersDoubleClickOr")
              : undefined,
        }}
      />

      <div className="flex flex-col gap-1">
        {filteredPresets.length > 0 && (
          <p className="mp-label">{localizeUi("ui.panels.presetspanel.defaultCaption")}</p>
        )}
        {builtInPresets.length > 0 && (
          <div className="stagger-children flex flex-col gap-2 rounded-[var(--mp-radius-surface)] transition-colors">
            {builtInPresets.map(renderPresetRow)}
          </div>
        )}
        <LibrarySectionHeader
          title={localizeUi("ui.library.section.prompts")}
          onNewFolder={() => void handleCreateFolder()}
        />
        <div data-folder-strip="" className="flex flex-col gap-0.5">
          {presetFolderTree.roots.map(renderPresetFolder)}
        </div>

        {isLoading && <PanelListSkeleton />}

        {!isLoading &&
          filteredPresets.length === 0 &&
          (search ? (
            <NoResults
              onClear={() => {
                setSearch("");
              }}
            />
          ) : (
            <EmptyState
              icon={<FileText size="1.25rem" />}
              tileClassName="mari-panel-gradient-surface mari-panel-gradient--presets"
              message={
                search
                  ? localizeUi("ui.panels.presetspanel.noMatchingPresets")
                  : localizeUi("ui.panels.presetspanel.noPresetsYet")
              }
            />
          ))}

        {/* Preset list */}
        {draggedPresetId && (
          <div
            data-preset-folder-root
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            onDrop={(event) => {
              event.preventDefault();
              const payload = event.dataTransfer.getData("application/x-marinara-preset-ids");
              handlePresetDrop(null, payload ? (JSON.parse(payload) as string[]) : undefined);
            }}
            className="rounded-[var(--mp-radius-surface)] border border-dashed border-[var(--mp-accent)] bg-[var(--mp-selected)] px-3 py-2 text-[0.6875rem] text-[var(--foreground)]"
          >
            {localizeUi("ui.panels.agentspanel.dropHereToMoveOutOfFolder")}
          </div>
        )}

        <div className="stagger-children flex min-h-8 flex-col gap-2 rounded-[var(--mp-radius-surface)] transition-colors">
          <VirtualRows
            listKey="presets:list"
            items={otherRootPresets}
            dragId={draggedPresetId}
            gap={8}
            estimate={64}
            render={renderPresetRow}
          />
        </div>

        {activeChat && !selectionMode && (
          <p className="px-1 text-[0.6875rem] text-[var(--muted-foreground)]">
            {canAssignToActiveChat
              ? localizeUi("ui.panels.presetspanel.clickAPresetToEditHoverUseToAssign")
              : localizeUi("ui.panels.presetspanel.clickAPresetToEdit")}
          </p>
        )}
      </div>

      {selectionMode && (
        <SelectionActionBar
          placement="panel"
          selectedCount={selectedPresetIds.size}
          allSelected={sortedPresets.length > 0 && sortedPresets.every((preset) => selectedPresetIds.has(preset.id))}
          onToggleSelectAll={() => {
            if (sortedPresets.length > 0 && sortedPresets.every((preset) => selectedPresetIds.has(preset.id))) {
              setSelectedPresetIds(new Set());
            } else {
              setSelectedPresetIds(new Set(sortedPresets.map((preset) => preset.id)));
            }
          }}
          extraAction={
            <Button
              onClick={() => void handleMoveSelected()}
              disabled={selectedPresetIds.size === 0 || presetFolders.length === 0 || movingSelected}
              className="flex-1 px-3 py-2 text-xs"
              title={localizeUi("lorebook.editor.batch.move")}
            >
              <FolderInput size="0.75rem" />
              {localizeUi("lorebook.editor.batch.move")}
            </Button>
          }
          onExport={() => void handleExportSelected()}
          onDelete={handleDeleteSelected}
          onDone={exitSelectionMode}
          exporting={exportingSelected}
        />
      )}
      <ImportExportModal
        open={presetImportExportOpen}
        onClose={() => setPresetImportExportOpen(false)}
        title={localizeUi("ui.modals.importExport.presetsTitle")}
        importDescription={localizeUi("ui.modals.importExport.presetsImportDescription")}
        exportDescription={localizeUi("ui.modals.importExport.presetsExportDescription")}
        items={(presets ?? []).map((preset) => ({
          id: preset.id,
          name: preset.name,
          icon: <LibraryArt src={resolvePresetArtwork(preset)} kind="preset" className={LIBRARY_ROW_ART} />,
        }))}
        folders={presetFolders}
        onImport={() => openModal("import-preset")}
        onExport={(ids) => void exportPresetIds(ids)}
        exporting={exportingSelected}
      />
    </>
  );

  return (
    <div className="flex min-h-full flex-col gap-2 p-3">
      {/* One long button split by "|", the same height as the other panels' Download | Open Library. */}
      <SegmentedButtons
        groupLabel={localizeUi("navigation.topbar.presets")}
        buttons={(
          [
            ["presets", FileText, "ui.panels.presetspanel.prompts"],
            ["regex", Regex, "ui.panels.regexsection.regexes"],
            ["functions", Wrench, "ui.panels.functionssection.functions"],
            ["profiles", SlidersHorizontal, "ui.panels.profilessection.profiles"],
          ] as const
        ).map(([value, icon, labelKey]) => ({
          icon,
          label: localizeUi(labelKey),
          pressed: tab === value,
          onClick: () => setTab(value),
        }))}
      />
      <div className={tab === "presets" ? "contents" : "hidden"}>{presetLibrary}</div>

      <div className={tab === "functions" ? "contents" : "hidden"}>
        <FunctionsSection
          tabActive={tab === "functions"}
          selectionMode={selectionTarget === "functions"}
          setSelectionMode={(enabled) => {
            if (enabled) {
              setSelectedPresetIds(new Set());
              setSelectionTarget("functions");
            } else {
              setSelectionTarget((target) => (target === "functions" ? null : target));
            }
          }}
          customToolRows={customToolRows}
          customToolCapabilities={customToolCapabilities}
          handleCreateFunction={handleCreateFunction}
          handleImportFunctions={handleImportFunctions}
          handleExportFunctions={handleExportFunctions}
          functionImportError={functionImportError}
          functionImportSuccess={functionImportSuccess}
          functionImportReviews={functionImportReviews}
          draggedFunctionId={draggedFunctionId}
          functionDragReadyId={functionDragReadyId}
          setDraggedFunctionId={setDraggedFunctionId}
          setFunctionDragReadyId={setFunctionDragReadyId}
          handleFunctionDrop={handleFunctionDrop}
          handleFunctionReorderToIndex={handleFunctionReorderToIndex}
          openToolDetail={openToolDetail}
          updateCustomTool={updateCustomTool}
          deleteCustomTool={deleteCustomTool}
        />
      </div>

      <div className={tab === "regex" ? "contents" : "hidden"}>
        <RegexSection
          tabActive={tab === "regex"}
          selectionMode={selectionTarget === "regex"}
          setSelectionMode={(enabled) => {
            if (enabled) {
              setSelectedPresetIds(new Set());
              setSelectionTarget("regex");
            } else {
              setSelectionTarget((target) => (target === "regex" ? null : target));
            }
          }}
          handleCreateRegex={handleCreateRegex}
          handleImportRegex={handleImportRegex}
          handleExportRegex={handleExportRegex}
          regexImportError={regexImportError}
          regexImportWarning={regexImportWarning}
          regexImportSuccess={regexImportSuccess}
          sortedRegexScripts={sortedRegexScripts}
          draggedRegexId={draggedRegexId}
          regexDragReadyId={regexDragReadyId}
          setDraggedRegexId={setDraggedRegexId}
          setRegexDragReadyId={setRegexDragReadyId}
          handleRegexDrop={handleRegexDrop}
          handleRegexReorderToIndex={handleRegexReorderToIndex}
          openRegexDetail={openRegexDetail}
          updateRegex={updateRegex}
          deleteRegex={deleteRegex}
        />
      </div>

      <div className={tab === "profiles" ? "contents" : "hidden"}>
        <ProfilesSection
          tabActive={tab === "profiles"}
          selectionMode={selectionTarget === "profiles"}
          setSelectionMode={(enabled) => {
            if (enabled) {
              setSelectedPresetIds(new Set());
              setSelectionTarget("profiles");
            } else {
              setSelectionTarget((target) => (target === "profiles" ? null : target));
            }
          }}
          activeChatMode={activeChat?.mode ?? null}
        />
      </div>

      {activeChat && (
        <ChoiceSelectionModal
          open={!!choiceModalPresetId}
          onClose={() => setChoiceModalPresetId(null)}
          presetId={choiceModalPresetId}
          chatId={activeChat.id}
          existingChoices={
            typeof activeChat.metadata === "string"
              ? (JSON.parse(activeChat.metadata).presetChoices ?? {})
              : ((activeChat.metadata as any)?.presetChoices ?? {})
          }
        />
      )}
      {presetContextMenu.menu && (
        <ContextMenu
          x={presetContextMenu.menu.x}
          y={presetContextMenu.menu.y}
          targetDocument={presetContextMenu.menu.targetDocument}
          title={presetContextMenu.menu.data.name}
          onClose={presetContextMenu.close}
          items={((): ContextMenuItem[] => {
            const target = presetContextMenu.menu.data;
            return [
              ...chatResourceItems({ version: 1, kind: "preset", ids: [target.id], label: target.name }),
              ...(canAssignToActiveChat && activePresetId === target.id
                ? [
                    {
                      label: localizeUi("ui.panels.presetspanel.unassignFromChat"),
                      icon: <Check size="0.75rem" />,
                      onSelect: () => selectPreset(target.id),
                    },
                  ]
                : []),
              ...(!target.isDefault
                ? [
                    {
                      label: localizeUi("ui.panels.presetspanel.setAsDefault"),
                      icon: <Star size="0.75rem" />,
                      onSelect: () => setDefaultPreset.mutate(target.id),
                    },
                  ]
                : []),
              {
                label: localizeUi("ui.contextMenu.moveToFolder"),
                icon: <FolderInput size="0.75rem" />,
                dividerBefore: true,
                onSelect: () => {
                  void (async () => {
                    try {
                      const targetFolderId = await promptMoveToFolder({
                        folders: presetFolders,
                        message: localizeUi("ui.folders.chooseFolderForItems", { count: 1 }),
                        onCreateFolder: async () => {
                          const folderName = await promptNewFolderName(localizeUi);
                          if (!folderName) return null;
                          const created = await createPresetFolder.mutateAsync({ name: folderName });
                          presetFolderExpansion.expand(created.id);
                          return created.id;
                        },
                      });
                      if (targetFolderId === undefined) return;
                      await movePresetItem.mutateAsync({ itemIds: [target.id], folderId: targetFolderId });
                    } catch (error) {
                      toastError(error, localizeUi("ui.folders.moveFailed"));
                    }
                  })();
                },
              },
              {
                label: localizeUi("ui.panels.presetspanel.replacePresetPicture"),
                icon: <Camera size="0.75rem" />,
                onSelect: () => handlePickPresetImage(target.id),
              },
              {
                label: localizeUi("ui.presets.sectionstab.duplicate"),
                icon: <Copy size="0.75rem" />,
                onSelect: () => duplicatePreset.mutate(target.id),
              },
              {
                label: localizeUi("lorebook.editor.batch.delete"),
                icon: <Trash2 size="0.75rem" />,
                destructive: true,
                dividerBefore: true,
                onSelect: () => {
                  void (async () => {
                    const message = localizeUi("ui.panels.agentspanel.deleteValue1", { value1: target.name });
                    if (!target.isStock) {
                      deleteWithUndo(target.id, target.name, () => deletePreset.mutateAsync(target.id));
                    } else if (
                      await showConfirmDialog({
                        title: localizeUi("ui.panels.presetspanel.deletePreset_a513ba6"),
                        message: target.isStock
                          ? `${message}\n\n${localizeUi("presets.builtIn.deleteRestores", { name: target.name })}`
                          : message,
                        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                        tone: "destructive",
                      })
                    ) {
                      deletePreset.mutate(target.id);
                    }
                  })();
                },
              },
            ];
          })()}
        />
      )}
    </div>
  );
}

function RegexSection({
  tabActive,
  selectionMode,
  setSelectionMode,
  handleCreateRegex,
  handleImportRegex,
  handleExportRegex,
  regexImportError,
  regexImportWarning,
  regexImportSuccess,
  sortedRegexScripts,
  draggedRegexId,
  regexDragReadyId,
  setDraggedRegexId,
  setRegexDragReadyId,
  handleRegexDrop,
  handleRegexReorderToIndex,
  openRegexDetail,
  updateRegex,
  deleteRegex,
}: {
  tabActive: boolean;
  selectionMode: boolean;
  setSelectionMode: (enabled: boolean) => void;
  handleCreateRegex: () => void;
  handleImportRegex: (files: File[]) => Promise<ImportFileResult[]>;
  handleExportRegex: (scripts?: RegexScriptRow[]) => void;
  regexImportError: string | null;
  regexImportWarning: string | null;
  regexImportSuccess: string | null;
  sortedRegexScripts: RegexScriptRow[];
  draggedRegexId: string | null;
  regexDragReadyId: string | null;
  setDraggedRegexId: Dispatch<SetStateAction<string | null>>;
  setRegexDragReadyId: Dispatch<SetStateAction<string | null>>;
  handleRegexDrop: (targetId: string) => void;
  handleRegexReorderToIndex: (sourceId: string, targetIdx: number) => void;
  openRegexDetail: (id: string) => void;
  updateRegex: ReturnType<typeof useUpdateRegexScript>;
  deleteRegex: ReturnType<typeof useDeleteRegexScript>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // Another tab can end selection mode through the parent, so drop the checks when it does.
  const [selectionModeSeen, setSelectionModeSeen] = useState(selectionMode);
  if (selectionModeSeen !== selectionMode) {
    setSelectionModeSeen(selectionMode);
    if (!selectionMode) setSelectedIds(new Set());
  }
  const [deleting, setDeleting] = useState(false);
  const [showExecutionOrder, setShowExecutionOrder] = useState(false);
  const [editingFolder, setEditingFolder] = useState<EditingLibraryFolder>(null);
  const { data: folders = [], isError: foldersError } = useLibraryFolders("regex");
  const createFolder = useCreateLibraryFolder("regex");
  const updateFolder = useUpdateLibraryFolder("regex");
  const deleteFolder = useDeleteLibraryFolder("regex");
  const moveScripts = useMoveLibraryItem("regex");
  const setScriptsEnabled = useSetRegexScriptsEnabled();
  const [search, setSearch] = useState("");
  const [movingSelected, setMovingSelected] = useState(false);
  const [regexImportOpen, setRegexImportOpen] = useState(false);
  const [regexImportExportOpen, setRegexImportExportOpen] = useState(false);
  const busy = deleting || setScriptsEnabled.isPending || moveScripts.isPending || movingSelected;
  const flat = showExecutionOrder || folders.length === 0;
  const query = search.trim().toLowerCase();
  const searching = query.length > 0;
  // Reorder is index-based on the full list, so drag is off while a search hides rows.
  const reorderable = flat && !searching;
  const visibleScripts = searching
    ? sortedRegexScripts.filter(
        (script) => script.name.toLowerCase().includes(query) || script.findRegex.toLowerCase().includes(query),
      )
    : sortedRegexScripts;
  const folderByScriptId = new Map(folders.flatMap((folder) => folder.itemIds.map((id) => [id, folder.id] as const)));
  const rowsByFolder = new Map<string | null, RegexScriptRow[]>();
  for (const script of visibleScripts) {
    const folderId = folderByScriptId.get(script.id) ?? null;
    const rows = rowsByFolder.get(folderId);
    if (rows) rows.push(script);
    else rowsByFolder.set(folderId, [script]);
  }
  const reportError = () => toast.error(localizeUi("regex.library.saveFailed"));
  const { openMoveMenu, moveMenu } = useLibraryMoveMenu(folders, moveScripts, reportError);
  // Nested folders (#10402): a folder counts and shows the scripts of its subfolders too.
  const tree = folderTree(folders);
  const renderFolder = (folder: LibraryFolder, parentPaused: boolean): ReactNode => {
    const scripts = rowsByFolder.get(folder.id) ?? [];
    const count = [...tree.subtreeOf(folder.id)].reduce((total, id) => total + (rowsByFolder.get(id)?.length ?? 0), 0);
    if (searching && count === 0) return null;
    const subfolders = tree
      .childrenOf(folder.id)
      .map((child) => renderFolder(child, parentPaused || Boolean(folder.paused)))
      .filter(Boolean);
    return (
      <PausableLibraryFolder
        key={folder.id}
        folder={folder}
        folders={folders}
        tree={tree}
        subfolders={subfolders}
        parentPaused={parentPaused}
        dataAttribute="data-regex-folder"
        itemCount={scripts.length}
        itemCountLabel={localizeUi("regex.library.scriptCount", { count })}
        switchLabel={localizeUi("regex.library.folderSwitch", { name: folder.name })}
        switchHint={localizeUi(parentPaused ? "regex.library.pausedByFolder" : "regex.library.folderSwitchHint")}
        deleteConfirmMessage={localizeUi("regex.library.deleteFolderConfirm", { name: folder.name })}
        editingFolder={editingFolder}
        setEditingFolder={setEditingFolder}
        createFolder={createFolder}
        updateFolder={updateFolder}
        deleteFolder={deleteFolder}
        onError={reportError}
        busy={busy}
        selectionMode={selectionMode}
        searching={searching}
      >
        {scripts.length > 0 ? (
          <VirtualRows
            listKey={`presets:regex:${folder.id}`}
            items={scripts}
            dragId={draggedRegexId}
            gap={8}
            estimate={72}
            render={renderScript}
          />
        ) : subfolders.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">{localizeUi("regex.library.emptyFolder")}</p>
        ) : null}
      </PausableLibraryFolder>
    );
  };
  const handleCreateFolder = async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createFolder.mutate(
      { name },
      {
        onSuccess: () => {
          setShowExecutionOrder(false);
        },
        onError: reportError,
      },
    );
  };
  const handleMoveSelected = async () => {
    const ids = selectedScripts.map((script) => script.id);
    if (busy || ids.length === 0) return;

    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined) return;

      try {
        await moveScripts.mutateAsync({ itemIds: ids, folderId: targetFolderId });
      } catch {
        reportError();
      }
    } finally {
      setMovingSelected(false);
    }
  };
  // Bulk actions act only on rows the search shows; hidden checks come back when it clears.
  const selectedScripts = visibleScripts.filter((script) => selectedIds.has(script.id));
  const toggleSelection = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const deleteSelected = async () => {
    if (busy || selectedScripts.length === 0) return;
    setDeleting(true);
    try {
      if (
        !(await showConfirmDialog({
          title: localizeUi("regex.bulk.deleteTitle"),
          message: localizeUi("regex.bulk.deleteConfirm", { count: selectedScripts.length }),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      )
        return;
      const results = await Promise.allSettled(selectedScripts.map((script) => deleteRegex.mutateAsync(script.id)));
      const failedIds = selectedScripts
        .filter((_, index) => results[index]?.status === "rejected")
        .map((script) => script.id);
      setSelectedIds(new Set(failedIds));
      if (failedIds.length > 0) {
        toast.error(localizeUi("regex.bulk.deleteFailed", { count: failedIds.length }));
      } else {
        setSelectionMode(false);
      }
    } finally {
      setDeleting(false);
    }
  };
  const { startTouchDrag: startRegexTouchDrag } = useTouchFolderDrag({
    onActivate: (scriptId) => {
      setDraggedRegexId(scriptId);
      setRegexDragReadyId(scriptId);
    },
    onDrop: (scriptId, x, y) => {
      if (!reorderable) return;
      const targetIdx = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: '[data-touch-reorder-item="preset-regex"]',
        rootSelector: "[data-preset-regex-root]",
        itemCount: sortedRegexScripts.length,
      });
      setDraggedRegexId(null);
      setRegexDragReadyId(null);
      if (targetIdx === null) return;
      handleRegexReorderToIndex(scriptId, targetIdx);
    },
    onCancel: () => {
      setDraggedRegexId(null);
      setRegexDragReadyId(null);
    },
  });

  const renderScript = (script: RegexScriptRow, index: number) => {
    const placements = (() => {
      try {
        return JSON.parse(script.placement) as string[];
      } catch {
        return [];
      }
    })();
    const enabled = script.enabled === "true";
    const paused = script.pausedByFolder === true;
    return (
      <div
        key={script.id}
        data-touch-reorder-item="preset-regex"
        data-touch-reorder-index={index}
        className={cn(
          "mp-surface group flex flex-wrap items-start gap-2 p-2",
          draggedRegexId === script.id && "opacity-40",
        )}
        draggable={reorderable && !selectionMode && regexDragReadyId === script.id}
        onDragStart={(event) => {
          setDraggedRegexId(script.id);
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", script.id);
        }}
        onDragOver={(event) => {
          if (draggedRegexId && draggedRegexId !== script.id) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          handleRegexDrop(script.id);
        }}
        onDragEnd={() => {
          setDraggedRegexId(null);
          setRegexDragReadyId(null);
        }}
      >
        {selectionMode ? (
          <label className="flex min-h-11 w-6 shrink-0 cursor-pointer items-center justify-center">
            <Checkbox
              checked={selectedIds.has(script.id)}
              disabled={busy}
              onChange={() => toggleSelection(script.id)}
              aria-label={localizeUi("regex.bulk.selectEntry", { name: script.name })}
              className="h-4 w-4 accent-[var(--primary)]"
            />
          </label>
        ) : reorderable ? (
          <button
            type="button"
            className="mari-chrome-accent-text-muted mari-accent-animated flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded-(--mp-radius-control) opacity-100 transition-all hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] active:cursor-grabbing [@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:group-focus-within:opacity-100 [@media(pointer:fine)]:group-hover:opacity-100"
            title={localizeUi("ui.lorebooks.lorebookentryrow.dragToReorder")}
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => {
              event.stopPropagation();
              setRegexDragReadyId(script.id);
            }}
            onMouseUp={(event) => {
              event.stopPropagation();
              setRegexDragReadyId(null);
            }}
            onTouchStart={(event) => {
              event.stopPropagation();
              startRegexTouchDrag(event, script.id, {
                allowInteractiveTarget: true,
                sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-reorder-item="preset-regex"]'),
              });
            }}
          >
            <GripVertical size="0.8125rem" />
          </button>
        ) : null}
        <Regex size="0.875rem" className="mt-0.5 shrink-0 text-[var(--marinara-chat-chrome-button-text)]" />
        <button
          className={cn(
            "min-w-0 flex-1 basis-[min(100%,10rem)] rounded-[var(--mp-radius-control)] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mp-accent)]",
            !enabled && "opacity-50",
          )}
          disabled={busy}
          onClick={() => (selectionMode ? toggleSelection(script.id) : openRegexDetail(script.id))}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="min-w-0 break-words text-[0.8125rem] font-semibold">{script.name}</span>
            {isBuiltInRegexScript(script.id) && <BuiltInPresetBadge />}
            {paused && enabled && (
              <span
                title={localizeUi("regex.library.pausedByFolder")}
                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]"
              >
                <Pause size="0.5rem" aria-hidden="true" />
                <span>{localizeUi("regex.library.pausedByFolder")}</span>
              </span>
            )}
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1">
            <span
              className="min-w-0 flex-1 truncate font-mono text-[0.6875rem] text-[var(--muted-foreground)]"
              title={localizeUi("ui.panels.regexsection.value1Value2", {
                value1: script.findRegex,
                value2: script.flags,
              })}
            >
              /{script.findRegex}/{script.flags}
            </span>
            {placements.map((placement) => (
              <span
                key={placement}
                className="shrink-0 rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]"
              >
                {placement === "ai_output"
                  ? localizeUi("ui.characters.characterregexsection.ai")
                  : localizeUi("ui.characters.advancedtab.user")}
              </span>
            ))}
          </div>
        </button>
        {!selectionMode && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <div
              className="shrink-0"
              title={
                enabled
                  ? localizeUi("ui.characters.characterregexsection.disableRegex")
                  : localizeUi("ui.characters.characterregexsection.enableRegex")
              }
              onClick={(event) => {
                event.stopPropagation();
              }}
            >
              <SettingsSwitch
                ariaLabel={localizeUi(
                  paused && enabled ? "regex.library.pausedScriptSwitch" : "regex.library.scriptSwitch",
                  { name: script.name },
                )}
                switchClassName={paused && enabled ? "saturate-0 opacity-70" : undefined}
                checked={enabled}
                disabled={updateRegex.isPending}
                onChange={(checked) =>
                  updateRegex.mutate({ id: script.id, enabled: checked }, { onError: reportError })
                }
                className="p-0 hover:bg-transparent"
              />
            </div>
            {folders.length > 0 && (
              <Button
                aria-label={localizeUi("regex.library.moveScript", { name: script.name })}
                title={localizeUi("ui.panels.backgroundpicker.moveToFolder")}
                aria-haspopup="menu"
                disabled={busy}
                onClick={(event) => openMoveMenu(event.currentTarget, [script.id])}
                size="small"
                className={ROW_ICON_ACTION}
              >
                <FolderInput size="0.8125rem" />
              </Button>
            )}
            <IconButton
              size="small"
              className={ROW_ICON_ACTION}
              label={localizeUi("ui.characters.characterregexsection.editRegex")}
              onClick={() => openRegexDetail(script.id)}
            >
              <Pencil size="0.8125rem" />
            </IconButton>
            <IconButton
              size="small"
              className={ROW_ICON_ACTION}
              label={localizeUi("ui.characters.characterregexsection.deleteRegex")}
              onClick={async () => {
                if (
                  await showConfirmDialog({
                    title: localizeUi("ui.panels.regexsection.deleteRegex"),
                    message: localizeUi("ui.panels.agentspanel.deleteValue1", { value1: script.name }),
                    confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                    tone: "destructive",
                  })
                ) {
                  deleteRegex.mutate(script.id);
                }
              }}
            >
              <Trash2 size="0.8125rem" />
            </IconButton>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <LibraryToolbar
        tabActive={tabActive}
        tone="presets"
        create={{
          label: localizeUi("ui.characters.characterregexsection.createRegex"),
          title: localizeUi("ui.characters.characterregexsection.createRegex"),
          onClick: handleCreateRegex,
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.regexesTitle"),
          title: localizeUi("ui.modals.importExport.regexesTitle"),
          unified: true,
          onClick: () => setRegexImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: localizeUi(selectionMode ? "regex.bulk.exitSelection" : "regex.bulk.select"),
          title: localizeUi(selectionMode ? "regex.bulk.exitSelection" : "regex.bulk.select"),
          disabled: busy || sortedRegexScripts.length === 0,
          onToggle: () => {
            setSelectionMode(!selectionMode);
            if (selectionMode) setSelectedIds(new Set());
          },
        }}
        search={{ value: search, placeholder: localizeUi("search.panels.regexes"), onChange: setSearch }}
        moreActions={{
          items: [
            {
              label: localizeUi("ui.characters.characterregexsection.exportRegexesToJson"),
              icon: <Upload size="0.75rem" />,
              disabled: sortedRegexScripts.length === 0,
              onSelect: () => handleExportRegex(),
            },
            ...buildFolderCollapseActions(localizeUi, {
              hasFolders: !flat && folders.length > 0,
              allCollapsed: folders.every((folder) => folder.collapsed),
              allExpanded: folders.every((folder) => !folder.collapsed),
              forcedOpen: searching,
              onFoldAll: () => {
                for (const folder of folders) {
                  if (!folder.collapsed)
                    updateFolder.mutate({ id: folder.id, collapsed: true }, { onError: reportError });
                }
              },
              onOpenAll: () => {
                for (const folder of folders) {
                  if (folder.collapsed)
                    updateFolder.mutate({ id: folder.id, collapsed: false }, { onError: reportError });
                }
              },
            }),
          ],
        }}
        folder={{
          label: localizeUi("ui.panels.backgroundpicker.newFolder"),
          disabled: createFolder.isPending || foldersError,
          onCreate: () => void handleCreateFolder(),
          toggle:
            folders.length > 0
              ? {
                  label: localizeUi("regex.library.executionOrder"),
                  active: showExecutionOrder,
                  onToggle: () => setShowExecutionOrder((current) => !current),
                }
              : undefined,
        }}
      />
      <div className="flex flex-col gap-2">
        <div className="px-1 text-[0.6875rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.regexsection.findReplacePatternsAppliedToAiOutputOrUser")}
        </div>
        <LibrarySectionHeader
          title={localizeUi("ui.library.section.regexes")}
          onNewFolder={() => void handleCreateFolder()}
        />
        {foldersError && (
          <p role="alert" className="text-xs text-[var(--destructive)]">
            {localizeUi("regex.library.loadFailed")}
          </p>
        )}
        {regexImportError && (
          <div className="rounded-[var(--mp-radius-surface)] border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-3 py-2 text-xs text-[var(--marinara-chat-chrome-panel-text)]">
            {regexImportError}
          </div>
        )}
        {regexImportWarning && <div className="px-1 text-xs text-amber-500">{regexImportWarning}</div>}
        {regexImportSuccess && <div className="px-1 text-xs text-green-500">{regexImportSuccess}</div>}
        {sortedRegexScripts.length === 0 && folders.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">
            {localizeUi("ui.panels.regexsection.noRegexesYet")}
          </p>
        ) : searching && visibleScripts.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">{localizeUi("search.panels.noMatches")}</p>
        ) : (
          <div data-preset-regex-root className="flex flex-col gap-2">
            {flat ? (
              <VirtualRows
                listKey="presets:regex:flat"
                items={visibleScripts}
                dragId={draggedRegexId}
                gap={8}
                estimate={72}
                render={renderScript}
              />
            ) : (
              <>
                {tree.roots.map((folder) => renderFolder(folder, false))}
                <VirtualRows
                  listKey="presets:regex:root"
                  items={rowsByFolder.get(null) ?? []}
                  dragId={draggedRegexId}
                  gap={8}
                  estimate={72}
                  render={renderScript}
                />
              </>
            )}
          </div>
        )}
        {selectionMode && (
          <SelectionActionBar
            placement="panel"
            selectedCount={selectedScripts.length}
            allSelected={visibleScripts.length > 0 && visibleScripts.every((script) => selectedIds.has(script.id))}
            onToggleSelectAll={() => {
              if (visibleScripts.length > 0 && visibleScripts.every((script) => selectedIds.has(script.id))) {
                setSelectedIds(new Set());
              } else {
                setSelectedIds(new Set(visibleScripts.map((script) => script.id)));
              }
            }}
            onExport={() => handleExportRegex(selectedScripts)}
            onDelete={() => void deleteSelected()}
            onDone={() => {
              setSelectedIds(new Set());
              setSelectionMode(false);
            }}
            exportDisabled={busy}
            deleteDisabled={busy}
            busy={busy}
            secondaryActions={
              <>
                {([true, false] as const).map((enabled) => {
                  const fullLabel = localizeUi(
                    enabled ? "regex.library.enableSelected" : "regex.library.disableSelected",
                  );
                  return (
                    <Button
                      key={String(enabled)}
                      disabled={busy || selectedScripts.length === 0}
                      onClick={() =>
                        setScriptsEnabled.mutate(
                          { scriptIds: selectedScripts.map((script) => script.id), enabled },
                          { onError: reportError },
                        )
                      }
                      className="min-w-0 flex-1 px-2 py-2 text-xs"
                      title={fullLabel}
                      aria-label={fullLabel}
                    >
                      {enabled ? (
                        <Power size="0.75rem" className="shrink-0" />
                      ) : (
                        <PowerOff size="0.75rem" className="shrink-0" />
                      )}
                      <span className="truncate">
                        {localizeUi(enabled ? "ui.panels.lorebookspanel.enable" : "ui.panels.lorebookspanel.disable")}
                      </span>
                    </Button>
                  );
                })}
                <Button
                  disabled={busy || selectedScripts.length === 0 || folders.length === 0}
                  onClick={() => void handleMoveSelected()}
                  className="min-w-0 flex-1 px-2 py-2 text-xs"
                  title={localizeUi("lorebook.editor.batch.move")}
                >
                  <FolderInput size="0.75rem" className="shrink-0" />
                  <span className="truncate">{localizeUi("lorebook.editor.batch.move")}</span>
                </Button>
              </>
            }
          />
        )}
        {moveMenu}
        <ImportExportModal
          open={regexImportExportOpen}
          onClose={() => setRegexImportExportOpen(false)}
          title={localizeUi("ui.modals.importExport.regexesTitle")}
          importDescription={localizeUi("ui.modals.importExport.regexesImportDescription")}
          exportDescription={localizeUi("ui.modals.importExport.regexesExportDescription")}
          items={sortedRegexScripts.map((script) => ({ id: script.id, name: script.name }))}
          folders={folders}
          onImport={() => setRegexImportOpen(true)}
          onExport={(ids) => {
            const idSet = new Set(ids);
            handleExportRegex(sortedRegexScripts.filter((script) => idSet.has(script.id)));
          }}
        />
        <ImportFileModal
          open={regexImportOpen}
          onClose={() => setRegexImportOpen(false)}
          title={localizeUi("ui.characters.characterregexsection.importRegexesFromJson")}
          prompt={localizeUi("ui.modals.import.dropRegexFiles")}
          accept=".json,.zip,application/json,application/zip"
          badges={[
            { label: localizeUi("ui.modals.importcharactermodal.json") },
            { label: localizeUi("ui.modals.import.zip") },
          ]}
          onImportFiles={handleImportRegex}
        />
      </div>
    </>
  );
}

function FunctionsSection({
  tabActive,
  selectionMode,
  setSelectionMode,
  customToolRows,
  customToolCapabilities,
  handleCreateFunction,
  handleImportFunctions,
  handleExportFunctions,
  functionImportError,
  functionImportSuccess,
  functionImportReviews,
  draggedFunctionId,
  functionDragReadyId,
  setDraggedFunctionId,
  setFunctionDragReadyId,
  handleFunctionDrop,
  handleFunctionReorderToIndex,
  openToolDetail,
  updateCustomTool,
  deleteCustomTool,
}: {
  tabActive: boolean;
  selectionMode: boolean;
  setSelectionMode: (enabled: boolean) => void;
  customToolRows: CustomToolRow[];
  customToolCapabilities?: CustomToolCapabilities;
  handleCreateFunction: () => void;
  handleImportFunctions: (files: File[]) => Promise<ImportFileResult[]>;
  handleExportFunctions: (tools?: CustomToolRow[]) => void;
  functionImportError: string | null;
  functionImportSuccess: string | null;
  functionImportReviews: CustomToolImportReview[];
  draggedFunctionId: string | null;
  functionDragReadyId: string | null;
  setDraggedFunctionId: Dispatch<SetStateAction<string | null>>;
  setFunctionDragReadyId: Dispatch<SetStateAction<string | null>>;
  handleFunctionDrop: (targetId: string) => void;
  handleFunctionReorderToIndex: (sourceId: string, targetIdx: number) => void;
  openToolDetail: (id: string) => void;
  updateCustomTool: ReturnType<typeof useUpdateCustomTool>;
  deleteCustomTool: ReturnType<typeof useDeleteCustomTool>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // Another tab can end selection mode through the parent, so drop the checks when it does.
  const [selectionModeSeen, setSelectionModeSeen] = useState(selectionMode);
  if (selectionModeSeen !== selectionMode) {
    setSelectionModeSeen(selectionMode);
    if (!selectionMode) setSelectedIds(new Set());
  }
  const [deleting, setDeleting] = useState(false);
  const [showManualOrder, setShowManualOrder] = useState(false);
  const [editingFolder, setEditingFolder] = useState<EditingLibraryFolder>(null);
  const { data: folders = [], isError: foldersError } = useLibraryFolders("functions");
  const createFolder = useCreateLibraryFolder("functions");
  const updateFolder = useUpdateLibraryFolder("functions");
  const deleteFolder = useDeleteLibraryFolder("functions");
  const moveTools = useMoveLibraryItem("functions");
  const setToolsEnabled = useSetCustomToolsEnabled();
  const [search, setSearch] = useState("");
  const [movingSelected, setMovingSelected] = useState(false);
  const [functionsImportOpen, setFunctionsImportOpen] = useState(false);
  const [functionsImportExportOpen, setFunctionsImportExportOpen] = useState(false);
  const busy = deleting || setToolsEnabled.isPending || moveTools.isPending || movingSelected;
  const flat = showManualOrder || folders.length === 0;
  const query = search.trim().toLowerCase();
  const searching = query.length > 0;
  // Reorder is index-based on the full list, so drag is off while a search hides rows.
  const reorderable = flat && !searching;
  const visibleTools = searching
    ? customToolRows.filter(
        (tool) => tool.name.toLowerCase().includes(query) || (tool.description ?? "").toLowerCase().includes(query),
      )
    : customToolRows;
  const folderByToolId = new Map(folders.flatMap((folder) => folder.itemIds.map((id) => [id, folder.id] as const)));
  const rowsByFolder = new Map<string | null, CustomToolRow[]>();
  for (const tool of visibleTools) {
    const folderId = folderByToolId.get(tool.id) ?? null;
    const rows = rowsByFolder.get(folderId);
    if (rows) rows.push(tool);
    else rowsByFolder.set(folderId, [tool]);
  }
  const reportError = () => toast.error(localizeUi("functions.library.saveFailed"));
  const { openMoveMenu, moveMenu } = useLibraryMoveMenu(folders, moveTools, reportError);
  // Nested folders (#10402): a folder counts and shows the tools of its subfolders too.
  const tree = folderTree(folders);
  const renderFolder = (folder: LibraryFolder, parentPaused: boolean): ReactNode => {
    const tools = rowsByFolder.get(folder.id) ?? [];
    const count = [...tree.subtreeOf(folder.id)].reduce((total, id) => total + (rowsByFolder.get(id)?.length ?? 0), 0);
    if (searching && count === 0) return null;
    const subfolders = tree
      .childrenOf(folder.id)
      .map((child) => renderFolder(child, parentPaused || Boolean(folder.paused)))
      .filter(Boolean);
    return (
      <PausableLibraryFolder
        key={folder.id}
        folder={folder}
        folders={folders}
        tree={tree}
        subfolders={subfolders}
        parentPaused={parentPaused}
        dataAttribute="data-function-folder"
        itemCount={tools.length}
        itemCountLabel={localizeUi("functions.library.functionCount", { count })}
        switchLabel={localizeUi("functions.library.folderSwitch", { name: folder.name })}
        switchHint={localizeUi(
          parentPaused ? "functions.library.pausedByFolder" : "functions.library.folderSwitchHint",
        )}
        deleteConfirmMessage={localizeUi("functions.library.deleteFolderConfirm", { name: folder.name })}
        editingFolder={editingFolder}
        setEditingFolder={setEditingFolder}
        createFolder={createFolder}
        updateFolder={updateFolder}
        deleteFolder={deleteFolder}
        onError={reportError}
        busy={busy}
        selectionMode={selectionMode}
        searching={searching}
      >
        {tools.length > 0 ? (
          <VirtualRows
            listKey={`presets:tools:${folder.id}`}
            items={tools}
            dragId={draggedFunctionId}
            gap={8}
            estimate={72}
            render={renderTool}
          />
        ) : subfolders.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">
            {localizeUi("functions.library.emptyFolder")}
          </p>
        ) : null}
      </PausableLibraryFolder>
    );
  };
  const handleCreateFolder = async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createFolder.mutate(
      { name },
      {
        onSuccess: () => {
          setShowManualOrder(false);
        },
        onError: reportError,
      },
    );
  };
  const handleMoveSelected = async () => {
    const ids = selectedTools.map((tool) => tool.id);
    if (busy || ids.length === 0) return;

    setMovingSelected(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined) return;

      try {
        await moveTools.mutateAsync({ itemIds: ids, folderId: targetFolderId });
      } catch {
        reportError();
      }
    } finally {
      setMovingSelected(false);
    }
  };
  // Bulk actions act only on rows the search shows; hidden checks come back when it clears.
  const selectedTools = visibleTools.filter((tool) => selectedIds.has(tool.id));
  const toggleSelection = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const deleteSelected = async () => {
    if (busy || selectedTools.length === 0) return;
    setDeleting(true);
    try {
      if (
        !(await showConfirmDialog({
          title: localizeUi("functions.bulk.deleteTitle"),
          message: localizeUi("functions.bulk.deleteConfirm", { count: selectedTools.length }),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      )
        return;
      const results = await Promise.allSettled(selectedTools.map((tool) => deleteCustomTool.mutateAsync(tool.id)));
      const failedIds = selectedTools
        .filter((_, index) => results[index]?.status === "rejected")
        .map((tool) => tool.id);
      setSelectedIds(new Set(failedIds));
      if (failedIds.length > 0) {
        toast.error(localizeUi("functions.bulk.deleteFailed", { count: failedIds.length }));
      } else {
        setSelectionMode(false);
      }
    } finally {
      setDeleting(false);
    }
  };
  const { startTouchDrag: startFunctionTouchDrag } = useTouchFolderDrag({
    onActivate: (toolId) => {
      setDraggedFunctionId(toolId);
      setFunctionDragReadyId(toolId);
    },
    onDrop: (toolId, x, y) => {
      if (!reorderable) return;
      const targetIdx = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: '[data-touch-reorder-item="preset-function"]',
        rootSelector: "[data-preset-functions-root]",
        itemCount: customToolRows.length,
      });
      setDraggedFunctionId(null);
      setFunctionDragReadyId(null);
      if (targetIdx === null) return;
      handleFunctionReorderToIndex(toolId, targetIdx);
    },
    onCancel: () => {
      setDraggedFunctionId(null);
      setFunctionDragReadyId(null);
    },
  });

  const renderTool = (tool: CustomToolRow, index: number) => {
    const enabled = tool.enabled === "true" || tool.enabled === "1";
    const paused = tool.pausedByFolder === true;
    const scriptUnavailable =
      tool.executionType === "script" && customToolCapabilities?.scriptExecutionEnabled === false;
    const parameterCount = getFunctionParameterCount(tool.parametersSchema);

    return (
      <div
        key={tool.id}
        data-touch-reorder-item="preset-function"
        data-touch-reorder-index={index}
        className={cn(
          "mp-surface group flex flex-wrap items-start gap-2 p-2",
          draggedFunctionId === tool.id && "opacity-40",
        )}
        draggable={reorderable && !selectionMode && functionDragReadyId === tool.id}
        onDragStart={(event) => {
          setDraggedFunctionId(tool.id);
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", tool.id);
        }}
        onDragOver={(event) => {
          if (draggedFunctionId && draggedFunctionId !== tool.id) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          handleFunctionDrop(tool.id);
        }}
        onDragEnd={() => {
          setDraggedFunctionId(null);
          setFunctionDragReadyId(null);
        }}
      >
        {selectionMode ? (
          <label className="flex min-h-11 w-6 shrink-0 cursor-pointer items-center justify-center">
            <Checkbox
              checked={selectedIds.has(tool.id)}
              disabled={busy}
              onChange={() => toggleSelection(tool.id)}
              aria-label={localizeUi("functions.bulk.selectEntry", { name: tool.name })}
              className="h-4 w-4 accent-[var(--primary)]"
            />
          </label>
        ) : reorderable ? (
          <button
            type="button"
            className="mari-chrome-accent-text-muted mari-accent-animated flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded-(--mp-radius-control) opacity-100 transition-all hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] active:cursor-grabbing [@media(pointer:fine)]:opacity-0 [@media(pointer:fine)]:group-focus-within:opacity-100 [@media(pointer:fine)]:group-hover:opacity-100"
            title={localizeUi("ui.lorebooks.lorebookentryrow.dragToReorder")}
            onClick={(event) => event.stopPropagation()}
            onMouseDown={(event) => {
              event.stopPropagation();
              setFunctionDragReadyId(tool.id);
            }}
            onMouseUp={(event) => {
              event.stopPropagation();
              setFunctionDragReadyId(null);
            }}
            onTouchStart={(event) => {
              event.stopPropagation();
              startFunctionTouchDrag(event, tool.id, {
                allowInteractiveTarget: true,
                sourceElement: event.currentTarget.closest<HTMLElement>('[data-touch-reorder-item="preset-function"]'),
              });
            }}
          >
            <GripVertical size="0.8125rem" />
          </button>
        ) : null}
        <Wrench size="0.875rem" className="mt-0.5 shrink-0 text-[var(--marinara-chat-chrome-button-text)]" />
        <button
          className={cn(
            "min-w-0 flex-1 basis-[min(100%,10rem)] rounded-[var(--mp-radius-control)] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mp-accent)]",
            !enabled && "opacity-50",
          )}
          disabled={busy}
          onClick={() => (selectionMode ? toggleSelection(tool.id) : openToolDetail(tool.id))}
        >
          <div className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 flex-1 truncate font-mono text-[0.8125rem] font-semibold" title={tool.name}>
              {tool.name}
            </span>
            {paused && enabled && (
              <span
                title={localizeUi("functions.library.pausedByFolder")}
                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]"
              >
                <Pause size="0.5rem" aria-hidden="true" />
                <span>{localizeUi("functions.library.pausedByFolder")}</span>
              </span>
            )}
            <span className="shrink-0 rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]">
              {formatFunctionExecutionType(tool.executionType)}
            </span>
            <span className="shrink-0 rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]">
              {parameterCount} {localizeUi("ui.panels.functionssection.param")}
              {parameterCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s")}
            </span>
            {scriptUnavailable && (
              <span className="shrink-0 rounded bg-amber-500/10 px-1 py-0.5 text-[0.5rem] text-amber-400">
                {localizeUi("ui.panels.functionssection.scriptDisabled")}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[0.6875rem] text-[var(--muted-foreground)]">
            {tool.description || localizeUi("ui.panels.agentcard.noDescription")}
          </div>
        </button>
        {!selectionMode && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <div
              className="shrink-0"
              title={
                enabled
                  ? localizeUi("ui.panels.functionssection.disableFunction")
                  : localizeUi("ui.panels.functionssection.enableFunction")
              }
              onClick={(event) => {
                event.stopPropagation();
              }}
            >
              <SettingsSwitch
                ariaLabel={
                  paused && enabled
                    ? localizeUi("functions.library.pausedFunctionSwitch", { name: tool.name })
                    : enabled
                      ? localizeUi("ui.panels.functionssection.disableFunction")
                      : localizeUi("ui.panels.functionssection.enableFunction")
                }
                switchClassName={paused && enabled ? "saturate-0 opacity-70" : undefined}
                checked={enabled}
                disabled={updateCustomTool.isPending}
                onChange={(checked) =>
                  updateCustomTool.mutate({ id: tool.id, enabled: checked }, { onError: reportError })
                }
                className="p-0 hover:bg-transparent"
              />
            </div>
            {folders.length > 0 && (
              <Button
                aria-label={localizeUi("functions.library.moveFunction", { name: tool.name })}
                title={localizeUi("ui.panels.backgroundpicker.moveToFolder")}
                aria-haspopup="menu"
                disabled={busy}
                onClick={(event) => openMoveMenu(event.currentTarget, [tool.id])}
                size="small"
                className={ROW_ICON_ACTION}
              >
                <FolderInput size="0.8125rem" />
              </Button>
            )}
            <IconButton
              size="small"
              className={ROW_ICON_ACTION}
              label={localizeUi("ui.panels.functionssection.editFunction")}
              onClick={() => openToolDetail(tool.id)}
            >
              <Pencil size="0.8125rem" />
            </IconButton>
            <IconButton
              size="small"
              className={ROW_ICON_ACTION}
              label={localizeUi("ui.agents.tooleditor.deleteFunction")}
              onClick={async () => {
                if (
                  await showConfirmDialog({
                    title: localizeUi("ui.panels.functionssection.deleteFunction"),
                    message: localizeUi("ui.panels.agentspanel.deleteValue1", { value1: tool.name }),
                    confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                    tone: "destructive",
                  })
                ) {
                  deleteCustomTool.mutate(tool.id);
                }
              }}
            >
              <Trash2 size="0.8125rem" />
            </IconButton>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <LibraryToolbar
        tabActive={tabActive}
        tone="presets"
        create={{
          label: localizeUi("ui.panels.functionssection.createFunction"),
          title: localizeUi("ui.panels.functionssection.createFunction"),
          onClick: handleCreateFunction,
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.toolsTitle"),
          title: localizeUi("ui.modals.importExport.toolsTitle"),
          unified: true,
          onClick: () => setFunctionsImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: localizeUi(selectionMode ? "functions.bulk.exitSelection" : "functions.bulk.select"),
          title: localizeUi(selectionMode ? "functions.bulk.exitSelection" : "functions.bulk.select"),
          disabled: busy || customToolRows.length === 0,
          onToggle: () => {
            setSelectionMode(!selectionMode);
            if (selectionMode) setSelectedIds(new Set());
          },
        }}
        search={{ value: search, placeholder: localizeUi("search.panels.functions"), onChange: setSearch }}
        moreActions={{
          items: [
            {
              label: localizeUi("ui.panels.functionssection.exportFunctionsToZip"),
              icon: <Upload size="0.75rem" />,
              disabled: customToolRows.length === 0,
              onSelect: () => void handleExportFunctions(),
            },
            ...buildFolderCollapseActions(localizeUi, {
              hasFolders: !flat && folders.length > 0,
              allCollapsed: folders.every((folder) => folder.collapsed),
              allExpanded: folders.every((folder) => !folder.collapsed),
              forcedOpen: searching,
              onFoldAll: () => {
                for (const folder of folders) {
                  if (!folder.collapsed)
                    updateFolder.mutate({ id: folder.id, collapsed: true }, { onError: reportError });
                }
              },
              onOpenAll: () => {
                for (const folder of folders) {
                  if (folder.collapsed)
                    updateFolder.mutate({ id: folder.id, collapsed: false }, { onError: reportError });
                }
              },
            }),
          ],
        }}
        folder={{
          label: localizeUi("ui.panels.backgroundpicker.newFolder"),
          disabled: createFolder.isPending || foldersError,
          onCreate: () => void handleCreateFolder(),
          toggle:
            folders.length > 0
              ? {
                  label: localizeUi("dragDrop.manualOrder"),
                  active: showManualOrder,
                  onToggle: () => setShowManualOrder((current) => !current),
                }
              : undefined,
        }}
      />
      <div className="flex flex-col gap-2">
        <div className="px-1 text-[0.6875rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.functionssection.customFunctionCallsAvailableFromChatSettings")}
        </div>
        <LibrarySectionHeader
          title={localizeUi("ui.library.section.tools")}
          onNewFolder={() => void handleCreateFolder()}
        />
        {functionImportError && (
          <div className="rounded-[var(--mp-radius-surface)] border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-3 py-2 text-xs text-[var(--marinara-chat-chrome-panel-text)]">
            {functionImportError}
          </div>
        )}
        {functionImportSuccess && <div className="px-1 text-xs text-green-500">{functionImportSuccess}</div>}
        {functionImportReviews.length > 0 && (
          <section
            aria-live="polite"
            aria-label={localizeUi("ui.panels.functionssection.executableImportReviewTitle")}
            className="mb-2 rounded-[var(--mp-radius-surface)] border border-[var(--border)] bg-[var(--secondary)]/45 p-3"
          >
            <div className="flex items-start gap-2">
              <ShieldCheck aria-hidden="true" size="0.9375rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.panels.functionssection.executableImportReviewTitle")}
                </h3>
                <p className="mt-0.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                  {localizeUi("ui.panels.functionssection.executableImportReviewDescription")}
                </p>
              </div>
            </div>
            <dl className="mt-2 divide-y divide-[var(--border)]">
              {functionImportReviews.map((review, index) => (
                <div key={`${review.name}-${index}`} className="grid gap-1 py-2 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <dt className="sr-only">{localizeUi("ui.panels.functionssection.functionName")}</dt>
                    <dd className="min-w-0 flex-1 truncate font-mono text-[0.6875rem] font-semibold">{review.name}</dd>
                    <span className="shrink-0 rounded bg-[var(--background)] px-1.5 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)]">
                      {localizeUi(
                        review.executionType === "webhook"
                          ? "ui.panels.functionssection.webhook"
                          : "ui.panels.functionssection.script",
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-0.5 text-[0.625rem]">
                    {review.executionType === "webhook" && (
                      <>
                        <dt className="text-[var(--muted-foreground)]">
                          {localizeUi("ui.panels.functionssection.destinationOrigin")}
                        </dt>
                        <dd className="max-w-40 break-all text-right font-mono text-[var(--foreground)]">
                          {review.destinationOrigin ?? localizeUi("ui.panels.functionssection.invalidWebhookOrigin")}
                        </dd>
                      </>
                    )}
                    <dt className="text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.functionssection.requestedEnabled")}
                    </dt>
                    <dd className="text-right font-medium">
                      {localizeUi(
                        review.requestedEnabled ? "ui.panels.functionssection.yes" : "ui.panels.functionssection.no",
                      )}
                    </dd>
                    <dt className="text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.functionssection.requestedHiddenContext")}
                    </dt>
                    <dd className="text-right font-medium">
                      {localizeUi(
                        review.requestedHiddenContext
                          ? "ui.panels.functionssection.yes"
                          : "ui.panels.functionssection.no",
                      )}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[0.625rem] font-medium leading-relaxed text-[var(--foreground)]">
              {localizeUi("ui.panels.functionssection.importedWebhookSafeState")}
            </p>
            <p className="mt-0.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.functionssection.reviewBeforeEnabling")}
            </p>
          </section>
        )}
        {foldersError && (
          <p role="alert" className="text-xs text-[var(--destructive)]">
            {localizeUi("functions.library.loadFailed")}
          </p>
        )}
        {customToolRows.length === 0 && folders.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">
            {localizeUi("ui.panels.functionssection.noFunctionsYet")}
          </p>
        ) : searching && visibleTools.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">{localizeUi("search.panels.noMatches")}</p>
        ) : (
          <div data-preset-functions-root className="flex flex-col gap-2">
            {flat ? (
              <VirtualRows
                listKey="presets:tools:flat"
                items={visibleTools}
                dragId={draggedFunctionId}
                gap={8}
                estimate={72}
                render={renderTool}
              />
            ) : (
              <>
                {tree.roots.map((folder) => renderFolder(folder, false))}
                <VirtualRows
                  listKey="presets:tools:root"
                  items={rowsByFolder.get(null) ?? []}
                  dragId={draggedFunctionId}
                  gap={8}
                  estimate={72}
                  render={renderTool}
                />
              </>
            )}
          </div>
        )}
        {selectionMode && (
          <SelectionActionBar
            placement="panel"
            selectedCount={selectedTools.length}
            allSelected={visibleTools.length > 0 && visibleTools.every((tool) => selectedIds.has(tool.id))}
            onToggleSelectAll={() => {
              if (visibleTools.length > 0 && visibleTools.every((tool) => selectedIds.has(tool.id))) {
                setSelectedIds(new Set());
              } else {
                setSelectedIds(new Set(visibleTools.map((tool) => tool.id)));
              }
            }}
            onExport={() => void handleExportFunctions(selectedTools)}
            onDelete={() => void deleteSelected()}
            onDone={() => {
              setSelectedIds(new Set());
              setSelectionMode(false);
            }}
            exportDisabled={busy}
            deleteDisabled={busy}
            busy={busy}
            secondaryActions={
              <>
                {([true, false] as const).map((enabled) => {
                  const fullLabel = localizeUi(
                    enabled ? "regex.library.enableSelected" : "regex.library.disableSelected",
                  );
                  return (
                    <Button
                      key={String(enabled)}
                      disabled={busy || selectedTools.length === 0}
                      onClick={() =>
                        setToolsEnabled.mutate(
                          { toolIds: selectedTools.map((tool) => tool.id), enabled },
                          { onError: reportError },
                        )
                      }
                      className="min-w-0 flex-1 px-2 py-2 text-xs"
                      title={fullLabel}
                      aria-label={fullLabel}
                    >
                      {enabled ? (
                        <Power size="0.75rem" className="shrink-0" />
                      ) : (
                        <PowerOff size="0.75rem" className="shrink-0" />
                      )}
                      <span className="truncate">
                        {localizeUi(enabled ? "ui.panels.lorebookspanel.enable" : "ui.panels.lorebookspanel.disable")}
                      </span>
                    </Button>
                  );
                })}
                <Button
                  disabled={busy || selectedTools.length === 0 || folders.length === 0}
                  onClick={() => void handleMoveSelected()}
                  className="min-w-0 flex-1 px-2 py-2 text-xs"
                  title={localizeUi("lorebook.editor.batch.move")}
                >
                  <FolderInput size="0.75rem" className="shrink-0" />
                  <span className="truncate">{localizeUi("lorebook.editor.batch.move")}</span>
                </Button>
              </>
            }
          />
        )}
        {moveMenu}
        <ImportExportModal
          open={functionsImportExportOpen}
          onClose={() => setFunctionsImportExportOpen(false)}
          title={localizeUi("ui.modals.importExport.toolsTitle")}
          importDescription={localizeUi("ui.modals.importExport.toolsImportDescription")}
          exportDescription={localizeUi("ui.modals.importExport.toolsExportDescription")}
          items={customToolRows.map((tool) => ({ id: tool.id, name: tool.name }))}
          folders={folders}
          onImport={() => setFunctionsImportOpen(true)}
          onExport={(ids) => {
            const idSet = new Set(ids);
            void handleExportFunctions(customToolRows.filter((tool) => idSet.has(tool.id)));
          }}
        />
        <ImportFileModal
          open={functionsImportOpen}
          onClose={() => setFunctionsImportOpen(false)}
          title={localizeUi("ui.panels.functionssection.importFunctionsFromZipOrJson")}
          prompt={localizeUi("ui.modals.import.dropToolFiles")}
          accept=".json,.zip,application/json,application/zip"
          badges={[
            { label: localizeUi("ui.modals.importcharactermodal.json") },
            { label: localizeUi("ui.modals.import.zip") },
          ]}
          onImportFiles={handleImportFunctions}
        />
      </div>
    </>
  );
}

function formatFunctionExecutionType(executionType: string) {
  if (executionType === "webhook") return "Webhook";
  if (executionType === "script") return "Script";
  return "Static";
}

function getFunctionParameterCount(parametersSchema: string) {
  try {
    const schema = JSON.parse(parametersSchema || "{}") as { properties?: unknown };
    if (!schema.properties || typeof schema.properties !== "object" || Array.isArray(schema.properties)) return 0;
    return Object.keys(schema.properties).length;
  } catch {
    return 0;
  }
}
