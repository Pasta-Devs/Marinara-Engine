// Lorebook Editor — Full-page detail view
// Replaces the chat area when editing a lorebook.
// Tabs: Overview, Entries
//
// Entries use compact inline rows with an expandable drawer (see
// LorebookEntryRow). The previous "click an entry → navigate to a sub-view"
// flow has been replaced so users can edit row-level params without leaving
// the list. Inspired by SillyTavern's World Info layout.
// ──────────────────────────────────────────────
import { useThreePaneSidebarFold } from "../../hooks/use-three-pane-sidebar-fold";
import { announce } from "../../lib/live-announcer";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import {
  clampLorebookEntryDropSlotToPromptSpot,
  clampLorebookEntryMoveToPromptSpot,
  compareLorebookEntriesByPromptOrder,
  estimateTextTokens,
  lorebookPromptPlacement,
} from "@marinara-engine/shared";
import { useBuiltinEmbeddingOption } from "../connections/BuiltinEmbeddingDetail";
import { lorebookTokenTotal } from "./lorebook-token-total";
import {
  useState,
  useEffect,
  useEffectEvent,
  useCallback,
  useMemo,
  useRef,
  type DragEvent as ReactDragEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  readStoredJson,
  readStoredText,
  removeStoredValue,
  writeStoredJson,
  writeStoredText,
} from "../../lib/stored-settings";
import {
  useLorebook,
  useLorebooks,
  useUpdateLorebook,
  useUploadLorebookImage,
  useLorebookEntries,
  useEntriesAcrossLorebooks,
  useCreateLorebookEntry,
  useDeleteLorebookEntry,
  useDeleteLorebook,
  useBulkDeleteLorebookEntries,
  useReorderLorebookEntries,
  useLorebookFolders,
  useCreateLorebookFolder,
  useUpdateLorebookEntry,
  useBulkUpdateLorebookEntries,
  useReorderLorebookFolders,
  useUpdateLorebookFolder,
  useTransferLorebookEntries,
  useLorebookActivationStats,
  lorebookKeys,
} from "../../hooks/use-lorebooks";
import { LorebookPictureField } from "./LorebookPictureField";
import { useFeatureEnabled } from "../../hooks/use-feature-settings";
import { useCharacterListRows, usePersonas } from "../../hooks/use-characters";
import { useConnections, useDefaultEmbeddingConnection } from "../../hooks/use-connections";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { useSpatialContext } from "../../hooks/use-spatial-context";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { confirmSoftDelete } from "../../lib/soft-delete-confirm";
import { useUIStore } from "../../stores/ui.store";
import { EmbeddingModelNote } from "./EmbeddingModelNote";
import { useChatStore } from "../../stores/chat.store";
import { useSidecarStore } from "../../stores/sidecar.store";
import {
  Save,
  BookOpen,
  FileText,
  Plus,
  Trash2,
  Search,
  Settings2,
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  Globe,
  Users,
  Drama,
  X,
  ArrowUpDown,
  Hash,
  Sparkles,
  Check,
  CheckSquare2,
  Copy,
  ClipboardPaste,
  MoveRight,
  Tag,
  Wand2,
  FlaskConical,
  FolderPlus,
  RefreshCw,
  Info,
  FileUp,
  FileSpreadsheet,
  ListChecks,
  SlidersHorizontal,
  Upload,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
} from "lucide-react";
import { Select } from "../ui/Select";
import { cn, copyToClipboard, getAvatarCropStyle } from "../../lib/utils";
import { tabPlaceKey, useTabPlace } from "../../lib/tab-place";
import { HelpTooltip } from "../ui/HelpTooltip";
import { CharacterSelect } from "../characters/CharacterSelect";
import { appendNewTags } from "../cards/CardTagsField";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { api } from "../../lib/api-client";
import {
  BUILTIN_EMBEDDING_CONNECTION_ID,
  LOCAL_SIDECAR_CONNECTION_ID,
  LIMITS,
  includesTextForMatch,
  testPrimaryKeys,
  testSecondaryKeys,
  buildFolderForest,
  canReparentFolder,
  selectLorebookEntryRange,
  normalizeAvatarCrop,
  type AvatarCrop,
  type Lorebook,
  type LorebookEntry,
  type LorebookFolder,
  type LorebookCategory,
  type BulkUpdateLorebookEntriesInput,
} from "@marinara-engine/shared";
import {
  LorebookEntryDraftContext,
  LorebookEntryDraftsContext,
  LorebookEntryRow,
  OvLoreDetailTarget,
  type LorebookEntryDraft,
  type LorebookEntryDrafts,
} from "./LorebookEntryRow";
import { OvEditorHead } from "../overhaul/EditorChrome";
import { openLibraryPane, openLibrarySection } from "../overhaul/library-navigation";
import { LorebookFolderRow } from "./LorebookFolderRow";
import { LorebookLintPanel } from "./LorebookLintPanel";
import { LorebookBulkEditPanel } from "./LorebookBulkEditPanel";
import { LorebookScanTest, type LorebookScanPreviewMatch } from "./LorebookScanTest";
import { ExpandableTextarea } from "./LorebookFormFields";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { LorebookTextImportDialog } from "./LorebookTextImportDialog";
import { EditorTabNavigation } from "../ui/EditorTabNavigation";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import { readBlobAsDataUrl } from "../../lib/read-file";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { MariFieldReview, MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { Modal } from "../ui/Modal";
import { useOverhaulLook, useOverhaulMobile } from "../../stores/overhaul.store";
import { AvatarCropWidget } from "../ui/AvatarCropWidget";
import { AvatarReplaceActions } from "../ui/AvatarReplaceActions";
import { AvatarGenerationModal } from "../ui/AvatarGenerationModal";
import { Spinner } from "../ui/Spinner";
import {
  NEW_LOREBOOK_ENTRY_NAME,
  createUntouchedNewEntryTracker,
  type UntouchedNewEntryTracker,
} from "../../lib/lorebook-new-entry";
import { quotedName, toastMovedToRecentlyDeleted } from "../../lib/library-trash";
import { OvTagChipsField } from "../overhaul/TagChipsField";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { HAS_LOCAL_MODELS } from "../../lib/build-flags";
import { pickFiles } from "../../lib/pick-files";

// Folder collapse state lives in localStorage — purely a UI preference, not
// worth a server round-trip on every toggle. Keyed per-lorebook so collapse
// state is independent across books.
// Collapsed entry row height (px), the list's guess until a row is measured.
const ENTRY_ROW_ESTIMATE = 56;
const FOLDER_COLLAPSE_KEY_PREFIX = "lorebook-folder-collapsed:";
const LOREBOOK_VECTORIZE_CONNECTION_STORAGE_KEY = "marinara:lorebook-vectorize-connection-id";
/** Stored for an explicit "No semantic search", so the embedding default does not replace it on the next visit. */
const LOREBOOK_VECTORIZE_NONE = "none";

function closestElementFromPoint(x: number, y: number, selector: string) {
  const element = document.elementFromPoint(x, y);
  return element instanceof Element ? element.closest<HTMLElement>(selector) : null;
}

function readCollapsedFolderIds(lorebookId: string | null): Set<string> {
  if (!lorebookId) return new Set();
  const parsed = readStoredJson(`${FOLDER_COLLAPSE_KEY_PREFIX}${lorebookId}`);
  return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
}

function writeCollapsedFolderIds(lorebookId: string, ids: Set<string>) {
  writeStoredJson(`${FOLDER_COLLAPSE_KEY_PREFIX}${lorebookId}`, Array.from(ids));
}

function getKeywordPreviewMatches(entries: LorebookEntry[], text: string) {
  const result = new Map<string, "matched" | "constant">();
  if (!text.trim()) return result;
  for (const entry of entries) {
    if (!entry.enabled) continue;
    if (entry.constant) {
      result.set(entry.id, "constant");
      continue;
    }
    const opts = {
      useRegex: entry.useRegex,
      matchWholeWords: entry.matchWholeWords,
      caseSensitive: entry.caseSensitive,
    };
    const { matched } = testPrimaryKeys(entry.keys, text, opts);
    if (!matched) continue;
    if (entry.selective && entry.secondaryKeys.length > 0) {
      if (!testSecondaryKeys(entry.secondaryKeys, text, entry.selectiveLogic, opts)) continue;
    }
    result.set(entry.id, "matched");
  }
  return result;
}

// Types
const TABS = [
  { id: "overview", label: "Overview", icon: Settings2 },
  { id: "entries", label: "Entries", icon: FileText },
] as const;
type TabId = (typeof TABS)[number]["id"];

const CATEGORY_OPTIONS: Array<{ value: LorebookCategory; label: string; icon: typeof Globe }> = [
  { value: "world", label: "commandCenter.values.lorebookCategory.world", icon: Globe },
  { value: "character", label: "commandCenter.values.lorebookCategory.character", icon: Users },
  { value: "npc", label: "commandCenter.values.lorebookCategory.npc", icon: Drama },
  { value: "spellbook", label: "commandCenter.values.lorebookCategory.spellbook", icon: Wand2 },
  { value: "uncategorized", label: "commandCenter.values.lorebookCategory.uncategorized", icon: BookOpen },
];

type EntrySortKey = "order" | "entries" | "name-asc" | "name-desc" | "tokens" | "keys" | "fired" | "newest" | "oldest";

const SORT_OPTIONS: Array<{ value: EntrySortKey; label: string }> = [
  // Where entries land in the prompt: Before, After, depth, Outlets, with Order inside each.
  { value: "order", label: "lorebook.editor.sort.promptOrder" },
  { value: "entries", label: "editor.tabs.entries" },
  { value: "name-asc", label: "ui.lorebooks.lorebookeditor.sortNameAscending" },
  { value: "name-desc", label: "ui.lorebooks.lorebookeditor.sortNameDescending" },
  { value: "tokens", label: "ui.lorebooks.lorebookeditor.sortTokens" },
  { value: "keys", label: "ui.lorebooks.lorebookeditor.sortKeys" },
  { value: "fired", label: "ui.lorebooks.lorebookeditor.sortFired" },
  { value: "newest", label: "connections.list.sortNewest" },
  { value: "oldest", label: "connections.list.sortOldest" },
];

type BatchEntryChanges = BulkUpdateLorebookEntriesInput["changes"];

const BATCH_EDITABLE_ENTRY_FIELDS = [
  "enabled",
  "constant",
  "selective",
  "selectiveLogic",
  "probability",
  "scanDepth",
  "matchWholeWords",
  "caseSensitive",
  "useRegex",
  "characterFilterMode",
  "characterFilterIds",
  "characterTagFilterMode",
  "characterTagFilters",
  "generationTriggerFilterMode",
  "generationTriggerFilters",
  "additionalMatchingSources",
  "position",
  "outletName",
  "depth",
  "order",
  "role",
  "sticky",
  "cooldown",
  "delay",
  "ephemeral",
  "group",
  "groupWeight",
  "folderId",
  "preventRecursion",
  "excludeRecursion",
  "delayUntilRecursion",
  "excludeFromVectorization",
  "locked",
  "tag",
] as const satisfies ReadonlyArray<keyof BatchEntryChanges>;

const BATCH_EDITABLE_ENTRY_FIELD_SET = new Set<keyof LorebookEntry>(BATCH_EDITABLE_ENTRY_FIELDS);

function pickBatchEditableEntryChanges(changes: Partial<LorebookEntry>): BatchEntryChanges {
  const picked: Record<string, unknown> = {};
  for (const field of BATCH_EDITABLE_ENTRY_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(changes, field)) {
      picked[field] = changes[field];
    }
  }
  return picked as BatchEntryChanges;
}

function omitBatchEditableEntryChanges(changes: Partial<LorebookEntry>): Partial<LorebookEntry> {
  const personalChanges: Partial<LorebookEntry> = {};
  for (const [field, value] of Object.entries(changes)) {
    if (!BATCH_EDITABLE_ENTRY_FIELD_SET.has(field as keyof LorebookEntry)) {
      (personalChanges as Record<string, unknown>)[field] = value;
    }
  }
  return personalChanges;
}

function entryStatusSortRank(entry: LorebookEntry): number {
  if (!entry.enabled) return 3;
  if (entry.constant) return 0;
  if (entry.selective) return 2;
  return 1;
}

// The overview form a lorebook loads as.
function lorebookFormFields(lorebook: Lorebook) {
  const characterSource =
    Array.isArray(lorebook.characterIds) && lorebook.characterIds.length > 0
      ? lorebook.characterIds
      : lorebook.characterId
        ? [lorebook.characterId]
        : [];
  const personaSource =
    Array.isArray(lorebook.personaIds) && lorebook.personaIds.length > 0
      ? lorebook.personaIds
      : lorebook.personaId
        ? [lorebook.personaId]
        : [];
  return {
    name: lorebook.name,
    description: lorebook.description,
    category: lorebook.category,
    enabled: lorebook.enabled,
    isGlobal: lorebook.isGlobal ?? false,
    scanDepth: lorebook.scanDepth,
    tokenBudget: lorebook.tokenBudget,
    entryLimit: lorebook.entryLimit ?? LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT,
    recursiveScanning: lorebook.recursiveScanning,
    maxRecursionDepth: lorebook.maxRecursionDepth ?? 3,
    excludeFromVectorization: lorebook.excludeFromVectorization ?? false,
    vectorQueryDepth: lorebook.vectorQueryDepth ?? LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_DEFAULT,
    vectorIncludeAssistant: lorebook.vectorIncludeAssistant ?? false,
    vectorScoreThreshold: lorebook.vectorScoreThreshold ?? LIMITS.LOREBOOK_VECTOR_SCORE_THRESHOLD_DEFAULT,
    vectorMaxResults: lorebook.vectorMaxResults ?? LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_DEFAULT,
    characterIds: Array.from(new Set(characterSource)),
    personaIds: Array.from(new Set(personaSource)),
    tags: lorebook.tags ?? [],
    imageCrop: normalizeAvatarCrop(lorebook.imageCrop),
  };
}
type LorebookFormFields = ReturnType<typeof lorebookFormFields>;

// Only the fields the user changed since the form loaded or saved, so a server change that lands under
// unsaved edits (an approved Professor Mari edit) is not written back.
function lorebookSavePatch(form: LorebookFormFields, loaded: LorebookFormFields | null) {
  const payload = (fields: LorebookFormFields) => ({
    ...fields,
    characterIds: fields.isGlobal ? [] : fields.characterIds,
    personaIds: fields.isGlobal ? [] : fields.personaIds,
  });
  const next = payload(form);
  if (!loaded) return next;
  const base = payload(loaded);
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(base[key as keyof typeof base]),
    ),
  );
}

export function LorebookEditor() {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const lorebookId = useUIStore((s) => s.lorebookDetailId);
  const closeDetail = useUIStore((s) => s.closeLorebookDetail);
  const linkClipboard = useUIStore((s) => s.lorebookLinkClipboard);
  const setLinkClipboard = useUIStore((s) => s.setLorebookLinkClipboard);
  const activeChat = useChatStore((s) => s.activeChat);
  const activeOwnerChatId = activeChat?.mode === "roleplay" || activeChat?.mode === "game" ? activeChat.id : null;
  const spatialBacklinksQuery = useSpatialContext(activeOwnerChatId);
  const { data: rawLorebook, isLoading, isError, refetch: refetchLorebook } = useLorebook(lorebookId);
  const lorebooksQuery = useLorebooks();
  const { data: rawLorebooks } = lorebooksQuery;
  const { data: rawEntries, refetch: refetchEntries } = useLorebookEntries(lorebookId);
  const { data: rawFolders, isError: foldersFailed } = useLorebookFolders(lorebookId);
  const { data: rawCharacters } = useCharacterListRows();
  const { data: rawPersonas } = usePersonas();
  const updateLorebook = useUpdateLorebook();
  const uploadLorebookImage = useUploadLorebookImage();
  const { data: rawImageConnections } = useConnections();
  const deleteLorebook = useDeleteLorebook();
  const createEntry = useCreateLorebookEntry();
  const deleteEntry = useDeleteLorebookEntry();
  const bulkDeleteEntries = useBulkDeleteLorebookEntries();
  const updateEntry = useUpdateLorebookEntry();
  const bulkUpdateEntries = useBulkUpdateLorebookEntries();
  const updateEntryMutationRef = useRef(updateEntry);
  const bulkUpdateEntriesMutationRef = useRef(bulkUpdateEntries);
  useEffect(() => {
    updateEntryMutationRef.current = updateEntry;
    bulkUpdateEntriesMutationRef.current = bulkUpdateEntries;
  }, [bulkUpdateEntries, updateEntry]);
  const reorderEntries = useReorderLorebookEntries();
  const createFolder = useCreateLorebookFolder();
  const updateFolder = useUpdateLorebookFolder();
  const reorderFolders = useReorderLorebookFolders();
  const transferEntries = useTransferLorebookEntries();

  const lorebook = rawLorebook as Lorebook | undefined;
  const lorebooks = useMemo(() => (rawLorebooks ?? []) as Lorebook[], [rawLorebooks]);
  const entries = useMemo(() => (rawEntries ?? []) as LorebookEntry[], [rawEntries]);
  const mapBacklinksByEntryId = useMemo(() => {
    const byEntryId = new Map<string, Array<{ chatId: string; locationId: string; locationName: string }>>();
    const definition = spatialBacklinksQuery.data?.definition;
    if (!activeOwnerChatId || !definition) return byEntryId;
    for (const location of definition.locations) {
      for (const entryId of location.lorebookEntryIds) {
        const backlinks = byEntryId.get(entryId) ?? [];
        backlinks.push({
          chatId: activeOwnerChatId,
          locationId: location.id,
          locationName: location.name || t("ui.lorebooks.lorebookeditor.untitledLocation"),
        });
        byEntryId.set(entryId, backlinks);
      }
    }
    return byEntryId;
  }, [activeOwnerChatId, spatialBacklinksQuery.data?.definition, t]);
  const folders = useMemo(() => (rawFolders ?? []) as LorebookFolder[], [rawFolders]);
  const characters = useMemo(
    () => (rawCharacters ?? []).map((c) => ({ id: c.id, name: c.data.name, comment: c.comment, tags: c.data.tags })),
    [rawCharacters],
  );
  const characterTags = useMemo(
    () => Array.from(new Set(characters.flatMap((character) => character.tags))).sort((a, b) => a.localeCompare(b)),
    [characters],
  );
  const personas = useMemo<Array<{ id: string; name: string; comment?: string | null }>>(() => {
    if (!rawPersonas) return [];
    return rawPersonas.map((p) => ({
      id: p.id,
      name: p.name || t("commandCenter.values.unknown"),
      comment: p.comment ?? null,
    }));
  }, [rawPersonas, t]);
  const activeChatLorebookIds = useMemo(() => {
    if (!activeChat?.metadata) return [] as string[];
    try {
      const meta =
        typeof activeChat.metadata === "string"
          ? JSON.parse(activeChat.metadata)
          : (activeChat.metadata as Record<string, unknown>);
      return Array.isArray(meta.activeLorebookIds) ? meta.activeLorebookIds.map(String) : [];
    } catch {
      return [];
    }
  }, [activeChat?.metadata]);

  const [activeTab, setActiveTab] = useState<TabId>(
    () => (useUIStore.getState().lorebookDetailInitialTab as TabId | null) ?? "overview",
  );
  // Each lorebook tab keeps the entry, search, sort and panel it had open while you are in another tab (lib/tab-place).
  const placeKey = tabPlaceKey("lorebook", lorebookId);
  const [expandedEntryId, setExpandedEntryId] = useTabPlace<string | null>(placeKey, "entry", null);
  const newlyCreatedEntryRef = useRef<string | null>(null);
  // The entry just added stays open while the list catches up with it.
  const pendingNewEntryIdRef = useRef<string | null>(null);
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    lorebookId,
    !isLoading,
    (useUIStore.getState().lorebookDetailInitialTab as TabId | null) ?? "overview",
    setActiveTab,
  );
  const [lorebookDirty, setLorebookDirty] = useState(false);
  const formRevisionRef = useRef(0);
  const saveInFlightRef = useRef<Promise<boolean> | null>(null);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [textImportOpen, setTextImportOpen] = useState(false);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  const [saving, setSaving] = useState(false);

  const [entrySearch, setEntrySearch] = useTabPlace(placeKey, "search", "");
  // Rows are windowed, so a new entry may not be mounted: ask the lists to scroll to it first.
  const [scrollToEntryId, setScrollToEntryId] = useState<string | null>(null);
  const snapToEntryRef = useRef(true);
  // A phone opens a new entry as its own page: at its top, with the cursor in Name (QC panel 8 V-57).
  const openNewEntryAtTopRef = useRef(false);
  const revealIndexIn = (list: { id: string }[]) => {
    const i = scrollToEntryId ? list.findIndex((entry) => entry.id === scrollToEntryId) : -1;
    return i >= 0 ? i : undefined;
  };
  // The open entry's row stays mounted: on phones its editor is portaled into the detail pane while the list is hidden.
  const expandedIndexIn = (list: { id: string }[]) => {
    const i = expandedEntryId ? list.findIndex((entry) => entry.id === expandedEntryId) : -1;
    return i >= 0 ? i : undefined;
  };
  useEffect(() => {
    const id = newlyCreatedEntryRef.current;
    if (!id) return;
    newlyCreatedEntryRef.current = null;
    snapToEntryRef.current = true;
    openNewEntryAtTopRef.current = true;
    setScrollToEntryId(id);
  }, [entries]);
  useEffect(() => {
    if (!scrollToEntryId) return;
    // The list scrolls to the row and mounts it, which can take a few frames, then the row snaps to the top.
    // scrollToElement keeps the row anchored while the windowed rows around it measure; otherwise the Entries tab
    // the editor opened on keeps the anchor and pulls the view back to its top on every resize.
    let frame = 0;
    let frames = 0;
    const snap = () => {
      const row = contentRef.current?.querySelector<HTMLElement>(
        `[data-lorebook-entry-row-id="${CSS.escape(scrollToEntryId)}"]`,
      );
      if (!row && ++frames < 60) {
        frame = requestAnimationFrame(snap);
        return;
      }
      const isNew = openNewEntryAtTopRef.current;
      openNewEntryAtTopRef.current = false;
      // The phone's entry page is the row's editor portaled over the list: snapping to the row left that page
      // scrolled to where the row sat, past Name and Content.
      const phoneDetail = contentRef.current?.querySelector<HTMLElement>('[data-ovm-lv="detail"] .ov-lv__detail');
      if (isNew && phoneDetail) {
        for (let at: HTMLElement | null = phoneDetail; at; at = at.parentElement) if (at.scrollTop) at.scrollTop = 0;
        const name = phoneDetail.querySelector<HTMLInputElement>(".ov-lentry__row--name input");
        name?.focus({ preventScroll: true });
        name?.select();
      } else if (snapToEntryRef.current && row) scrollToElement(row, false);
      setScrollToEntryId(null);
    };
    frame = requestAnimationFrame(snap);
    return () => cancelAnimationFrame(frame);
  }, [scrollToEntryId, contentRef, scrollToElement]);
  const [entrySort, setEntrySort] = useTabPlace<EntrySortKey>(placeKey, "sort", "order");
  // Keyword-test panel state. The panel is collapsed by default so it doesn't
  // crowd the editor for users who don't need it. We debounce the text input
  // so each keystroke doesn't re-run match computation against potentially
  // hundreds of entries on every press.
  const [keywordPreviewOpen, setKeywordPreviewOpen] = useState(false);
  const [keywordPreviewText, setKeywordPreviewText] = useState("");
  const [keywordPreviewDebounced, setKeywordPreviewDebounced] = useState("");
  const [includeOtherLorebooks, setIncludeOtherLorebooks] = useState(false);
  useEffect(() => {
    const handle = window.setTimeout(() => setKeywordPreviewDebounced(keywordPreviewText), 150);
    return () => window.clearTimeout(handle);
  }, [keywordPreviewText]);
  const otherPreviewRequested = keywordPreviewOpen && includeOtherLorebooks && keywordPreviewText.trim().length > 0;
  const otherPreviewTextReady =
    otherPreviewRequested &&
    keywordPreviewText === keywordPreviewDebounced &&
    keywordPreviewDebounced.trim().length > 0;
  const otherLorebooks = useMemo(() => lorebooks.filter((book) => book.id !== lorebookId), [lorebooks, lorebookId]);
  const otherLorebookIds = useMemo(
    () => (otherPreviewTextReady && lorebooksQuery.isSuccess ? otherLorebooks.map((book) => book.id) : []),
    [otherPreviewTextReady, lorebooksQuery.isSuccess, otherLorebooks],
  );
  const otherEntriesQuery = useEntriesAcrossLorebooks(otherLorebookIds);
  const otherPreviewLoading =
    !otherPreviewTextReady ||
    lorebooksQuery.isPending ||
    lorebooksQuery.isFetching ||
    otherEntriesQuery.isFetching ||
    (!otherEntriesQuery.isError && otherEntriesQuery.entries === undefined);
  const otherPreviewError = lorebooksQuery.isError || otherEntriesQuery.isError;
  const otherPreviewResults = useMemo(() => {
    if (!otherPreviewTextReady || otherPreviewLoading || otherPreviewError || !otherEntriesQuery.entries) return [];
    const bookNames = new Map(otherLorebooks.map((book) => [book.id, book.name]));
    const matches = getKeywordPreviewMatches(otherEntriesQuery.entries, keywordPreviewDebounced);
    return otherEntriesQuery.entries
      .filter((entry) => bookNames.has(entry.lorebookId) && matches.has(entry.id))
      .map((entry) => ({ entry, lorebookName: bookNames.get(entry.lorebookId)!, verdict: matches.get(entry.id)! }));
  }, [
    otherPreviewTextReady,
    otherPreviewLoading,
    otherPreviewError,
    otherEntriesQuery.entries,
    otherLorebooks,
    keywordPreviewDebounced,
  ]);
  // Full scanner test result; while shown, row highlights follow it instead of the instant preview.
  const [scanTestMatches, setScanTestMatches] = useState<Map<string, LorebookScanPreviewMatch> | null>(null);
  const activationStatsEnabled = useFeatureEnabled("usageAndActivationStats");
  const { data: activationStats } = useLorebookActivationStats(activationStatsEnabled ? lorebookId : null);
  const activationStatsById = useMemo(
    () => new Map((activationStats ?? []).map((stat) => [stat.entryId, stat])),
    [activationStats],
  );
  const [neverFiredOnly, setNeverFiredOnly] = useTabPlace(placeKey, "neverFired", false);
  const [draggingEntryIdx, setDraggingEntryIdx] = useState<number | null>(null);
  const [entryDragReadyIdx, setEntryDragReadyIdx] = useState<number | null>(null);
  const [entryDropIdx, setEntryDropIdx] = useState<number | null>(null);
  const [entrySelectionMode, setEntrySelectionMode] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());
  const [entryTransferTargetId, setEntryTransferTargetId] = useState("");
  const [entryTransferOperation, setEntryTransferOperation] = useState<"copy" | "move" | null>(null);
  // Last plainly clicked entry; Shift+click selects everything between it and the clicked entry.
  const selectionAnchorRef = useRef<string | null>(null);
  const selectedEntryIdsRef = useRef(selectedEntryIds);
  useEffect(() => {
    selectedEntryIdsRef.current = selectedEntryIds;
  }, [selectedEntryIds]);

  // Folder UI state
  // Collapse state: persisted in localStorage, keyed per-lorebook. Loaded
  // synchronously on mount so the initial render reflects the user's prior
  // preference instead of a flash-of-everything-expanded.
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(() => readCollapsedFolderIds(lorebookId));
  // When the user opens a different lorebook, reload its collapse state.
  useEffect(() => {
    setCollapsedFolderIds(readCollapsedFolderIds(lorebookId));
    setEntrySelectionMode(false);
    setSelectedEntryIds(new Set());
  }, [lorebookId]);
  const toggleFolderCollapsed = useCallback(
    (folderId: string) => {
      if (!lorebookId) return;
      setCollapsedFolderIds((prev) => {
        const next = new Set<string>(prev);
        if (next.has(folderId)) next.delete(folderId);
        else next.add(folderId);
        writeCollapsedFolderIds(lorebookId, next);
        return next;
      });
    },
    [lorebookId],
  );

  // Cross-container drag-and-drop state. The "container" is null for the root
  // group or a folder.id for entries inside a folder. We track the source
  // container so a drop can detect a cross-container move and update the
  // entry's folderId before reordering.
  const [dragSourceContainer, setDragSourceContainer] = useState<string | null | undefined>(undefined);
  const [dropTargetContainer, setDropTargetContainer] = useState<string | null | undefined>(undefined);
  // Folder reorder uses its own pair so it doesn't entangle with entry DnD.
  const [draggingFolderIdx, setDraggingFolderIdx] = useState<number | null>(null);
  const [folderDragReadyIdx, setFolderDragReadyIdx] = useState<number | null>(null);
  const [folderDropIdx, setFolderDropIdx] = useState<number | null>(null);
  // Drag-to-nest: the folder hovered as a nest target (the middle band of a
  // folder header), plus whether a dragged folder is over the root strip (drop
  // there un-nests to top level). Kept separate from folderDropIdx so the nest
  // ring and the reorder line never appear at the same time.
  const [folderNestTargetId, setFolderNestTargetId] = useState<string | null>(null);
  const [folderRootDropActive, setFolderRootDropActive] = useState(false);

  // Form state for lorebook overview
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formCategory, setFormCategory] = useState<LorebookCategory>("uncategorized");
  const [formEnabled, setFormEnabled] = useState(true);
  const [formIsGlobal, setFormIsGlobal] = useState(false);
  const [formScanDepth, setFormScanDepth] = useState(2);
  const [formTokenBudget, setFormTokenBudget] = useState(2048);
  const [formEntryLimit, setFormEntryLimit] = useState<number>(LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT);
  const [formRecursive, setFormRecursive] = useState(false);
  const [formMaxRecursionDepth, setFormMaxRecursionDepth] = useState(3);
  const [formExcludeFromVectorization, setFormExcludeFromVectorization] = useState(false);
  const [formVectorIncludeAssistant, setFormVectorIncludeAssistant] = useState(false);
  const [formVectorQueryDepth, setFormVectorQueryDepth] = useState<number>(LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_DEFAULT);
  const [formVectorScoreThreshold, setFormVectorScoreThreshold] = useState<number>(
    LIMITS.LOREBOOK_VECTOR_SCORE_THRESHOLD_DEFAULT,
  );
  const [formVectorMaxResults, setFormVectorMaxResults] = useState<number>(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_DEFAULT);
  const [formCharacterIds, setFormCharacterIds] = useState<string[]>([]);
  const [formPersonaIds, setFormPersonaIds] = useState<string[]>([]);
  const [formTags, setFormTags] = useState<string[]>([]);
  const overhaulActive = useOverhaulLook();
  // Phones: the book page (tools and entries) and the open entry or tool are separate pages.
  const overhaulMobile = useOverhaulMobile();
  // Its entry list, the open entry and the Library sidebar: a narrow window folds the sidebar.
  useThreePaneSidebarFold(overhaulActive && !overhaulMobile);
  const [ovmDetail, setOvmDetail] = useTabPlace(placeKey, "mobileDetail", false);
  const [ovBookOpen, setOvBookOpen] = useTabPlace(placeKey, "bookOpen", true);
  // Overhaul viewer: which tool panel sits above the entry on the right, and where the entry editor renders.
  const [ovPanel, setOvPanel] = useTabPlace<"book" | "check" | "keyword" | null>(placeKey, "panel", null);
  // Phones: Safari's back and the left-edge swipe go from the open entry or tool back to the book (MOB1).
  useBackDismiss(overhaulMobile && ovmDetail, () => {
    setOvmDetail(false);
    setOvPanel(null);
  });
  const openOvPanel = (id: "book" | "check" | "keyword") => {
    const next = overhaulMobile ? id : ovPanel === id ? null : id;
    setOvPanel(next);
    if (overhaulMobile) setOvmDetail(true);
    if (next === "book") setOvBookOpen(true);
    if (next === "keyword") setKeywordPreviewOpen(true);
  };
  const [ovDetailEl, setOvDetailEl] = useState<HTMLDivElement | null>(null);
  const [formImageCrop, setFormImageCrop] = useState<AvatarCrop | null>(null);
  const [newTag, setNewTag] = useState("");
  const [imageGeneratorOpen, setImageGeneratorOpen] = useState(false);
  const [imageRemoving, setImageRemoving] = useState(false);
  const [ovCropOpen, setOvCropOpen] = useState(false);
  const imageGenerationAvailable = (rawImageConnections as Array<{ provider?: string }> | undefined)?.some(
    (connection) => connection.provider === "image_generation",
  );

  const characterNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const character of characters) map.set(character.id, character.name);
    return map;
  }, [characters]);
  const personaNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const persona of personas)
      map.set(persona.id, persona.comment ? `${persona.name} - ${persona.comment}` : persona.name);
    return map;
  }, [personas]);

  const scopeSummary = useMemo(() => {
    if (!formEnabled) return null;
    if (formIsGlobal) return { text: t("ui.lorebooks.lorebookeditor.global") };
    if (lorebookId && activeChatLorebookIds.includes(lorebookId))
      return { text: t("ui.lorebooks.lorebookeditor.attachedToThisChat") };
    if (formCharacterIds.length > 0 || formPersonaIds.length > 0) {
      return {
        characters:
          formCharacterIds.length > 0
            ? {
                label: t("ui.lorebooks.lorebookeditor.scopeCharacters", { count: formCharacterIds.length }),
                names: formCharacterIds.map((id) => characterNameById.get(id) ?? id).join(", "),
              }
            : null,
        personas:
          formPersonaIds.length > 0
            ? {
                label: t("ui.lorebooks.lorebookeditor.scopePersonas", { count: formPersonaIds.length }),
                names: formPersonaIds.map((id) => personaNameById.get(id) ?? id).join(", "),
              }
            : null,
      };
    }
    return { text: t("ui.lorebooks.lorebookeditor.notActiveAnywhereYet") };
  }, [
    activeChatLorebookIds,
    characterNameById,
    formCharacterIds,
    formEnabled,
    formIsGlobal,
    formPersonaIds,
    lorebookId,
    personaNameById,
    t,
  ]);

  const loadedLorebookIdRef = useRef<string | null>(null);

  // The form as last loaded or saved (lorebookSavePatch).
  const loadedFormRef = useRef<LorebookFormFields | null>(null);
  const adoptLorebook = useCallback((lorebook: Lorebook) => {
    const form = lorebookFormFields(lorebook);
    setFormName(form.name);
    setFormDescription(form.description);
    setFormCategory(form.category);
    setFormEnabled(form.enabled);
    setFormIsGlobal(form.isGlobal);
    setFormScanDepth(form.scanDepth);
    setFormTokenBudget(form.tokenBudget);
    setFormEntryLimit(form.entryLimit);
    setFormRecursive(form.recursiveScanning);
    setFormMaxRecursionDepth(form.maxRecursionDepth);
    setFormExcludeFromVectorization(form.excludeFromVectorization);
    setFormVectorQueryDepth(form.vectorQueryDepth);
    setFormVectorIncludeAssistant(form.vectorIncludeAssistant);
    setFormVectorScoreThreshold(form.vectorScoreThreshold);
    setFormVectorMaxResults(form.vectorMaxResults);
    setFormCharacterIds(form.characterIds);
    setFormPersonaIds(form.personaIds);
    setFormTags(form.tags);
    setFormImageCrop(form.imageCrop);
    loadedFormRef.current = form;
    setLorebookDirty(false);
    loadedLorebookIdRef.current = lorebook.id;
  }, []);

  // Load lorebook data into form
  useEffect(() => {
    if (!lorebook) return;
    const hasSwitchedLorebooks = loadedLorebookIdRef.current !== lorebook.id;
    if (!hasSwitchedLorebooks && lorebookDirty) return;
    adoptLorebook(lorebook);
  }, [lorebook, lorebookDirty, adoptLorebook]);

  // Filtered + sorted entries (flat list — used when search is active or
  // a non-Order sort is selected, both of which suppress folder grouping).
  const filteredEntries = useMemo(() => {
    let result = entries;
    if (neverFiredOnly) result = result.filter((entry) => !activationStatsById.has(entry.id));
    if (entrySearch) {
      result = result.filter(
        (e) =>
          includesTextForMatch(e.name, entrySearch) ||
          e.keys.some((key) => includesTextForMatch(key, entrySearch)) ||
          includesTextForMatch(e.content, entrySearch),
      );
    }
    switch (entrySort) {
      case "name-asc":
        return [...result].sort((a, b) => a.name.localeCompare(b.name));
      case "name-desc":
        return [...result].sort((a, b) => b.name.localeCompare(a.name));
      case "tokens":
        return [...result].sort((a, b) => estimateTextTokens(b.content) - estimateTextTokens(a.content));
      case "keys":
        return [...result].sort((a, b) => b.keys.length - a.keys.length);
      case "fired":
        return [...result].sort(
          (a, b) =>
            (activationStatsById.get(b.id)?.count ?? 0) - (activationStatsById.get(a.id)?.count ?? 0) ||
            compareLorebookEntriesByPromptOrder(a, b),
        );
      case "newest":
        return [...result].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
      case "oldest":
        return [...result].sort((a, b) => (a.updatedAt ?? "").localeCompare(b.updatedAt ?? ""));
      case "entries":
        return [...result].sort(
          (a, b) =>
            entryStatusSortRank(a) - entryStatusSortRank(b) ||
            compareLorebookEntriesByPromptOrder(a, b) ||
            a.name.localeCompare(b.name),
        );
      case "order":
      default:
        return [...result].sort(compareLorebookEntriesByPromptOrder);
    }
  }, [activationStatsById, entries, entrySearch, entrySort, neverFiredOnly]);

  // Folder grouping is only meaningful when the user is sorting by Order with
  // no search — any other state would put entries out of their containers
  // (e.g. "Name A→Z" interleaves entries from different folders).
  const showFolderGrouping = entrySort === "order" && entrySearch.trim().length === 0 && !neverFiredOnly;
  const transferTargetLorebooks = useMemo(
    () => lorebooks.filter((book) => book.id !== lorebookId).sort((a, b) => a.name.localeCompare(b.name)),
    [lorebooks, lorebookId],
  );
  const visibleEntryIds = useMemo(
    () => (showFolderGrouping ? entries : filteredEntries).map((entry) => entry.id),
    [entries, filteredEntries, showFolderGrouping],
  );

  useEffect(() => {
    if (entryTransferTargetId && transferTargetLorebooks.some((book) => book.id === entryTransferTargetId)) return;
    setEntryTransferTargetId(transferTargetLorebooks[0]?.id ?? "");
  }, [entryTransferTargetId, transferTargetLorebooks]);

  useEffect(() => {
    const validEntryIds = new Set(entries.map((entry) => entry.id));
    setSelectedEntryIds((current) => {
      const next = new Set(Array.from(current).filter((id) => validEntryIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [entries]);

  /** Entries for a given container (null = root, string = folder.id), in prompt order (Before, After, depth,
   *  Outlets; Order inside each), since Order alone never moves an After entry above a Before one. */
  const entriesByContainer = useMemo(() => {
    const map = new Map<string | null, LorebookEntry[]>();
    map.set(null, []);
    for (const f of folders) map.set(f.id, []);
    for (const e of entries) {
      const key = e.folderId ?? null;
      const list = map.get(key);
      // If an entry's folderId points to a deleted folder, fall back to root.
      if (list) list.push(e);
      else map.get(null)!.push(e);
    }
    for (const list of map.values()) list.sort(compareLorebookEntriesByPromptOrder);
    return map;
  }, [entries, folders]);

  // Prompt order: a thin label above the first entry of each prompt spot, only in lists that mix spots.
  const mixedSpotLists = useMemo(() => {
    const mixed = new WeakSet<readonly LorebookEntry[]>();
    const lists = [...entriesByContainer.values(), filteredEntries];
    for (const list of lists) {
      const first = list[0];
      if (first && list.some((entry) => lorebookPromptPlacement(entry) !== lorebookPromptPlacement(first))) {
        mixed.add(list);
      }
    }
    return mixed;
  }, [entriesByContainer, filteredEntries]);
  const promptSpotHeading = useCallback(
    (list: readonly LorebookEntry[], index: number) => {
      if (entrySort !== "order" || !mixedSpotLists.has(list)) return null;
      const entry = list[index];
      if (!entry) return null;
      const placement = lorebookPromptPlacement(entry);
      if (index > 0 && lorebookPromptPlacement(list[index - 1]!) === placement) return null;
      const heading =
        placement === "before"
          ? "headingBefore"
          : placement === "after"
            ? "headingAfter"
            : placement === "depth"
              ? "headingDepth"
              : "headingOutlet";
      return (
        <p className="ov-lsec" data-lorebook-prompt-spot={placement}>
          {localizeUi(`lorebook.editor.promptSpot.${heading}`)}
        </p>
      );
    },
    [entrySort, localizeUi, mixedSpotLists],
  );

  // Folder hierarchy: flat parentFolderId rows → sorted roots + child lists.
  const folderForest = useMemo(() => buildFolderForest(folders), [folders]);

  // Entry ids in on-screen order (folders first, then root entries; collapsed
  // folders hide theirs), so a Shift+click range matches what the user sees.
  const displayedEntryIds = useMemo(() => {
    if (!showFolderGrouping) return filteredEntries.map((entry) => entry.id);
    const ids: string[] = [];
    const seen = new Set<string>();
    const walk = (folder: LorebookFolder) => {
      if (seen.has(folder.id)) return;
      seen.add(folder.id);
      if (collapsedFolderIds.has(folder.id)) return;
      for (const entry of entriesByContainer.get(folder.id) ?? []) ids.push(entry.id);
      for (const child of folderForest.childrenByParent.get(folder.id) ?? []) walk(child);
    };
    for (const folder of folderForest.roots) walk(folder);
    for (const entry of entriesByContainer.get(null) ?? []) ids.push(entry.id);
    return ids;
  }, [collapsedFolderIds, entriesByContainer, filteredEntries, folderForest, showFolderGrouping]);

  const canReorderEntries = showFolderGrouping && entries.length > 1 && !reorderEntries.isPending;

  // QC Nov 22 AX3: keyboard on an entry's name. Rows are windowed, so the target row is mounted first, then
  // focused once it is there.
  const focusEntryOpenButton = useCallback(
    (entryId: string) => {
      snapToEntryRef.current = false;
      setScrollToEntryId(entryId);
      let tries = 0;
      const tryFocus = () => {
        const button = contentRef.current?.querySelector<HTMLElement>(
          `[data-lorebook-entry-open="${CSS.escape(entryId)}"]`,
        );
        const current = document.activeElement;
        // Only while focus is on a row's name, in the search box, or was dropped (a moved row is re-inserted);
        // never pull it back from somewhere else the user went.
        const free =
          !current ||
          current === document.body ||
          current.hasAttribute("data-lorebook-entry-open") ||
          current.hasAttribute("data-lorebook-entry-search");
        if (button && free && current !== button) button.focus();
        if (++tries < 20 && (!button || document.activeElement !== button)) requestAnimationFrame(tryFocus);
      };
      requestAnimationFrame(tryFocus);
    },
    [contentRef],
  );
  const handleEntryKeyboardNavigate = useCallback(
    (entryId: string, offset: -1 | 1, reorder: boolean) => {
      if (!reorder) {
        const at = displayedEntryIds.indexOf(entryId);
        const next = at < 0 ? undefined : displayedEntryIds[at + offset];
        if (next) focusEntryOpenButton(next);
        return;
      }
      if (!lorebookId || !canReorderEntries) return;
      const entry = entries.find((candidate) => candidate.id === entryId);
      if (!entry) return;
      const container = entry.folderId && entriesByContainer.has(entry.folderId) ? entry.folderId : null;
      const ids = (entriesByContainer.get(container) ?? []).map((candidate) => candidate.id);
      const from = ids.indexOf(entryId);
      if (from < 0 || from + offset < 0 || from + offset >= ids.length) return;
      // Moving renumbers Order only, so the entry stays among entries at its own prompt spot.
      const to = clampLorebookEntryMoveToPromptSpot(entriesByContainer.get(container) ?? [], from, from + offset);
      if (to === from) return;
      ids.splice(from, 1);
      ids.splice(to, 0, entryId);
      reorderEntries.mutate({ lorebookId, entryIds: ids, folderId: container });
      focusEntryOpenButton(entryId);
      announce(localizeUi("ui.presets.sectionstab.movedTo", { position: to + 1, total: ids.length }));
    },
    [
      canReorderEntries,
      displayedEntryIds,
      entries,
      entriesByContainer,
      focusEntryOpenButton,
      localizeUi,
      lorebookId,
      reorderEntries,
    ],
  );
  const canReorderFolders = showFolderGrouping && folders.length > 1 && !reorderFolders.isPending;

  // Keyword-test verdicts: for each entry, would the debounced preview text
  // activate it? Honors useRegex / matchWholeWords / caseSensitive / selective
  // + secondaryKeys + selectiveLogic / enabled / constant. Skips runtime gates
  // that have no meaning outside a live chat (timing, probability, character
  // filters, semantic embeddings, recursive scan, group selection).
  // Logic mirrors packages/server/src/services/lorebook/keyword-scanner.ts —
  // both sides import the same shared helpers so the preview cannot drift.
  const previewMatches = useMemo(
    () => getKeywordPreviewMatches(entries, keywordPreviewDebounced),
    [entries, keywordPreviewDebounced],
  );

  const effectivePreviewMatches = scanTestMatches ?? previewMatches;
  const previewActive = keywordPreviewDebounced.trim().length > 0 || scanTestMatches !== null;
  const previewMatchCount = effectivePreviewMatches.size;

  // Handlers
  const markLorebookDirty = useCallback(() => {
    formRevisionRef.current += 1;
    setLorebookDirty(true);
  }, []);

  const handleCopyLinks = () => {
    setLinkClipboard({ characterIds: [...formCharacterIds], personaIds: [...formPersonaIds] });
    toast.success(t("lorebook.editor.links.copied"));
  };

  const canPasteLinks =
    !!linkClipboard &&
    (linkClipboard.characterIds.length === 0 || !!rawCharacters) &&
    (linkClipboard.personaIds.length === 0 || !!rawPersonas);

  const handlePasteLinks = () => {
    if (!linkClipboard || !canPasteLinks) return;
    const characterIds = linkClipboard.characterIds.filter((id) => characters.some((character) => character.id === id));
    const personaIds = linkClipboard.personaIds.filter((id) => personas.some((persona) => persona.id === id));
    if (characterIds.length === 0 && personaIds.length === 0) {
      toast.info(t("lorebook.editor.links.unavailable"));
      return;
    }
    if (
      characterIds.every((id) => formCharacterIds.includes(id)) &&
      personaIds.every((id) => formPersonaIds.includes(id))
    ) {
      toast.info(t("lorebook.editor.links.alreadyLinked"));
      return;
    }
    setFormCharacterIds((current) => [...new Set([...current, ...characterIds])]);
    setFormPersonaIds((current) => [...new Set([...current, ...personaIds])]);
    markLorebookDirty();
    toast.success(t("lorebook.editor.links.pasted"));
  };

  const handleAddTags = useCallback(() => {
    const nextTags = appendNewTags(formTags, newTag);
    if (nextTags === formTags) return;
    setFormTags(nextTags);
    markLorebookDirty();
    setNewTag("");
  }, [formTags, markLorebookDirty, newTag]);

  const exitEntrySelectionMode = useCallback(() => {
    setEntrySelectionMode(false);
    setSelectedEntryIds(new Set());
    selectionAnchorRef.current = null;
  }, []);

  const toggleEntrySelection = useCallback(
    (entryId: string, event?: { shiftKey: boolean }) => {
      const anchorId = event?.shiftKey ? selectionAnchorRef.current : null;
      setSelectedEntryIds((current) => selectLorebookEntryRange(displayedEntryIds, current, anchorId, entryId));
      selectionAnchorRef.current = entryId;
    },
    [displayedEntryIds],
  );

  const openEntryTransferDialog = useCallback(
    (operation: "copy" | "move") => {
      if (selectedEntryIds.size === 0) return;
      if (transferTargetLorebooks.length === 0) {
        toast.error(t("lorebook.editor.batch.transfer.noDestination"));
        return;
      }
      setEntryTransferTargetId((current) =>
        transferTargetLorebooks.some((book) => book.id === current) ? current : transferTargetLorebooks[0]!.id,
      );
      setEntryTransferOperation(operation);
    },
    [selectedEntryIds.size, t, transferTargetLorebooks],
  );

  const handleTransferEntries = useCallback(async () => {
    const operation = entryTransferOperation;
    if (!operation || !lorebookId || !entryTransferTargetId || selectedEntryIds.size === 0) return;
    const targetLorebookName =
      transferTargetLorebooks.find((book) => book.id === entryTransferTargetId)?.name ??
      t("lorebook.editor.batch.transfer.selectedLorebook");

    try {
      const result = await transferEntries.mutateAsync({
        sourceLorebookId: lorebookId,
        targetLorebookId: entryTransferTargetId,
        entryIds: Array.from(selectedEntryIds),
        operation,
      });
      toast.success(
        t(`lorebook.editor.batch.transfer.${operation}Success`, {
          count: result.transferred,
          name: targetLorebookName,
        }),
      );
      setEntryTransferOperation(null);
      exitEntrySelectionMode();
    } catch (error) {
      toastError(error, t(`lorebook.editor.batch.transfer.${operation}Failure`));
    }
  }, [
    entryTransferOperation,
    entryTransferTargetId,
    exitEntrySelectionMode,
    lorebookId,
    selectedEntryIds,
    t,
    transferEntries,
    transferTargetLorebooks,
  ]);

  const saveEntryUpdate = useCallback(
    async (entryId: string, sourceChanges: Partial<LorebookEntry>, changedFields: Partial<LorebookEntry>) => {
      if (!lorebookId) throw new Error(t("lorebook.editor.batch.updateFailure"));
      const selectedIds = selectedEntryIdsRef.current;
      const shouldBatch = selectedIds.size > 1 && selectedIds.has(entryId);
      const batchChanges = shouldBatch ? pickBatchEditableEntryChanges(changedFields) : ({} as BatchEntryChanges);

      if (!shouldBatch || Object.keys(batchChanges).length === 0) {
        await updateEntryMutationRef.current.mutateAsync({ lorebookId, entryId, ...sourceChanges });
        return;
      }

      const personalChanges = omitBatchEditableEntryChanges(sourceChanges);
      const tasks: Array<Promise<unknown>> = [
        bulkUpdateEntriesMutationRef.current.mutateAsync({
          lorebookId,
          entryIds: Array.from(selectedIds),
          changes: batchChanges,
        }),
      ];
      if (Object.keys(personalChanges).length > 0) {
        tasks.push(updateEntryMutationRef.current.mutateAsync({ lorebookId, entryId, ...personalChanges }));
      }

      try {
        await Promise.all(tasks);
      } catch (error) {
        toastError(error, t("lorebook.editor.batch.updateFailure"));
        throw error;
      }
    },
    [lorebookId, t],
  );
  const pendingEntrySavesRef = useRef(new Set<Promise<void>>());
  const handleEntryUpdate = useCallback(
    (...args: Parameters<typeof saveEntryUpdate>) => {
      const save = saveEntryUpdate(...args);
      const done = () => pendingEntrySavesRef.current.delete(save);
      pendingEntrySavesRef.current.add(save);
      save.then(done, done);
      return save;
    },
    [saveEntryUpdate],
  );

  const handleDeleteSelectedEntries = useCallback(async () => {
    if (!lorebookId || selectedEntryIds.size === 0) return;
    const selectedIds = Array.from(selectedEntryIds);
    const count = selectedIds.length;

    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.lorebooks.lorebookeditor.deleteLorebookEntries"),
        message: localizeUi("ui.lorebooks.lorebookeditor.deleteValue1SelectedValue2ThisCannotBeUndone", {
          value1: count,
          value2:
            count === 1
              ? localizeUi("ui.lorebooks.lorebookeditor.entry")
              : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d"),
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    // One request for the whole selection: 900+ entries delete in a single pass.
    let deletedCount = 0;
    let failedIds: string[] = [];
    try {
      deletedCount = (await bulkDeleteEntries.mutateAsync({ lorebookId, entryIds: selectedIds })).deleted;
    } catch {
      failedIds = selectedIds;
    }

    if (deletedCount > 0) {
      toast.success(
        localizeUi("ui.lorebooks.lorebookeditor.deletedValue1Value2", {
          value1: deletedCount,
          value2:
            deletedCount === 1
              ? localizeUi("ui.lorebooks.lorebookeditor.entry")
              : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d"),
        }),
      );
    }

    if (failedIds.length > 0) {
      setSelectedEntryIds(new Set(failedIds));
      toast.error(
        localizeUi("ui.lorebooks.lorebookeditor.failedToDeleteValue1Value2", {
          value1: failedIds.length,
          value2:
            failedIds.length === 1
              ? localizeUi("ui.lorebooks.lorebookeditor.entry")
              : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d"),
        }),
      );
      return;
    }

    exitEntrySelectionMode();
  }, [bulkDeleteEntries, exitEntrySelectionMode, lorebookId, selectedEntryIds, localizeUi]);

  // Toggle the inline drawer for an entry. Single-expand keeps the page
  // tidy; users can collapse the open one and click another to jump.
  const toggleEntryExpanded = useCallback(
    (entryId: string) => {
      // The overhaul viewer always shows the clicked entry on the right; it does not toggle closed.
      setExpandedEntryId((current) => (overhaulActive ? entryId : current === entryId ? null : entryId));
      setOvmDetail(true);
    },
    [overhaulActive],
  );
  // Overhaul viewer: with no entry open, show the first one, like the mockup.
  useEffect(() => {
    if (!overhaulActive || !entries.length) return;
    if (expandedEntryId && entries.some((entry) => entry.id === expandedEntryId)) {
      if (pendingNewEntryIdRef.current === expandedEntryId) pendingNewEntryIdRef.current = null;
      return;
    }
    if (expandedEntryId && expandedEntryId === pendingNewEntryIdRef.current) return;
    setExpandedEntryId(entries[0]!.id);
  }, [entries, expandedEntryId, overhaulActive]);

  // Jump from a lint issue or test result to its entry: clear anything that
  // could hide the row, open its folder chain, expand it, and scroll to it.
  const jumpToEntry = useCallback(
    (entryId: string, scroll = true, keepSearch = false) => {
      const target = entries.find((entry) => entry.id === entryId);
      if (!target) return;
      if (!keepSearch) {
        setEntrySearch("");
        setNeverFiredOnly(false);
      }
      if (lorebookId && target.folderId) {
        const parentById = new Map(folders.map((folder) => [folder.id, folder.parentFolderId ?? null]));
        setCollapsedFolderIds((prev) => {
          const next = new Set(prev);
          let folderId: string | null = target.folderId;
          const seen = new Set<string>();
          while (folderId && !seen.has(folderId)) {
            seen.add(folderId);
            next.delete(folderId);
            folderId = parentById.get(folderId) ?? null;
          }
          if (next.size === prev.size) return prev;
          writeCollapsedFolderIds(lorebookId, next);
          return next;
        });
      }
      setExpandedEntryId(entryId);
      if (scroll) {
        if (overhaulMobile) setOvPanel(null);
        setOvmDetail(true);
      }
      // Windowed rows: mount the target before anything looks for it.
      snapToEntryRef.current = scroll;
      setScrollToEntryId(entryId);
    },
    [entries, folders, lorebookId, overhaulMobile],
  );

  // Open the entry an opener asked for, e.g. one just made from selected chat text (#6899) or an Active Context row.
  // The editor stays mounted while it is open, so it watches the request and clears it once handled: asking again,
  // for this lorebook or another one, is then a new request it sees (#11134).
  const requestedEntryId = useUIStore((s) => s.lorebookDetailInitialEntryId);
  // The open entry drawer's unsaved form (Professor Mari's review and the leave gate read it too).
  const entryDraftRef = useRef<LorebookEntryDraft | null>(null);
  // A jump that waited for a save runs with the editor as it is then, not as it was when the save began.
  const jumpToEntryRef = useRef(jumpToEntry);
  jumpToEntryRef.current = jumpToEntry;
  useEffect(() => {
    const target = requestedEntryId ? entries.find((entry) => entry.id === requestedEntryId) : undefined;
    // An entry in a folder waits for the folders too, or a collapsed parent would keep it hidden. If they fail to
    // load, it jumps anyway rather than leave the request waiting.
    if (!target || isLoading || (target.folderId && !rawFolders && !foldersFailed)) return;
    useUIStore.setState({ lorebookDetailInitialEntryId: null });
    // Opening another entry closes the open one's drawer, so save its edits first. If they don't save, stay on it:
    // the drawer keeps the draft for another try.
    const draft = entryDraftRef.current;
    if (!draft || draft.entryId === target.id) {
      jumpToEntry(target.id);
      return;
    }
    void draft.flush().then((saved) => {
      if (saved && useUIStore.getState().lorebookDetailId === lorebookId) jumpToEntryRef.current(target.id);
    });
  }, [entries, foldersFailed, isLoading, jumpToEntry, lorebookId, rawFolders, requestedEntryId]);
  // A deep link (e.g. the reply checkup's "lorebook budget" row) asked for a specific Overview field. Watched and
  // cleared like the entry request above, so an editor that is already open still moves to it (#11134).
  const requestedField = useUIStore((s) => s.lorebookDetailInitialField);
  useEffect(() => {
    if (!requestedField || isLoading) return;
    const target = contentRef.current?.querySelector<HTMLElement>(
      `[data-lorebook-field="${CSS.escape(requestedField)}"]`,
    );
    if (!target) return;
    useUIStore.setState({ lorebookDetailInitialField: null });
    scrollToElement(target);
  }, [requestedField, isLoading, contentRef, scrollToElement]);
  const entryNameById = useMemo(() => new Map(entries.map((entry) => [entry.id, entry.name])), [entries]);
  const activeChatForTest = useMemo(
    () =>
      activeChat
        ? { id: activeChat.id, name: activeChat.name || localizeUi("lorebook.editor.scanTest.sourceChat") }
        : null,
    [activeChat, localizeUi],
  );

  const entryListRef = useRef<HTMLDivElement | null>(null);

  const resetEntryDragState = useCallback(() => {
    setDraggingEntryIdx(null);
    setEntryDragReadyIdx(null);
    setEntryDropIdx(null);
    setDragSourceContainer(undefined);
    setDropTargetContainer(undefined);
  }, []);

  const resetFolderDragState = useCallback(() => {
    setDraggingFolderIdx(null);
    setFolderDragReadyIdx(null);
    setFolderDropIdx(null);
    setFolderNestTargetId(null);
    setFolderRootDropActive(false);
  }, []);

  const calcEntryDropIdx = useCallback((cardIdx: number, e: ReactDragEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    return e.clientY < midY ? cardIdx : cardIdx + 1;
  }, []);

  // Drag start on an entry inside a specific container. We capture the
  // source container so commitEntryDrop can detect a cross-container move.
  const handleEntryDragStart = useCallback(
    (containerId: string | null, idxInContainer: number, entryId: string, e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderEntries) {
        e.preventDefault();
        return;
      }
      setDraggingEntryIdx(idxInContainer);
      setDragSourceContainer(containerId);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", entryId);
    },
    [canReorderEntries],
  );

  const handleEntryDragOver = useCallback(
    (containerId: string | null, idxInContainer: number, e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderEntries || draggingEntryIdx === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setEntryDropIdx(calcEntryDropIdx(idxInContainer, e));
      setDropTargetContainer(containerId);
    },
    [calcEntryDropIdx, canReorderEntries, draggingEntryIdx],
  );

  // Dropping on a folder header drops the entry at the top of that folder.
  const handleFolderHeaderDragOver = useCallback(
    (folderId: string, e: ReactDragEvent<HTMLDivElement>) => {
      // If we're dragging an entry, this becomes a cross-container drop target.
      if (draggingEntryIdx !== null) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setDropTargetContainer(folderId);
        setEntryDropIdx(0);
      }
    },
    [draggingEntryIdx],
  );

  // Empty folder → still need to accept drops to land an entry inside.
  const handleFolderBodyDragOver = useCallback(
    (folderId: string, e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderEntries || draggingEntryIdx === null) return;
      e.preventDefault();
      // Folder bodies nest — a sub-folder's body sits inside its parent's body —
      // so stop here instead of bubbling: the INNERMOST body under the cursor
      // claims the drop, rather than every ancestor firing and the outermost one
      // winning. Because a sub-folder's left margin belongs to its parent, sliding
      // the cursor left out of a nested body lands on the ancestor's body and
      // targets that ancestor — so the indent rails let you aim at any level.
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      setDropTargetContainer(folderId);
      // If hovering empty folder body, drop at end.
      const containerEntries = entriesByContainer.get(folderId) ?? [];
      setEntryDropIdx(containerEntries.length);
    },
    [canReorderEntries, draggingEntryIdx, entriesByContainer],
  );

  // Dragging a FOLDER over another folder's body nests it inside that folder, so
  // the large body areas become valid drop targets (not just the thin headers).
  const handleFolderBodyFolderDragOver = useCallback(
    (folderId: string, e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderFolders || draggingFolderIdx === null) return;
      const dragged = folders[draggingFolderIdx];
      if (!dragged) return;
      // Dragging a folder down into the body of its OWN parent lifts it out —
      // "drag it past the parent, out the bottom" un-nests it to the top level.
      if (dragged.parentFolderId === folderId) {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        setFolderRootDropActive(true);
        setFolderNestTargetId(null);
        setFolderDropIdx(null);
        return;
      }
      // Otherwise nest inside this folder when legal; if not, let the event bubble
      // so an ancestor body (or nothing) claims it instead of a dead "no-drop".
      if (!canReparentFolder(folders, dragged.id, folderId).ok) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      setFolderNestTargetId(folderId);
      setFolderDropIdx(null);
      setFolderRootDropActive(false);
    },
    [canReorderFolders, draggingFolderIdx, folders],
  );

  const handleRootListDragOver = useCallback(
    (e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderEntries || draggingEntryIdx === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";

      const container = entryListRef.current;
      const rootEntries = entriesByContainer.get(null) ?? [];
      if (!container || rootEntries.length === 0) {
        setDropTargetContainer(null);
        setEntryDropIdx(rootEntries.length);
        return;
      }

      const firstCard = container.firstElementChild as HTMLElement | null;
      const lastCard = container.lastElementChild as HTMLElement | null;
      if (!firstCard || !lastCard) return;

      const firstRect = firstCard.getBoundingClientRect();
      if (e.clientY < firstRect.top) {
        setDropTargetContainer(null);
        setEntryDropIdx(0);
        return;
      }

      const lastRect = lastCard.getBoundingClientRect();
      if (e.clientY > lastRect.bottom) {
        setDropTargetContainer(null);
        setEntryDropIdx(rootEntries.length);
      }
    },
    [canReorderEntries, draggingEntryIdx, entriesByContainer],
  );

  const commitEntryDrop = useCallback(
    (e: ReactDragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const sourceIdx = draggingEntryIdx;
      const targetIdx = entryDropIdx;
      const sourceContainer = dragSourceContainer;
      const targetContainer = dropTargetContainer;
      resetEntryDragState();
      if (
        !lorebookId ||
        !canReorderEntries ||
        sourceIdx === null ||
        targetIdx === null ||
        sourceContainer === undefined ||
        targetContainer === undefined
      ) {
        return;
      }

      const sourceList = (entriesByContainer.get(sourceContainer) ?? []).slice();
      const moved = sourceList[sourceIdx];
      if (!moved) return;

      // Same-container reorder — preserves the existing reorder semantic.
      if (sourceContainer === targetContainer) {
        let insertAt = targetIdx;
        if (sourceIdx < insertAt) insertAt--;
        // A drag renumbers Order only, so it can't carry an entry past another prompt spot (After above Before).
        insertAt = clampLorebookEntryMoveToPromptSpot(sourceList, sourceIdx, insertAt);
        if (sourceIdx === insertAt) return;
        const ids = sourceList.map((entry) => entry.id);
        ids.splice(sourceIdx, 1);
        ids.splice(insertAt, 0, moved.id);
        reorderEntries.mutate({ lorebookId, entryIds: ids, folderId: sourceContainer });
        return;
      }

      // Cross-container move. Only update folderId — leave the entry's Order
      // untouched. The entry will slot into its sorted position in the new
      // container based on its existing Order value, and the user can change
      // Order explicitly via the inline editor if they want to reposition it.
      // (Within-container drags renumber Order because the drag *is* how you
      // change Order in that case; cross-container drags express folder
      // membership only.)
      updateEntry.mutate({ lorebookId, entryId: moved.id, folderId: targetContainer });
    },
    [
      canReorderEntries,
      draggingEntryIdx,
      dragSourceContainer,
      dropTargetContainer,
      entriesByContainer,
      entryDropIdx,
      lorebookId,
      reorderEntries,
      resetEntryDragState,
      updateEntry,
    ],
  );

  // Folder reorder DnD
  const handleFolderDragStart = useCallback(
    (idx: number, folderId: string, e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderFolders) {
        e.preventDefault();
        return;
      }
      setDraggingFolderIdx(idx);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", folderId);
    },
    [canReorderFolders],
  );

  const handleFolderDragOverHeader = useCallback(
    (idx: number, e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderFolders || draggingFolderIdx === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setFolderRootDropActive(false);
      const dragged = folders[draggingFolderIdx];
      const target = folders[idx];
      const rect = e.currentTarget.getBoundingClientRect();
      const offset = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      // The middle band nests the dragged folder inside this one; the top and
      // bottom bands reorder it as a sibling. Only offer the nest band when the
      // move is actually legal (canReparentFolder blocks self/descendant/cross-
      // lorebook) and the folder isn't already inside this one — otherwise the
      // whole header behaves as reorder.
      const canNest =
        !!dragged &&
        !!target &&
        dragged.parentFolderId !== target.id &&
        canReparentFolder(folders, dragged.id, target.id).ok;
      if (canNest && offset > 0.3 && offset < 0.7) {
        setFolderNestTargetId(target.id);
        setFolderDropIdx(null);
        return;
      }
      setFolderNestTargetId(null);
      const midY = rect.top + rect.height / 2;
      setFolderDropIdx(e.clientY < midY ? idx : idx + 1);
    },
    [canReorderFolders, draggingFolderIdx, folders],
  );

  const commitFolderDrop = useCallback(
    (e: ReactDragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const sourceIdx = draggingFolderIdx;
      const nestTargetId = folderNestTargetId;
      const targetIdx = folderDropIdx;
      const unnest = folderRootDropActive;
      resetFolderDragState();
      if (!lorebookId || !canReorderFolders || sourceIdx === null) return;
      const dragged = folders[sourceIdx];
      if (!dragged) return;
      // Un-nest: lift the folder back to the top level.
      if (unnest) {
        if (dragged.parentFolderId == null) return;
        updateFolder.mutate({ lorebookId, folderId: dragged.id, parentFolderId: null });
        return;
      }
      // Nest band: reparent the dragged folder under the hovered one. Re-validate
      // at drop time in case the tree shifted mid-drag.
      if (nestTargetId) {
        if (dragged.parentFolderId === nestTargetId) return;
        if (!canReparentFolder(folders, dragged.id, nestTargetId).ok) return;
        updateFolder.mutate({ lorebookId, folderId: dragged.id, parentFolderId: nestTargetId });
        return;
      }
      // Reorder band: move within the flat order (the forest re-sorts each
      // sibling group by it). Parent is unchanged.
      if (targetIdx === null) return;
      let insertAt = targetIdx;
      if (sourceIdx < insertAt) insertAt--;
      if (sourceIdx === insertAt) return;
      const ids = folders.map((f) => f.id);
      const [moved] = ids.splice(sourceIdx, 1);
      if (!moved) return;
      ids.splice(insertAt, 0, moved);
      reorderFolders.mutate({ lorebookId, folderIds: ids });
    },
    [
      canReorderFolders,
      draggingFolderIdx,
      folderNestTargetId,
      folderDropIdx,
      folderRootDropActive,
      folders,
      lorebookId,
      reorderFolders,
      updateFolder,
      resetFolderDragState,
    ],
  );

  const locateEntryForTouchDrag = useCallback(
    (entryId: string): { containerId: string | null; index: number } | null => {
      for (const [containerId, containerEntries] of entriesByContainer) {
        const index = containerEntries.findIndex((entry) => entry.id === entryId);
        if (index >= 0) return { containerId, index };
      }
      return null;
    },
    [entriesByContainer],
  );

  const commitTouchEntryDrop = useCallback(
    (entryId: string, x: number, y: number) => {
      const source = locateEntryForTouchDrag(entryId);
      resetEntryDragState();
      if (!lorebookId || !canReorderEntries || !source) return;

      let targetContainer: string | null | undefined;
      let targetIdx: number | null = null;
      const entryRow = closestElementFromPoint(x, y, "[data-lorebook-entry-row-id]");
      const targetEntryId = entryRow?.dataset.lorebookEntryRowId;

      if (targetEntryId) {
        const target = locateEntryForTouchDrag(targetEntryId);
        if (!target) return;
        const rect = entryRow.getBoundingClientRect();
        targetContainer = target.containerId;
        targetIdx = y < rect.top + rect.height / 2 ? target.index : target.index + 1;
      } else {
        const folderRow = closestElementFromPoint(x, y, "[data-lorebook-folder-row-id]");
        const folderBody = closestElementFromPoint(x, y, "[data-lorebook-folder-body-id]");
        const rootEntries = closestElementFromPoint(x, y, "[data-lorebook-entry-root]");

        if (folderRow?.dataset.lorebookFolderRowId) {
          targetContainer = folderRow.dataset.lorebookFolderRowId;
          targetIdx = 0;
        } else if (folderBody?.dataset.lorebookFolderBodyId) {
          targetContainer = folderBody.dataset.lorebookFolderBodyId;
          targetIdx = entriesByContainer.get(targetContainer)?.length ?? 0;
        } else if (rootEntries) {
          targetContainer = null;
          targetIdx = entriesByContainer.get(null)?.length ?? 0;
        }
      }

      if (targetContainer === undefined || targetIdx === null) return;

      const sourceList = (entriesByContainer.get(source.containerId) ?? []).slice();
      const moved = sourceList[source.index];
      if (!moved) return;

      if (source.containerId === targetContainer) {
        let insertAt = targetIdx;
        if (source.index < insertAt) insertAt--;
        insertAt = clampLorebookEntryMoveToPromptSpot(sourceList, source.index, insertAt);
        if (source.index === insertAt) return;
        const ids = sourceList.map((entry) => entry.id);
        ids.splice(source.index, 1);
        ids.splice(insertAt, 0, moved.id);
        reorderEntries.mutate({ lorebookId, entryIds: ids, folderId: source.containerId });
        return;
      }

      updateEntry.mutate({ lorebookId, entryId: moved.id, folderId: targetContainer });
    },
    [
      canReorderEntries,
      entriesByContainer,
      locateEntryForTouchDrag,
      lorebookId,
      reorderEntries,
      resetEntryDragState,
      updateEntry,
    ],
  );

  const cancelTouchEntryDrag = useCallback(
    (_entryId: string, _wasActive: boolean) => {
      resetEntryDragState();
    },
    [resetEntryDragState],
  );

  const { startTouchDrag: startEntryTouchDrag } = useTouchFolderDrag({
    onActivate: (entryId) => {
      const source = locateEntryForTouchDrag(entryId);
      if (!source || !canReorderEntries) return;
      setDraggingEntryIdx(source.index);
      setEntryDragReadyIdx(source.index);
      setDragSourceContainer(source.containerId);
    },
    onDrop: commitTouchEntryDrop,
    onCancel: cancelTouchEntryDrag,
  });

  const handleEntryDragHandleTouchStart = useCallback(
    (entryId: string, e: ReactTouchEvent<HTMLButtonElement>, sourceElement: HTMLDivElement | null) => {
      if (!canReorderEntries) return;
      startEntryTouchDrag(e, entryId, { allowInteractiveTarget: true, sourceElement });
    },
    [canReorderEntries, startEntryTouchDrag],
  );

  const commitTouchFolderDrop = useCallback(
    (folderId: string, x: number, y: number) => {
      const sourceIdx = folders.findIndex((folder) => folder.id === folderId);
      resetFolderDragState();
      if (!lorebookId || !canReorderFolders || sourceIdx < 0) return;
      const dragged = folders[sourceIdx];
      if (!dragged) return;

      const folderRow = closestElementFromPoint(x, y, "[data-lorebook-folder-row-id]");
      const targetFolderId = folderRow?.dataset.lorebookFolderRowId;
      if (targetFolderId === dragged.id) return;
      if (targetFolderId) {
        const targetIdx = folders.findIndex((folder) => folder.id === targetFolderId);
        const target = folders[targetIdx];
        if (!target) return;

        const rect = folderRow.getBoundingClientRect();
        const offset = rect.height > 0 ? (y - rect.top) / rect.height : 0.5;
        const canNest = dragged.parentFolderId !== target.id && canReparentFolder(folders, dragged.id, target.id).ok;
        if (canNest && offset > 0.3 && offset < 0.7) {
          updateFolder.mutate({ lorebookId, folderId: dragged.id, parentFolderId: target.id });
          return;
        }

        let insertAt = y < rect.top + rect.height / 2 ? targetIdx : targetIdx + 1;
        if (sourceIdx < insertAt) insertAt--;
        if (sourceIdx === insertAt) return;
        const ids = folders.map((folder) => folder.id);
        const [moved] = ids.splice(sourceIdx, 1);
        if (!moved) return;
        ids.splice(insertAt, 0, moved);
        reorderFolders.mutate({ lorebookId, folderIds: ids });
        return;
      }

      const folderBody = closestElementFromPoint(x, y, "[data-lorebook-folder-body-id]");
      const bodyTargetId = folderBody?.dataset.lorebookFolderBodyId;
      if (bodyTargetId && bodyTargetId !== dragged.id) {
        if (dragged.parentFolderId === bodyTargetId) {
          updateFolder.mutate({ lorebookId, folderId: dragged.id, parentFolderId: null });
          return;
        }
        if (canReparentFolder(folders, dragged.id, bodyTargetId).ok) {
          updateFolder.mutate({ lorebookId, folderId: dragged.id, parentFolderId: bodyTargetId });
        }
        return;
      }

      if (
        dragged.parentFolderId != null &&
        (closestElementFromPoint(x, y, "[data-lorebook-folder-root]") ||
          closestElementFromPoint(x, y, "[data-lorebook-entry-root]"))
      ) {
        updateFolder.mutate({ lorebookId, folderId: dragged.id, parentFolderId: null });
      }
    },
    [canReorderFolders, folders, lorebookId, reorderFolders, resetFolderDragState, updateFolder],
  );

  const cancelTouchFolderDrag = useCallback(
    (_folderId: string, _wasActive: boolean) => {
      resetFolderDragState();
    },
    [resetFolderDragState],
  );

  const { startTouchDrag: startFolderTouchDrag } = useTouchFolderDrag({
    onActivate: (folderId) => {
      const idx = folders.findIndex((folder) => folder.id === folderId);
      if (idx < 0 || !canReorderFolders) return;
      setDraggingFolderIdx(idx);
      setFolderDragReadyIdx(idx);
    },
    onDrop: commitTouchFolderDrop,
    onCancel: cancelTouchFolderDrag,
  });

  const handleFolderDragHandleTouchStart = useCallback(
    (folderId: string, e: ReactTouchEvent<HTMLButtonElement>, sourceElement: HTMLDivElement | null) => {
      if (!canReorderFolders) return;
      startFolderTouchDrag(e, folderId, { allowInteractiveTarget: true, sourceElement });
    },
    [canReorderFolders, startFolderTouchDrag],
  );

  // The folder list's own padding/gaps are the un-nest drop zone: dropping a
  // nested folder there lifts it back to the top level.
  const handleFolderRootDragOver = useCallback(
    (e: ReactDragEvent<HTMLDivElement>) => {
      if (!canReorderFolders || draggingFolderIdx === null) return;
      const dragged = folders[draggingFolderIdx];
      if (!dragged || dragged.parentFolderId == null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setFolderNestTargetId(null);
      setFolderDropIdx(null);
      setFolderRootDropActive(true);
    },
    [canReorderFolders, draggingFolderIdx, folders],
  );

  const handleAddFolder = useCallback(async () => {
    if (!lorebookId) return;
    await createFolder.mutateAsync({
      lorebookId,
      name: localizeUi("ui.panels.backgroundpicker.newFolder"),
      enabled: true,
    });
  }, [lorebookId, createFolder, localizeUi]);

  const handleSaveLorebook = useCallback((): Promise<boolean> => {
    if (!lorebookId) return Promise.resolve(false);
    if (saveInFlightRef.current) return saveInFlightRef.current;
    const formRevision = formRevisionRef.current;
    setSaving(true);
    const savePromise = (async () => {
      try {
        const form: LorebookFormFields = {
          name: formName,
          description: formDescription,
          category: formCategory,
          enabled: formEnabled,
          isGlobal: formIsGlobal,
          scanDepth: formScanDepth,
          tokenBudget: formTokenBudget,
          entryLimit: formEntryLimit,
          recursiveScanning: formRecursive,
          maxRecursionDepth: formMaxRecursionDepth,
          excludeFromVectorization: formExcludeFromVectorization,
          vectorQueryDepth: formVectorQueryDepth,
          vectorIncludeAssistant: formVectorIncludeAssistant,
          vectorScoreThreshold: formVectorScoreThreshold,
          vectorMaxResults: formVectorMaxResults,
          characterIds: formCharacterIds,
          personaIds: formPersonaIds,
          tags: formTags,
          imageCrop: formImageCrop,
        };
        await updateLorebook.mutateAsync({ id: lorebookId, ...lorebookSavePatch(form, loadedFormRef.current) });
        loadedFormRef.current = form;
        if (formRevisionRef.current !== formRevision) return false;
        setLorebookDirty(false);
        toast.success(localizeUi("ui.lorebooks.lorebookeditor.lorebookSaved"));
        return true;
      } catch (error) {
        toastError(error, localizeUi("ui.lorebooks.lorebookeditor.failedToSaveLorebook"));
        return false;
      } finally {
        setSaving(false);
        saveInFlightRef.current = null;
      }
    })();
    saveInFlightRef.current = savePromise;
    return savePromise;
  }, [
    lorebookId,
    formName,
    formDescription,
    formCategory,
    formEnabled,
    formIsGlobal,
    formScanDepth,
    formTokenBudget,
    formEntryLimit,
    formRecursive,
    formMaxRecursionDepth,
    formExcludeFromVectorization,
    formVectorQueryDepth,
    formVectorIncludeAssistant,
    formVectorScoreThreshold,
    formVectorMaxResults,
    formCharacterIds,
    formPersonaIds,
    formTags,
    formImageCrop,
    updateLorebook,
    localizeUi,
  ]);

  // ── UI overhaul: entries save with the lorebook's Save button, like every other editor ──
  // Edits wait per entry (switching entries keeps them); Save sends the book and every waiting entry.
  const entryDraftsRef = useRef(new Map<string, Partial<LorebookEntry>>());
  const [entryDraftCount, setEntryDraftCount] = useState(0);
  const [savingEntries, setSavingEntries] = useState(false);
  // Bumped when kept edits come back after a reload, so open entry editors read their drafts again.
  const [entryDraftsRestored, setEntryDraftsRestored] = useState(0);
  // A typed change re-counts the header's token total a moment after typing stops, not on every key.
  const [, setEntryDraftTick] = useState(0);
  const entryDraftTickTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (entryDraftTickTimer.current !== null) window.clearTimeout(entryDraftTickTimer.current);
    },
    [],
  );
  const saveEntryDraft = useCallback(
    async (entryId: string): Promise<boolean> => {
      const changes = entryDraftsRef.current.get(entryId);
      if (!changes || !lorebookId) return true;
      try {
        await updateEntryMutationRef.current.mutateAsync({ lorebookId, entryId, ...changes });
        // Keep anything typed while the request was out.
        const now = entryDraftsRef.current.get(entryId);
        if (now) {
          for (const [key, value] of Object.entries(changes)) {
            if (Object.is(now[key as keyof LorebookEntry], value)) delete now[key as keyof LorebookEntry];
          }
          if (!Object.keys(now).length) entryDraftsRef.current.delete(entryId);
        }
        return true;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("lorebook.editor.batch.updateFailure"));
        return false;
      } finally {
        setEntryDraftCount(entryDraftsRef.current.size);
      }
    },
    [lorebookId, t],
  );
  const entryDrafts = useMemo<LorebookEntryDrafts>(
    () => ({
      get: (entryId) => entryDraftsRef.current.get(entryId),
      set: (entryId, changes) => {
        // With several entries selected, a batch-editable change goes to all of them (as before).
        const selected = selectedEntryIdsRef.current;
        const targets = selected.size > 1 && selected.has(entryId) ? Array.from(selected) : [entryId];
        const shared = targets.length > 1 ? pickBatchEditableEntryChanges(changes) : changes;
        for (const id of targets) {
          const part = id === entryId ? changes : shared;
          if (!Object.keys(part).length) continue;
          entryDraftsRef.current.set(id, { ...entryDraftsRef.current.get(id), ...part });
        }
        setEntryDraftCount(entryDraftsRef.current.size);
        if ("content" in changes) {
          if (entryDraftTickTimer.current !== null) window.clearTimeout(entryDraftTickTimer.current);
          entryDraftTickTimer.current = window.setTimeout(() => {
            entryDraftTickTimer.current = null;
            setEntryDraftTick((tick) => tick + 1);
          }, 300);
        }
      },
      save: (entryId) => saveEntryDraft(entryId),
    }),
    [saveEntryDraft],
  );
  const entryDraftsDirty = overhaulActive && entryDraftCount > 0;
  const editorDirty = lorebookDirty || entryDraftsDirty;
  useEffect(() => {
    setEditorDirty(editorDirty);
  }, [editorDirty, setEditorDirty]);
  const handleSaveAll = useCallback(async (): Promise<boolean> => {
    let ok = true;
    if (lorebookDirty) ok = await handleSaveLorebook();
    const ids = Array.from(entryDraftsRef.current.keys());
    if (ids.length) {
      setSavingEntries(true);
      try {
        for (const id of ids) ok = (await saveEntryDraft(id)) && ok;
      } finally {
        setSavingEntries(false);
      }
      if (ok && !lorebookDirty) toast.success(localizeUi("ui.lorebooks.lorebookeditor.lorebookSaved"));
    }
    return ok;
  }, [handleSaveLorebook, localizeUi, lorebookDirty, saveEntryDraft]);

  useEditorLeaveSave(`lorebookDetailId:${lorebookId}`, editorDirty, handleSaveAll, saving || savingEntries, {
    // Entry edits are what a writer loses on a reload; the book's own settings are quick to redo.
    ready: overhaulActive && Boolean(lorebook) && entries.length > 0,
    name: lorebook?.name,
    get: () => Object.fromEntries(entryDraftsRef.current),
    restore: (value) => {
      if (!value || typeof value !== "object") return;
      const known = new Set(entries.map((entry) => entry.id));
      let firstRestored: string | null = null;
      for (const [id, changes] of Object.entries(value as Record<string, Partial<LorebookEntry>>)) {
        if (!known.has(id) || !changes || typeof changes !== "object") continue;
        entryDraftsRef.current.set(id, { ...entryDraftsRef.current.get(id), ...changes });
        firstRestored ??= id;
      }
      setEntryDraftCount(entryDraftsRef.current.size);
      setEntryDraftsRestored((count) => count + 1);
      // Open the entry that got its changes back, not whichever entry was first (user panel 3, PR4).
      if (firstRestored) jumpToEntry(firstRestored);
    },
  });

  // The picture applies at once (like the persona editor's avatar); only its crop waits for Save.
  const saveLorebookImage = useCallback(
    async (image: string) => {
      if (!lorebookId) return;
      await uploadLorebookImage.mutateAsync({ id: lorebookId, image });
      if (useUIStore.getState().lorebookDetailId !== lorebookId) return;
      // The server starts a new picture uncropped. The editor skips reloading while dirty, so reset the
      // crop here too, or an old unsaved crop would be saved onto the new picture.
      setFormImageCrop(null);
      if (loadedFormRef.current) loadedFormRef.current = { ...loadedFormRef.current, imageCrop: null };
    },
    [lorebookId, uploadLorebookImage],
  );

  const handleImageFileSelected = useCallback(
    (files: FileList) => {
      const file = files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        toast.error(localizeUi("ui.panels.lorebookspanel.chooseAnImageFileForTheLorebookPicture"));
        return;
      }
      void readBlobAsDataUrl(file).then(
        (image) =>
          saveLorebookImage(image).then(
            () => toast.success(localizeUi("ui.panels.lorebookspanel.lorebookPictureUpdated")),
            (error: unknown) => toastError(error, localizeUi("ui.panels.lorebookspanel.failedToUploadLorebookPicture")),
          ),
        () => toast.error(localizeUi("ui.panels.agentspanel.couldNotReadThatImage")),
      );
    },
    [saveLorebookImage, localizeUi],
  );

  const handleGeneratedImage = useCallback(
    async (image: string) => {
      await saveLorebookImage(image);
      toast.success(localizeUi("lorebook.editor.image.generated"));
    },
    [saveLorebookImage, localizeUi],
  );

  const handleImageRemove = useCallback(async () => {
    if (!lorebookId || imageRemoving) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("lorebook.editor.image.removeTitle"),
      message: localizeUi("lorebook.editor.image.removeConfirm"),
      confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
      tone: "destructive",
    });
    if (!confirmed) return;
    setImageRemoving(true);
    try {
      // The server drops the crop with the picture.
      await updateLorebook.mutateAsync({ id: lorebookId, imagePath: null });
      if (useUIStore.getState().lorebookDetailId === lorebookId) {
        setFormImageCrop(null);
        if (loadedFormRef.current) loadedFormRef.current = { ...loadedFormRef.current, imageCrop: null };
      }
      toast.success(localizeUi("lorebook.editor.image.removed"));
    } catch (error) {
      toastError(error, localizeUi("lorebook.editor.image.removeFailed"));
    } finally {
      setImageRemoving(false);
    }
  }, [lorebookId, imageRemoving, updateLorebook, localizeUi]);

  // Prof. Mari and the lorebook's fields, as in the Character editor. An entry's fields anchor as
  // `entries.<entryId>.<key>` and belong to the entry's own record, so the entries are members here.
  const entryIds = useMemo(() => new Set(entries.map((entry) => entry.id)), [entries]);
  // A field of a closed entry: open the entry first (clears the search, unfolds its folders).
  const mariRevealPath = useUIStore((s) => s.mariRevealField?.path);
  const revealEntryId = mariRevealPath ? /^entries\.([^.]+)\./.exec(mariRevealPath)?.[1] : undefined;
  const revealWaits = !!revealEntryId && entryIds.has(revealEntryId) && expandedEntryId !== revealEntryId;
  useEffect(() => {
    if (revealWaits && revealEntryId) jumpToEntry(revealEntryId, false);
  }, [revealWaits, revealEntryId, jumpToEntry]);
  const editorReady = !isLoading && !!lorebook;
  const { workingOffscreen, revealWorkingField } = useMariEditorFields(
    contentRef,
    lorebookId,
    editorReady && !revealWaits,
    scrollToElement,
    entryIds,
  );
  useMariCompanionEditor(contentRef, editorReady);

  const entryField = (fieldId: string) => {
    const [, entryId, key] = /^entries\.([^.]+)\.(.+)$/.exec(fieldId) ?? [];
    return entryId && key ? { entryId, key: key as keyof LorebookEntry } : null;
  };
  const mariFieldText = (fieldId: string): string => {
    const target = entryField(fieldId);
    if (!target) return fieldId === "name" ? formName : fieldId === "description" ? formDescription : "";
    const draft = entryDraftRef.current;
    const source = draft?.entryId === target.entryId ? draft.form() : entries.find(({ id }) => id === target.entryId);
    const value = source?.[target.key];
    return typeof value === "string" ? value : "";
  };
  const editMariField = (fieldId: string, text: string) => {
    const target = entryField(fieldId);
    const draft = entryDraftRef.current;
    if (target) {
      if (draft?.entryId === target.entryId) draft.update({ [target.key]: text });
      else
        void handleEntryUpdate(target.entryId, { [target.key]: text }, { [target.key]: text }).catch((error) =>
          toastError(error, t("lorebook.editor.batch.updateFailure")),
        );
      return;
    }
    if (fieldId === "name") setFormName(text);
    else if (fieldId === "description") setFormDescription(text);
    else return;
    markLorebookDirty();
  };
  // Her change lands on a saved lorebook and Undo restores that saved text. Fields the user took over
  // with Edit get the user's text back after her change lands, unsaved.
  const takenOverRef = useRef<{ lorebookId: string; values: Record<string, string> } | null>(null);
  useEffect(() => {
    takenOverRef.current = null;
  }, [lorebookId]);
  const mariReview = useMariFieldReview({
    entityId: lorebookId,
    memberIds: entryIds,
    current: mariFieldText,
    touched: (fieldId) => {
      const target = entryField(fieldId);
      if (!target) {
        const loaded = loadedFormRef.current;
        return lorebookDirty && !!loaded && mariFieldText(fieldId) !== loaded[fieldId as "name" | "description"];
      }
      const draft = entryDraftRef.current;
      return draft?.entryId === target.entryId && target.key in draft.changed();
    },
    edit: editMariField,
    beforeKeep: async (takenOver) => {
      if (takenOver)
        takenOverRef.current =
          lorebookId && takenOver.length > 0
            ? { lorebookId, values: Object.fromEntries(takenOver.map((fieldId) => [fieldId, mariFieldText(fieldId)])) }
            : null;
      // A row that closed (Next) saves in the background; her change must land after it.
      const closedSaves = await Promise.allSettled(pendingEntrySavesRef.current);
      if (closedSaves.some(({ status }) => status === "rejected")) {
        if (takenOver) takenOverRef.current = null;
        return "failed";
      }
      const draft = entryDraftRef.current;
      const entryDirty = !!draft && Object.keys(draft.changed()).length > 0;
      if (!lorebookDirty && !entryDirty) return "clean";
      if ((!lorebookDirty || (await handleSaveLorebook())) && (!entryDirty || !draft || (await draft.flush())))
        return "saved";
      if (takenOver) takenOverRef.current = null;
      return "failed";
    },
    keepDropped: () => {
      takenOverRef.current = null;
    },
  });
  const handledKeptRef = useRef(mariReview.review?.mode === "kept" ? mariReview.review.key : null);
  const reviewModeRef = useRef(mariReview.review?.mode);
  const restoreTakenOver = useEffectEvent(async () => {
    const taken = takenOverRef.current;
    takenOverRef.current = null;
    if (!taken || taken.lorebookId !== lorebookId) return;
    const revision = formRevisionRef.current;
    const [book, fresh] = await Promise.all([refetchLorebook(), refetchEntries()]);
    if (useUIStore.getState().lorebookDetailId !== taken.lorebookId) return;
    // Her other fields show at once, unless the user typed meanwhile.
    if (book.data && formRevisionRef.current === revision) adoptLorebook(book.data as Lorebook);
    const draft = entryDraftRef.current;
    const entry = fresh.data?.find(({ id }) => id === draft?.entryId);
    if (draft && entry) draft.rebase(entry);
    for (const [fieldId, text] of Object.entries(taken.values)) editMariField(fieldId, text);
  });
  useEffect(() => {
    const review = mariReview.review;
    const wasBusy = reviewModeRef.current === "busy";
    reviewModeRef.current = review?.mode;
    const mine = (field: { entityId: string }) => field.entityId === lorebookId || entryIds.has(field.entityId);
    // Her apply failed and the change waits again: the text captured for that Keep is stale.
    if (wasBusy && review?.mode === "waiting" && review.fields.some(mine)) takenOverRef.current = null;
    if (review?.mode !== "kept" || handledKeptRef.current === review.key) return;
    handledKeptRef.current = review.key;
    if (review.fields.some(mine)) void restoreTakenOver();
  }, [mariReview.review, lorebookId, entryIds]);

  // An entry made by New entry and left as it came (no name, text or keys typed) is taken away again when you open
  // another entry or leave the book, instead of staying behind as an empty, switched-on "New Entry" (panel 7 p5-15).
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const deleteEntryRef = useRef(deleteEntry);
  deleteEntryRef.current = deleteEntry;
  const lorebookIdRef = useRef(lorebookId);
  lorebookIdRef.current = lorebookId;
  const untouchedNewEntry = useRef<UntouchedNewEntryTracker | null>(null);
  untouchedNewEntry.current ??= createUntouchedNewEntryTracker({
    hasDraft: (id) => entryDraftsRef.current.has(id),
    findEntry: (id) => entriesRef.current.find((item) => item.id === id),
    remove: (id) => {
      if (lorebookIdRef.current) deleteEntryRef.current.mutate({ lorebookId: lorebookIdRef.current, entryId: id });
    },
  });
  useEffect(() => {
    untouchedNewEntry.current?.discard(expandedEntryId);
  }, [expandedEntryId]);
  useEffect(() => () => untouchedNewEntry.current?.discard(), []);

  const handleAddEntry = useCallback(async () => {
    if (!lorebookId) return;
    untouchedNewEntry.current?.discard();
    const result = await createEntry.mutateAsync({
      lorebookId,
      name: NEW_LOREBOOK_ENTRY_NAME,
      content: "",
      keys: [],
      preventRecursion: true,
    });
    if (result && typeof result === "object" && "id" in result) {
      untouchedNewEntry.current?.made((result as LorebookEntry).id);
      // Auto-expand the new entry's drawer so the user can fill it in.
      newlyCreatedEntryRef.current = (result as LorebookEntry).id;
      pendingNewEntryIdRef.current = (result as LorebookEntry).id;
      setEntrySearch("");
      setExpandedEntryId((result as LorebookEntry).id);
      setOvmDetail(true);
    }
  }, [lorebookId, createEntry, t]);

  const handleClose = useCallback(() => {
    if (saving) return;
    closeDetail();
  }, [saving, closeDetail]);

  // If the editor is opened with a `lorebookId` that no longer resolves on
  // the server (a stale pointer carried over from another Marinara
  // instance's character export, or one that survived an auto-import that
  // errored), the loading branch — `isLoading || !lorebook` — would render
  // a shimmer forever. Detect the 404 explicitly and bail back to the
  // previous view with a toast so the user is not stranded.
  useEffect(() => {
    if (!lorebookId) return;
    if (isError) {
      toast.error(localizeUi("ui.lorebooks.lorebookeditor.lorebookNotFoundItMayHaveBeenDeleted"));
      leaveWithoutSaving(closeDetail);
    }
  }, [lorebookId, isError, closeDetail, localizeUi]);

  const handleDelete = useCallback(async () => {
    if (!lorebookId) return;
    if (!(await confirmSoftDelete({ name: quotedName(lorebook?.name) }))) {
      return;
    }
    await deleteLorebook.mutateAsync(lorebookId);
    toastMovedToRecentlyDeleted("lorebook", [lorebookId], quotedName(lorebook?.name));
    leaveWithoutSaving(closeDetail);
  }, [closeDetail, deleteLorebook, lorebook?.name, lorebookId, localizeUi]);

  // Loading
  if (isLoading || !lorebook) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="shimmer h-8 w-48 rounded-xl" />
      </div>
    );
  }

  // Recursive folder renderer: a folder header, then (when expanded) its entries
  // followed by its child folders nested inside. `renderedFolderIds` guards a
  // malformed cycle from rendering a folder twice.
  const renderedFolderIds = new Set<string>();
  const renderFolder = (folder: LorebookFolder): ReactNode => {
    if (!lorebookId || renderedFolderIds.has(folder.id)) return null;
    renderedFolderIds.add(folder.id);
    const fIdx = folders.findIndex((f) => f.id === folder.id);
    const folderEntries = entriesByContainer.get(folder.id) ?? [];
    const isCollapsed = collapsedFolderIds.has(folder.id);
    const childFolders = folderForest.childrenByParent.get(folder.id) ?? [];
    // Highlight this folder's body + indent rail while it's the live entry-drop
    // target, so the user can see which nesting level they're aiming at.
    const isEntryDropTarget = draggingEntryIdx !== null && dropTargetContainer === folder.id;
    const isFolderNestTarget = draggingFolderIdx !== null && folderNestTargetId === folder.id;
    const showFolderDropBefore =
      folderDropIdx === fIdx &&
      draggingFolderIdx !== null &&
      draggingFolderIdx !== fIdx &&
      draggingFolderIdx !== fIdx - 1;
    const showFolderDropAfter =
      fIdx === folders.length - 1 &&
      folderDropIdx === folders.length &&
      draggingFolderIdx !== null &&
      draggingFolderIdx !== fIdx;
    return (
      <div key={folder.id} className="space-y-1">
        {showFolderDropBefore && (
          <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mb-1 h-0.5 rounded-full" />
        )}
        <LorebookFolderRow
          folder={folder}
          lorebookId={lorebookId}
          folders={folders}
          entryCount={folderEntries.length}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => toggleFolderCollapsed(folder.id)}
          draggable={canReorderFolders}
          isDragging={draggingFolderIdx === fIdx}
          isDragReady={folderDragReadyIdx === fIdx}
          isNestTarget={folderNestTargetId === folder.id}
          onDragHandleMouseDown={() => {
            if (canReorderFolders) setFolderDragReadyIdx(fIdx);
          }}
          onDragHandleMouseUp={() => setFolderDragReadyIdx(null)}
          onDragHandleTouchStart={(e, sourceElement) => handleFolderDragHandleTouchStart(folder.id, e, sourceElement)}
          onDragStart={(e) => handleFolderDragStart(fIdx, folder.id, e)}
          onDragOver={(e) => {
            e.stopPropagation();
            if (draggingEntryIdx !== null) handleFolderHeaderDragOver(folder.id, e);
            else handleFolderDragOverHeader(fIdx, e);
          }}
          onDrop={(e) => {
            e.stopPropagation();
            if (draggingEntryIdx !== null) commitEntryDrop(e);
            else commitFolderDrop(e);
          }}
          onDragEnd={() => {
            resetFolderDragState();
            resetEntryDragState();
          }}
          selectionMode={entrySelectionMode}
          allSelected={
            entrySelectionMode &&
            (entriesByContainer.get(folder.id) ?? []).length > 0 &&
            (entriesByContainer.get(folder.id) ?? []).every((entry) => selectedEntryIds.has(entry.id))
          }
          onToggleSelectAll={() => {
            const folderEntries = entriesByContainer.get(folder.id) ?? [];
            const allSelected =
              folderEntries.length > 0 && folderEntries.every((entry) => selectedEntryIds.has(entry.id));
            setSelectedEntryIds((current) => {
              const next = new Set(current);
              for (const entry of folderEntries) {
                if (allSelected) next.delete(entry.id);
                else next.add(entry.id);
              }
              return next;
            });
          }}
        />
        {!isCollapsed && (
          <div
            data-lorebook-folder-body-id={folder.id}
            className={cn(
              "ml-2 space-y-1.5 border-l pl-2 transition-colors sm:ml-3 sm:pl-2.5",
              isEntryDropTarget || isFolderNestTarget
                ? "border-[var(--marinara-editor-border-strong)] bg-[var(--marinara-editor-control-bg-hover)]"
                : "border-[var(--border)]",
            )}
            onDragOver={(e) => {
              if (draggingEntryIdx !== null) handleFolderBodyDragOver(folder.id, e);
              else handleFolderBodyFolderDragOver(folder.id, e);
            }}
            onDrop={(e) => {
              e.stopPropagation();
              if (draggingEntryIdx !== null) commitEntryDrop(e);
              else commitFolderDrop(e);
            }}
          >
            {folderEntries.length === 0 && childFolders.length === 0 && (
              <p className="py-2 text-[0.625rem] italic text-[var(--muted-foreground)]">
                {localizeUi("ui.lorebooks.lorebookeditor.emptyDragAnEntryHereOrPickThisFolder")}
              </p>
            )}
            <PanelVirtualList
              listKey={`lorebook-entries:${lorebookId}:folder:${folder.id}`}
              count={folderEntries.length}
              getItemKey={(i) => folderEntries[i]!.id}
              estimateSize={ENTRY_ROW_ESTIMATE}
              gap={6}
              pinnedIndex={
                dragSourceContainer === folder.id && draggingEntryIdx !== null ? draggingEntryIdx : undefined
              }
              keepMountedIndex={expandedIndexIn(folderEntries)}
              scrollToIndex={revealIndexIn(folderEntries)}
              scrollAlign="start"
              renderRow={(eIdx) => {
                const entry = folderEntries[eIdx]!;
                const isDropTarget = dropTargetContainer === folder.id && draggingEntryIdx !== null;
                const sameContainer = dragSourceContainer === folder.id;
                // Show the slot the drop really lands in: a drag stays among entries at the same prompt spot.
                const dropSlot =
                  sameContainer && draggingEntryIdx !== null && entryDropIdx !== null
                    ? clampLorebookEntryDropSlotToPromptSpot(folderEntries, draggingEntryIdx, entryDropIdx)
                    : entryDropIdx;
                const showDropBefore =
                  isDropTarget &&
                  sameContainer &&
                  dropSlot === eIdx &&
                  draggingEntryIdx !== eIdx &&
                  draggingEntryIdx !== eIdx - 1;
                const showDropAfter =
                  isDropTarget &&
                  sameContainer &&
                  eIdx === folderEntries.length - 1 &&
                  dropSlot === folderEntries.length &&
                  draggingEntryIdx !== eIdx;
                return (
                  <div key={entry.id}>
                    {promptSpotHeading(folderEntries, eIdx)}
                    {showDropBefore && (
                      <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mb-1 h-0.5 rounded-full" />
                    )}
                    <LorebookEntryRow
                      entry={entry}
                      lorebookId={lorebookId}
                      isExpanded={expandedEntryId === entry.id}
                      onToggleExpand={() => toggleEntryExpanded(entry.id)}
                      characterTags={characterTags}
                      folders={folders}
                      draggable={canReorderEntries}
                      isDragging={sameContainer && draggingEntryIdx === eIdx}
                      isDragReady={sameContainer && entryDragReadyIdx === eIdx}
                      onDragHandleMouseDown={() => {
                        if (canReorderEntries) {
                          setEntryDragReadyIdx(eIdx);
                          setDragSourceContainer(folder.id);
                        }
                      }}
                      onDragHandleMouseUp={() => setEntryDragReadyIdx(null)}
                      onDragHandleTouchStart={(e, sourceElement) =>
                        handleEntryDragHandleTouchStart(entry.id, e, sourceElement)
                      }
                      onDragStart={(e) => handleEntryDragStart(folder.id, eIdx, entry.id, e)}
                      onDragOver={(e) => {
                        // A folder dragged over an entry is really being dragged over the
                        // enclosing folder's body — route it there (nest / un-nest).
                        if (draggingFolderIdx !== null) {
                          handleFolderBodyFolderDragOver(folder.id, e);
                          return;
                        }
                        e.stopPropagation();
                        handleEntryDragOver(folder.id, eIdx, e);
                      }}
                      onDrop={(e) => {
                        e.stopPropagation();
                        if (draggingFolderIdx !== null) commitFolderDrop(e);
                        else commitEntryDrop(e);
                      }}
                      onDragEnd={resetEntryDragState}
                      selectionMode={entrySelectionMode}
                      isSelected={selectedEntryIds.has(entry.id)}
                      onToggleSelected={(event) => toggleEntrySelection(entry.id, event)}
                      previewMatch={effectivePreviewMatches.get(entry.id)}
                      activationStat={activationStatsById.get(entry.id)}
                      mapBacklinks={mapBacklinksByEntryId.get(entry.id)}
                      onUpdateEntry={handleEntryUpdate}
                      onKeyboardNavigate={handleEntryKeyboardNavigate}
                    />
                    {showDropAfter && (
                      <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mt-1 h-0.5 rounded-full" />
                    )}
                  </div>
                );
              }}
            />
            {childFolders.map((child) => renderFolder(child))}
          </div>
        )}
        {showFolderDropAfter && (
          <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mt-1 h-0.5 rounded-full" />
        )}
      </div>
    );
  };

  // ── Main editor ──
  // Unsaved entry text counts too, so the header's total matches what each entry shows (QC panel 3, p3-16).
  // entryDraftTick re-renders this a moment after typing stops.
  const ovTotalTokens = lorebookTokenTotal(entries, entryDraftsRef.current);
  const ovLinkedCount = formCharacterIds.length + formPersonaIds.length;
  const ovSummary = [
    formIsGlobal ? "Global" : ovLinkedCount ? `${ovLinkedCount} linked` : "Not linked",
    `scan depth ${formScanDepth}`,
    `budget ${formTokenBudget.toLocaleString()} tokens`,
    formExcludeFromVectorization ? "vectors off" : "vectors on",
  ].join(" · ");
  const ovNumber = (
    label: string,
    value: number,
    onChange: (value: number) => void,
    unit?: string,
    help?: string,
    props?: { min?: number; max?: number },
  ) => (
    <label className="ov-bk__field">
      <span>
        {label}
        {help ? <HelpTooltip text={help} /> : null}
      </span>
      <span className="ov-bk__num">
        <input
          aria-label={label}
          type="number"
          value={value}
          min={props?.min}
          max={props?.max}
          onChange={(event) => {
            onChange(parseInt(event.target.value) || 0);
            markLorebookDirty();
          }}
        />
        {unit ? <small>{unit}</small> : null}
      </span>
    </label>
  );
  const ovSwitch = (
    label: string,
    hint: string,
    checked: boolean,
    onChange: (value: boolean) => void,
    help?: string,
  ) => (
    <div className="ov-bk__field">
      <span>
        {label}
        {help ? <HelpTooltip text={help} /> : null}
      </span>
      <span className="ov-bk__switch">
        <SettingsSwitch
          ariaLabel={label}
          checked={checked}
          onChange={(value) => {
            onChange(value);
            markLorebookDirty();
          }}
          className="p-0 hover:bg-transparent"
        />
        {hint ? <small>{hint}</small> : null}
      </span>
    </div>
  );

  // Book settings' on/off settings as full-width rows, like Settings: label and hint left, switch right (V-86).
  const ovSwitchRow = (
    label: string,
    hint: string,
    checked: boolean,
    onChange: (value: boolean) => void,
    aside?: ReactNode,
  ) => (
    <SettingsSwitch
      label={label}
      description={hint || undefined}
      checked={checked}
      onChange={(value) => {
        onChange(value);
        markLorebookDirty();
      }}
      labelPosition="start"
      className="ov-bk__row"
      labelClassName="ov-bk__rowtext"
      endAction={aside}
    />
  );

  // Phones and tablets: the page open inside the book (an entry, Book settings), for the crumb trail.
  const ovmDetailTitle =
    ovPanel === "book"
      ? localizeUi("lorebook.editor.bookSettings")
      : ovPanel === "check"
        ? localizeUi("lorebook.editor.lint.title")
        : ovPanel === "keyword"
          ? localizeUi("ui.lorebooks.lorebookeditor.keywordTest")
          : (entries.find((entry) => entry.id === expandedEntryId)?.name ?? "");
  const overhaulHeader = overhaulActive ? (
    <OvEditorHead
      section="lorebooks"
      sectionLabel="Lorebooks"
      onBack={handleClose}
      // Split view's narrow side shows crumbs on phones' layout: with a page open inside the book, the trail
      // at the top goes one step further (Library › Lorebooks › Book › Entry), and the book goes back to its list.
      crumbs={
        overhaulMobile && ovmDetail
          ? [
              { label: localizeUi("ui.overhaul.oveditorhead.library"), onClick: openLibraryPane },
              { label: "Lorebooks", onClick: () => openLibrarySection("lorebooks") },
              {
                label: lorebook.name,
                onClick: () => {
                  setOvmDetail(false);
                  setOvPanel(null);
                },
              },
              { label: ovmDetailTitle },
            ]
          : undefined
      }
      title={lorebook.name}
      meta={
        <>
          {entries.length}{" "}
          {entries.length === 1
            ? localizeUi("ui.lorebooks.lorebookeditor.entry")
            : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d")}{" "}
          · ~{ovTotalTokens.toLocaleString()} {localizeUi("ui.lorebooks.lorebookeditor.tk")}
        </>
      }
      actions={
        <>
          {/* Labelled on every device, as on a computer (QC panel 5, p9-08). */}
          <button
            type="button"
            className={cn("ov-btn", ovPanel === "book" && "is-on")}
            aria-pressed={ovPanel === "book"}
            onClick={() => openOvPanel("book")}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            {localizeUi("lorebook.editor.bookSettings")}
          </button>
        </>
      }
      save={{ dirty: editorDirty, saving: saving || savingEntries, onSave: handleSaveAll }}
      menu={[
        ...(overhaulMobile
          ? [
              {
                label: localizeUi("lorebook.editor.lint.title"),
                icon: <ListChecks size={13} aria-hidden="true" />,
                onSelect: () => openOvPanel("check"),
              },
              {
                label: localizeUi("ui.lorebooks.lorebookeditor.keywordTest"),
                icon: <FlaskConical size={13} aria-hidden="true" />,
                onSelect: () => openOvPanel("keyword"),
              },
            ]
          : []),
        // Export lives in ⋯ in every editor (QC panel 8, V-84).
        {
          label: localizeUi("lorebook.editor.export"),
          icon: <Upload size={13} aria-hidden="true" />,
          onSelect: () => setExportDialogOpen(true),
        },
        {
          label: t("lorebook.textImport.open"),
          icon: <FileUp size={13} aria-hidden="true" />,
          onSelect: () => setTextImportOpen(true),
        },
        ...(expandedEntryId
          ? [
              {
                label: localizeUi("ui.lorebooks.lorebookentryrow.copyEntryId"),
                icon: <Copy size={13} aria-hidden="true" />,
                onSelect: async () => {
                  const copied = await copyToClipboard(expandedEntryId);
                  if (copied) toast.success(localizeUi("ui.lorebooks.lorebookentryrow.entryIdCopied"));
                  else toast.error(localizeUi("ui.lorebooks.lorebookentryrow.couldNotCopyEntryId"));
                },
              },
            ]
          : []),
        {
          label: localizeUi("ui.lorebooks.lorebookeditor.copyLorebookId"),
          icon: <Copy size={13} aria-hidden="true" />,
          onSelect: async () => {
            const copied = await copyToClipboard(lorebook.id);
            if (copied) toast.success(localizeUi("ui.lorebooks.lorebookeditor.lorebookIdCopied"));
          },
        },
        {
          label: localizeUi("ui.lorebooks.lorebookeditor.deleteLorebook"),
          icon: <Trash2 size={13} aria-hidden="true" />,
          danger: true,
          onSelect: () => void handleDelete(),
        },
      ]}
    />
  ) : null;

  const overhaulBookSettings = overhaulActive ? (
    <div className={cn("ov-bk", !ovBookOpen && "is-closed")}>
      <button
        type="button"
        className="ov-bk__toggle"
        onClick={() => setOvBookOpen((open) => !open)}
        aria-expanded={ovBookOpen}
      >
        <ChevronDown size={14} aria-hidden="true" />
        <strong>{localizeUi("lorebook.editor.bookSettings")}</strong>
        <span>{ovSummary}</span>
      </button>
      {ovBookOpen || overhaulMobile ? (
        <div className="ov-bk__body">
          <div className="ov-bk__grid ov-bk__grid--top">
            <label className="ov-bk__field">
              <span>{localizeUi("ui.lorebooks.lorebookeditor.name")}</span>
              <input
                value={formName}
                onChange={(event) => {
                  setFormName(event.target.value);
                  markLorebookDirty();
                }}
              />
            </label>
            <div className="ov-bk__field">
              <span>{localizeUi("ui.lorebooks.lorebookeditor.category")}</span>
              <Select
                className="ov-bk__select"
                label={localizeUi("ui.lorebooks.lorebookeditor.category")}
                value={formCategory}
                onChange={(next) => {
                  setFormCategory(next);
                  markLorebookDirty();
                }}
                options={CATEGORY_OPTIONS.map((opt) => ({ value: opt.value, label: localizeUi(opt.label) }))}
              />
            </div>
            {lorebookId ? (
              <LorebookPictureField
                src={lorebook.imagePath ?? null}
                crop={formImageCrop}
                busy={imageRemoving || uploadLorebookImage.isPending}
                generationAvailable={Boolean(imageGenerationAvailable)}
                cropOpen={ovCropOpen}
                onUpload={() => pickFiles({ accept: "image/*", onSelect: handleImageFileSelected })}
                onGenerate={() => setImageGeneratorOpen(true)}
                onToggleCrop={() => setOvCropOpen((open) => !open)}
              />
            ) : (
              <span />
            )}
          </div>
          {ovCropOpen && lorebook.imagePath ? (
            <fieldset
              disabled={imageRemoving || uploadLorebookImage.isPending}
              className="ov-bk__crop min-w-0 border-0 p-0 disabled:pointer-events-none disabled:opacity-60"
            >
              <AvatarCropWidget
                kind="image"
                src={lorebook.imagePath}
                alt={formName}
                crop={formImageCrop}
                onRemove={() => void handleImageRemove()}
                removing={imageRemoving}
                onChange={(next) => {
                  setFormImageCrop(next);
                  markLorebookDirty();
                }}
              />
            </fieldset>
          ) : null}
          <div className="ov-bk__field">
            <span>{localizeUi("chat.settings.inlineEditor.fields.description")}</span>
            <ExpandableTextarea
              value={formDescription}
              onChange={(value) => {
                setFormDescription(value);
                markLorebookDirty();
              }}
              rows={1}
              title={localizeUi("ui.lorebooks.lorebookeditor.editLorebookDescription")}
            />
          </div>
          <div className="ov-bk__field">
            <span>{localizeUi("ui.lorebooks.lorebookeditor.tags")}</span>
            <OvTagChipsField
              tags={formTags}
              ariaLabel={localizeUi("ui.lorebooks.lorebookeditor.tags")}
              onChange={(next) => {
                setFormTags(next);
                markLorebookDirty();
              }}
            />
          </div>
          {/* Full-width switch rows, as in Settings (QC panel 8, V-86): the name and what it does on the left,
              the switch on the right, so neither wraps into a narrow column beside a field. */}
          <div className="ov-bk__rows">
            {ovSwitchRow(
              localizeUi("ui.noodle.noodlehome.enabled"),
              localizeUi("ui.lorebooks.lorebookeditor.entriesCanActivate"),
              formEnabled,
              setFormEnabled,
            )}
            {/* Says what the switch does: "Linked to: [switch] Linked only" read as a link picker (QC Dec 6, p3-13). */}
            {ovSwitchRow(
              localizeUi("ui.lorebooks.lorebookeditor.activeInEveryChat"),
              formIsGlobal ? "" : localizeUi("ui.lorebooks.lorebookeditor.onlyWhereLinked"),
              formIsGlobal,
              setFormIsGlobal,
              scopeSummary && !formIsGlobal && "text" in scopeSummary ? (
                <small className="ov-bk__note" title={localizeUi("lorebook.editor.scope")}>
                  {scopeSummary.text}
                </small>
              ) : null,
            )}
          </div>
          {!formIsGlobal ? (
            <div className="ov-bk__links">
              <div>
                <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                  {localizeUi("ui.lorebooks.lorebookeditor.linkedCharacters")}{" "}
                  <HelpTooltip
                    text={localizeUi("ui.lorebooks.lorebookeditor.whenLinkedToCharactersThisLorebookAutoActivatesIn")}
                  />
                </label>
                <CharacterSelect
                  kind="character"
                  multiple
                  variant="picker"
                  placeholder={localizeUi("ui.lorebooks.lorebookeditor.noCharactersSelected")}
                  aria-label={localizeUi("ui.lorebooks.lorebookeditor.linkedCharacters")}
                  value={formCharacterIds}
                  onChange={(ids) => {
                    setFormCharacterIds(ids);
                    markLorebookDirty();
                  }}
                />
              </div>
              <div>
                <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                  {localizeUi("ui.lorebooks.lorebookeditor.linkedPersonas")}{" "}
                  <HelpTooltip
                    text={localizeUi("ui.lorebooks.lorebookeditor.whenLinkedToPersonasThisLorebookAutoActivatesIn")}
                  />
                </label>
                <CharacterSelect
                  kind="persona"
                  multiple
                  variant="picker"
                  placeholder={localizeUi("ui.lorebooks.lorebookeditor.noPersonasSelected")}
                  aria-label={localizeUi("ui.lorebooks.lorebookeditor.linkedPersonas")}
                  value={formPersonaIds}
                  onChange={(ids) => {
                    setFormPersonaIds(ids);
                    markLorebookDirty();
                  }}
                />
              </div>
            </div>
          ) : null}

          <p className="ov-bk__eyebrow">{localizeUi("lorebook.editor.section.scanning")}</p>
          <div className="ov-bk__grid ov-bk__grid--five">
            {ovNumber(
              localizeUi("ui.lorebooks.lorebookeditor.scanDepth"),
              formScanDepth,
              setFormScanDepth,
              "msgs",
              localizeUi("ui.lorebooks.lorebookeditor.howManyRecentMessagesToScanForKeywordMatches"),
              { min: 0 },
            )}
            {ovNumber(
              localizeUi("ui.lorebooks.lorebookeditor.tokenBudget"),
              formTokenBudget,
              setFormTokenBudget,
              "tokens",
              localizeUi("ui.lorebooks.lorebookeditor.maximumNumberOfTokensThisLorebookCanInjectPer"),
              { min: 0 },
            )}
            {ovNumber(
              localizeUi("ui.lorebooks.lorebookeditor.entryLimit"),
              formEntryLimit,
              (value) =>
                setFormEntryLimit(
                  Math.max(
                    LIMITS.LOREBOOK_ENTRY_LIMIT_MIN,
                    Math.min(LIMITS.LOREBOOK_ENTRY_LIMIT_MAX, value || LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT),
                  ),
                ),
              undefined,
              localizeUi("ui.lorebooks.lorebookeditor.maximumActiveEntriesThisLorebookCanContributePerGeneration"),
              { min: LIMITS.LOREBOOK_ENTRY_LIMIT_MIN, max: LIMITS.LOREBOOK_ENTRY_LIMIT_MAX },
            )}
            {/* Recursive and Vectors get the ? their neighbours have (QC Dec 6, p5-13). */}
            {ovSwitch(
              localizeUi("ui.lorebooks.lorebookeditor.recursive"),
              "",
              formRecursive,
              setFormRecursive,
              localizeUi("ui.lorebooks.lorebookeditor.whenOnActivatedEntryContentIsScannedForAdditional"),
            )}
            {formRecursive ? (
              ovNumber(
                localizeUi("ui.lorebooks.lorebookeditor.maxDepth"),
                formMaxRecursionDepth,
                (value) => setFormMaxRecursionDepth(Math.max(1, Math.min(10, value || 3))),
                undefined,
                localizeUi("ui.lorebooks.lorebookeditor.maximumNumberOfRecursivePassesEachPassScansActivated"),
                { min: 1, max: 10 },
              )
            ) : (
              <span />
            )}
          </div>

          <p className="ov-bk__eyebrow">{localizeUi("ui.lorebooks.vectorizesection.semanticSearchEmbeddings")}</p>
          {/* Switches on one line, then the numbers in the same columns as Scanning, so the two sections read alike. */}
          <div className="ov-bk__grid ov-bk__grid--switches">
            {ovSwitch(
              localizeUi("ui.lorebooks.lorebookeditor.vectors"),
              "",
              !formExcludeFromVectorization,
              (value) => setFormExcludeFromVectorization(!value),
              localizeUi("ui.lorebooks.vectorizesection.vectorizeEntriesToEnableSemanticMatchingEntriesWillBe"),
            )}
            {formExcludeFromVectorization
              ? null
              : ovSwitch(
                  localizeUi("ui.lorebooks.vectorizesection.includeCharacterContext"),
                  "",
                  formVectorIncludeAssistant,
                  setFormVectorIncludeAssistant,
                  localizeUi("ui.lorebooks.vectorizesection.includeCharacterContextHint"),
                )}
          </div>
          {formExcludeFromVectorization ? null : (
            <div className="ov-bk__grid ov-bk__grid--five">
              <>
                {ovNumber(
                  localizeUi("ui.lorebooks.vectorizesection.queryMessages"),
                  formVectorQueryDepth,
                  (value) =>
                    setFormVectorQueryDepth(Math.max(0, Math.min(LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX, value))),
                  "msgs",
                  localizeUi("ui.lorebooks.vectorizesection.howManyRecentChatMessagesToEmbedWhenSearching"),
                  { min: 0, max: LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX },
                )}
                <label className="ov-bk__field">
                  <span>
                    {localizeUi("ui.lorebooks.vectorizesection.scoreThreshold")}
                    <HelpTooltip
                      text={localizeUi(
                        "ui.lorebooks.vectorizesection.minimumCalibratedSemanticSimilarityRequiredBeforeAVectorizedEntry",
                      )}
                    />
                  </span>
                  <span className="ov-bk__num">
                    <input
                      aria-label={localizeUi("ui.lorebooks.vectorizesection.scoreThreshold")}
                      type="number"
                      value={formVectorScoreThreshold}
                      min={0}
                      max={1}
                      step={0.01}
                      onChange={(event) => {
                        setFormVectorScoreThreshold(
                          Math.max(0, Math.min(1, Number.parseFloat(event.target.value) || 0)),
                        );
                        markLorebookDirty();
                      }}
                    />
                  </span>
                </label>
                {ovNumber(
                  localizeUi("ui.lorebooks.vectorizesection.vectorLimit"),
                  formVectorMaxResults,
                  (value) =>
                    setFormVectorMaxResults(
                      Math.max(
                        LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN,
                        Math.min(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX, value),
                      ),
                    ),
                  "entries",
                  localizeUi("ui.lorebooks.vectorizesection.maximumNumberOfSemanticVectorEntriesThisLorebookCan"),
                  { min: LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN, max: LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX },
                )}
              </>
            </div>
          )}
          {formExcludeFromVectorization ? null : (
            <div className="ov-bk__vectors">
              <VectorizeSection
                overhaul
                lorebookId={lorebookId!}
                entries={entries}
                excludeFromVectorization={formExcludeFromVectorization}
                vectorQueryDepth={formVectorQueryDepth}
                vectorIncludeAssistant={formVectorIncludeAssistant}
                vectorScoreThreshold={formVectorScoreThreshold}
                vectorMaxResults={formVectorMaxResults}
                hasUnsavedChanges={lorebookDirty}
                onBeforeVectorize={handleSaveLorebook}
                onVectorIncludeAssistantChange={(value) => {
                  setFormVectorIncludeAssistant(value);
                  markLorebookDirty();
                }}
                onVectorQueryDepthChange={(value) => {
                  setFormVectorQueryDepth(value);
                  markLorebookDirty();
                }}
                onVectorScoreThresholdChange={(value) => {
                  setFormVectorScoreThreshold(value);
                  markLorebookDirty();
                }}
                onVectorMaxResultsChange={(value) => {
                  setFormVectorMaxResults(value);
                  markLorebookDirty();
                }}
              />
            </div>
          )}
        </div>
      ) : null}
    </div>
  ) : null;

  // Shared between the classic layout and the overhaul viewer (entries left, entry editor right).
  const ovKeywordPanel = (
    <>
      {/* Keyword test — collapsible authoring aid (issue #816).
                      Paste sample chat text or a paragraph and the editor
                      highlights which entries would activate. Honors keyword
                      matching rules only — see previewMatches memo for scope. */}
      <div className="mari-editor-panel overflow-hidden">
        <button
          type="button"
          onClick={() => setKeywordPreviewOpen((open) => !open)}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors hover:bg-[var(--accent)]/30"
          aria-expanded={keywordPreviewOpen}
        >
          <FlaskConical size="0.8125rem" className="mari-chrome-accent-icon mari-accent-animated shrink-0" />
          <span className="flex-1">{localizeUi("ui.lorebooks.lorebookeditor.keywordTest")}</span>
          {previewActive && (
            <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[0.625rem] font-medium text-emerald-300 ring-1 ring-emerald-400/25">
              {previewMatchCount} {localizeUi("ui.lorebooks.lorebookeditor.match")}
              {previewMatchCount === 1 ? "" : localizeUi("ui.lorebooks.lorebookeditor.es")}
            </span>
          )}
          <ChevronDown
            size="0.8125rem"
            className={cn(
              "shrink-0 text-[var(--muted-foreground)] transition-transform",
              keywordPreviewOpen ? "rotate-0" : "-rotate-90",
            )}
          />
        </button>
        {keywordPreviewOpen && (
          <div className="space-y-2 border-t border-[var(--marinara-editor-divider)] px-3 py-3">
            <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.lorebooks.lorebookeditor.pasteSampleChatTextAndEntriesWhoseKeysWould")}
            </p>
            <div className="relative">
              <textarea
                value={keywordPreviewText}
                onChange={(e) => setKeywordPreviewText(e.target.value)}
                placeholder={localizeUi("ui.lorebooks.lorebookeditor.pasteAParagraphOrSampleMessagesHere")}
                rows={4}
                className="mari-editor-field w-full resize-y px-3 py-2 pr-8 text-xs"
              />
              {keywordPreviewText && (
                <button
                  type="button"
                  onClick={() => setKeywordPreviewText("")}
                  className="absolute right-2 top-2 rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                  title={localizeUi("ui.lorebooks.lorebookeditor.clearKeywordTest")}
                  aria-label={localizeUi("ui.lorebooks.lorebookeditor.clearKeywordTest")}
                >
                  <X size="0.75rem" />
                </button>
              )}
            </div>
            {previewActive && !scanTestMatches && (
              <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                {previewMatchCount === 0
                  ? localizeUi("ui.lorebooks.lorebookeditor.noEntriesWouldActivateOnThisText")
                  : localizeUi("ui.lorebooks.lorebookeditor.enabledEntriesWouldActivate", {
                      matchCount: previewMatchCount,
                      count: entries.filter((entry) => entry.enabled).length,
                    })}
              </p>
            )}
            <SettingsSwitch
              label={localizeUi("lorebook.editor.keywordTest.includeOtherLorebooks")}
              description={localizeUi("lorebook.editor.keywordTest.includeOtherLorebooksHint")}
              checked={includeOtherLorebooks}
              onChange={setIncludeOtherLorebooks}
              className="min-h-11"
              labelClassName="text-xs"
            />
            {otherPreviewRequested && (
              <section
                aria-label={localizeUi("lorebook.editor.keywordTest.otherMatches")}
                aria-busy={otherPreviewLoading}
                className="space-y-2 border-t border-[var(--marinara-editor-divider)] pt-2"
              >
                {otherPreviewLoading ? (
                  <p role="status" className="text-xs text-[var(--muted-foreground)]">
                    {localizeUi("lorebook.editor.keywordTest.loadingOtherLorebooks")}
                  </p>
                ) : otherPreviewError ? (
                  <div className="space-y-1">
                    <p role="alert" className="text-xs text-[var(--destructive)]">
                      {localizeUi("lorebook.editor.keywordTest.otherLorebooksError")}
                    </p>
                    <button
                      type="button"
                      onClick={() => void Promise.all([lorebooksQuery.refetch(), otherEntriesQuery.refetch()])}
                      className="min-h-11 rounded-lg px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
                    >
                      {localizeUi("lorebook.editor.keywordTest.retryOtherLorebooks")}
                    </button>
                  </div>
                ) : (
                  <>
                    <p role="status" className="text-xs text-[var(--muted-foreground)]">
                      {otherPreviewResults.length === 0
                        ? localizeUi("lorebook.editor.keywordTest.noOtherMatches")
                        : localizeUi("lorebook.editor.keywordTest.otherMatchCount", {
                            count: otherPreviewResults.length,
                          })}
                    </p>
                    {otherPreviewResults.length > 0 && (
                      <ul
                        tabIndex={0}
                        className="max-h-64 space-y-2 overflow-y-auto text-xs focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
                      >
                        {otherPreviewResults.map(({ entry, lorebookName, verdict }) => (
                          <li key={`${entry.lorebookId}:${entry.id}`} className="space-y-0.5 break-words">
                            <p className="font-medium">
                              {entry.name || localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry")}
                            </p>
                            <p className="text-[var(--muted-foreground)]">
                              {localizeUi("lorebook.editor.keywordTest.sourceLorebook", {
                                name: lorebookName,
                              })}
                            </p>
                            {verdict === "constant" && (
                              <p>{localizeUi("ui.lorebooks.lorebookentryrow.alwaysActive")}</p>
                            )}
                            {entry.keys.length > 0 && (
                              <p className="text-[var(--muted-foreground)]">
                                {localizeUi("lorebook.editor.keywordTest.primaryKeys", {
                                  keys: entry.keys.join(", "),
                                })}
                              </p>
                            )}
                            {entry.selective && entry.secondaryKeys.length > 0 && (
                              <p className="text-[var(--muted-foreground)]">
                                {localizeUi("lorebook.editor.keywordTest.secondaryKeys", {
                                  keys: entry.secondaryKeys.join(", "),
                                })}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </section>
            )}
            {lorebookId && (
              <LorebookScanTest
                lorebookId={lorebookId}
                text={keywordPreviewText}
                activeChat={activeChatForTest}
                entryNameById={entryNameById}
                onJumpToEntry={jumpToEntry}
                onResult={setScanTestMatches}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
  const ovEntriesBody = (
    <>
      {/* Search + Sort + Add — flex-wrap so the row collapses
                      gracefully on narrow viewports. Search keeps a 12rem
                      (~192px) flex-basis so it stays usable; the buttons tile
                      onto the next row instead of being clipped at ~400px. */}
      <div className="mari-editor-toolbar ov-lv-tools flex flex-wrap items-stretch gap-2 p-2">
        <div className="ov-lv-tools__search relative min-w-0 flex-[1_1_12rem]">
          <Search
            size="0.8125rem"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
          />
          <input
            type="text"
            placeholder={localizeUi("chat.settings.inlineLorebook.search")}
            value={entrySearch}
            onChange={(e) => setEntrySearch(e.target.value)}
            data-lorebook-entry-search=""
            // QC Nov 22 AX3: Enter opens the first entry found and keeps the search.
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing || !entrySearch.trim()) return;
              const first = displayedEntryIds[0];
              if (!first) return;
              e.preventDefault();
              jumpToEntry(first, true, true);
              // Phones open the entry's page over the list; there is no row to focus.
              if (!overhaulMobile) focusEntryOpenButton(first);
            }}
            className="mari-editor-field w-full py-2.5 pl-8 pr-3 text-xs"
          />
        </div>
        <div className="ov-lv-tools__sort relative shrink-0">
          <ArrowUpDown
            size="0.8125rem"
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
          />
          <select
            value={entrySort}
            onChange={(e) => setEntrySort(e.target.value as EntrySortKey)}
            aria-label={localizeUi("lorebook.editor.sortEntries")}
            className="mari-editor-field h-full appearance-none py-2.5 pl-8 pr-6 text-xs"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {localizeUi(opt.label)}
              </option>
            ))}
          </select>
        </div>
        <div className="ov-lv-tools__acts contents">
          {overhaulActive ? (
            // The list-page buttons (QC panel 8, V-84/V-85): New folder and Select as the icon pair, then + New entry.
            <>
              <button
                type="button"
                onClick={handleAddFolder}
                className="ov-btn ov-btn--icon"
                aria-label={localizeUi("ui.lorebooks.lorebookeditor.addFolder")}
                title={localizeUi("ui.lorebooks.lorebookeditor.createANewFolderToGroupEntries")}
              >
                <FolderPlus size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (entrySelectionMode) exitEntrySelectionMode();
                  else setEntrySelectionMode(true);
                }}
                className={cn("ov-btn ov-btn--icon", entrySelectionMode && "is-on")}
                aria-pressed={entrySelectionMode}
                aria-label={localizeUi("settings.common.select")}
                title={t("lorebook.editor.batch.selectTitle")}
              >
                <CheckSquare2 size={15} aria-hidden="true" />
              </button>
              <button type="button" onClick={handleAddEntry} className="ov-btn ov-btn--primary">
                <Plus size={14} aria-hidden="true" />
                <span>{localizeUi("ui.lorebooks.lorebookeditor.addEntry")}</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  if (entrySelectionMode) exitEntrySelectionMode();
                  else setEntrySelectionMode(true);
                }}
                className={cn(
                  "mari-editor-action flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs",
                  entrySelectionMode &&
                    "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]",
                )}
                title={t("lorebook.editor.batch.selectTitle")}
              >
                <CheckSquare2 size="0.8125rem" />
                {localizeUi("settings.common.select")}
              </button>
              <button
                onClick={handleAddFolder}
                className="mari-editor-action flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs"
                title={localizeUi("ui.lorebooks.lorebookeditor.createANewFolderToGroupEntries")}
              >
                <FolderPlus size="0.8125rem" />
                {localizeUi("ui.lorebooks.lorebookeditor.addFolder")}
              </button>
              <button
                onClick={handleAddEntry}
                className="mari-editor-action mari-editor-action--primary inline-flex shrink-0"
              >
                <Plus size="0.8125rem" />
                {localizeUi("ui.lorebooks.lorebookeditor.addEntry")}
              </button>
            </>
          )}
        </div>
      </div>

      <p
        role="note"
        className="ov-lv-hide flex items-start gap-1.5 px-1 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]"
      >
        <Info size="0.6875rem" aria-hidden="true" className="mt-0.5 shrink-0 text-[var(--primary)]" />
        <span>{t("lorebook.editor.batch.hint")}</span>
      </p>

      {entrySelectionMode && (
        <div className="mari-editor-toolbar flex flex-wrap items-center gap-2 px-3 py-2">
          <div
            role="status"
            className="flex w-full items-start gap-2 rounded-lg border border-[var(--marinara-editor-border-strong)] bg-[var(--marinara-editor-control-bg-hover)] px-2.5 py-2"
          >
            <Info size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
            <p className="text-[0.6875rem] leading-relaxed text-[var(--foreground)]">
              {t("lorebook.editor.batch.info")}
              <span className="block text-[var(--muted-foreground)]">{t("lorebook.editor.batch.exclusions")}</span>
            </p>
          </div>
          <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
            {t("lorebook.editor.batch.selected", { count: selectedEntryIds.size })}
          </span>
          <button
            onClick={() => setSelectedEntryIds(new Set(visibleEntryIds))}
            title={t("lorebook.editor.bulk.selectAllTitle")}
            disabled={visibleEntryIds.length === 0}
            className="mari-editor-action mari-editor-action--compact px-2.5 py-1 text-[0.625rem] disabled:opacity-40"
          >
            {t("lorebook.editor.batch.selectAll")}
          </button>
          <button
            onClick={() => setSelectedEntryIds(new Set())}
            disabled={selectedEntryIds.size === 0}
            className="rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40"
          >
            {t("lorebook.editor.batch.clear")}
          </button>
          <button
            onClick={() => openEntryTransferDialog("copy")}
            disabled={
              selectedEntryIds.size === 0 ||
              transferTargetLorebooks.length === 0 ||
              transferEntries.isPending ||
              bulkUpdateEntries.isPending ||
              bulkDeleteEntries.isPending
            }
            className="mari-editor-action mari-editor-action--primary mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
          >
            {transferEntries.isPending ? <Spinner size="sm" /> : <Copy size="0.6875rem" />}
            {t("lorebook.editor.batch.copy")}
          </button>
          <button
            onClick={() => openEntryTransferDialog("move")}
            disabled={
              selectedEntryIds.size === 0 ||
              transferTargetLorebooks.length === 0 ||
              transferEntries.isPending ||
              bulkUpdateEntries.isPending ||
              bulkDeleteEntries.isPending
            }
            className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
          >
            {transferEntries.isPending ? <Spinner size="sm" /> : <MoveRight size="0.6875rem" />}
            {t("lorebook.editor.batch.move")}
          </button>
          <button
            onClick={() => void handleDeleteSelectedEntries()}
            disabled={
              selectedEntryIds.size === 0 ||
              transferEntries.isPending ||
              bulkUpdateEntries.isPending ||
              bulkDeleteEntries.isPending
            }
            className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1 px-2.5 py-1.5 text-[0.625rem] disabled:opacity-40"
          >
            {bulkDeleteEntries.isPending ? <Spinner size="sm" /> : <Trash2 size="0.6875rem" />}
            {t("lorebook.editor.batch.delete")}
          </button>
          <button
            onClick={exitEntrySelectionMode}
            className="rounded-lg px-2.5 py-1.5 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
          >
            {t("lorebook.editor.batch.done")}
          </button>
          {lorebookId && (
            <LorebookBulkEditPanel
              lorebookId={lorebookId}
              selectedIds={selectedEntryIds}
              folders={folders}
              busy={transferEntries.isPending || bulkUpdateEntries.isPending || bulkDeleteEntries.isPending}
            />
          )}
        </div>
      )}

      {/* Total tokens summary */}
      {entries.length > 0 && (
        <div className="ov-lv-stats flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-[var(--muted-foreground)]">
          <span>
            {entries.length}{" "}
            {entries.length === 1
              ? localizeUi("ui.lorebooks.lorebookeditor.entry")
              : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d")}
          </span>
          {folders.length > 0 && (
            <>
              <span>•</span>
              <span>
                {folders.length}{" "}
                {folders.length === 1
                  ? localizeUi("ui.lorebooks.lorebookeditor.folder")
                  : localizeUi("ui.lorebooks.lorebookeditor.folders")}
              </span>
            </>
          )}
          <span>•</span>
          <span className="flex items-center gap-1">
            <Hash size="0.625rem" />
            {entries.reduce((sum, e) => sum + estimateTextTokens(e.content), 0).toLocaleString()}{" "}
            {localizeUi("ui.lorebooks.lorebookeditor.tokensEst")}
          </span>
          {activationStats && (
            <>
              <span>•</span>
              <button
                type="button"
                onClick={() => setNeverFiredOnly((value) => !value)}
                aria-pressed={neverFiredOnly}
                title={localizeUi("lorebook.editor.stats.neverFiredHint")}
                className={cn(
                  "rounded-md px-1.5 py-0.5 transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                  neverFiredOnly &&
                    "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]",
                )}
              >
                {localizeUi("lorebook.editor.stats.neverFired", {
                  count: entries.filter((entry) => !activationStatsById.has(entry.id)).length,
                })}
              </button>
            </>
          )}
          {!showFolderGrouping && folders.length > 0 && (
            <span className="ml-auto italic">
              {localizeUi("ui.lorebooks.lorebookeditor.folderViewPausedClearSearchAndSortByOrder")}
            </span>
          )}
        </div>
      )}

      {/* Empty state */}
      {entries.length === 0 && folders.length === 0 && (
        <div className="mari-editor-empty flex flex-col items-center gap-2 py-8 text-center">
          <FileText size="1.5rem" className="text-[var(--muted-foreground)]" />
          <p className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.lorebooks.lorebookeditor.noEntriesYetAddOneToGetStarted")}
          </p>
        </div>
      )}

      {overhaulActive && entries.length > 0 ? (
        <div className="ov-lhead" aria-hidden="true">
          <span>{localizeUi("ui.lorebooks.lorebookeditor.entry_19172e9")}</span>
          <span>{localizeUi("lorebook.editor.bulk.keys")}</span>
          <span>{localizeUi("ui.lorebooks.lorebookentryrow.position")}</span>
          <span>{localizeUi("ui.lorebooks.lorebookentryrow.order")}</span>
          <span>{localizeUi("ui.panels.personaspanel.tokens")}</span>
        </div>
      ) : null}

      {/* Entries — folder-grouped view (default sort, no search) */}
      {lorebookId && showFolderGrouping && (entries.length > 0 || folders.length > 0) && (
        <div className="space-y-3">
          {/* Folder block — nested tree (folders may contain sub-folders) */}
          {folders.length > 0 && (
            // The folder list is itself the "move to top level" drop zone for a
            // nested folder (its padding + the gaps between roots). It must NOT
            // appear/disappear on drag start: inserting a strip here shifted the
            // layout the instant a nested drag began, which cancels the drag in
            // Chrome and made sub-folders impossible to pick up. So the target is
            // always present and only its highlight changes.
            <div
              data-lorebook-folder-root
              className={cn(
                "space-y-1.5 rounded-lg py-1 transition-colors",
                folderRootDropActive &&
                  "bg-[var(--marinara-editor-control-bg-hover)] ring-1 ring-[var(--marinara-editor-border-strong)]",
              )}
              onDragOver={(e) => {
                if (draggingFolderIdx !== null) handleFolderRootDragOver(e);
              }}
              onDragLeave={() => setFolderRootDropActive(false)}
              onDrop={(e) => {
                if (draggingFolderIdx !== null) commitFolderDrop(e);
              }}
            >
              {folderForest.roots.map((folder) => renderFolder(folder))}
            </div>
          )}

          {(draggingFolderIdx !== null || (draggingEntryIdx !== null && dragSourceContainer !== null)) && (
            <div
              data-lorebook-entry-root
              className="rounded-xl border border-dashed border-[var(--marinara-editor-border-strong)] bg-[var(--marinara-editor-control-bg-hover)] px-3 py-2 text-center text-[0.625rem] italic text-[var(--marinara-editor-accent)]"
              onDragOver={(e) => {
                if (draggingFolderIdx !== null) handleFolderRootDragOver(e);
                else handleRootListDragOver(e);
              }}
              onDrop={(e) => {
                if (draggingFolderIdx !== null) commitFolderDrop(e);
                else commitEntryDrop(e);
              }}
            >
              {draggingFolderIdx !== null
                ? localizeUi("ui.lorebooks.lorebookeditor.dropHereToMoveTheFolderToTheTop")
                : localizeUi("ui.lorebooks.lorebookeditor.dropHereToMoveOutOfTheFolder")}
            </div>
          )}

          {/* Root entries (entries with no folder). The root drop strip above
                          handles cross-folder moves; this list only handles root-level
                          entry reordering so it does not swallow the rows below. */}
          <div
            ref={entryListRef}
            className={cn(
              "space-y-1.5",
              draggingEntryIdx !== null &&
                dragSourceContainer === null &&
                dropTargetContainer === null &&
                "rounded-xl bg-[var(--marinara-editor-control-bg-hover)] ring-1 ring-[var(--marinara-editor-border-strong)] transition-colors",
            )}
            onDragOver={(e) => {
              if (draggingEntryIdx !== null && dragSourceContainer === null) handleRootListDragOver(e);
            }}
            onDrop={(e) => {
              if (draggingEntryIdx !== null && dragSourceContainer === null) commitEntryDrop(e);
            }}
          >
            {(entriesByContainer.get(null) ?? []).length === 0 && (
              <p className="py-3 text-center text-[0.625rem] italic text-[var(--muted-foreground)] opacity-50">
                {localizeUi("ui.lorebooks.lorebookeditor.noEntriesAtTheRootLevel")}
              </p>
            )}
            <PanelVirtualList
              listKey={`lorebook-entries:${lorebookId}:root`}
              count={(entriesByContainer.get(null) ?? []).length}
              getItemKey={(i) => (entriesByContainer.get(null) ?? [])[i]!.id}
              estimateSize={ENTRY_ROW_ESTIMATE}
              gap={6}
              pinnedIndex={dragSourceContainer === null && draggingEntryIdx !== null ? draggingEntryIdx : undefined}
              keepMountedIndex={expandedIndexIn(entriesByContainer.get(null) ?? [])}
              scrollToIndex={revealIndexIn(entriesByContainer.get(null) ?? [])}
              scrollAlign="start"
              renderRow={(idx) => {
                const rootList = entriesByContainer.get(null) ?? [];
                const entry = rootList[idx]!;
                const isDropTarget = dropTargetContainer === null && draggingEntryIdx !== null;
                const sameContainer = dragSourceContainer === null;
                // Show the slot the drop really lands in: a drag stays among entries at the same prompt spot.
                const dropSlot =
                  sameContainer && draggingEntryIdx !== null && entryDropIdx !== null
                    ? clampLorebookEntryDropSlotToPromptSpot(rootList, draggingEntryIdx, entryDropIdx)
                    : entryDropIdx;
                // Same rule as inside folders: only show the position bar for
                // same-container drops because cross-container moves preserve
                // Order. The amber ring on the root drop zone (added for Issue
                // 2) handles the cross-container affordance.
                const showDropBefore =
                  isDropTarget &&
                  sameContainer &&
                  dropSlot === idx &&
                  draggingEntryIdx !== idx &&
                  draggingEntryIdx !== idx - 1;
                const showDropAfter =
                  isDropTarget &&
                  sameContainer &&
                  idx === rootList.length - 1 &&
                  dropSlot === rootList.length &&
                  draggingEntryIdx !== idx;
                return (
                  <div key={entry.id}>
                    {promptSpotHeading(rootList, idx)}
                    {showDropBefore && (
                      <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mb-1 h-0.5 rounded-full" />
                    )}
                    <LorebookEntryRow
                      entry={entry}
                      lorebookId={lorebookId}
                      isExpanded={expandedEntryId === entry.id}
                      onToggleExpand={() => toggleEntryExpanded(entry.id)}
                      characterTags={characterTags}
                      folders={folders}
                      draggable={canReorderEntries}
                      isDragging={sameContainer && draggingEntryIdx === idx}
                      isDragReady={sameContainer && entryDragReadyIdx === idx}
                      onDragHandleMouseDown={() => {
                        if (canReorderEntries) {
                          setEntryDragReadyIdx(idx);
                          setDragSourceContainer(null);
                        }
                      }}
                      onDragHandleMouseUp={() => setEntryDragReadyIdx(null)}
                      onDragHandleTouchStart={(e, sourceElement) =>
                        handleEntryDragHandleTouchStart(entry.id, e, sourceElement)
                      }
                      onDragStart={(e) => handleEntryDragStart(null, idx, entry.id, e)}
                      onDragOver={(e) => {
                        // Let folder drags fall through to the root list (un-nest).
                        if (draggingFolderIdx !== null) return;
                        e.stopPropagation();
                        handleEntryDragOver(null, idx, e);
                      }}
                      onDrop={(e) => {
                        if (draggingFolderIdx !== null) return;
                        e.stopPropagation();
                        commitEntryDrop(e);
                      }}
                      onDragEnd={resetEntryDragState}
                      selectionMode={entrySelectionMode}
                      isSelected={selectedEntryIds.has(entry.id)}
                      onToggleSelected={(event) => toggleEntrySelection(entry.id, event)}
                      previewMatch={effectivePreviewMatches.get(entry.id)}
                      activationStat={activationStatsById.get(entry.id)}
                      mapBacklinks={mapBacklinksByEntryId.get(entry.id)}
                      onUpdateEntry={handleEntryUpdate}
                      onKeyboardNavigate={handleEntryKeyboardNavigate}
                    />
                    {showDropAfter && (
                      <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mt-1 h-0.5 rounded-full" />
                    )}
                  </div>
                );
              }}
            />
          </div>
        </div>
      )}

      {/* Entries — flat view (search active or non-Order sort) */}
      {lorebookId && !showFolderGrouping && filteredEntries.length > 0 && (
        <div ref={entryListRef}>
          <PanelVirtualList
            listKey={`lorebook-entries:${lorebookId}:flat`}
            count={filteredEntries.length}
            getItemKey={(i) => filteredEntries[i]!.id}
            estimateSize={ENTRY_ROW_ESTIMATE}
            gap={6}
            keepMountedIndex={expandedIndexIn(filteredEntries)}
            scrollToIndex={revealIndexIn(filteredEntries)}
            scrollAlign="start"
            renderRow={(i) => {
              const entry = filteredEntries[i]!;
              const heading = promptSpotHeading(filteredEntries, i);
              const row = (
                <LorebookEntryRow
                  entry={entry}
                  lorebookId={lorebookId}
                  isExpanded={expandedEntryId === entry.id}
                  onToggleExpand={() => toggleEntryExpanded(entry.id)}
                  characterTags={characterTags}
                  folders={folders}
                  draggable={false}
                  isDragging={false}
                  isDragReady={false}
                  onDragHandleMouseDown={() => undefined}
                  onDragHandleMouseUp={() => undefined}
                  onDragStart={() => undefined}
                  onDragOver={() => undefined}
                  onDrop={() => undefined}
                  onDragEnd={() => undefined}
                  selectionMode={entrySelectionMode}
                  isSelected={selectedEntryIds.has(entry.id)}
                  onToggleSelected={(event) => toggleEntrySelection(entry.id, event)}
                  previewMatch={effectivePreviewMatches.get(entry.id)}
                  activationStat={activationStatsById.get(entry.id)}
                  mapBacklinks={mapBacklinksByEntryId.get(entry.id)}
                  onUpdateEntry={handleEntryUpdate}
                />
              );
              return heading ? (
                <div key={entry.id}>
                  {heading}
                  {row}
                </div>
              ) : (
                row
              );
            }}
          />
        </div>
      )}

      {/* Search-with-no-matches */}
      {lorebookId && !showFolderGrouping && filteredEntries.length === 0 && entries.length > 0 && (
        <div className="mari-editor-empty flex flex-col items-center gap-2 py-8 text-center">
          <FileText size="1.5rem" className="text-[var(--muted-foreground)]" />
          <p className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.lorebooks.lorebookeditor.noEntriesMatchYourSearch")}
          </p>
        </div>
      )}
    </>
  );

  return (
    <MariFieldReviewProvider value={mariReview.value}>
      <LorebookEntryDraftContext.Provider value={entryDraftRef}>
        <LorebookEntryDraftsContext.Provider value={overhaulActive ? entryDrafts : null}>
          <div
            key={entryDraftsRestored}
            className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden"
          >
            <ExportFormatDialog
              open={exportDialogOpen}
              title={localizeUi("ui.lorebooks.lorebookeditor.exportLorebook")}
              description={localizeUi(
                "ui.lorebooks.lorebookeditor.nativeKeepsMarinaraFoldersAndEntryFieldsCompatibleExports",
              )}
              onClose={() => setExportDialogOpen(false)}
              onSelect={(format: ExportFormatChoice) => {
                if (!lorebookId) return;
                setExportDialogOpen(false);
                void api.download(`/lorebooks/${lorebookId}/export?format=${format}`);
              }}
              extraOptions={[
                {
                  id: "markdown",
                  label: t("lorebook.textExport.markdown"),
                  icon: FileText,
                  description: t("lorebook.textExport.markdownDescription"),
                },
                {
                  id: "csv",
                  label: t("lorebook.textExport.csv"),
                  icon: FileSpreadsheet,
                  description: t("lorebook.textExport.csvDescription"),
                },
              ]}
              onSelectExtra={(format) => {
                if (!lorebookId) return;
                setExportDialogOpen(false);
                void api.download(
                  `/lorebooks/${lorebookId}/export-text?format=${format}`,
                  format === "csv" ? "lorebook.csv" : "lorebook.md",
                );
              }}
            />
            {lorebookId ? (
              <LorebookTextImportDialog
                open={textImportOpen}
                onClose={() => setTextImportOpen(false)}
                lorebookId={lorebookId}
              />
            ) : null}
            <Modal
              open={entryTransferOperation !== null}
              onClose={() => {
                if (!transferEntries.isPending) setEntryTransferOperation(null);
              }}
              title={t(
                entryTransferOperation === "copy"
                  ? "lorebook.editor.batch.transfer.copyTitle"
                  : "lorebook.editor.batch.transfer.moveTitle",
              )}
              width="max-w-sm"
              closeDisabled={transferEntries.isPending}
            >
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-[var(--muted-foreground)]">
                  {t(
                    entryTransferOperation === "copy"
                      ? "lorebook.editor.batch.transfer.copyMessage"
                      : "lorebook.editor.batch.transfer.moveMessage",
                    { count: selectedEntryIds.size },
                  )}
                </p>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[var(--foreground)]">
                    {t("lorebook.editor.batch.transfer.destination")}
                  </span>
                  <select
                    value={entryTransferTargetId}
                    onChange={(event) => setEntryTransferTargetId(event.target.value)}
                    aria-label={t("lorebook.editor.batch.transfer.destination")}
                    className="mari-editor-field w-full px-3 py-2 text-sm"
                  >
                    {transferTargetLorebooks.map((book) => (
                      <option key={book.id} value={book.id}>
                        {book.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEntryTransferOperation(null)}
                    disabled={transferEntries.isPending}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40"
                  >
                    {t("lorebook.editor.batch.transfer.cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTransferEntries()}
                    disabled={!entryTransferTargetId || transferEntries.isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-2 text-sm font-medium text-[var(--primary-foreground)] transition-colors hover:bg-[var(--primary)]/85 disabled:opacity-40"
                  >
                    {transferEntries.isPending ? <Spinner size="sm" /> : null}
                    {t(
                      entryTransferOperation === "copy"
                        ? "lorebook.editor.batch.transfer.copyConfirm"
                        : "lorebook.editor.batch.transfer.moveConfirm",
                    )}
                  </button>
                </div>
              </div>
            </Modal>

            <AvatarGenerationModal
              open={imageGeneratorOpen}
              mode="cover"
              title={localizeUi("lorebook.editor.image.generateTitle")}
              entityName={formName}
              // No prefill: a lorebook's description is prose about its world, not a picture prompt.
              defaultAvatarUrl={lorebook.imagePath}
              onClose={() => setImageGeneratorOpen(false)}
              onUseAvatar={handleGeneratedImage}
            />

            {/* Header */}
            <div className={cn("mari-editor-header mari-editor-header--with-nav", overhaulActive && "!hidden")}>
              <div className="mari-editor-header-main">
                <button
                  onClick={handleClose}
                  disabled={saving}
                  aria-label={t("navigation.common.back")}
                  className="mari-editor-action inline-flex disabled:opacity-50"
                >
                  <ArrowLeft size="1rem" />
                </button>
                <div className="mari-editor-icon-tile relative">
                  {lorebook.imagePath ? (
                    <img
                      src={lorebook.imagePath}
                      alt=""
                      className="pointer-events-none h-full w-full object-cover"
                      style={getAvatarCropStyle(formImageCrop)}
                    />
                  ) : (
                    <BookOpen size="1.125rem" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="mari-editor-title truncate">{lorebook.name}</h2>
                  <p className="mari-editor-meta">
                    {entries.length} {localizeUi("ui.lorebooks.lorebookeditor.entries")} {lorebook.category}
                  </p>
                </div>
              </div>

              <EditorTabNavigation
                tabs={TABS}
                activeId={activeTab}
                onChange={scrollToSection}
                getBadge={(tabId) => (tabId === "entries" ? entries.length : null)}
              />

              <div className="mari-editor-actions flex">
                <button
                  onClick={handleSaveLorebook}
                  disabled={!lorebookDirty || saving}
                  className="mari-editor-action mari-editor-action--primary inline-flex disabled:opacity-50"
                  aria-label={
                    saving ? localizeUi("chat.settings.inlineEditor.saving") : localizeUi("ui.noodle.noodlehome.save")
                  }
                  title={
                    saving ? localizeUi("chat.settings.inlineEditor.saving") : localizeUi("ui.noodle.noodlehome.save")
                  }
                >
                  <Save size="0.8125rem" />
                  <span className="mari-editor-save-label">
                    {saving ? localizeUi("chat.settings.inlineEditor.saving") : localizeUi("ui.noodle.noodlehome.save")}
                  </span>
                </button>
                <button
                  onClick={() => setTextImportOpen(true)}
                  className="mari-editor-action inline-flex"
                  title={t("lorebook.textImport.open")}
                  aria-label={t("lorebook.textImport.open")}
                >
                  <FileUp size="0.875rem" />
                </button>
                <button
                  onClick={() => setExportDialogOpen(true)}
                  className="mari-editor-action inline-flex"
                  title={localizeUi("ui.lorebooks.lorebookeditor.exportLorebook_8e0ea30")}
                >
                  <svg
                    width="0.875rem"
                    height="0.875rem"
                    viewBox="0 0 20 20"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M10 13V3m0 0l-4 4m4-4l4 4"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <rect x="3" y="15" width="14" height="2" rx="1" fill="currentColor" />
                  </svg>
                </button>
                <button
                  onClick={handleDelete}
                  className="mari-editor-action inline-flex"
                  title={localizeUi("ui.lorebooks.lorebookeditor.deleteLorebook")}
                >
                  <Trash2 size="0.875rem" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="mari-editor-body relative">
              {workingOffscreen && (
                <button
                  type="button"
                  className="mari-topbar-status mari-field-chip"
                  data-state="working"
                  data-edge={workingOffscreen}
                  onClick={revealWorkingField}
                >
                  {workingOffscreen === "above" ? (
                    <ArrowUp size="0.75rem" aria-hidden="true" />
                  ) : (
                    <ArrowDown size="0.75rem" aria-hidden="true" />
                  )}
                  {localizeUi("ui.characters.charactereditor.mariIsHere")}
                </button>
              )}
              {/* Tab Content */}
              <div ref={contentRef} className="mari-editor-content @max-5xl:p-4">
                {overhaulActive ? (
                  <OvLoreDetailTarget.Provider value={ovDetailEl}>
                    <div
                      className={cn("ov-lv", overhaulMobile && "ovm-drill-scope")}
                      data-ovm-lv={overhaulMobile ? (ovmDetail ? "detail" : "list") : undefined}
                    >
                      {overhaulHeader}
                      <div className="ov-lv__body">
                        <aside className="ov-lv__left" aria-label={localizeUi("lorebook.editor.viewer.entries")}>
                          {overhaulMobile ? null : (
                            <p className="ov-vw__label">{localizeUi("lorebook.editor.viewer.lorebook")}</p>
                          )}
                          <div className="ov-vw__tools" hidden={overhaulMobile}>
                            {(
                              [
                                ["check", localizeUi("lorebook.editor.lint.title"), ListChecks],
                                ["keyword", localizeUi("ui.lorebooks.lorebookeditor.keywordTest"), FlaskConical],
                              ] as const
                            ).map(([id, label, Icon]) => (
                              <button
                                key={id}
                                type="button"
                                className={cn(ovPanel === id && "is-on")}
                                aria-pressed={ovPanel === id}
                                onClick={() => openOvPanel(id)}
                              >
                                <Icon size={14} aria-hidden="true" />
                                {label}
                              </button>
                            ))}
                          </div>
                          {/* The header already says "4 entries · ~25 tokens"; the list label doesn't repeat it (audit C7). */}
                          <p className="ov-vw__label">
                            {localizeUi("lorebook.editor.viewer.entries")}
                            <HelpTooltip text={localizeUi("lorebook.editor.promptSpot.help")} wide />
                          </p>
                          <div className="ov-lv__entries">{ovEntriesBody}</div>
                        </aside>
                        <div className="ov-lv__right">
                          {overhaulMobile ? (
                            <div className="ovm-drill-page__head ovm-lv-head">
                              <button
                                type="button"
                                className="ovm-drill-page__back"
                                aria-label={localizeUi("common.back")}
                                onClick={() => {
                                  setOvmDetail(false);
                                  setOvPanel(null);
                                }}
                              >
                                <ChevronLeft size={26} aria-hidden="true" />
                                {/* One bar per page: the book's own header steps aside, and its name is the way back (MOB13). */}
                                <span className="ovm-lv-head__parent">{lorebook.name}</span>
                              </button>
                              <span className="ovm-drill-page__title">{ovmDetailTitle}</span>
                              {/* The book header (with Save) scrolls away; this header stays, so Save comes along. */}
                              {editorDirty ? (
                                <button
                                  type="button"
                                  className="ov-savebtn is-dirty ovm-lv-head__save"
                                  disabled={saving || savingEntries}
                                  onClick={() =>
                                    void Promise.resolve()
                                      .then(handleSaveAll)
                                      .catch(() => undefined)
                                  }
                                >
                                  <Save size={14} aria-hidden="true" />
                                  {localizeUi("ui.noodle.noodlehome.save")}
                                </button>
                              ) : (
                                <span aria-hidden="true" />
                              )}
                            </div>
                          ) : null}
                          {ovPanel === "book" ? overhaulBookSettings : null}
                          {ovPanel === "check" ? (
                            <LorebookLintPanel entries={entries} onJumpToEntry={jumpToEntry} defaultOpen />
                          ) : null}
                          {ovPanel === "keyword" ? ovKeywordPanel : null}
                          <div
                            ref={setOvDetailEl}
                            className="ov-lv__detail"
                            hidden={overhaulMobile && ovPanel !== null}
                          />
                          {!expandedEntryId ? (
                            <p className="ov-vw__pick">{localizeUi("lorebook.editor.viewer.pickEntry")}</p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </OvLoreDetailTarget.Provider>
                ) : (
                  <div className="mari-editor-content-inner mari-editor-content-inner--wide">
                    {overhaulHeader}
                    <section data-editor-section="overview">
                      {overhaulBookSettings ?? (
                        <div className="space-y-4">
                          {/* Image */}
                          <div className="mari-editor-panel space-y-1.5 p-3">
                            <span className="inline-flex items-center gap-1 text-xs font-medium">
                              {t("lorebook.editor.image.label")}
                              <HelpTooltip text={t("lorebook.editor.image.help")} />
                            </span>
                            {lorebook.imagePath && (
                              <fieldset
                                disabled={imageRemoving || uploadLorebookImage.isPending}
                                className="min-w-0 border-0 p-0 disabled:pointer-events-none disabled:opacity-60"
                              >
                                <AvatarCropWidget
                                  kind="image"
                                  src={lorebook.imagePath}
                                  alt={formName}
                                  crop={formImageCrop}
                                  onRemove={() => void handleImageRemove()}
                                  removing={imageRemoving}
                                  onChange={(next) => {
                                    setFormImageCrop(next);
                                    markLorebookDirty();
                                  }}
                                />
                              </fieldset>
                            )}
                            <fieldset disabled={imageRemoving} className="min-w-0 border-0 p-0 disabled:opacity-60">
                              <AvatarReplaceActions
                                kind="cover"
                                hasAvatar={Boolean(lorebook.imagePath)}
                                uploading={uploadLorebookImage.isPending}
                                generationAvailable={Boolean(imageGenerationAvailable)}
                                onUpload={() => pickFiles({ accept: "image/*", onSelect: handleImageFileSelected })}
                                onGenerate={() => setImageGeneratorOpen(true)}
                              />
                            </fieldset>
                          </div>

                          {/* Name */}
                          <div className="mari-editor-panel p-3" data-mari-field="name">
                            <label className="mb-1.5 block text-xs font-medium">
                              {localizeUi("ui.lorebooks.lorebookeditor.name")}
                            </label>
                            <MariFieldReview field="name">
                              <input
                                value={formName}
                                onChange={(e) => {
                                  setFormName(e.target.value);
                                  markLorebookDirty();
                                }}
                                className="mari-editor-field w-full px-3 py-2.5 text-sm"
                              />
                            </MariFieldReview>
                          </div>

                          {/* Description */}
                          <div className="mari-editor-panel p-3" data-mari-field="description">
                            <label className="mb-1.5 block text-xs font-medium">
                              {localizeUi("chat.settings.inlineEditor.fields.description")}
                            </label>
                            <MariFieldReview field="description">
                              <ExpandableTextarea
                                value={formDescription}
                                onChange={(value) => {
                                  setFormDescription(value);
                                  markLorebookDirty();
                                }}
                                rows={3}
                                title={localizeUi("ui.lorebooks.lorebookeditor.editLorebookDescription")}
                              />
                            </MariFieldReview>
                          </div>

                          {/* Lorebook ID */}
                          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 px-3 py-2">
                            <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                              {localizeUi("ui.lorebooks.lorebookeditor.lorebookId")}
                            </span>
                            <code className="min-w-0 flex-1 break-all rounded-lg bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)]">
                              {lorebook.id}
                            </code>
                            <button
                              type="button"
                              onClick={async () => {
                                const copied = await copyToClipboard(lorebook.id);
                                if (copied) toast.success(localizeUi("ui.lorebooks.lorebookeditor.lorebookIdCopied"));
                                else toast.error(localizeUi("ui.lorebooks.lorebookeditor.couldNotCopyLorebookId"));
                              }}
                              className="mari-editor-action inline-flex h-8 px-2 text-[0.6875rem]"
                              aria-label={localizeUi("ui.lorebooks.lorebookeditor.copyLorebookId")}
                              title={localizeUi("ui.lorebooks.lorebookeditor.copyLorebookId")}
                            >
                              <Copy size="0.75rem" />
                              {localizeUi("lorebook.editor.batch.copy")}
                            </button>
                          </div>

                          {/* Tags */}
                          <div className="mari-editor-panel p-3" data-mari-field="tags">
                            <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                              <Tag size="0.75rem" /> {localizeUi("ui.lorebooks.lorebookeditor.tags")}
                            </label>
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              {formTags.map((tag) => (
                                <span
                                  key={tag}
                                  className="mari-editor-chip mari-editor-chip--accent px-2 py-1 text-[0.6875rem]"
                                >
                                  {tag}
                                  <button
                                    onClick={() => {
                                      setFormTags(formTags.filter((t) => t !== tag));
                                      markLorebookDirty();
                                    }}
                                    className="ml-0.5 rounded-full p-0.5 text-[var(--marinara-editor-muted)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)]"
                                  >
                                    <X size="0.625rem" />
                                  </button>
                                </span>
                              ))}
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                value={newTag}
                                onChange={(e) => setNewTag(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddTags();
                                  }
                                }}
                                placeholder={localizeUi("ui.lorebooks.lorebookeditor.addTag")}
                                className="mari-editor-field flex-1 px-3 py-2 text-xs"
                              />
                              <button onClick={handleAddTags} className="mari-editor-action px-3 py-2">
                                <Plus size="0.75rem" />
                              </button>
                            </div>
                          </div>

                          {/* Category */}
                          <div className="mari-editor-panel p-3">
                            <label htmlFor="lorebook-editor-category" className="mb-1.5 block text-xs font-medium">
                              {localizeUi("ui.lorebooks.lorebookeditor.category")}
                            </label>
                            <div className="md:hidden">
                              <Select
                                id="lorebook-editor-category"
                                label={localizeUi("ui.lorebooks.lorebookeditor.category")}
                                value={formCategory}
                                onChange={(next) => {
                                  setFormCategory(next);
                                  markLorebookDirty();
                                }}
                                options={CATEGORY_OPTIONS.map((opt) => ({
                                  value: opt.value,
                                  label: localizeUi(opt.label),
                                }))}
                                className="mari-editor-field h-10 w-full min-w-0 px-3 py-0 text-xs"
                              />
                            </div>
                            <div className="hidden gap-2 md:flex">
                              {CATEGORY_OPTIONS.map((opt) => {
                                const Icon = opt.icon;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                      setFormCategory(opt.value);
                                      markLorebookDirty();
                                    }}
                                    aria-pressed={formCategory === opt.value}
                                    className={cn(
                                      "flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-all",
                                      formCategory === opt.value
                                        ? "mari-chrome-accent-surface mari-accent-animated"
                                        : "mari-editor-action text-[var(--marinara-editor-muted)]",
                                    )}
                                  >
                                    <Icon size="0.8125rem" />
                                    {localizeUi(opt.label)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {!formIsGlobal && (
                            <div className="mari-editor-panel p-4">
                              <div className="mb-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={handleCopyLinks}
                                  disabled={formCharacterIds.length === 0 && formPersonaIds.length === 0}
                                  title={t("lorebook.editor.links.copyHint")}
                                  className="mari-editor-action inline-flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <Copy size="0.8125rem" />
                                  {t("lorebook.editor.links.copy")}
                                </button>
                                <button
                                  type="button"
                                  onClick={handlePasteLinks}
                                  disabled={!canPasteLinks}
                                  title={t("lorebook.editor.links.pasteHint")}
                                  className="mari-editor-action inline-flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <ClipboardPaste size="0.8125rem" />
                                  {t("lorebook.editor.links.paste")}
                                </button>
                              </div>
                              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                {/* Character Link */}
                                <div>
                                  <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                                    {localizeUi("ui.lorebooks.lorebookeditor.linkedCharacters")}{" "}
                                    <HelpTooltip
                                      text={localizeUi(
                                        "ui.lorebooks.lorebookeditor.whenLinkedToCharactersThisLorebookAutoActivatesIn",
                                      )}
                                    />
                                  </label>
                                  <CharacterSelect
                                    kind="character"
                                    multiple
                                    variant="picker"
                                    placeholder={localizeUi("ui.lorebooks.lorebookeditor.noCharactersSelected")}
                                    aria-label={localizeUi("ui.lorebooks.lorebookeditor.linkedCharacters")}
                                    value={formCharacterIds}
                                    onChange={(ids) => {
                                      setFormCharacterIds(ids);
                                      markLorebookDirty();
                                    }}
                                  />
                                </div>

                                {/* Persona Link */}
                                <div>
                                  <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                                    {localizeUi("ui.lorebooks.lorebookeditor.linkedPersonas")}{" "}
                                    <HelpTooltip
                                      text={localizeUi(
                                        "ui.lorebooks.lorebookeditor.whenLinkedToPersonasThisLorebookAutoActivatesIn",
                                      )}
                                    />
                                  </label>
                                  <CharacterSelect
                                    kind="persona"
                                    multiple
                                    variant="picker"
                                    placeholder={localizeUi("ui.lorebooks.lorebookeditor.noPersonasSelected")}
                                    aria-label={localizeUi("ui.lorebooks.lorebookeditor.linkedPersonas")}
                                    value={formPersonaIds}
                                    onChange={(ids) => {
                                      setFormPersonaIds(ids);
                                      markLorebookDirty();
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Status cards */}
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <div className="mari-editor-panel flex min-h-[4.75rem] items-center justify-between px-4 py-3">
                              <div>
                                <p className="text-xs font-medium">{localizeUi("ui.noodle.noodlehome.enabled")}</p>
                                <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                                  {localizeUi("ui.lorebooks.lorebookeditor.whenOffEntriesInThisLorebookWonTActivate")}
                                </p>
                              </div>
                              <SettingsSwitch
                                ariaLabel={formEnabled ? "Disable lorebook" : "Enable lorebook"}
                                checked={formEnabled}
                                onChange={(checked) => {
                                  setFormEnabled(checked);
                                  markLorebookDirty();
                                }}
                                className="p-0 hover:bg-transparent"
                              />
                            </div>

                            {scopeSummary && (
                              <div className="mari-editor-panel flex h-[10.25rem] items-start overflow-hidden px-4 py-3 md:row-span-2">
                                <div className="min-w-0 overflow-hidden">
                                  <p className="text-xs font-medium mb-1">
                                    {localizeUi("ui.lorebooks.lorebookeditor.linkedTo")}
                                  </p>
                                  {"text" in scopeSummary ? (
                                    <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                                      {scopeSummary.text}
                                    </p>
                                  ) : (
                                    <div
                                      className="space-y-1 overflow-hidden text-[0.6875rem] leading-snug text-[var(--muted-foreground)]"
                                      title={[scopeSummary.characters, scopeSummary.personas]
                                        .filter((line): line is { label: string; names: string } => line !== null)
                                        .map((line) => `${line.label} ${line.names}`)
                                        .join("\n")}
                                    >
                                      {scopeSummary.characters && (
                                        <p>
                                          <span className="font-medium text-[var(--foreground)]">
                                            {scopeSummary.characters.label}
                                          </span>{" "}
                                          {scopeSummary.characters.names}
                                        </p>
                                      )}
                                      {scopeSummary.personas && (
                                        <p>
                                          <span className="font-medium text-[var(--foreground)]">
                                            {scopeSummary.personas.label}
                                          </span>{" "}
                                          {scopeSummary.personas.names}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            <div className="mari-editor-panel flex min-h-[4.75rem] items-center justify-between px-4 py-3">
                              <div>
                                <p className="text-xs font-medium">
                                  {localizeUi("ui.lorebooks.lorebookeditor.global")}
                                </p>
                                <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                                  {localizeUi("ui.lorebooks.lorebookeditor.activeInEveryChatWhenThisLorebookIsEnabled")}
                                </p>
                              </div>
                              <SettingsSwitch
                                ariaLabel={formIsGlobal ? "Disable global lorebook" : "Enable global lorebook"}
                                checked={formIsGlobal}
                                onChange={(checked) => {
                                  setFormIsGlobal(checked);
                                  markLorebookDirty();
                                }}
                                className="p-0 hover:bg-transparent"
                              />
                            </div>
                          </div>

                          {/* Scan settings */}
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                            <div>
                              <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                                {localizeUi("ui.lorebooks.lorebookeditor.scanDepth")}{" "}
                                <HelpTooltip
                                  text={localizeUi(
                                    "ui.lorebooks.lorebookeditor.howManyRecentMessagesToScanForKeywordMatches",
                                  )}
                                />
                              </label>
                              <input
                                type="number"
                                value={formScanDepth}
                                onChange={(e) => {
                                  setFormScanDepth(parseInt(e.target.value) || 0);
                                  markLorebookDirty();
                                }}
                                min={0}
                                className="mari-editor-field h-10 w-full px-3 py-2.5 text-sm"
                              />
                            </div>
                            <div data-lorebook-field="token-budget">
                              <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                                {localizeUi("ui.lorebooks.lorebookeditor.tokenBudget")}{" "}
                                <HelpTooltip
                                  text={localizeUi(
                                    "ui.lorebooks.lorebookeditor.maximumNumberOfTokensThisLorebookCanInjectPer",
                                  )}
                                />
                              </label>
                              <input
                                type="number"
                                value={formTokenBudget}
                                onChange={(e) => {
                                  setFormTokenBudget(parseInt(e.target.value) || 0);
                                  markLorebookDirty();
                                }}
                                min={0}
                                className="mari-editor-field h-10 w-full px-3 py-2.5 text-sm"
                              />
                            </div>
                            <div>
                              <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                                {localizeUi("ui.lorebooks.lorebookeditor.entryLimit")}{" "}
                                <HelpTooltip
                                  text={localizeUi(
                                    "ui.lorebooks.lorebookeditor.maximumActiveEntriesThisLorebookCanContributePerGeneration",
                                  )}
                                />
                              </label>
                              <input
                                type="number"
                                value={formEntryLimit}
                                onChange={(e) => {
                                  const next = Math.max(
                                    LIMITS.LOREBOOK_ENTRY_LIMIT_MIN,
                                    Math.min(
                                      LIMITS.LOREBOOK_ENTRY_LIMIT_MAX,
                                      parseInt(e.target.value) || LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT,
                                    ),
                                  );
                                  setFormEntryLimit(next);
                                  markLorebookDirty();
                                }}
                                min={LIMITS.LOREBOOK_ENTRY_LIMIT_MIN}
                                max={LIMITS.LOREBOOK_ENTRY_LIMIT_MAX}
                                className="mari-editor-field h-10 w-full px-3 py-2.5 text-sm"
                              />
                            </div>
                            <div className="flex min-w-0 flex-col justify-end">
                              <div className="mari-editor-panel flex h-10 w-full items-center justify-between px-3 py-2.5">
                                <span className="mr-2 inline-flex items-center gap-1 text-xs">
                                  {localizeUi("ui.lorebooks.lorebookeditor.recursive")}
                                  <HelpTooltip
                                    text={localizeUi(
                                      "ui.lorebooks.lorebookeditor.whenOnActivatedEntryContentIsScannedForAdditional",
                                    )}
                                  />
                                </span>
                                <SettingsSwitch
                                  ariaLabel={formRecursive ? "Disable recursive scanning" : "Enable recursive scanning"}
                                  checked={formRecursive}
                                  onChange={(checked) => {
                                    setFormRecursive(checked);
                                    markLorebookDirty();
                                  }}
                                  className="p-0 hover:bg-transparent"
                                />
                              </div>
                            </div>
                            <div className="flex min-w-0 flex-col justify-end">
                              <div className="mari-editor-panel flex h-10 w-full items-center justify-between px-3 py-2.5">
                                <span className="mr-2 inline-flex items-center gap-1 text-xs">
                                  {localizeUi("ui.lorebooks.lorebookeditor.vectors")}
                                  <HelpTooltip
                                    text={localizeUi(
                                      "ui.lorebooks.lorebookeditor.whenOnEntriesInThisLorebookMayUseSemantic",
                                    )}
                                  />
                                </span>
                                <SettingsSwitch
                                  ariaLabel={
                                    formExcludeFromVectorization
                                      ? "Enable lorebook vectors"
                                      : "Disable lorebook vectors"
                                  }
                                  checked={!formExcludeFromVectorization}
                                  onChange={(checked) => {
                                    setFormExcludeFromVectorization(!checked);
                                    markLorebookDirty();
                                  }}
                                  className="p-0 hover:bg-transparent"
                                />
                              </div>
                            </div>
                          </div>

                          {formRecursive && (
                            <div className="max-w-[12rem]">
                              <label className="mb-1.5 flex items-center gap-1 text-xs font-medium">
                                {localizeUi("ui.lorebooks.lorebookeditor.maxDepth")}{" "}
                                <HelpTooltip
                                  text={localizeUi(
                                    "ui.lorebooks.lorebookeditor.maximumNumberOfRecursivePassesEachPassScansActivated",
                                  )}
                                />
                              </label>
                              <input
                                type="number"
                                value={formMaxRecursionDepth}
                                onChange={(e) => {
                                  setFormMaxRecursionDepth(Math.max(1, Math.min(10, parseInt(e.target.value) || 3)));
                                  markLorebookDirty();
                                }}
                                min={1}
                                max={10}
                                className="mari-editor-field h-10 w-full px-3 py-2.5 text-sm"
                              />
                            </div>
                          )}

                          {/* Vectorize (Embeddings) */}
                          <VectorizeSection
                            lorebookId={lorebookId!}
                            entries={entries}
                            excludeFromVectorization={formExcludeFromVectorization}
                            vectorQueryDepth={formVectorQueryDepth}
                            vectorIncludeAssistant={formVectorIncludeAssistant}
                            vectorScoreThreshold={formVectorScoreThreshold}
                            vectorMaxResults={formVectorMaxResults}
                            hasUnsavedChanges={lorebookDirty}
                            onBeforeVectorize={handleSaveLorebook}
                            onVectorIncludeAssistantChange={(value) => {
                              setFormVectorIncludeAssistant(value);
                              markLorebookDirty();
                            }}
                            onVectorQueryDepthChange={(value) => {
                              setFormVectorQueryDepth(value);
                              markLorebookDirty();
                            }}
                            onVectorScoreThresholdChange={(value) => {
                              setFormVectorScoreThreshold(value);
                              markLorebookDirty();
                            }}
                            onVectorMaxResultsChange={(value) => {
                              setFormVectorMaxResults(value);
                              markLorebookDirty();
                            }}
                          />
                        </div>
                      )}
                    </section>
                    <section data-editor-section="entries">
                      <div className="space-y-3">
                        <LorebookLintPanel entries={entries} onJumpToEntry={jumpToEntry} />

                        {ovKeywordPanel}
                        {ovEntriesBody}
                      </div>
                    </section>
                  </div>
                )}
              </div>
            </div>
          </div>
        </LorebookEntryDraftsContext.Provider>
      </LorebookEntryDraftContext.Provider>
    </MariFieldReviewProvider>
  );
}

/** Vectorize lorebook entries for semantic matching. */
function VectorizeSection({
  lorebookId,
  entries,
  excludeFromVectorization,
  vectorQueryDepth,
  vectorIncludeAssistant,
  vectorScoreThreshold,
  vectorMaxResults,
  hasUnsavedChanges,
  onBeforeVectorize,
  onVectorQueryDepthChange,
  onVectorIncludeAssistantChange,
  onVectorScoreThresholdChange,
  onVectorMaxResultsChange,
  overhaul = false,
}: {
  /** The overhaul's Book settings: its own row holds the switches and numbers; this adds status, model and actions. */
  overhaul?: boolean;
  lorebookId: string;
  entries: LorebookEntry[];
  excludeFromVectorization: boolean;
  vectorQueryDepth: number;
  vectorIncludeAssistant: boolean;
  vectorScoreThreshold: number;
  vectorMaxResults: number;
  hasUnsavedChanges: boolean;
  onBeforeVectorize: () => Promise<boolean>;
  onVectorQueryDepthChange: (value: number) => void;
  onVectorIncludeAssistantChange: (value: boolean) => void;
  onVectorScoreThresholdChange: (value: number) => void;
  onVectorMaxResultsChange: (value: number) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const queryClient = useQueryClient();
  const { data: rawConnections } = useConnections();
  const { data: defaultEmbedding } = useDefaultEmbeddingConnection();
  // Once the user picks, even "No semantic search", the default must not snap back in.
  const userPickedConnectionRef = useRef(false);
  const sidecarModelDownloaded = useSidecarStore((s) => s.modelDownloaded);
  const sidecarModelDisplayName = useSidecarStore((s) => s.modelDisplayName);
  const fetchSidecarStatus = useSidecarStore((s) => s.fetchStatus);
  const connections = useMemo(
    () =>
      (rawConnections ?? []) as Array<{
        id: string;
        name: string;
        embeddingModel?: string;
        embeddingConnectionId?: string | null;
      }>,
    [rawConnections],
  );
  const sidecarEmbeddingConnections = useMemo(() => {
    if (!HAS_LOCAL_MODELS || !sidecarModelDownloaded) return [];
    return [
      {
        id: LOCAL_SIDECAR_CONNECTION_ID,
        name: localizeUi("connections.add.device.builtIn"),
        embeddingModel: sidecarModelDisplayName ?? "local-sidecar",
      },
    ];
  }, [sidecarModelDownloaded, sidecarModelDisplayName, localizeUi]);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string>("");
  // Held while it is the selection, so removing the model shows it as not downloaded instead of forgetting it.
  const builtinEmbeddingOption = useBuiltinEmbeddingOption(selectedConnectionId);
  const embeddingConnections = useMemo(
    () => [
      ...(builtinEmbeddingOption
        ? [
            {
              id: BUILTIN_EMBEDDING_CONNECTION_ID,
              name: builtinEmbeddingOption.label,
              embeddingModel: builtinEmbeddingOption.subtitle?.split(" · ")[0] ?? "",
            },
          ]
        : []),
      ...sidecarEmbeddingConnections,
      // A connection can also get its embedding model from its Embedding Connection; the server resolves it.
      ...connections.filter((c) => c.embeddingModel?.trim() || c.embeddingConnectionId?.trim()),
    ],
    [builtinEmbeddingOption, connections, sidecarEmbeddingConnections],
  );
  const [vectorizingMode, setVectorizingMode] = useState<"missing" | "all" | null>(null);
  const vectorizeInFlightRef = useRef(false);
  const [clearingVectors, setClearingVectors] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const excludedCount = excludeFromVectorization
    ? entries.length
    : entries.filter((entry) => entry.excludeFromVectorization).length;
  const vectorizableEntries = excludeFromVectorization
    ? []
    : entries.filter((entry) => !entry.excludeFromVectorization);
  const vectorizableEntryCount = vectorizableEntries.length;
  const vectorizedCount = vectorizableEntries.filter(
    (entry) => Array.isArray(entry.embedding) && entry.embedding.length > 0,
  ).length;
  const storedVectorCount = entries.filter(
    (entry) => Array.isArray(entry.embedding) && entry.embedding.length > 0,
  ).length;
  const missingCount = Math.max(0, vectorizableEntryCount - vectorizedCount);
  const allVectorized = vectorizableEntryCount > 0 && missingCount === 0;
  const vectorizing = vectorizingMode !== null;
  const primaryVectorizeMode: "missing" | "all" = missingCount > 0 ? "missing" : "all";
  const showRevectorizeAllAction = missingCount > 0 && storedVectorCount > 0;

  useEffect(() => {
    if (HAS_LOCAL_MODELS) {
      void fetchSidecarStatus();
    }
  }, [fetchSidecarStatus]);

  useEffect(() => {
    // A deleted saved connection is forgotten; the built-in embedding model can come back with a download.
    if (
      selectedConnectionId &&
      selectedConnectionId !== BUILTIN_EMBEDDING_CONNECTION_ID &&
      !embeddingConnections.some((connection) => connection.id === selectedConnectionId)
    ) {
      setSelectedConnectionId("");
      removeStoredValue(LOREBOOK_VECTORIZE_CONNECTION_STORAGE_KEY);
      return;
    }
    if (selectedConnectionId || embeddingConnections.length === 0) return;
    const storedConnectionId = readStoredText(LOREBOOK_VECTORIZE_CONNECTION_STORAGE_KEY);
    if (storedConnectionId === LOREBOOK_VECTORIZE_NONE) return;
    if (
      storedConnectionId &&
      (storedConnectionId === BUILTIN_EMBEDDING_CONNECTION_ID ||
        embeddingConnections.some((connection) => connection.id === storedConnectionId))
    ) {
      setSelectedConnectionId(storedConnectionId);
      return;
    }
    // Nothing remembered: start on the app-wide default, so entries share the vector space chats query.
    const defaultId = defaultEmbedding?.connectionId;
    if (
      !userPickedConnectionRef.current &&
      defaultId &&
      embeddingConnections.some((connection) => connection.id === defaultId)
    ) {
      setSelectedConnectionId(defaultId);
    }
  }, [defaultEmbedding?.connectionId, embeddingConnections, selectedConnectionId]);

  const handleConnectionChange = (nextConnectionId: string) => {
    userPickedConnectionRef.current = true;
    setSelectedConnectionId(nextConnectionId);
    writeStoredText(LOREBOOK_VECTORIZE_CONNECTION_STORAGE_KEY, nextConnectionId || LOREBOOK_VECTORIZE_NONE);
  };

  // Entries vectorized by a model other than the Embeddings default: chats on the default skip them.
  const vectorStatusQuery = useQuery({
    queryKey: lorebookKeys.vectorStatus(lorebookId, defaultEmbedding?.connectionId ?? null, storedVectorCount),
    queryFn: () =>
      api.get<{ defaultSource: { connectionId: string; model: string } | null; staleCount: number }>(
        `/lorebooks/${lorebookId}/vector-status`,
      ),
    enabled: !excludeFromVectorization && storedVectorCount > 0,
    staleTime: 30_000,
  });
  const staleDefault =
    !excludeFromVectorization && storedVectorCount > 0 && vectorStatusQuery.data?.defaultSource
      ? { ...vectorStatusQuery.data.defaultSource, count: vectorStatusQuery.data.staleCount }
      : null;

  /** `connectionOverride` re-vectorizes with that source (the notice's button) and makes it the picked one. */
  const handleVectorize = async (mode: "missing" | "all", connectionOverride?: string) => {
    const connectionId = connectionOverride ?? selectedConnectionId;
    if (!connectionId) return;
    if (mode === "missing" && missingCount === 0) return;
    if (vectorizeInFlightRef.current) return;
    vectorizeInFlightRef.current = true;
    try {
      const conn = embeddingConnections.find((c) => c.id === connectionId);
      // The notice already says what the button does, so it doesn't ask again.
      if (mode === "all" && storedVectorCount > 0 && !connectionOverride) {
        const confirmed = await showConfirmDialog({
          title: localizeUi("ui.lorebooks.vectorizesection.reVectorizeAllEntries"),
          message: localizeUi("ui.lorebooks.vectorizesection.reVectorizeAllEntriesWithConnection", {
            count: vectorizableEntryCount,
            connection: conn?.name ?? localizeUi("ui.lorebooks.vectorizesection.theSelectedConnection"),
          }),
          confirmLabel: localizeUi("ui.lorebooks.vectorizesection.reVectorizeAll"),
          tone: "default",
        });
        if (!confirmed) return;
      }
      if (hasUnsavedChanges && !(await onBeforeVectorize())) return;
      if (connectionOverride && connectionOverride !== selectedConnectionId) handleConnectionChange(connectionOverride);

      setVectorizingMode(mode);
      setResult(null);
      try {
        const res = await api.post(`/lorebooks/${lorebookId}/vectorize`, {
          connectionId,
          onlyMissing: mode === "missing",
        });
        const data = res as { vectorized: number; total?: number; skipped?: number };
        await queryClient.invalidateQueries({ queryKey: lorebookKeys.entries(lorebookId) });
        await queryClient.invalidateQueries({ queryKey: lorebookKeys.vectorStatusRoot(lorebookId) });
        setResult({
          success: true,
          message:
            mode === "all"
              ? localizeUi("ui.lorebooks.lorebookeditor.revectorizedEntries", { count: data.vectorized })
              : localizeUi("ui.lorebooks.lorebookeditor.vectorizedMissingEntries", { count: data.vectorized }),
        });
      } catch (err) {
        setResult({
          success: false,
          message: err instanceof Error ? err.message : localizeUi("ui.lorebooks.lorebookeditor.vectorizationFailed"),
        });
      } finally {
        setVectorizingMode(null);
      }
    } finally {
      vectorizeInFlightRef.current = false;
    }
  };

  const handleClearVectors = async () => {
    if (storedVectorCount === 0 || clearingVectors) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.lorebooks.vectorizesection.deleteStoredVectors"),
      message: localizeUi("ui.lorebooks.vectorizesection.deleteValue1StoredEmbeddingVectorValue2FromThisLorebook", {
        value1: storedVectorCount,
        value2: storedVectorCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
      }),
      confirmLabel: localizeUi("ui.lorebooks.vectorizesection.deleteVectors"),
      tone: "destructive",
    });
    if (!confirmed) return;

    setClearingVectors(true);
    setResult(null);
    try {
      const data = (await api.delete(`/lorebooks/${lorebookId}/vectors`)) as { cleared: number; total?: number };
      await queryClient.invalidateQueries({ queryKey: lorebookKeys.entries(lorebookId) });
      setResult({
        success: true,
        message: localizeUi("ui.lorebooks.lorebookeditor.deletedStoredVectors", { count: data.cleared }),
      });
    } catch (err) {
      setResult({
        success: false,
        message: err instanceof Error ? err.message : localizeUi("ui.lorebooks.lorebookeditor.failedToDeleteVectors"),
      });
    } finally {
      setClearingVectors(false);
    }
  };

  const staleNotice =
    staleDefault && staleDefault.count > 0 ? (
      <div
        role="status"
        className={cn(
          "text-[0.6875rem]",
          overhaul ? "ov-vec__warn" : "rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 p-2.5",
        )}
      >
        <p className="flex items-start gap-1.5 text-[var(--foreground)]">
          <AlertTriangle size="0.75rem" className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <span>
            {localizeUi("ui.lorebooks.vectorizesection.staleDefault", {
              count: staleDefault.count,
              model: staleDefault.model,
            })}
          </span>
        </p>
        <button
          type="button"
          onClick={() => void handleVectorize("all", staleDefault.connectionId)}
          disabled={vectorizing || vectorizableEntryCount === 0}
          className={cn(
            "mt-2 inline-flex max-w-full items-center gap-1.5",
            overhaul
              ? "mari-chrome-control px-2.5"
              : "rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] active:scale-[0.98] disabled:opacity-50 max-sm:min-h-11",
          )}
        >
          {vectorizingMode === "all" ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" className="shrink-0" />}
          <span className="truncate">
            {vectorizingMode === "all"
              ? localizeUi("ui.lorebooks.vectorizesection.reVectorizing")
              : localizeUi("ui.lorebooks.vectorizesection.reVectorizeWithModel", { model: staleDefault.model })}
          </span>
        </button>
      </div>
    ) : null;

  const resultLine = result ? (
    <p className={cn("flex items-center gap-1 text-[0.625rem]", result.success ? "text-emerald-400" : "text-red-400")}>
      {result.success ? <Check size="0.625rem" /> : <AlertTriangle size="0.625rem" />}
      {result.message}
    </p>
  ) : null;

  if (overhaul) {
    return (
      <div className="ov-vec">
        <p className="ov-bk__note">
          {[
            localizeUi("ui.lorebooks.vectorizesection.vectorizedOfTotal", {
              done: vectorizedCount,
              total: vectorizableEntryCount,
            }),
            excludedCount > 0 ? `${excludedCount} ${localizeUi("ui.lorebooks.vectorizesection.excluded")}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {staleNotice}
        {embeddingConnections.length === 0 ? (
          <EmbeddingModelNote className="ov-bk__note" />
        ) : (
          <div className="ov-vec__row">
            <div className="ov-bk__field ov-vec__model">
              <span>{localizeUi("connections.embeddingDefault.label")}</span>
              <Select
                className="ov-bk__select"
                label={localizeUi("connections.embeddingDefault.label")}
                value={selectedConnectionId}
                onChange={handleConnectionChange}
                options={[
                  { value: "", label: localizeUi("ui.lorebooks.vectorizesection.noSemanticSearch") },
                  ...embeddingConnections.map((c) => ({
                    value: c.id,
                    label: c.name,
                    description:
                      c.embeddingModel?.trim() && c.embeddingModel.trim() !== c.name ? c.embeddingModel : undefined,
                  })),
                ]}
              />
            </div>
            <div className="ov-vec__actions">
              <button
                type="button"
                onClick={() => handleVectorize(primaryVectorizeMode)}
                disabled={vectorizing || vectorizableEntryCount === 0 || !selectedConnectionId}
                className="mari-chrome-control mari-chrome-control--primary px-2.5"
              >
                {vectorizingMode === primaryVectorizeMode ? (
                  <Spinner size="sm" />
                ) : primaryVectorizeMode === "all" ? (
                  <RefreshCw size="0.75rem" />
                ) : (
                  <Sparkles size="0.75rem" />
                )}
                {vectorizingMode === primaryVectorizeMode
                  ? primaryVectorizeMode === "all"
                    ? localizeUi("ui.lorebooks.vectorizesection.reVectorizing")
                    : localizeUi("ui.lorebooks.vectorizesection.vectorizing")
                  : primaryVectorizeMode === "all"
                    ? localizeUi("ui.lorebooks.vectorizesection.reVectorizeValue1Entries", {
                        value1: vectorizableEntryCount,
                      })
                    : localizeUi("ui.lorebooks.vectorizesection.vectorizeValue1Missing", { value1: missingCount })}
              </button>
              {showRevectorizeAllAction && (
                <button
                  type="button"
                  onClick={() => handleVectorize("all")}
                  disabled={vectorizing || vectorizableEntryCount === 0 || !selectedConnectionId}
                  className="mari-chrome-control px-2.5"
                  title={localizeUi("ui.lorebooks.vectorizesection.overwriteEveryStoredVectorInThisLorebookWithThe")}
                >
                  {vectorizingMode === "all" ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" />}
                  {vectorizingMode === "all"
                    ? localizeUi("ui.lorebooks.vectorizesection.reVectorizing")
                    : localizeUi("ui.lorebooks.vectorizesection.reVectorizeAll")}
                </button>
              )}
              <button
                type="button"
                onClick={handleClearVectors}
                disabled={clearingVectors || vectorizing || storedVectorCount === 0}
                className="mari-chrome-control px-2.5"
                title={localizeUi("ui.lorebooks.vectorizesection.deleteVectorsKeepsText")}
              >
                {clearingVectors ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
                {localizeUi("ui.lorebooks.vectorizesection.deleteVectors")}
              </button>
            </div>
          </div>
        )}
        {resultLine}
      </div>
    );
  }

  return (
    <div className="mari-editor-panel space-y-3 p-4">
      <div className="flex items-center gap-2">
        <Sparkles size="0.875rem" className="mari-chrome-accent-icon mari-accent-animated" />
        <h4 className="text-xs font-semibold">
          {localizeUi("ui.lorebooks.vectorizesection.semanticSearchEmbeddings")}
        </h4>
        <HelpTooltip
          text={localizeUi("ui.lorebooks.vectorizesection.vectorizeEntriesToEnableSemanticMatchingEntriesWillBe")}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[0.625rem] text-[var(--muted-foreground)]">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 ring-1",
            allVectorized
              ? "bg-emerald-400/10 text-emerald-400 ring-emerald-400/20"
              : "bg-[var(--background)]/70 ring-[var(--border)]",
          )}
        >
          {allVectorized ? <Check size="0.625rem" /> : <AlertTriangle size="0.625rem" />}
          {vectorizedCount}/{vectorizableEntryCount} {localizeUi("ui.lorebooks.vectorizesection.entriesVectorized")}
        </span>
        {missingCount > 0 && (
          <span>
            {missingCount} {localizeUi("ui.lorebooks.vectorizesection.stillNeedEmbeddings")}
          </span>
        )}
        {excludeFromVectorization ? (
          <span>{localizeUi("ui.lorebooks.vectorizesection.thisLorebookExcludesEveryEntry")}</span>
        ) : null}
        {!excludeFromVectorization && excludedCount > 0 && (
          <span>
            {excludedCount} {localizeUi("ui.lorebooks.vectorizesection.excluded")}
          </span>
        )}
      </div>
      {staleNotice}
      <SettingsSwitch
        label={localizeUi("ui.lorebooks.vectorizesection.includeCharacterContext")}
        description={localizeUi("ui.lorebooks.vectorizesection.includeCharacterContextHint")}
        checked={vectorIncludeAssistant}
        onChange={onVectorIncludeAssistantChange}
        disabled={excludeFromVectorization}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="space-y-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          <span className="flex items-center gap-1">
            {localizeUi("ui.lorebooks.vectorizesection.queryMessages")}
            <HelpTooltip
              text={localizeUi("ui.lorebooks.vectorizesection.howManyRecentChatMessagesToEmbedWhenSearching")}
            />
          </span>
          <input
            aria-label={localizeUi("ui.lorebooks.vectorizesection.queryMessages")}
            type="number"
            value={vectorQueryDepth}
            onChange={(e) =>
              onVectorQueryDepthChange(
                Math.max(0, Math.min(LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX, Number.parseInt(e.target.value, 10) || 0)),
              )
            }
            min={0}
            max={LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX}
            className="mari-editor-field h-9 w-full px-2.5 py-1.5 text-xs"
          />
        </label>
        <label className="space-y-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          <span className="flex items-center gap-1">
            {localizeUi("ui.lorebooks.vectorizesection.scoreThreshold")}
            <HelpTooltip
              text={localizeUi(
                "ui.lorebooks.vectorizesection.minimumCalibratedSemanticSimilarityRequiredBeforeAVectorizedEntry",
              )}
            />
          </span>
          <DraftNumberInput
            aria-label={localizeUi("ui.lorebooks.vectorizesection.scoreThreshold")}
            value={vectorScoreThreshold}
            allowEmpty
            commitOnValidChange
            integer={false}
            onCommit={(next) => onVectorScoreThresholdChange(next ?? 0)}
            min={0}
            max={1}
            className="mari-editor-field h-9 w-full px-2.5 py-1.5 text-xs"
          />
        </label>
        <label className="space-y-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          <span className="flex items-center gap-1">
            {localizeUi("ui.lorebooks.vectorizesection.vectorLimit")}
            <HelpTooltip
              text={localizeUi("ui.lorebooks.vectorizesection.maximumNumberOfSemanticVectorEntriesThisLorebookCan")}
            />
          </span>
          <input
            aria-label={localizeUi("ui.lorebooks.vectorizesection.vectorLimit")}
            type="number"
            value={vectorMaxResults}
            onChange={(e) =>
              onVectorMaxResultsChange(
                Math.max(
                  LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN,
                  Math.min(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX, Number.parseInt(e.target.value, 10) || 0),
                ),
              )
            }
            min={LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN}
            max={LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX}
            className="mari-editor-field h-9 w-full px-2.5 py-1.5 text-xs"
          />
        </label>
      </div>
      {excludeFromVectorization ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.lorebooks.vectorizesection.semanticSearchIsDisabledByTheLorebookLevelVectors")}
        </p>
      ) : embeddingConnections.length === 0 ? (
        <EmbeddingModelNote className="text-[0.625rem] text-[var(--muted-foreground)]" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedConnectionId}
              onChange={(e) => handleConnectionChange(e.target.value)}
              className="mari-editor-field min-w-44 flex-1 px-2.5 py-1.5 text-xs"
            >
              <option value="">{localizeUi("ui.lorebooks.vectorizesection.noSemanticSearch")}</option>
              {embeddingConnections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.embeddingModel?.trim() ? <> ({c.embeddingModel})</> : null}
                </option>
              ))}
            </select>
            <button
              onClick={() => handleVectorize(primaryVectorizeMode)}
              disabled={vectorizing || vectorizableEntryCount === 0 || !selectedConnectionId}
              className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {vectorizingMode === primaryVectorizeMode ? (
                <Spinner size="sm" />
              ) : primaryVectorizeMode === "all" ? (
                <RefreshCw size="0.75rem" />
              ) : (
                <Sparkles size="0.75rem" />
              )}
              {vectorizingMode === primaryVectorizeMode
                ? primaryVectorizeMode === "all"
                  ? localizeUi("ui.lorebooks.vectorizesection.reVectorizing")
                  : localizeUi("ui.lorebooks.vectorizesection.vectorizing")
                : !selectedConnectionId
                  ? localizeUi("ui.chat.homeprofessormarichat.selectConnection")
                  : primaryVectorizeMode === "all"
                    ? localizeUi("ui.lorebooks.vectorizesection.reVectorizeValue1Entries", {
                        value1: vectorizableEntryCount,
                      })
                    : localizeUi("ui.lorebooks.vectorizesection.vectorizeValue1Missing", { value1: missingCount })}
            </button>
            {showRevectorizeAllAction && (
              <button
                onClick={() => handleVectorize("all")}
                disabled={vectorizing || vectorizableEntryCount === 0 || !selectedConnectionId}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--secondary)]/70 px-3 py-1.5 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--secondary)] active:scale-[0.98] disabled:opacity-50"
                title={localizeUi("ui.lorebooks.vectorizesection.overwriteEveryStoredVectorInThisLorebookWithThe")}
              >
                {vectorizingMode === "all" ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" />}
                {vectorizingMode === "all"
                  ? localizeUi("ui.lorebooks.vectorizesection.reVectorizing")
                  : localizeUi("ui.lorebooks.vectorizesection.reVectorizeAll")}
              </button>
            )}
            <button
              onClick={handleClearVectors}
              disabled={clearingVectors || vectorizing || storedVectorCount === 0}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--secondary)] px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:scale-[0.98] disabled:opacity-50"
              title={localizeUi("ui.lorebooks.vectorizesection.deleteAllStoredVectorsForThisLorebook")}
            >
              {clearingVectors ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
              {localizeUi("ui.lorebooks.vectorizesection.deleteVectors")}
            </button>
          </div>
          {storedVectorCount > 0 && (
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {storedVectorCount} {localizeUi("ui.lorebooks.vectorizesection.storedVector")}
              {storedVectorCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s")}{" "}
              {localizeUi("ui.lorebooks.vectorizesection.canBeDeletedWithoutChangingLorebookText")}
            </p>
          )}
          {!selectedConnectionId && (
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.lorebooks.vectorizesection.semanticSearchIsOffUntilYouChooseAnEmbedding")}
            </p>
          )}
          {resultLine}
        </>
      )}
    </div>
  );
}
