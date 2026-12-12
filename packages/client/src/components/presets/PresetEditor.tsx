import {
  DEFAULT_GENERATION_PARAMS,
  RECENT_HISTORY_DEFAULT_MESSAGES,
  RECENT_HISTORY_MAX_MESSAGES,
  parseGamePresetStorySettings,
  parseTagList,
  withoutPresetTokenLimits,
  type GamePresetStorySettings,
} from "@marinara-engine/shared";
import { useThreePaneSidebarFold } from "../../hooks/use-three-pane-sidebar-fold";
import {
  GenerationParametersFields,
  getEditableGenerationParameters,
  pickEditableGenerationParameters,
} from "../ui/GenerationParametersEditor";
// ──────────────────────────────────────────────
// Full-Page Preset Editor
// Tabs: Overview · Sections · Prompts · Regex
// ──────────────────────────────────────────────
import {
  startTransition,
  useState,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type ChangeEvent,
  type FC,
  type ReactNode,
} from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { announce } from "../../lib/live-announcer";
import { useUIStore } from "../../stores/ui.store";
import { toast } from "sonner";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { useChatStore } from "../../stores/chat.store";
import { useChat } from "../../hooks/use-chats";
import {
  usePresetFull,
  useUpdatePreset,
  useDeletePreset,
  useRestorePresetDefaults,
  useCreateSection,
  useUpdateSection,
  useDeleteSection,
  useReorderSections,
  useCreateGroup,
  useUpdateGroup,
  useDeleteGroup,
  useCreateVariable,
  useUpdateVariable,
  useDeleteVariable,
  useReorderVariables,
  useUploadPresetImage,
} from "../../hooks/use-presets";
import {
  ArrowDown,
  ArrowUp,
  Trash2,
  FileText,
  Settings2,
  Layers,
  Sparkles,
  Plus,
  GripVertical,
  ChevronDown,
  ChevronRight,
  Code2,
  Hash,
  Type,
  Eye,
  EyeOff,
  FolderOpen,
  MessageSquare,
  User,
  Bot,
  X,
  AlertTriangle,
  Copy,
  Camera,
  RotateCcw,
  MessageCircleQuestion,
  ExternalLink,
  Regex,
  Pencil,
  Upload,
  ChevronLeft,
  ListOrdered,
  MessagesSquare,
  Variable,
  SlidersHorizontal,
  Loader2,
  MoreHorizontal,
} from "lucide-react";
import { ContextMenu } from "../ui/ContextMenu";
import { cn } from "../../lib/utils";
import { tabPlaceKey, useTabPlace } from "../../lib/tab-place";
import { createPortal } from "react-dom";
import { useOverhaulLook, useOverhaulMobile, useOverhaulTouchMessages } from "../../stores/overhaul.store";
import { OvEditorHead, OvSaveButton, OvSplitSubCrumbs } from "../overhaul/EditorChrome";
import { openConnectionsPage } from "../overhaul/library-navigation";
import { OvSeg } from "../overhaul/LoreEntryParts";
import { HelpTooltip } from "../ui/HelpTooltip";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Select } from "../ui/Select";
import { applyTextareaQuoteFormat } from "../../lib/textarea-quotes";
import { api } from "../../lib/api-client";
import {
  applyPresetDraftOps,
  flushPresetDraftOps,
  newDraftId,
  presetDraftOpsChangeSomething,
  pushPresetDraftOp,
  remapPresetDraftOps,
  type PresetDraftOp,
} from "../../lib/preset-draft-ops";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { useAgentConfigs, type AgentConfigRow } from "../../hooks/use-agents";
import {
  isStockMarinaraUniversalPreset,
  resolveScopedRegexMode,
  type ScopedRegexMode,
  type MarkerType,
  type PromptPreset,
  type PromptSection,
  type WrapFormat,
} from "@marinara-engine/shared";
import { useCapabilityAgentRegistry } from "../../hooks/use-capability-packages";
import { useQuoteFormatter } from "../../hooks/use-quote-formatter";
import { EditorTabNavigation } from "../ui/EditorTabNavigation";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { hasEditorLeaveHandler, leaveWithoutSaving } from "../../lib/editor-leave";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { getTouchReorderDropIndex } from "../../lib/touch-reorder";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { resolvePresetArtwork } from "../../lib/preset-artwork";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { estimateEnabledStaticPresetTokens, estimatePresetSectionTokens } from "../../lib/preset-section-tokens";
import { useRegexScripts } from "../../hooks/use-regex-scripts";
import { PresetVariablesEditor, reorderIdsByOffset, reorderIdsToGap } from "./PresetVariablesEditor";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { MariFieldReview, MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { EditorHeader, EditorHeaderAction, EditorSaveButton } from "../ui/EditorHeader";
import { GameStoryBoundariesFields } from "../game/GameStoryBoundariesFields";

// ── Tab definitions ──
const TABS = [
  { id: "overview", label: "Overview", icon: FileText },
  { id: "sections", label: "Sections", icon: Layers },
  { id: "prompts", label: "Prompts", icon: MessageSquare },
  { id: "parameters", label: "Parameters", icon: FileText },
  { id: "regex", label: "Regex", icon: Regex },
] as const;
type TabId = (typeof TABS)[number]["id"];
/** The new layout's preset pages (left column, above the Prompt order). */
const OV_PAGES = ["overview", "prompts", "variables", "parameters", "regex"] as const;
type OvPage = (typeof OV_PAGES)[number];
/** The page a Prof. Mari field sits on (null: the header, always shown). */
function presetFieldPage(path: string): OvPage | null {
  const field = path.split(".")[0];
  if (field === "conversationPrompt" || field === "gamePrompt") return "prompts";
  if (field === "description" || field === "author" || field === "tags") return "overview";
  return null;
}

const ROLE_COLORS: Record<string, string> = {
  system: "text-blue-400",
  user: "text-green-400",
  assistant: "mari-chrome-accent-text mari-accent-animated",
};

const ROLE_ICONS: Record<string, FC<{ size: string | number; className?: string }>> = {
  system: Settings2,
  user: User,
  assistant: Bot,
};

const MARKER_LABELS: Record<MarkerType, string> = {
  character: "Character Info",
  lorebook: "Lorebook Marker (All)",
  persona: "Persona",
  chat_history: "Chat History",
  recent_history: "Recent History",
  chat_summary: "Chat Summary",
  current_scene_summary: "Current scene summary",
  recalled_scenes: "Recalled scenes",
  recalled_messages: "Recalled scenes",
  memory_recall: "Memory Recall",
  // A locale key: `markerLabel` shows it through `localizeUi`.
  other_public_faces: "ui.presets.sectionstab.otherPublicFaces",
  id_macro_cards: "ID macro cards",
  world_info_before: "Lorebook Marker (Before)",
  world_info_after: "Lorebook Marker (After)",
  dialogue_examples: "Dialogue Examples",
  agent_data: "Agent Data",
  // A locale key: `markerLabel` shows it through `localizeUi`.
  current_wardrobe: "ui.presets.sectionstab.currentWardrobe",
};

function lorebookWarningDismissalKey(presetId: string) {
  return `preset:loreWarning:dismissed:${presetId}`;
}

function readBoolFlag(value: unknown): boolean {
  return value === true || value === "true";
}

function readMarkerConfig(value: unknown) {
  if (!value) return null;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════
//  Main Editor
// ═══════════════════════════════════════════════

// The preset's own form fields as loaded, so a save sends only what the user changed.
type PresetFormFields = {
  name: string;
  description: string;
  wrapFormat: WrapFormat;
  author: string;
  tags: string[];
  conversationPrompt: string;
  gamePrompt: string;
  gameStorySettings: GamePresetStorySettings | null;
  parameters: Record<string, unknown>;
  scopedRegexMode: ScopedRegexMode;
};

function presetFormFields(p: any): PresetFormFields {
  let parameters: Record<string, unknown> = {};
  try {
    const parsed = typeof p.parameters === "string" ? JSON.parse(p.parameters) : p.parameters;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) parameters = parsed;
  } catch {
    // Unreadable stored parameters start from the defaults.
  }
  return {
    name: p.name ?? "",
    description: p.description ?? "",
    wrapFormat: (p.wrapFormat ?? "xml") as WrapFormat,
    author: p.author ?? "",
    tags: parseTagList(p.tags),
    conversationPrompt: p.conversationPrompt ?? "",
    gamePrompt: p.gamePrompt ?? "",
    gameStorySettings: parseGamePresetStorySettings(p.gameStorySettings),
    parameters,
    scopedRegexMode: resolveScopedRegexMode(p.scopedRegexMode),
  };
}

function presetSavePayload(form: PresetFormFields): Record<string, unknown> {
  return {
    ...form,
    parameters: withoutPresetTokenLimits({ ...DEFAULT_GENERATION_PARAMS, ...form.parameters }),
  };
}

/** Only the keys that differ from the loaded preset, so a save cannot undo a change Prof. Mari made meanwhile. */
function presetSavePatch(form: PresetFormFields, loaded: PresetFormFields | null): Record<string, unknown> {
  const next = presetSavePayload(form);
  if (!loaded) return next;
  const before = presetSavePayload(loaded);
  return Object.fromEntries(
    Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])),
  );
}

export function PresetEditor() {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const overhaulActive = useOverhaulLook();
  const overhaulMobileShell = useOverhaulMobile();
  // Its section list, the open section and the Library sidebar: a narrow window folds the sidebar.
  useThreePaneSidebarFold(overhaulActive && !overhaulMobileShell);
  // Phones: the preset is a page of rows; each row opens as its own page.
  const presetDetailId = useUIStore((s) => s.presetDetailId);
  const presetDetailInitialTab = useUIStore((s) => s.presetDetailInitialTab) as TabId | null;
  // Each preset tab keeps its page and open section while you are in another tab (lib/tab-place).
  const placeKey = tabPlaceKey("preset", presetDetailId);
  const openingPage = OV_PAGES.find((page) => page === presetDetailInitialTab);
  const opening = openingPage ? { value: openingPage } : null;
  const [ovmPage, setOvmPage] = useTabPlace<
    null | "order" | "overview" | "prompts" | "variables" | "parameters" | "regex"
  >(placeKey, "mobilePage", null, opening);
  // A page opens from its top (its crumb trail and title), not at the rows list's scroll position.
  const ovmTopRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (ovmPage) ovmTopRef.current?.scrollIntoView({ block: "start" });
  }, [ovmPage]);
  const [ovPage, setOvPage] = useTabPlace<OvPage>(placeKey, "page", "overview", opening);
  const [ovSelected, setOvSelected] = useTabPlace<string | null>(placeKey, "section", null, opening && { value: null });
  const [ovResetKey, setOvResetKey] = useState(0);
  // Prof. Mari showing a field: the tab may have kept another page, so go to the page that holds it first
  // (in this render, so the field is there when her reveal looks for it).
  const mariReveal = useUIStore((s) => s.mariRevealField);
  const revealPage =
    overhaulActive && mariReveal && mariReveal.entityId === presetDetailId ? presetFieldPage(mariReveal.path) : null;
  if (revealPage) {
    if (overhaulMobileShell) {
      if (ovmPage !== revealPage) setOvmPage(revealPage);
    } else if (ovPage !== revealPage || ovSelected) {
      setOvPage(revealPage);
      setOvSelected(null);
      setOvResetKey((key) => key + 1);
    }
  }
  const [ovDetailEl, setOvDetailEl] = useState<HTMLElement | null>(null);
  const [ovVarsEl, setOvVarsEl] = useState<HTMLElement | null>(null);
  const closePresetDetail = useUIStore((s) => s.closePresetDetail);
  const activeChatId = useChatStore((s) => s.activeChatId);

  const { data: savedData, isLoading, refetch: refetchPreset } = usePresetFull(presetDetailId);
  // New layout: nothing here saves until Save. Section, group and variable changes wait as ops,
  // and the editor shows the saved preset with them applied.
  const [draftOps, setDraftOps] = useState<PresetDraftOp[]>([]);
  const draftOpsRef = useRef(draftOps);
  draftOpsRef.current = draftOps;
  useEffect(() => {
    setDraftOps([]);
  }, [presetDetailId]);
  const data = useMemo(
    () => (savedData && draftOps.length ? applyPresetDraftOps(savedData, draftOps) : savedData),
    [savedData, draftOps],
  );
  const { data: activeChat } = useChat(activeChatId);
  const updatePreset = useUpdatePreset();
  const deletePreset = useDeletePreset();
  const restorePresetDefaults = useRestorePresetDefaults();
  const createSection = useCreateSection();
  const updateSection = useUpdateSection();
  const deleteSection = useDeleteSection();
  const reorderSections = useReorderSections();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();
  const createVariable = useCreateVariable();
  const updateVariable = useUpdateVariable();
  const deleteVariable = useDeleteVariable();
  const reorderVariables = useReorderVariables();

  const [activeTab, setActiveTab] = useState<TabId>(() => presetDetailInitialTab ?? "overview");
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    presetDetailId,
    !!data,
    presetDetailInitialTab ?? "overview",
    setActiveTab,
  );
  useEffect(() => {
    setActiveTab(presetDetailInitialTab ?? "overview");
  }, [presetDetailId, presetDetailInitialTab]);
  const [formDirty, setDirty] = useState(false);
  const [flushingOps, setFlushingOps] = useState(false);
  const opsDirty = useMemo(
    () => (savedData ? presetDraftOpsChangeSomething(savedData, draftOps) : draftOps.length > 0),
    [savedData, draftOps],
  );
  const dirty = formDirty || opsDirty;
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);

  const [showSaved, setShowSaved] = useState(false);
  // Covers Restore defaults from its confirmation to its reload: saves wait and the sections lock.
  const [restoring, setRestoring] = useState(false);
  // The sections a restore replaced but couldn't reload: their ids are gone, so they stay locked until new ones load.
  const [replacedSections, setReplacedSections] = useState<typeof savedData>();
  const sectionsLocked = restoring || (!!replacedSections && replacedSections === savedData);

  // Local editable state
  const [localName, setLocalName] = useState("");
  const [localDescription, setLocalDescription] = useState("");
  const [localWrapFormat, setLocalWrapFormat] = useState<WrapFormat>("xml");
  const [localAuthor, setLocalAuthor] = useState("");
  const [localTags, setLocalTags] = useState<string[]>([]);
  const [localConversationPrompt, setLocalConversationPrompt] = useState("");
  const [localGamePrompt, setLocalGamePrompt] = useState("");
  const [localGameStorySettings, setLocalGameStorySettings] = useState<GamePresetStorySettings | null>(null);
  const [localParameters, setLocalParameters] = useState<Record<string, unknown>>({});
  const [localScopedRegexMode, setLocalScopedRegexMode] = useState<ScopedRegexMode>("disabled");
  const hydratedPresetIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const editRevisionRef = useRef(0);
  const formatQuotes = useQuoteFormatter();

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  const loadedFormRef = useRef<PresetFormFields | null>(null);
  const adoptPreset = useCallback((preset: unknown) => {
    const form = presetFormFields(preset);
    setLocalName(form.name);
    setLocalDescription(form.description);
    setLocalWrapFormat(form.wrapFormat);
    setLocalAuthor(form.author);
    setLocalTags(form.tags);
    setLocalConversationPrompt(form.conversationPrompt);
    setLocalGamePrompt(form.gamePrompt);
    setLocalGameStorySettings(form.gameStorySettings);
    setLocalParameters(form.parameters);
    setLocalScopedRegexMode(form.scopedRegexMode);
    loadedFormRef.current = form;
  }, []);

  // Populate local state when data loads
  useEffect(() => {
    if (!data || !presetDetailId) return;
    if (dirtyRef.current && hydratedPresetIdRef.current === presetDetailId) return;
    hydratedPresetIdRef.current = presetDetailId;
    adoptPreset(data.preset);
  }, [data, presetDetailId, adoptPreset]);

  const handleClose = useCallback(() => {
    closePresetDetail();
  }, [closePresetDetail]);

  const handleSave = useCallback(async () => {
    if (!presetDetailId || restoring) return false;
    const revision = editRevisionRef.current;
    const form: PresetFormFields = {
      name: localName,
      description: localDescription,
      wrapFormat: localWrapFormat,
      author: localAuthor,
      tags: localTags,
      conversationPrompt: localConversationPrompt,
      gamePrompt: localGamePrompt,
      gameStorySettings: localGameStorySettings,
      parameters: localParameters,
      scopedRegexMode: localScopedRegexMode,
    };
    if (formDirty) {
      await updatePreset.mutateAsync({ id: presetDetailId, ...presetSavePatch(form, loadedFormRef.current) });
      loadedFormRef.current = form;
    }
    const ops = draftOpsRef.current;
    if (ops.length) {
      setFlushingOps(true);
      try {
        const result = await flushPresetDraftOps(presetDetailId, ops);
        await refetchPreset();
        // Drop what was sent; anything added meanwhile (or left by a failure) now points at real ids.
        setDraftOps((current) => remapPresetDraftOps(current.slice(result.sent), result.ids));
        if (result.error) throw result.error;
      } finally {
        setFlushingOps(false);
      }
    }
    if (editRevisionRef.current !== revision) return false;
    setDirty(false);
    setShowSaved(true);
    setTimeout(() => setShowSaved(false), 1500);
    return true;
  }, [
    presetDetailId,
    localName,
    localDescription,
    localWrapFormat,
    localAuthor,
    localTags,
    localConversationPrompt,
    localGamePrompt,
    localGameStorySettings,
    localParameters,
    localScopedRegexMode,
    restoring,
    updatePreset,
    formDirty,
    refetchPreset,
  ]);

  const handleExportPreset = useCallback(
    async (format?: "compatible") => {
      if (!presetDetailId) return;
      if (dirty) {
        const shouldSave = await showConfirmDialog({
          title: localizeUi("ui.presets.preseteditor.saveBeforeExporting"),
          message: localizeUi("ui.presets.preseteditor.youHaveUnsavedPresetEditsSaveThemBeforeExporting"),
          confirmLabel: localizeUi("ui.presets.preseteditor.saveAndExport"),
          cancelLabel: "Cancel",
        });
        if (!shouldSave) return;
        try {
          await handleSave();
        } catch {
          toast.error(localizeUi("ui.presets.preseteditor.couldNotSavePresetBeforeExport"));
          return;
        }
      }
      api.download(`/prompts/${presetDetailId}/export${format ? `?format=${format}` : ""}`);
    },
    [dirty, handleSave, presetDetailId, localizeUi],
  );

  const handleDelete = useCallback(async () => {
    if (!presetDetailId) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.presets.preseteditor.deletePreset"),
        message: localizeUi("dialog.delete.namedPermanent", {
          name: (data?.preset as { name?: string } | undefined)?.name || localizeUi("chat.toolbar.preset"),
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    deletePreset.mutate(presetDetailId, { onSuccess: () => leaveWithoutSaving(closePresetDetail) });
  }, [closePresetDetail, data?.preset, deletePreset, localizeUi, presetDetailId]);

  // The built-in preset takes its bundled version back in place; unsaved edits go with it. The confirmation takes
  // focus, so a section's pending autosave goes out before the restore. From then on saves wait, and the sections,
  // groups and choices, rows the restore recreates, are locked until the restored ones show. Typing in the preset's
  // own fields meanwhile keeps that draft, unsaved, as when Prof. Mari's change lands.
  const handleRestoreDefaults = useCallback(async () => {
    if (!presetDetailId) return;
    setRestoring(true);
    try {
      if (
        !(await showConfirmDialog({
          title: localizeUi("presets.builtIn.restoreDefaults"),
          message: localizeUi("presets.builtIn.restoreConfirm", {
            name: (data?.preset as { name?: string } | undefined)?.name || localizeUi("chat.toolbar.preset"),
          }),
          confirmLabel: localizeUi("presets.builtIn.restoreDefaults"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      const revision = editRevisionRef.current;
      const restored = await restorePresetDefaults.mutateAsync(presetDetailId);
      const reloaded = await refetchPreset();
      if (useUIStore.getState().presetDetailId !== presetDetailId) return;
      // The fields come from the restore's answer, so they are right even when reloading the sections failed.
      if (editRevisionRef.current === revision) {
        dirtyRef.current = false;
        setDirty(false);
        adoptPreset(restored);
      }
      if (reloaded.isError) {
        setReplacedSections(reloaded.data);
        toast.error(localizeUi("presets.builtIn.reloadFailed"));
      } else toast.success(localizeUi("presets.builtIn.restored"));
    } catch {
      // The mutation shows the error. The draft stays and can be saved again.
    } finally {
      setRestoring(false);
    }
  }, [adoptPreset, data?.preset, localizeUi, presetDetailId, refetchPreset, restorePresetDefaults]);

  const savingPreset = updatePreset.isPending || flushingOps || restoring;
  // Unsaved edits survive a reload, as in the Character editor (user panel 3, PV6).
  useEditorLeaveSave(`presetDetailId:${presetDetailId}`, dirty, handleSave, savingPreset, {
    ready: Boolean(data) && hydratedPresetIdRef.current === presetDetailId,
    name: localName || (data?.preset as { name?: string } | undefined)?.name,
    get: () => ({
      form: formDirty
        ? {
            name: localName,
            description: localDescription,
            wrapFormat: localWrapFormat,
            author: localAuthor,
            tags: localTags,
            conversationPrompt: localConversationPrompt,
            gamePrompt: localGamePrompt,
            parameters: localParameters,
            scopedRegexMode: localScopedRegexMode,
          }
        : null,
      ops: draftOps,
    }),
    restore: (value) => {
      const kept = value as { form?: PresetFormFields | null; ops?: typeof draftOps } | null;
      if (!kept) return;
      if (kept.form && typeof kept.form === "object") {
        const form = kept.form;
        setLocalName(form.name ?? "");
        setLocalDescription(form.description ?? "");
        if (form.wrapFormat) setLocalWrapFormat(form.wrapFormat);
        setLocalAuthor(form.author ?? "");
        if (Array.isArray(form.tags)) setLocalTags(form.tags);
        setLocalConversationPrompt(form.conversationPrompt ?? "");
        setLocalGamePrompt(form.gamePrompt ?? "");
        if (form.parameters && typeof form.parameters === "object") setLocalParameters(form.parameters);
        if (form.scopedRegexMode) setLocalScopedRegexMode(form.scopedRegexMode);
        markDirty();
      }
      if (Array.isArray(kept.ops) && kept.ops.length) setDraftOps(kept.ops);
    },
  });
  const markDirty = useCallback(() => {
    editRevisionRef.current += 1;
    setDirty(true);
  }, []);

  // Prof. Mari and the preset's own fields, as in the Lorebook editor. Prompt sections are their own records.
  const editorReady = !isLoading && !!data;
  const { workingOffscreen, revealWorkingField } = useMariEditorFields(
    contentRef,
    presetDetailId,
    editorReady,
    scrollToElement,
  );
  useMariCompanionEditor(contentRef, editorReady);
  const mariFieldText = (fieldId: string): string =>
    ({
      name: localName,
      description: localDescription,
      author: localAuthor,
      conversationPrompt: localConversationPrompt,
      gamePrompt: localGamePrompt,
    })[fieldId] ?? "";
  const editMariField = (fieldId: string, text: string) => {
    const set = {
      name: setLocalName,
      description: setLocalDescription,
      author: setLocalAuthor,
      conversationPrompt: setLocalConversationPrompt,
      gamePrompt: setLocalGamePrompt,
    }[fieldId];
    if (!set) return;
    set(text);
    markDirty();
  };
  // Her change lands on a saved preset and Undo restores that saved text. Fields the user took over
  // with Edit get the user's text back after her change lands, unsaved.
  const takenOverRef = useRef<{ presetId: string; values: Record<string, string> } | null>(null);
  useEffect(() => {
    takenOverRef.current = null;
  }, [presetDetailId]);
  const mariReview = useMariFieldReview({
    entityId: presetDetailId,
    current: mariFieldText,
    touched: (fieldId) => {
      const loaded = loadedFormRef.current;
      return dirty && !!loaded && mariFieldText(fieldId) !== loaded[fieldId as keyof PresetFormFields];
    },
    edit: editMariField,
    beforeKeep: async (takenOver) => {
      takenOverRef.current =
        presetDetailId && takenOver && takenOver.length > 0
          ? { presetId: presetDetailId, values: Object.fromEntries(takenOver.map((id) => [id, mariFieldText(id)])) }
          : null;
      if (!dirtyRef.current) return "clean";
      if (await handleSave().catch(() => false)) return "saved";
      takenOverRef.current = null;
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
    if (!taken || taken.presetId !== presetDetailId) return;
    const revision = editRevisionRef.current;
    const fresh = await refetchPreset();
    if (useUIStore.getState().presetDetailId !== taken.presetId) return;
    // Her other fields show at once, unless the user typed meanwhile.
    if (fresh.data && editRevisionRef.current === revision) adoptPreset(fresh.data.preset);
    for (const [fieldId, text] of Object.entries(taken.values)) editMariField(fieldId, text);
  });
  useEffect(() => {
    const review = mariReview.review;
    const wasBusy = reviewModeRef.current === "busy";
    reviewModeRef.current = review?.mode;
    const mine = (field: { entityId: string }) => field.entityId === presetDetailId;
    // Her apply failed and the change waits again: the text captured for that Keep is stale.
    if (wasBusy && review?.mode === "waiting" && review.fields.some(mine)) takenOverRef.current = null;
    if (review?.mode !== "kept" || handledKeptRef.current === review.key) return;
    handledKeptRef.current = review.key;
    if (review.fields.some(mine)) void restoreTakenOver();
  }, [mariReview.review, presetDetailId]);

  // Parse sections in order
  const sectionOrder = useMemo(() => {
    if (!data?.preset) return [];
    const p = data.preset as any;
    try {
      return typeof p.sectionOrder === "string" ? JSON.parse(p.sectionOrder) : (p.sectionOrder ?? []);
    } catch {
      return [];
    }
  }, [data]);

  const orderedSections = useMemo(() => {
    if (!data?.sections) return [];
    const map = new Map((data.sections as any[]).map((s) => [s.id, s]));
    return sectionOrder.map((id: string) => map.get(id)).filter(Boolean) as any[];
  }, [data?.sections, sectionOrder]);
  // In the new layout every change to sections, groups and variables waits for Save (or Ctrl+S).
  const draftMutations = useMemo(() => {
    if (!overhaulActive) return null;
    const push = (op: PresetDraftOp) => {
      editRevisionRef.current += 1;
      setDraftOps((current) => pushPresetDraftOp(current, op));
    };
    const idle = { isPending: false };
    type Vars = { presetId: string } & Record<string, unknown>;
    const create = (kind: "createSection" | "createGroup" | "createVariable") => {
      const run = ({ presetId: _presetId, ...data }: Vars) => {
        const tempId = newDraftId();
        push({ kind, tempId, data });
        return { id: tempId };
      };
      return { ...idle, mutate: run, mutateAsync: async (vars: Vars) => run(vars) };
    };
    const update = (kind: "updateSection" | "updateGroup" | "updateVariable", key: string) => {
      const run = ({ presetId: _presetId, [key]: id, ...patch }: Vars) => push({ kind, id: String(id), patch });
      return { ...idle, mutate: run, mutateAsync: async (vars: Vars) => run(vars) };
    };
    const remove = (kind: "deleteSection" | "deleteGroup" | "deleteVariable", key: string) => {
      const run = (vars: Vars) => push({ kind, id: String(vars[key]) });
      return { ...idle, mutate: run, mutateAsync: async (vars: Vars) => run(vars) };
    };
    const reorder = (kind: "reorderSections" | "reorderVariables", key: string) => {
      const run = (vars: Vars) => push({ kind, ids: [...(vars[key] as string[])] });
      // The draft applies at once, so a caller's onSuccess (focus following a moved section) runs right away.
      const mutate = (vars: Vars, options?: { onSuccess?: () => void }) => {
        const result = run(vars);
        options?.onSuccess?.();
        return result;
      };
      return { ...idle, mutate, mutateAsync: async (vars: Vars) => run(vars) };
    };
    return {
      onCreateSection: create("createSection"),
      onUpdateSection: update("updateSection", "sectionId"),
      onDeleteSection: remove("deleteSection", "sectionId"),
      onReorderSections: reorder("reorderSections", "sectionIds"),
      onCreateGroup: create("createGroup"),
      onUpdateGroup: update("updateGroup", "groupId"),
      onDeleteGroup: remove("deleteGroup", "groupId"),
      onCreateVariable: create("createVariable"),
      onUpdateVariable: update("updateVariable", "variableId"),
      onDeleteVariable: remove("deleteVariable", "variableId"),
      onReorderVariables: reorder("reorderVariables", "variableIds"),
    };
  }, [overhaulActive]);

  const sectionHasLorebookMarker = useMemo(() => {
    return orderedSections.some((section: any) => {
      if (section.enabled !== "true" && section.enabled !== true) return false;
      if (section.isMarker !== "true" && section.isMarker !== true) return false;
      try {
        const config =
          typeof section.markerConfig === "string" ? JSON.parse(section.markerConfig) : section.markerConfig;
        return (
          config?.type === "lorebook" || config?.type === "world_info_before" || config?.type === "world_info_after"
        );
      } catch {
        return false;
      }
    });
  }, [orderedSections]);
  const parentChatHasLorebook = useMemo(() => {
    try {
      const metadata =
        typeof activeChat?.metadata === "string"
          ? JSON.parse(activeChat.metadata)
          : ((activeChat?.metadata ?? {}) as any);
      return Array.isArray(metadata.activeLorebookIds) && metadata.activeLorebookIds.length > 0;
    } catch {
      return false;
    }
  }, [activeChat?.metadata]);

  const groupMap = useMemo(() => {
    if (!data?.groups) return new Map<string, any>();
    return new Map((data.groups as any[]).map((g) => [g.id, g]));
  }, [data?.groups]);

  const choiceBlocks = useMemo(() => {
    if (!data?.choiceBlocks) return [] as any[];
    return data.choiceBlocks as any[];
  }, [data?.choiceBlocks]);

  if (!presetDetailId) return null;

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="shimmer h-8 w-48 rounded-xl" />
          <div className="shimmer h-4 w-32 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mari-editor-shell flex flex-1 items-center justify-center">
        <p className="mari-editor-empty px-4 py-3 text-sm">{localizeUi("ui.presets.preseteditor.presetNotFound")}</p>
      </div>
    );
  }

  const isStockPreset = isStockMarinaraUniversalPreset(data.preset);
  const presetArtwork = resolvePresetArtwork(data.preset);
  const ov_overview_inner = overhaulActive ? (
    <OvPresetOverview
      preset={data.preset}
      name={localName}
      onNameChange={(v) => {
        setLocalName(v);
        markDirty();
      }}
      description={localDescription}
      onDescriptionChange={(v) => {
        setLocalDescription(formatQuotes(v));
        markDirty();
      }}
      wrapFormat={localWrapFormat}
      onWrapFormatChange={(v) => {
        setLocalWrapFormat(v);
        markDirty();
      }}
      author={localAuthor}
      onAuthorChange={(v) => {
        setLocalAuthor(formatQuotes(v));
        markDirty();
      }}
      tags={localTags}
      onTagsChange={(next) => {
        setLocalTags(next);
        markDirty();
      }}
      scopedRegexMode={localScopedRegexMode}
      onScopedRegexModeChange={(mode) => {
        setLocalScopedRegexMode(mode);
        markDirty();
      }}
      onOpenRegex={() => (overhaulMobileShell ? setOvmPage("regex") : setOvPage("regex"))}
      sectionCount={orderedSections.length}
      groupCount={data.groups?.length ?? 0}
    />
  ) : (
    <OverviewTab
      preset={data.preset}
      name={localName}
      onNameChange={(v) => {
        setLocalName(v);
        markDirty();
      }}
      description={localDescription}
      onDescriptionChange={(v) => {
        setLocalDescription(formatQuotes(v));
        markDirty();
      }}
      wrapFormat={localWrapFormat}
      onWrapFormatChange={(v) => {
        setLocalWrapFormat(v);
        markDirty();
      }}
      author={localAuthor}
      onAuthorChange={(v) => {
        setLocalAuthor(formatQuotes(v));
        markDirty();
      }}
      sectionCount={orderedSections.length}
      groupCount={data.groups?.length ?? 0}
    />
  );
  const ov_overview = <MariFieldReviewProvider value={mariReview.value}>{ov_overview_inner}</MariFieldReviewProvider>;
  const ov_prompts = (
    <MariFieldReviewProvider value={mariReview.value}>
      <PromptsTab
        conversationPrompt={localConversationPrompt}
        onConversationPromptChange={(v) => {
          setLocalConversationPrompt(v);
          markDirty();
        }}
        gamePrompt={localGamePrompt}
        onGamePromptChange={(v) => {
          setLocalGamePrompt(v);
          markDirty();
        }}
        gameStorySettings={localGameStorySettings}
        onGameStorySettingsChange={(v) => {
          setLocalGameStorySettings(v);
          markDirty();
        }}
      />
    </MariFieldReviewProvider>
  );
  const ov_parameters = (
    <>
      <h3 className="text-sm font-semibold">{localizeUi("generationParameters.preset.title")}</h3>
      {isStockPreset ? (
        <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("presets.builtIn.parametersNote")}</p>
      ) : (
        <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("generationParameters.preset.hint")}</p>
      )}
      {isStockPreset ? null : (
        <div className="ov-params">
          <div className="ov-params__limits">
            <span className="ov-params__limits-label">{localizeUi("ui.presets.preseteditor.tokenLimits")}</span>
            <span className="ov-params__limits-value">{localizeUi("ui.presets.preseteditor.tokenLimitsWhere")}</span>
            <button type="button" className="ov-ed__link" onClick={() => openConnectionsPage()}>
              {localizeUi("agents.activation.openConnections")} ›
            </button>
          </div>
          <GenerationParametersFields
            value={getEditableGenerationParameters(
              pickEditableGenerationParameters(DEFAULT_GENERATION_PARAMS),
              localParameters,
            )}
            showServiceTier
            showTokenLimits={false}
            onChange={(next) => {
              setLocalParameters((previous) => ({ ...previous, ...next }));
              markDirty();
            }}
          />
        </div>
      )}
    </>
  );
  const ov_regex = (
    <PresetRegexTab
      presetId={presetDetailId}
      mode={localScopedRegexMode}
      onModeChange={(mode) => {
        setLocalScopedRegexMode(mode);
        markDirty();
      }}
    />
  );
  // Restore defaults replaces the sections underneath; they hold still until it lands.
  const renderSections = (extra: Partial<Parameters<typeof SectionsTab>[0]> = {}) => (
    <div className="contents" inert={sectionsLocked}>
      <SectionsTab
        presetId={presetDetailId}
        sections={orderedSections}
        groupMap={groupMap}
        choiceBlocks={choiceBlocks}
        wrapFormat={localWrapFormat}
        onCreateSection={createSection}
        onUpdateSection={updateSection}
        onDeleteSection={deleteSection}
        onReorderSections={reorderSections}
        onCreateGroup={createGroup}
        onUpdateGroup={updateGroup}
        onDeleteGroup={deleteGroup}
        onCreateVariable={createVariable}
        onUpdateVariable={updateVariable}
        onDeleteVariable={deleteVariable}
        onReorderVariables={reorderVariables}
        hasLorebookMarker={sectionHasLorebookMarker}
        parentChatHasLorebook={parentChatHasLorebook}
        placeKey={placeKey}
        {...(draftMutations ?? {})}
        {...extra}
      />
    </div>
  );

  // The built-in preset is edited in place; once it differs from its bundled version, a bar offers it back.
  const stockBar =
    isStockPreset && data.stockCustomized ? (
      <div className="ov-stock-bar" role="status">
        <span className="ov-stock-bar__text">{localizeUi("ui.presets.preseteditor.stockCustomizedBar")}</span>
        <button
          type="button"
          className="ov-btn"
          onClick={() => void handleRestoreDefaults()}
          disabled={restoring || updatePreset.isPending}
        >
          {restoring ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} aria-hidden="true" />}
          {localizeUi("presets.builtIn.restoreDefaults")}
        </button>
      </div>
    ) : null;
  const withStockBar = (editor: ReactNode) =>
    stockBar ? (
      <div className="ov-stock-preset flex min-h-0 flex-1 flex-col">
        {stockBar}
        {editor}
      </div>
    ) : (
      editor
    );

  if (overhaulActive) {
    const pages = [
      { id: "overview", label: "Overview" },
      { id: "prompts", label: "Mode prompts" },
      { id: "variables", label: "Variables" },
      { id: "parameters", label: "Parameters" },
      { id: "regex", label: "Regex" },
    ] as const;
    const totalTokens = orderedSections.reduce(
      (sum: number, section: any) => sum + Math.ceil(String(section.content ?? "").length / 4),
      0,
    );
    if (overhaulMobileShell) {
      const ovmTitles = {
        order: "Prompt order",
        overview: "Details",
        prompts: "Mode prompts",
        variables: "Variables",
        parameters: "Parameters",
        regex: "Regex",
      } as const;
      const hubRow = (id: keyof typeof ovmTitles, icon: ReactNode, value?: ReactNode) => (
        <button type="button" className="ovm-drill-row" onClick={() => setOvmPage(id)}>
          <span className="ovm-drill-row__icon">{icon}</span>
          <span className="ovm-drill-row__title">{localize(ovmTitles[id])}</span>
          {value ? <span className="ovm-drill-row__value">{value}</span> : null}
          <ChevronRight size={16} className="ovm-drill-row__chev" aria-hidden="true" />
        </button>
      );
      const actionRow = (label: string, icon: ReactNode, onClick: () => void, danger = false) => (
        <button type="button" className={cn("ovm-drill-row", danger && "is-danger")} onClick={onClick}>
          <span className="ovm-drill-row__icon">{icon}</span>
          <span className="ovm-drill-row__title">{label}</span>
        </button>
      );
      // Every drilled page keeps Save in reach, so a prompt section edit is never stranded.
      const saveButton = (
        <span className="ovm-preset__save-slot">
          <OvSaveButton dirty={dirty} saving={savingPreset} onSave={handleSave} quiet />
        </span>
      );
      return withStockBar(
        <div
          ref={ovmTopRef}
          className="mari-editor-shell ov-preset ovm-preset flex flex-1 flex-col"
          data-component="OverhaulPresetEditor"
          data-ovm-preset={ovmPage ?? "hub"}
        >
          {ovmPage ? (
            <OvSplitSubCrumbs
              section="presets"
              sectionLabel="Presets"
              item={localName || data.preset.name}
              onItem={() => setOvmPage(null)}
              page={localize(ovmTitles[ovmPage])}
            />
          ) : null}
          {ovmPage ? (
            <div className="ovm-drill-page__head">
              <button
                type="button"
                className="ovm-drill-page__back"
                aria-label={localizeUi("common.back")}
                onClick={() => setOvmPage(null)}
              >
                <ChevronLeft size={26} aria-hidden="true" />
              </button>
              <span className="ovm-drill-page__title">{localize(ovmTitles[ovmPage])}</span>
              {saveButton}
            </div>
          ) : (
            <OvEditorHead
              section="presets"
              sectionLabel="Presets"
              onBack={handleClose}
              lead={
                <span className="ovm-preset__art">
                  {presetArtwork ? (
                    <img src={presetArtwork} alt="" draggable={false} />
                  ) : (
                    <FileText size={22} aria-hidden="true" />
                  )}
                </span>
              }
              title={localName || data.preset.name}
              save={{ dirty, saving: savingPreset, onSave: handleSave }}
            />
          )}
          <div className="ovm-preset__body">
            {!ovmPage ? (
              <>
                {hubRow(
                  "order",
                  <ListOrdered />,
                  `${orderedSections.length} · ~${totalTokens.toLocaleString()} ${localizeUi("ui.presets.preseteditor.tk")}`,
                )}
                {hubRow("prompts", <MessagesSquare />)}
                {hubRow("variables", <Variable />, choiceBlocks.length ? String(choiceBlocks.length) : undefined)}
                {hubRow("parameters", <SlidersHorizontal />)}
                {hubRow("regex", <Regex />)}
                {hubRow("overview", <FileText />, localAuthor || undefined)}
                <p className="ovm-drill-group">{localizeUi("ui.overhaul.more")}</p>
                {actionRow(localizeUi("ui.ui.macrosreferencemodal.macroReference"), <ExternalLink />, () =>
                  useUIStore.getState().openModal("docs-viewer", { initialDoc: "prompts/macros.md", newTab: true }),
                )}
                {actionRow(localizeUi("ui.presets.preseteditor.export"), <Upload />, () => void handleExportPreset())}
                {actionRow(
                  localizeUi("ui.overhaul.text.exportForSillyTavern"),
                  <Upload />,
                  () => void handleExportPreset("compatible"),
                )}
                {actionRow(localizeUi("professorMari.handoff.ask"), <MessageCircleQuestion />, () =>
                  requestProfessorMariOpen({
                    destination: "omnibar",
                    draft: localizeUi("professorMari.handoff.explainResourceDraft"),
                    context: {
                      source: "preset-editor",
                      capability: "explain",
                      resource: { kind: "preset", id: presetDetailId, label: data.preset.name },
                    },
                  }),
                )}
                {actionRow(localizeUi("ui.presets.preseteditor.deletePreset"), <Trash2 />, handleDelete, true)}
              </>
            ) : null}
            {ovmPage === "order" ? renderSections({ compact: true, variablesTarget: null }) : null}
            {ovmPage === "variables" ? (
              <>
                <div ref={setOvVarsEl} />
                <div hidden>{renderSections({ variablesTarget: ovVarsEl })}</div>
              </>
            ) : null}
            {ovmPage === "overview" ? ov_overview : null}
            {ovmPage === "prompts" ? ov_prompts : null}
            {ovmPage === "parameters" ? <div className="space-y-3">{ov_parameters}</div> : null}
            {ovmPage === "regex" ? ov_regex : null}
          </div>
        </div>,
      );
    }
    return withStockBar(
      <div
        className="mari-editor-shell ov-preset flex flex-1 flex-col overflow-hidden"
        data-component="OverhaulPresetEditor"
      >
        <OvEditorHead
          className="ov-preset__head"
          section="presets"
          sectionLabel="Presets"
          onBack={handleClose}
          title={localName || data.preset.name}
          save={{ dirty, saving: savingPreset, onSave: handleSave }}
          actions={
            <>
              <button
                type="button"
                className="ov-btn"
                onClick={() =>
                  useUIStore.getState().openModal("docs-viewer", { initialDoc: "prompts/macros.md", newTab: true })
                }
              >
                {localizeUi("ui.ui.macrosreferencemodal.macroReference")}
                <ExternalLink size={13} aria-hidden="true" />
              </button>
              <button type="button" className="ov-btn" onClick={() => void handleExportPreset()} disabled={restoring}>
                <Upload size={13} aria-hidden="true" />
                {localizeUi("ui.presets.preseteditor.export")}
              </button>
            </>
          }
          menu={[
            {
              label: localizeUi("professorMari.handoff.ask"),
              icon: <MessageCircleQuestion size={13} aria-hidden="true" />,
              onSelect: () =>
                requestProfessorMariOpen({
                  destination: "omnibar",
                  draft: localizeUi("professorMari.handoff.explainResourceDraft"),
                  context: {
                    source: "preset-editor",
                    capability: "explain",
                    resource: { kind: "preset", id: presetDetailId, label: data.preset.name },
                  },
                }),
            },
            {
              label: localizeUi("ui.overhaul.text.exportForSillyTavern"),
              icon: <Upload size={13} aria-hidden="true" />,
              onSelect: () => void handleExportPreset("compatible"),
            },
            // The built-in preset is never deleted from here; Restore defaults sits in its bar.
            ...(isStockPreset
              ? []
              : [
                  {
                    label: localizeUi("ui.presets.preseteditor.deletePreset"),
                    icon: <Trash2 size={13} aria-hidden="true" />,
                    danger: true,
                    onSelect: () => void handleDelete(),
                  },
                ]),
          ]}
        />
        <div className="ov-preset__body">
          <aside className="ov-preset__left">
            <p className="ov-preset__eyebrow">{localizeUi("ui.presets.preseteditor.preset")}</p>
            {/* One row per page (never two lines of wrapping pills), like the Library lists. */}
            <nav className="ov-preset__pages" aria-label={localizeUi("ui.presets.preseteditor.preset")}>
              {pages.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  className={cn("ov-preset__page", !ovSelected && ovPage === page.id && "is-on")}
                  aria-current={!ovSelected && ovPage === page.id ? "page" : undefined}
                  onClick={() => {
                    setOvPage(page.id);
                    setOvSelected(null);
                    setOvResetKey((key) => key + 1);
                  }}
                >
                  {localize(page.label)}
                </button>
              ))}
            </nav>
            <p className="ov-preset__eyebrow">
              {localizeUi("ui.overhaul.text.promptOrder")}
              <small>
                ~{totalTokens.toLocaleString()} {localizeUi("ui.presets.preseteditor.tk")}
              </small>
            </p>
            {renderSections({
              compact: true,
              detailTarget: ovDetailEl,
              variablesTarget: !ovSelected && ovPage === "variables" ? ovVarsEl : null,
              selectionResetKey: ovResetKey,
              onSelectionChange: setOvSelected,
            })}
          </aside>
          <main className="ov-preset__main">
            <div ref={setOvDetailEl} hidden={!ovSelected} />
            {!ovSelected && ovPage === "overview" ? ov_overview : null}
            {!ovSelected && ovPage === "prompts" ? ov_prompts : null}
            {!ovSelected && ovPage === "parameters" ? <div className="space-y-3">{ov_parameters}</div> : null}
            {!ovSelected && ovPage === "regex" ? ov_regex : null}
            <div ref={setOvVarsEl} hidden={Boolean(ovSelected) || ovPage !== "variables"} />
          </main>
        </div>
      </div>,
    );
  }

  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      {/* ── Header ── */}
      <EditorHeader
        onBack={handleClose}
        icon={
          presetArtwork ? (
            <img src={presetArtwork} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : (
            <FileText size="1.125rem" className="max-md:!h-[0.875rem] max-md:!w-[0.875rem]" />
          )
        }
        iconClassName="mari-panel-gradient-surface mari-panel-gradient--presets overflow-hidden"
        title={
          <input
            data-mari-field="name"
            value={localName}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              setLocalName(e.target.value);
              markDirty();
            }}
            className="mari-editor-title-input min-w-0 flex-1 placeholder:text-[var(--marinara-editor-muted)]"
            placeholder={localizeUi("ui.presets.preseteditor.presetName")}
          />
        }
        nav={<EditorTabNavigation tabs={TABS} activeId={activeTab} onChange={scrollToSection} />}
        actions={
          <>
            <EditorHeaderAction
              icon={<MessageCircleQuestion size="0.8125rem" />}
              label={localizeUi("professorMari.handoff.ask")}
              onClick={() => {
                requestProfessorMariOpen({
                  destination: "omnibar",
                  draft: localizeUi("professorMari.handoff.explainResourceDraft"),
                  context: {
                    source: "preset-editor",
                    capability: "explain",
                    resource: { kind: "preset", id: presetDetailId, label: data.preset.name },
                  },
                });
              }}
            />
            <EditorSaveButton
              label={localizeUi("ui.noodle.noodlehome.save")}
              onClick={handleSave}
              disabled={updatePreset.isPending || restoring}
            />
            <EditorHeaderAction
              icon={<Upload size="0.9375rem" />}
              label={
                dirty
                  ? localizeUi("ui.presets.preseteditor.saveCurrentEditsBeforeExporting")
                  : localizeUi("ui.presets.preseteditor.exportPreset")
              }
              onClick={() => void handleExportPreset()}
              disabled={restoring}
            />
            {isStockPreset ? (
              data.stockCustomized && (
                <EditorHeaderAction
                  icon={<RotateCcw size="0.9375rem" />}
                  label={localizeUi("presets.builtIn.restoreDefaults")}
                  onClick={() => void handleRestoreDefaults()}
                  disabled={restoring || updatePreset.isPending}
                />
              )
            ) : (
              <EditorHeaderAction
                icon={<Trash2 size="0.9375rem" />}
                label={localizeUi("ui.panels.presetspanel.deletePreset")}
                onClick={handleDelete}
              />
            )}
          </>
        }
      />

      {/* Saved toast */}
      {showSaved && (
        <div className="absolute left-1/2 top-14 z-50 -translate-x-1/2 animate-fade-in-up rounded-lg border border-[var(--marinara-editor-accent)]/30 bg-[var(--marinara-editor-accent)]/15 px-3 py-1.5 text-xs font-medium text-[var(--marinara-editor-accent)] shadow-lg backdrop-blur-sm">
          {localizeUi("ui.presets.preseteditor.changesSaved")}
        </div>
      )}

      {/* ── Body ── */}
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
        {/* Content area */}
        <div ref={contentRef} className="mari-editor-content @max-5xl:p-4">
          <div className="mari-editor-content-inner space-y-6">
            <section data-editor-section="overview">{ov_overview}</section>
            <section data-editor-section="sections">{renderSections()}</section>
            <section data-editor-section="prompts">{ov_prompts}</section>
            <section data-editor-section="parameters" className="space-y-3">
              {ov_parameters}
            </section>
            <section data-editor-section="regex">{ov_regex}</section>
          </div>
        </div>
      </div>
    </div>
  );
}

function PresetRegexTab({
  presetId,
  mode,
  onModeChange,
}: {
  presetId: string;
  mode: ScopedRegexMode;
  onModeChange: (mode: ScopedRegexMode) => void;
}) {
  const { t } = useUiTranslation();
  const { data: scripts } = useRegexScripts();
  const openRegexDetail = useUIStore((s) => s.openRegexDetail);
  const editorDirty = useUIStore((s) => s.editorDirty);
  const linkedScripts = useMemo(
    () =>
      (scripts ?? []).filter((script) => {
        try {
          const ids: unknown = JSON.parse(script.targetPromptPresetIds);
          return Array.isArray(ids) && ids.includes(presetId);
        } catch {
          return false;
        }
      }),
    [scripts, presetId],
  );
  const openScript = async (id: string) => {
    if (editorDirty && !hasEditorLeaveHandler(useUIStore.getState())) {
      const proceed = await showConfirmDialog({
        title: t("ui.characters.characterregexsection.unsavedChanges"),
        message: t("presets.regex.unsavedChanges"),
        confirmLabel: t("ui.characters.characterregexsection.discardContinue"),
        tone: "destructive",
      });
      if (!proceed) return;
    }
    openRegexDetail(id, { defaultPresetIds: [presetId], returnTo: { presetId } });
  };

  return (
    <div className="space-y-6" data-preset-regex>
      <div className="mari-editor-panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-medium">
          {t("presets.regex.defaultMode")}
          <Select
            label={t("presets.regex.defaultMode")}
            className="mari-editor-input px-3 py-2 text-sm"
            value={mode}
            onChange={(next) => onModeChange(next as ScopedRegexMode)}
            options={[
              { value: "disabled", label: t("ui.agents.agenteditor.disabled") },
              { value: "exclusive", label: t("ui.chat.chatsettingsdrawer.exclusive") },
              { value: "chat", label: t("ui.chat.chatsettingsdrawer.chat") },
            ]}
          />
        </div>
        <p className="text-xs text-[var(--marinara-editor-muted)]">{t("presets.regex.defaultHelp")}</p>
      </div>
      <div className="mari-editor-panel space-y-3 p-4">
        <h3 className="text-sm font-medium">{t("ui.characters.characterregexsection.regexScripts")}</h3>
        <p className="text-xs text-[var(--marinara-editor-muted)]">{t("presets.regex.linkedHelp")}</p>
        <button type="button" className="mari-editor-action inline-flex" onClick={() => void openScript("__new__")}>
          <Plus size="1rem" />
          {t("ui.characters.characterregexsection.createRegex")}
        </button>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {t("presets.regex.addExisting")}
          <Select
            label={t("presets.regex.addExisting")}
            value={null}
            placeholder={t("presets.regex.chooseScript")}
            className="mari-editor-input min-w-0 max-w-full px-3 py-2 text-sm"
            onChange={(next) => void openScript(next)}
            options={(scripts ?? [])
              .filter((script) => !linkedScripts.includes(script))
              .map((script) => ({ value: script.id, label: script.name }))}
          />
        </div>
        {linkedScripts.length === 0 && (
          <p className="text-xs text-[var(--marinara-editor-muted)]">{t("presets.regex.noScripts")}</p>
        )}
        {linkedScripts.map((script) => (
          <button
            key={script.id}
            type="button"
            className="mari-editor-action flex w-full items-center justify-between gap-2 text-left"
            onClick={() => void openScript(script.id)}
          >
            <span className="min-w-0 truncate">{script.name}</span>
            <Pencil size="1rem" className="shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function QuickPresetSectionsEditor({
  presetId,
  parentChatHasLorebook = false,
}: {
  presetId: string;
  parentChatHasLorebook?: boolean;
}) {
  const { t } = useTranslation();
  // On phones, preset variables are edited only in the full preset editor.
  const overhaulMobile = useOverhaulMobile();
  const { data, isLoading } = usePresetFull(presetId);
  const createSection = useCreateSection();
  const updateSection = useUpdateSection();
  const deleteSection = useDeleteSection();
  const reorderSections = useReorderSections();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();
  const createVariable = useCreateVariable();
  const updateVariable = useUpdateVariable();
  const deleteVariable = useDeleteVariable();
  const reorderVariables = useReorderVariables();

  const sectionOrder = useMemo<string[]>(() => {
    const rawOrder = data?.preset?.sectionOrder;
    try {
      const parsed: unknown = typeof rawOrder === "string" ? JSON.parse(rawOrder) : (rawOrder ?? []);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  }, [data?.preset?.sectionOrder]);

  const orderedSections = useMemo(() => {
    const sections = data?.sections ?? [];
    const byId = new Map(sections.map((section) => [section.id, section]));
    return sectionOrder
      .map((id: string) => byId.get(id))
      .filter((section): section is PromptSection => section !== undefined);
  }, [data?.sections, sectionOrder]);

  const groupMap = useMemo(() => new Map((data?.groups ?? []).map((group) => [group.id, group])), [data?.groups]);
  const hasLorebookMarker = useMemo(
    () =>
      orderedSections.some((section) => {
        if (!readBoolFlag(section.enabled) || !readBoolFlag(section.isMarker)) return false;
        const marker = readMarkerConfig(section.markerConfig);
        return (
          marker?.type === "lorebook" || marker?.type === "world_info_before" || marker?.type === "world_info_after"
        );
      }),
    [orderedSections],
  );

  if (isLoading) {
    return (
      <div className="mari-editor-empty flex min-h-24 items-center justify-center px-3 py-6 text-xs">
        {t("chat.settings.promptPreset.quickEdit.loading")}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mari-editor-empty flex min-h-24 items-center justify-center px-3 py-6 text-xs">
        {t("chat.settings.promptPreset.quickEdit.missing")}
      </div>
    );
  }

  return (
    <div className="mari-editor-legacy-bridge mari-quick-preset-editor">
      <SectionsTab
        presetId={presetId}
        sections={orderedSections}
        groupMap={groupMap}
        choiceBlocks={data.choiceBlocks ?? []}
        wrapFormat={(data.preset.wrapFormat ?? "xml") as WrapFormat}
        onCreateSection={createSection}
        onUpdateSection={updateSection}
        onDeleteSection={deleteSection}
        onReorderSections={reorderSections}
        onCreateGroup={createGroup}
        onUpdateGroup={updateGroup}
        onDeleteGroup={deleteGroup}
        onCreateVariable={createVariable}
        onUpdateVariable={updateVariable}
        onDeleteVariable={deleteVariable}
        onReorderVariables={reorderVariables}
        hasLorebookMarker={hasLorebookMarker}
        parentChatHasLorebook={parentChatHasLorebook}
        compact
        variablesTarget={overhaulMobile ? null : undefined}
      />
    </div>
  );
}

// ═══════════════════════════════════════════════
//  Overview Tab
// ═══════════════════════════════════════════════

function OverviewTab({
  preset,
  name,
  onNameChange,
  description,
  onDescriptionChange,
  wrapFormat,
  onWrapFormatChange,
  author,
  onAuthorChange,
  sectionCount,
  groupCount,
}: {
  preset: PromptPreset;
  name: string;
  onNameChange: (v: string) => void;
  description: string;
  onDescriptionChange: (v: string) => void;
  wrapFormat: WrapFormat;
  onWrapFormatChange: (v: WrapFormat) => void;
  author: string;
  onAuthorChange: (v: string) => void;
  sectionCount: number;
  groupCount: number;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <>
      <PresetPictureField preset={preset} />

      <FieldGroup
        label={localizeUi("ui.presets.overviewtab.name")}
        help={localizeUi("ui.presets.overviewtab.theDisplayNameForThisPresetUsedInThe")}
      >
        <input
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={localizeUi("ui.presets.preseteditor.presetName")}
          className="mari-editor-field w-full p-3 text-sm"
        />
      </FieldGroup>

      <FieldGroup
        mariField="description"
        label={localizeUi("chat.settings.inlineEditor.fields.description")}
        help={localizeUi("ui.presets.overviewtab.aShortSummaryOfWhatThisPresetIsDesigned")}
      >
        <MariFieldReview field="description">
          <textarea
            value={description}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder={localizeUi("ui.presets.overviewtab.whatDoesThisPresetDo")}
            className="mari-editor-field min-h-[5rem] w-full p-3 text-sm"
          />
        </MariFieldReview>
      </FieldGroup>

      <FieldGroup
        label={localizeUi("ui.presets.overviewtab.wrapFormat")}
        help={localizeUi("ui.presets.overviewtab.controlsHowPromptSectionsAreFormattedWhenSentTo")}
      >
        <div className="flex gap-2">
          {(["xml", "markdown", "none"] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => onWrapFormatChange(fmt)}
              aria-pressed={wrapFormat === fmt}
              className={cn(
                "flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-medium transition-all",
                wrapFormat === fmt
                  ? "mari-chrome-accent-surface mari-accent-animated"
                  : "mari-editor-action text-[var(--marinara-editor-muted)]",
              )}
            >
              {fmt === "xml" ? (
                <Code2 size="0.875rem" />
              ) : fmt === "markdown" ? (
                <Hash size="0.875rem" />
              ) : (
                <Type size="0.875rem" />
              )}
              {fmt.toUpperCase()}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
          {wrapFormat === "xml"
            ? localizeUi("ui.presets.overviewtab.sectionsWrappedInXmlTagsGroupsBecomeParentTags")
            : wrapFormat === "markdown"
              ? localizeUi("ui.presets.overviewtab.sectionsWrappedWithHeadingsGroupsBecomeHeadings")
              : localizeUi("ui.presets.overviewtab.noAutomaticWrappingSectionContentIsSentAsIs")}
        </p>
      </FieldGroup>

      <FieldGroup
        mariField="author"
        label={localizeUi("ui.presets.overviewtab.author")}
        help={localizeUi("ui.presets.overviewtab.optionalCreatorNameUsefulIfYouSharePresetsWith")}
      >
        <input
          value={author}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onAuthorChange(e.target.value)}
          placeholder={localizeUi("ui.presets.overviewtab.yourNameOptional")}
          className="mari-editor-field w-full p-2.5 text-sm"
        />
      </FieldGroup>

      <div className="flex gap-4">
        <StatCard label={localizeUi("editor.tabs.sections")} value={sectionCount} />
        <StatCard label={localizeUi("ui.presets.overviewtab.groups")} value={groupCount} />
      </div>
    </>
  );
}

/** Overhaul (v1 frame 24): one dense form, no boxed cards. */
/** The preset's tags as removable chips plus a typing box (Enter or comma adds), as in the Lorebook editor. */
function PresetTagChips({ tags, onChange }: { tags: string[]; onChange: (next: string[]) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const [draft, setDraft] = useState("");
  const add = () => {
    const seen = new Set(tags.map((tag) => tag.toLowerCase()));
    const additions = draft
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => {
        const key = tag.toLowerCase();
        if (!tag || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    setDraft("");
    if (additions.length) onChange([...tags, ...additions]);
  };
  return (
    <div className="ov-bk__chips">
      {tags.map((tag) => (
        <span key={tag} className="ov-bk__chip">
          {tag}
          <button
            type="button"
            aria-label={localizeUi("ui.agents.regexscripteditor.removeValue1", { value1: tag })}
            onClick={() => onChange(tags.filter((value) => value !== tag))}
          >
            <X size={10} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          }
        }}
        onBlur={() => draft.trim() && add()}
        placeholder={localizeUi("ui.presets.preseteditor.tagPlaceholder")}
      />
    </div>
  );
}

function OvPresetOverview({
  preset,
  name,
  onNameChange,
  description,
  onDescriptionChange,
  wrapFormat,
  onWrapFormatChange,
  author,
  onAuthorChange,
  tags,
  onTagsChange,
  scopedRegexMode,
  onScopedRegexModeChange,
  onOpenRegex,
  sectionCount,
  groupCount,
}: {
  preset: PromptPreset;
  name: string;
  onNameChange: (v: string) => void;
  description: string;
  onDescriptionChange: (v: string) => void;
  wrapFormat: WrapFormat;
  onWrapFormatChange: (v: WrapFormat) => void;
  author: string;
  onAuthorChange: (v: string) => void;
  tags: string[];
  onTagsChange: (next: string[]) => void;
  scopedRegexMode: ScopedRegexMode;
  onScopedRegexModeChange: (mode: ScopedRegexMode) => void;
  onOpenRegex: () => void;
  sectionCount: number;
  groupCount: number;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: scripts } = useRegexScripts();
  const linkedCount = useMemo(
    () =>
      (scripts ?? []).filter((script) => {
        try {
          const ids: unknown = JSON.parse(script.targetPromptPresetIds);
          return Array.isArray(ids) && ids.includes(preset.id);
        } catch {
          return false;
        }
      }).length,
    [scripts, preset.id],
  );
  return (
    <div className="ov-povw">
      <h2 className="ov-povw__title">{localizeUi("editor.tabs.overview")}</h2>
      <div className="ov-povw__grid">
        <label className="ov-lf ov-povw__name">
          <span>{localizeUi("ui.presets.overviewtab.name")}</span>
          <input
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder={localizeUi("ui.presets.ovpresetoverview.presetName")}
          />
        </label>
        <label className="ov-lf">
          <span>{localizeUi("ui.presets.overviewtab.author")}</span>
          <input
            value={author}
            onChange={(e) => onAuthorChange(e.target.value)}
            placeholder={localizeUi("ui.presets.overviewtab.yourNameOptional")}
          />
        </label>
        <div className="ov-lf">
          <span>{localizeUi("ui.presets.overviewtab.picture")}</span>
          <PresetPictureField preset={preset} compact />
        </div>
        <label className="ov-lf ov-povw__full">
          <span>{localizeUi("chat.settings.inlineEditor.fields.description")}</span>
          <textarea
            value={description}
            rows={3}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder={localizeUi("ui.presets.overviewtab.whatDoesThisPresetDo")}
          />
        </label>
        <div className="ov-lf ov-povw__full" data-mari-field="tags">
          <span>{localizeUi("ui.lorebooks.lorebookeditor.tags")}</span>
          <PresetTagChips tags={tags} onChange={onTagsChange} />
        </div>
        <div className="ov-lf">
          <span>{localizeUi("commandCenter.preview.wrapFormat")}</span>
          <OvSeg
            label={localizeUi("commandCenter.preview.wrapFormat")}
            value={wrapFormat}
            options={[
              { value: "xml", label: "XML" },
              { value: "markdown", label: "Markdown" },
              { value: "none", label: "None" },
            ]}
            onChange={onWrapFormatChange}
          />
        </div>
        <div className="ov-lf">
          <span>{localizeUi("presets.regex.defaultMode")}</span>
          <OvSeg
            label={localizeUi("presets.regex.defaultMode")}
            value={scopedRegexMode}
            options={[
              { value: "disabled", label: "Disabled" },
              { value: "exclusive", label: "Exclusive" },
              { value: "chat", label: "Chat" },
            ]}
            onChange={onScopedRegexModeChange}
          />
        </div>
        <div className="ov-lf">
          <span>{localizeUi("ui.modals.importcharactermodal.ovRegexScripts")}</span>
          <p className="ov-povw__line">
            {linkedCount === 1
              ? localizeUi("ui.presets.ovpresetoverview.text1ScriptTargets")
              : localizeUi("ui.presets.ovpresetoverview.value1ScriptsTarget", { value1: linkedCount })}{" "}
            {localizeUi("ui.presets.ovpresetoverview.thisPreset")}{" "}
            <button type="button" className="ov-ed__link" onClick={onOpenRegex}>
              {localizeUi("ui.presets.ovpresetoverview.openInRegex")}
            </button>
          </p>
        </div>
      </div>
      <p className="ov-povw__stats">
        {sectionCount}{" "}
        {sectionCount === 1
          ? localizeUi("ui.chat.peekpromptmodal.section")
          : localizeUi("ui.presets.sectionstab.sections")}{" "}
        · {groupCount}{" "}
        {groupCount === 1
          ? localizeUi("ui.presets.ovpresetoverview.group")
          : localizeUi("ui.presets.ovpresetoverview.groups")}
      </p>
    </div>
  );
}

function PresetPictureField({ preset, compact = false }: { preset: PromptPreset; compact?: boolean }) {
  const { t: localizeUi } = useUiTranslation();
  const uploadPresetImage = useUploadPresetImage();
  const inputRef = useRef<HTMLInputElement>(null);
  const artwork = resolvePresetArtwork(preset);
  const pictureLabel = artwork
    ? localizeUi("ui.panels.presetspanel.replacePresetPicture")
    : localizeUi("ui.panels.presetspanel.uploadPresetPicture");

  const handleImageSelected = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        toast.error(localizeUi("ui.panels.presetspanel.chooseAnImageFileForThePresetPicture"));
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
          await uploadPresetImage.mutateAsync({ id: preset.id, image });
          toast.success(localizeUi("ui.panels.presetspanel.presetPictureUpdated"));
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : localizeUi("ui.panels.presetspanel.failedToUploadPresetPicture"),
          );
        }
      };
      reader.onerror = () => toast.error(localizeUi("ui.panels.agentspanel.couldNotReadThatImage"));
      reader.readAsDataURL(file);
    },
    [localizeUi, preset.id, uploadPresetImage],
  );

  if (compact) {
    const pick = () => {
      if (!inputRef.current) return;
      inputRef.current.value = "";
      inputRef.current.click();
    };
    return (
      <div className="ov-povw__pic">
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelected} />
        <button
          type="button"
          className="mari-panel-gradient-surface mari-panel-gradient--presets ov-povw__thumb"
          onClick={pick}
          disabled={uploadPresetImage.isPending}
          title={pictureLabel}
          aria-label={pictureLabel}
        >
          {artwork ? <img src={artwork} alt="" draggable={false} /> : <FileText size={14} />}
        </button>
        <button type="button" className="ov-ed__link" onClick={pick} disabled={uploadPresetImage.isPending}>
          <Upload size={12} aria-hidden="true" />
          {artwork
            ? localizeUi("connections.accounts.editor.replace")
            : localizeUi("ui.characters.characterclipcard.upload")}
        </button>
      </div>
    );
  }
  return (
    <FieldGroup
      label={localizeUi("ui.presets.overviewtab.picture")}
      help={localizeUi("ui.presets.overviewtab.pictureHelp")}
    >
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelected} />
      <button
        type="button"
        data-preset-overview-picture
        onClick={() => {
          if (!inputRef.current) return;
          inputRef.current.value = "";
          inputRef.current.click();
        }}
        disabled={uploadPresetImage.isPending}
        className="mari-panel-gradient-surface mari-panel-gradient--presets group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl shadow-sm transition-transform hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-[var(--marinara-chat-chrome-focus-ring)] disabled:opacity-60"
        title={pictureLabel}
        aria-label={pictureLabel}
      >
        {artwork ? (
          <img src={artwork} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <FileText size="1.5rem" />
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100">
          <Camera size="1.125rem" />
        </span>
      </button>
    </FieldGroup>
  );
}

// ═══════════════════════════════════════════════
//  Prompts Tab
// ═══════════════════════════════════════════════

function PromptsTab({
  conversationPrompt,
  onConversationPromptChange,
  gamePrompt,
  onGamePromptChange,
  gameStorySettings,
  onGameStorySettingsChange,
}: {
  conversationPrompt: string;
  onConversationPromptChange: (v: string) => void;
  gamePrompt: string;
  onGamePromptChange: (v: string) => void;
  gameStorySettings: GamePresetStorySettings | null;
  onGameStorySettingsChange: (v: GamePresetStorySettings | null) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const formatPrompt = useCallback(
    (textarea: HTMLTextAreaElement, inputEvent: InputEvent) =>
      applyTextareaQuoteFormat(textarea, quoteFormat, inputEvent),
    [quoteFormat],
  );

  return (
    <>
      <FieldGroup
        mariField="conversationPrompt"
        label={localizeUi("onboarding.conversation.title")}
        help={localizeUi("ui.presets.promptstab.usedAsThePromptPresetSConversationPromptIn")}
      >
        <MariFieldReview field="conversationPrompt">
          <MacroTextarea
            showTokenCount
            value={conversationPrompt}
            tokenCountAlign="start"
            onChange={onConversationPromptChange}
            title={localizeUi("ui.presets.promptstab.editConversationModePrompt")}
            placeholder={localizeUi("ui.presets.promptstab.leaveEmptyToUseMarinaraSBuiltInConversation")}
            className="mari-editor-field mari-prompt-font min-h-[12rem] w-full p-3 text-xs"
            formatOnChange={formatPrompt}
            showMarkdownPreview
            spellCheck={false}
          />
        </MariFieldReview>
      </FieldGroup>

      <FieldGroup
        label={localizeUi("onboarding.roleplay.title")}
        help={localizeUi("ui.presets.promptstab.roleplayPromptStructureContinuesToComeFromThisPreset")}
      >
        <div className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
          {localizeUi("ui.presets.promptstab.usesTheAssembledPromptFromSections")}
        </div>
      </FieldGroup>

      <FieldGroup
        mariField="gamePrompt"
        label={localizeUi("onboarding.game.title")}
        help={localizeUi("ui.presets.promptstab.usedAsThePromptPresetSGamePromptIn")}
      >
        <MariFieldReview field="gamePrompt">
          <MacroTextarea
            showTokenCount
            value={gamePrompt}
            tokenCountAlign="start"
            onChange={onGamePromptChange}
            title={localizeUi("ui.presets.promptstab.editGameModePrompt")}
            placeholder={localizeUi("ui.presets.promptstab.leaveEmptyToUseMarinaraSBuiltInGame")}
            className="mari-editor-field mari-prompt-font min-h-[12rem] w-full p-3 text-xs"
            formatOnChange={formatPrompt}
            showMarkdownPreview
            spellCheck={false}
          />
        </MariFieldReview>
      </FieldGroup>

      <FieldGroup
        label={localizeUi("ui.presets.promptstab.gameStorySettings")}
        help={localizeUi("ui.presets.promptstab.gameStorySettingsHelp")}
      >
        <SettingsSwitch
          label={localizeUi("ui.presets.promptstab.carryGameStorySettings")}
          checked={gameStorySettings !== null}
          onChange={(checked) =>
            onGameStorySettingsChange(
              checked ? { storyStyle: "standard", violence: null, contentBoundaries: "" } : null,
            )
          }
          labelClassName="text-xs"
          className="p-0 hover:bg-transparent"
        />
        {gameStorySettings && (
          <GameStoryBoundariesFields
            followRatingOption
            value={gameStorySettings}
            onChange={(patch) => onGameStorySettingsChange({ ...gameStorySettings, ...patch })}
          />
        )}
      </FieldGroup>
    </>
  );
}

// ═══════════════════════════════════════════════
//  Sections Tab (with drag-reorder, groups management, choice editing)
// ═══════════════════════════════════════════════

/** After a keyboard move the row re-renders in its new place (once the save lands); keep focus on its name
 *  (QC Nov 22 AX2). */
function focusPresetSectionAfterMove(sectionId: string) {
  let tries = 0;
  const refocus = () => {
    const button = document.querySelector<HTMLElement>(`[data-preset-section-open="${CSS.escape(sectionId)}"]`);
    // Only when the move dropped focus (the row was re-inserted); never pull it back from where the user went.
    const lost = !document.activeElement || document.activeElement === document.body;
    if (button && lost) button.focus();
    if (++tries < 20) window.setTimeout(refocus, 50);
  };
  requestAnimationFrame(refocus);
}

function SectionsTab({
  presetId,
  sections,
  groupMap,
  choiceBlocks,
  wrapFormat,
  onCreateSection,
  onUpdateSection,
  onDeleteSection,
  onReorderSections,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onCreateVariable,
  onUpdateVariable,
  onDeleteVariable,
  onReorderVariables,
  hasLorebookMarker,
  parentChatHasLorebook,
  compact = false,
  detailTarget,
  variablesTarget,
  selectionResetKey,
  onSelectionChange,
  placeKey = null,
}: {
  /** The editor's tab: the open section (or the expanded ones) stay as they were when you come back to it. */
  placeKey?: string | null;
  /** UI overhaul: the open section's editor renders here (master-detail), one at a time. */
  detailTarget?: HTMLElement | null;
  /** UI overhaul: where the preset variables render; null hides them. */
  variablesTarget?: HTMLElement | null;
  selectionResetKey?: number;
  onSelectionChange?: (id: string | null) => void;
  presetId: string;
  sections: any[];
  groupMap: Map<string, any>;
  choiceBlocks: any[];
  wrapFormat: WrapFormat;
  onCreateSection: any;
  onUpdateSection: any;
  onDeleteSection: any;
  onReorderSections: any;
  onCreateGroup: any;
  onUpdateGroup: any;
  onDeleteGroup: any;
  onCreateVariable: any;
  onUpdateVariable: any;
  onDeleteVariable: any;
  onReorderVariables: any;
  hasLorebookMarker: boolean;
  parentChatHasLorebook: boolean;
  compact?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [expandedSections, setExpandedSections] = useTabPlace<Set<string>>(
    placeKey,
    compact ? "sections.open" : "sections.expanded",
    () => new Set(),
  );
  const [showAddMenu, setShowAddMenu] = useState(false);
  const addListId = useId();
  const [showGroupsPanel, setShowGroupsPanel] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragReady, setDragReady] = useState<number | null>(null); // index of section ready to drag (grip held)
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState("");
  const [lorebookWarningDismissed, setLorebookWarningDismissed] = useState(() => {
    try {
      return localStorage.getItem(lorebookWarningDismissalKey(presetId)) === "true";
    } catch {
      return false;
    }
  });
  const markerLabel = (type: MarkerType) => {
    if (type === "id_macro_cards") return localizeUi("ui.presets.sectionstab.idMacroCards");
    if (type === "current_scene_summary") return localizeUi("ui.presets.sectionstab.currentSceneSummary");
    if (type === "recalled_scenes" || type === "recalled_messages")
      return localizeUi("ui.presets.sectionstab.recalledScenes");
    if (type === "memory_recall") return localizeUi("ui.presets.sectionstab.memoryRecall");
    if (type === "recent_history") return localizeUi("ui.presets.sectionstab.recentHistory");
    if (type === "other_public_faces") return localizeUi("ui.presets.sectionstab.otherPublicFaces");
    if (type === "current_wardrobe") return localizeUi("ui.presets.sectionstab.currentWardrobe");
    return MARKER_LABELS[type];
  };

  const historyMarkerWarnings = useMemo(() => recentHistoryWarnings(sections, groupMap), [sections, groupMap]);
  // The latest order, for steps that finish after a request (a create's follow-up reorder must not undo moves made meanwhile).

  useEffect(() => {
    try {
      setLorebookWarningDismissed(localStorage.getItem(lorebookWarningDismissalKey(presetId)) === "true");
    } catch {
      setLorebookWarningDismissed(false);
    }
  }, [presetId]);

  // The Add section list sits in the page under the toolbar (no floating menu, mobile QC m1 L12). Escape folds it
  // away; claimed, so the Chat Settings window around the quick editor stays open.
  useEffect(() => {
    if (!showAddMenu) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setShowAddMenu(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showAddMenu]);

  const dismissLorebookWarning = useCallback(() => {
    try {
      localStorage.setItem(lorebookWarningDismissalKey(presetId), "true");
    } catch {
      /* Ignore storage failures; the in-memory dismissal still helps this session. */
    }
    setLorebookWarningDismissed(true);
  }, [presetId]);

  // Every count in the panel comes from this one pass, so edits, enable toggles, duplicates, deletes and
  // reorders all update together: sections arrive already ordered from the preset. Markers and disabled
  // sections are excluded from the total by the helper, which also documents those rules.
  const sectionTokenEstimates = useMemo(
    () => sections.map((section: any) => estimatePresetSectionTokens(section)),
    [sections],
  );
  const enabledStaticTokens = useMemo(() => estimateEnabledStaticPresetTokens(sections), [sections]);

  // Fetch agent configs and filter to those with injectAsSection enabled
  const { data: agentConfigs } = useAgentConfigs();
  const { data: capabilityAgents = [] } = useCapabilityAgentRegistry();
  const injectableAgents = useMemo(() => {
    const configured = (agentConfigs ?? []).filter((a: AgentConfigRow) => {
      const settings = typeof a.settings === "string" ? JSON.parse(a.settings) : a.settings;
      return settings?.injectAsSection === true;
    });
    const ltm = capabilityAgents.find((agent) => agent.id === "long-term-memory");
    return ltm && !configured.some((agent) => agent.type === ltm.id)
      ? [...configured, { id: ltm.id, type: ltm.id, name: ltm.name }]
      : configured;
  }, [agentConfigs, capabilityAgents]);

  const masterDetail = detailTarget !== undefined;
  // New layout on phones and tablets: reordering, Duplicate and Delete wait behind Edit, so a stray tap
  // never moves or copies a section. Drag a row from anywhere while editing.
  // A tablet held sideways (desktop layout, touch screen) gets the same guard in the list-and-detail view
  // (user panel 2, N17: its eye toggles sat flush against every row, and nothing reordered by touch).
  const touchScreenLayout = useOverhaulTouchMessages();
  const touchLayout = (useOverhaulMobile() && !masterDetail) || (touchScreenLayout && masterDetail);
  // Every layout edits the order the same way: Edit shows each row's grip and its ⋯ menu (Move up, Move down,
  // Duplicate, Delete). Touch layouts also move a row by holding it while editing.
  const [touchEditing, setTouchEditing] = useState(false);
  const showRowTools = touchEditing;
  const [rowMenu, setRowMenu] = useState<{ sectionId: string; x: number; y: number; keyboard: boolean } | null>(null);
  const toggleExpanded = (id: string) => {
    if (masterDetail) {
      // Master-detail: a click always opens the entry (clicking it again doesn't close it).
      if (expandedSections.has(id) && expandedSections.size === 1) return;
      // A transition, so quick clicks through the list drop the entries skipped over instead of
      // rendering each one in turn.
      startTransition(() => {
        setExpandedSections(new Set([id]));
        onSelectionChange?.(id);
      });
      return;
    }
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  // A page picked above the list closes the open section. Only a change counts: back in the tab, the
  // section that was open stays open.
  const lastResetKey = useRef(selectionResetKey);
  useEffect(() => {
    if (selectionResetKey === undefined || lastResetKey.current === selectionResetKey) return;
    lastResetKey.current = selectionResetKey;
    setExpandedSections(new Set());
  }, [selectionResetKey, setExpandedSections]);
  const ovDetail = (node: React.ReactNode) =>
    masterDetail ? (detailTarget ? createPortal(<div className="ov-pdetail">{node}</div>, detailTarget) : null) : node;
  const ovVariables = (node: React.ReactNode) =>
    variablesTarget === undefined ? node : variablesTarget ? createPortal(node, variablesTarget) : null;

  const handleAddSection = (opts?: {
    isMarker?: boolean;
    markerType?: MarkerType;
    agentType?: string;
    agentName?: string;
  }) => {
    setShowAddMenu(false);
    if (opts?.agentType) {
      // Agent data marker — pre-fill content with macro
      onCreateSection.mutate({
        presetId,
        identifier: `agent_${opts.agentType}`,
        name: `${opts.agentName ?? opts.agentType} (Agent)`,
        content: `{{agent::${opts.agentType}}}`,
        role: "system",
        isMarker: true,
        markerConfig: { type: "agent_data" as MarkerType, agentType: opts.agentType },
      });
    } else if (opts?.markerType === "recent_history") {
      // Placed right after the Chat History the assembler uses, so the split works at once; the user then moves
      // sections in between.
      void Promise.resolve(
        onCreateSection.mutateAsync({
          presetId,
          identifier: "recent_history",
          name: markerLabel("recent_history"),
          content: "",
          role: "system",
          isMarker: true,
          markerConfig: {
            type: "recent_history",
            recentHistoryOptions: { recentMessages: RECENT_HISTORY_DEFAULT_MESSAGES },
          },
        }),
      )
        .then(async (created: { id?: string } | undefined) => {
          if (!created?.id) return;
          try {
            // Position against the order the server holds now, not the last render: a section another Add saved in the
            // meantime is in that order and must stay in it, because a reorder replaces the whole stored order.
            const saved = await api.get<{ preset: { sectionOrder?: unknown }; sections: any[]; groups?: any[] }>(
              `/prompts/${presetId}/full`,
            );
            const savedGroups = new Map((saved.groups ?? []).map((group: any) => [group.id, group]));
            const savedIds = saved.sections.map((section: any) => String(section.id));
            const storedOrder = (() => {
              try {
                const raw = saved.preset.sectionOrder;
                const order = Array.isArray(raw) ? raw : JSON.parse(String(raw ?? "[]"));
                return Array.isArray(order) ? order.map(String) : [];
              } catch {
                return [];
              }
            })().filter((id: string) => savedIds.includes(id));
            const ordered = [...storedOrder, ...savedIds.filter((id: string) => !storedOrder.includes(id))];
            const byId = new Map(saved.sections.map((section: any) => [String(section.id), section]));
            const chatHistory = ordered
              .map((id: string) => byId.get(id))
              .find(
                (section: any) =>
                  readMarkerConfig(section.markerConfig)?.type === "chat_history" &&
                  isActiveHistoryMarkerSection(section, savedGroups),
              );
            if (!chatHistory) return;
            const sectionIds = ordered.filter((id: string) => id !== created.id);
            const chatHistoryIndex = sectionIds.indexOf(String(chatHistory.id));
            if (chatHistoryIndex === sectionIds.length - 1) return;
            sectionIds.splice(chatHistoryIndex + 1, 0, created.id);
            await onReorderSections.mutateAsync({ presetId, sectionIds });
          } catch {
            // The section exists at the end of the list; only its placement failed.
            toast.error(localizeUi("ui.presets.sectionstab.recentHistoryPlaceFailed"));
          }
        })
        // A failed create adds nothing, as with every other Add; it must not leave an unhandled rejection.
        .catch(() => undefined);
    } else {
      onCreateSection.mutate({
        presetId,
        identifier: opts?.isMarker ? opts.markerType : `section_${Date.now()}`,
        name: opts?.isMarker ? markerLabel(opts.markerType!) : "New Section",
        content: "",
        role: "system",
        isMarker: opts?.isMarker ?? false,
        markerConfig: opts?.isMarker ? { type: opts.markerType! } : null,
      });
    }
  };

  const handleAddGroup = () => {
    onCreateGroup.mutate({ presetId, name: "New group" });
  };

  // ── Drag & Drop ──
  // dropIdx represents the *gap* the item will be inserted at:
  //   0 = before first, 1 = between 0 and 1, N = after last, etc.
  const [dropIdx, setDropIdx] = useState<number | null>(null);

  const handleDragStart = (idx: number, e: React.DragEvent) => {
    setDraggingIdx(idx);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(idx));
  };

  const calcDropIdx = (cardIdx: number, e: React.DragEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    return e.clientY < midY ? cardIdx : cardIdx + 1;
  };

  const handleDragOver = (cardIdx: number, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropIdx(calcDropIdx(cardIdx, e));
  };

  const containerRef = useRef<HTMLDivElement>(null);

  const handleContainerDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    // Only snap to end-of-list when the cursor is below all cards.
    // Card-level onDragOver calls stopPropagation, so this only fires
    // when the cursor is in container padding/gaps outside any card.
    // Double-check: if there are cards, only set end-of-list when cursor
    // is below the last card's bottom edge.
    if (containerRef.current && sections.length > 0) {
      const lastCard = containerRef.current.lastElementChild as HTMLElement | null;
      if (lastCard) {
        const lastRect = lastCard.getBoundingClientRect();
        if (e.clientY > lastRect.bottom) {
          setDropIdx(sections.length);
        }
        // If cursor is above the first card, set to 0
        const firstCard = containerRef.current.firstElementChild as HTMLElement | null;
        if (firstCard) {
          const firstRect = firstCard.getBoundingClientRect();
          if (e.clientY < firstRect.top) {
            setDropIdx(0);
          }
        }
        return;
      }
    }
    setDropIdx(sections.length);
  };

  const commitSectionReorder = useCallback(
    (sourceIdx: number, target: number) => {
      const ids = reorderIdsToGap(sections, sourceIdx, target);
      if (!ids) return;
      onReorderSections.mutate({ presetId, sectionIds: ids });
    },
    [onReorderSections, presetId, sections],
  );

  const commitDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const sourceIdx = draggingIdx;
    const target = dropIdx;
    setDraggingIdx(null);
    setDropIdx(null);
    if (sourceIdx === null || target === null) return;
    commitSectionReorder(sourceIdx, target);
  };

  const handleDragEnd = () => {
    setDraggingIdx(null);
    setDropIdx(null);
  };

  const moveSectionByOffset = (idx: number, offset: number) => {
    const sectionIds = reorderIdsByOffset(sections, idx, offset);
    if (!sectionIds) return;
    const movedId = sections[idx]?.id as string | undefined;
    onReorderSections.mutate(
      { presetId, sectionIds },
      {
        // Focus follows the moved section, not the slot it left: its own ⋯ button, where the menu opened.
        onSuccess: () =>
          requestAnimationFrame(() => {
            if (!movedId) return;
            document
              .querySelector<HTMLButtonElement>(`[data-preset-section-menu="${CSS.escape(movedId)}"]`)
              ?.focus({ preventScroll: false });
          }),
      },
    );
  };

  const { startTouchDrag: startSectionTouchDrag } = useTouchFolderDrag({
    onActivate: (sectionId) => {
      const idx = sections.findIndex((section: any) => section.id === sectionId);
      if (idx < 0) return;
      setDraggingIdx(idx);
      setDragReady(idx);
    },
    onDrop: (sectionId, x, y) => {
      const sourceIdx = sections.findIndex((section: any) => section.id === sectionId);
      const targetIdx = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: '[data-touch-reorder-item="preset-section"]',
        rootSelector: "[data-preset-section-root]",
        itemCount: sections.length,
      });
      setDraggingIdx(null);
      setDropIdx(null);
      setDragReady(null);
      if (sourceIdx < 0 || targetIdx === null) return;
      commitSectionReorder(sourceIdx, targetIdx);
    },
    onCancel: () => {
      setDraggingIdx(null);
      setDropIdx(null);
      setDragReady(null);
    },
  });

  const duplicateSection = async (section: any, idx: number) => {
    try {
      const created = await onCreateSection.mutateAsync({
        presetId,
        identifier: `${section.identifier ?? "section"}_copy_${Date.now()}`,
        name: `${section.name ?? "Prompt block"} Copy`,
        content: section.content ?? "",
        role: section.role ?? "system",
        enabled: readBoolFlag(section.enabled),
        isMarker: readBoolFlag(section.isMarker),
        groupId: section.groupId ?? null,
        markerConfig: readMarkerConfig(section.markerConfig),
        injectionPosition: section.injectionPosition ?? "ordered",
        injectionDepth: section.injectionDepth ?? 0,
        injectionOrder: section.injectionOrder ?? idx * 100,
        forbidOverrides: readBoolFlag(section.forbidOverrides),
        skipWrap: readBoolFlag(section.skipWrap),
      });
      if (created?.id) {
        const sectionIds = sections.map((s: any) => s.id);
        sectionIds.splice(idx + 1, 0, created.id);
        await onReorderSections.mutateAsync({ presetId, sectionIds });
        if (masterDetail) {
          setExpandedSections(new Set([created.id]));
          onSelectionChange?.(created.id);
        } else setExpandedSections((prev) => new Set(prev).add(created.id));
      }
      toast.success(localizeUi("ui.presets.sectionstab.duplicatedValue1", { value1: section.name }));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.presets.sectionstab.failedToDuplicatePromptBlock"),
      );
    }
  };

  return (
    // The order list is laid out by its own width, not the window's: in the docked Chat settings pane it is as narrow
    // as a phone even on a wide screen.
    <div className="@container/preset-order min-w-0">
      {/* ── Toolbar ── */}
      <div
        className={cn(
          "mari-editor-toolbar ov-po-tools flex flex-wrap items-center",
          compact ? "gap-1.5 px-1 pb-2 pt-1.5" : "gap-2 p-2",
        )}
      >
        {/* On phones the "?" would push Edit off the line; the intro above says the same. */}
        {touchLayout ? null : (
          <HelpTooltip
            text={localizeUi("ui.presets.sectionstab.everythingWeSendToAModelIsJustText")}
            ariaLabel={localizeUi("ui.help.showFor", { topic: localizeUi("ui.presets.sectionstab.helpTopic") })}
            side="right"
            buttonClassName={compact ? "p-1" : undefined}
          />
        )}
        <button
          type="button"
          onClick={() => setShowAddMenu(!showAddMenu)}
          aria-expanded={showAddMenu}
          aria-controls={addListId}
          className={cn(
            "mari-editor-action mari-editor-action--primary inline-flex",
            showAddMenu && "mari-chrome-accent-surface mari-accent-animated",
          )}
        >
          <Plus size="0.8125rem" /> {localizeUi("ui.presets.sectionstab.addSection")}
        </button>
        <button
          onClick={() => setShowGroupsPanel(!showGroupsPanel)}
          aria-expanded={showGroupsPanel}
          className={cn(
            "mari-editor-action mari-editor-action--primary inline-flex",
            showGroupsPanel && "mari-chrome-accent-surface mari-accent-animated",
          )}
        >
          <FolderOpen size="0.8125rem" /> {localizeUi("ui.presets.sectionstab.groups")}
          {groupMap.size})
        </button>
        <span
          data-preset-token-total
          className={cn(
            "mari-editor-chip shrink-0 whitespace-nowrap px-2 py-1 tabular-nums",
            // The count shares its line with Edit (Edit after it, at the end) instead of a line each.
            "min-w-0 shrink",
            compact
              ? "text-[0.625rem] @max-[40rem]/preset-order:whitespace-normal @max-[40rem]/preset-order:px-1.5"
              : "text-[0.6875rem]",
          )}
          title={localizeUi("ui.presets.sectionstab.enabledStaticPresetValue1TokensDescription")}
        >
          {localizeUi("ui.presets.sectionstab.enabledStaticPresetValue1Tokens", {
            value1: enabledStaticTokens.toLocaleString(),
          })}
        </span>
        {sections.length > 0 ? (
          <button
            type="button"
            onClick={() => setTouchEditing((editing) => !editing)}
            aria-pressed={touchEditing}
            data-preset-touch-edit
            className={cn(
              "mari-editor-action mari-editor-action--primary ml-auto inline-flex shrink-0",
              touchEditing && "mari-chrome-accent-surface mari-accent-animated",
            )}
          >
            {touchEditing ? (
              localizeUi("ui.presets.sectionstab.doneEditing", { defaultValue: "Done" })
            ) : (
              <>
                <Pencil size="0.8125rem" aria-hidden="true" />{" "}
                {localizeUi("ui.presets.sectionstab.edit", { defaultValue: "Edit" })}
              </>
            )}
          </button>
        ) : null}
        {!hasLorebookMarker && parentChatHasLorebook && !lorebookWarningDismissed && (
          <div className="mari-editor-chip mari-editor-chip--warning shrink px-2.5 py-1.5 text-[0.6875rem]">
            <AlertTriangle size="0.75rem" className="shrink-0" />
            <span>{localizeUi("ui.presets.sectionstab.addALorebookMarkerWhenThisPresetShouldReceive")}</span>
            <button
              type="button"
              onClick={dismissLorebookWarning}
              className="ml-0.5 rounded-md p-0.5 text-[var(--marinara-editor-muted)] transition-colors hover:bg-[var(--warning)]/15 hover:text-[var(--warning)]"
              title={localizeUi("ui.presets.sectionstab.dismissWarning")}
              aria-label={localizeUi("ui.presets.sectionstab.dismissWarning")}
            >
              <X size="0.6875rem" />
            </button>
          </div>
        )}
      </div>
      {/* Touch screens move a section by holding its row (there are no drag handles); say so while editing (m1 M8). */}
      {touchLayout && touchEditing && (
        <p role="status" className="px-1 text-[0.6875rem] text-[var(--marinara-editor-muted)]">
          {localizeUi("ui.presets.sectionstab.holdToMove")}
        </p>
      )}

      {/* ── Add section: a list in the page, in place of the section list, not a floating menu ── */}
      {showAddMenu && (
        <div
          id={addListId}
          role="group"
          aria-label={localizeUi("ui.presets.sectionstab.addSection")}
          data-preset-add-section
          className="mari-editor-panel mb-2 grid grid-cols-1 p-1 @lg/preset-order:grid-cols-2"
        >
          <button
            type="button"
            onClick={() => handleAddSection()}
            className="flex min-h-9 w-full touch:min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]"
          >
            <MessageSquare size="0.8125rem" /> {localizeUi("ui.presets.sectionstab.promptBlock")}
          </button>
          <div className="col-span-full my-1 border-t border-[var(--border)]" />
          <p className="col-span-full px-3 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.presets.sectionstab.markers")}
          </p>
          {(Object.keys(MARKER_LABELS) as MarkerType[])
            .filter((t) => t !== "agent_data" && t !== "recalled_messages")
            .map((type) => (
              <button
                type="button"
                key={type}
                onClick={() => handleAddSection({ isMarker: true, markerType: type })}
                className="flex min-h-9 w-full touch:min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]"
              >
                <Layers size="0.8125rem" className="mari-chrome-accent-icon mari-accent-animated" /> {markerLabel(type)}
              </button>
            ))}
          {injectableAgents.length > 0 && (
            <>
              <div className="col-span-full my-1 border-t border-[var(--border)]" />
              <p className="col-span-full px-3 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.presets.sectionstab.agentSections")}
              </p>
              {injectableAgents.map((agent) => (
                <button
                  type="button"
                  key={agent.id}
                  onClick={() => handleAddSection({ agentType: agent.type, agentName: agent.name })}
                  className="flex min-h-9 w-full touch:min-h-11 items-center justify-start gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]"
                >
                  <Sparkles size="0.8125rem" className="mari-chrome-accent-icon mari-accent-animated" /> {agent.name}{" "}
                  {localizeUi("ui.presets.sectionstab.agent")}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {/* ── Groups Management Panel ── */}
      {showGroupsPanel && (
        <div className="mari-editor-panel space-y-2 p-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-[var(--marinara-editor-text)]">
              {localizeUi("ui.presets.overviewtab.groups")}
            </h4>
            <button
              onClick={handleAddGroup}
              className="mari-editor-action mari-editor-action--compact flex items-center gap-1 px-2 py-1 text-[0.625rem]"
            >
              <Plus size="0.625rem" /> {localizeUi("ui.presets.sectionstab.newGroup")}
            </button>
          </div>
          <p className="text-[0.625rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.presets.sectionstab.groupsWrapAdjacentSectionsInASingleXmlMarkdown")}
          </p>
          {groupMap.size === 0 ? (
            <p className="py-2 text-center text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.presets.sectionstab.noGroupsYetCreateOneToOrganizeSections")}
            </p>
          ) : (
            <div className="space-y-1">
              {[...groupMap.values()].map((g: any) => (
                <div
                  key={g.id}
                  className="mari-editor-panel mari-editor-panel--soft flex items-center gap-2 px-2.5 py-1.5"
                >
                  {editingGroupId === g.id ? (
                    <input
                      value={editingGroupName}
                      onChange={(e) => setEditingGroupName(e.target.value)}
                      onBlur={() => {
                        if (editingGroupName.trim()) {
                          onUpdateGroup.mutate({ presetId, groupId: g.id, name: editingGroupName.trim() });
                        }
                        setEditingGroupId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        if (e.key === "Escape") setEditingGroupId(null);
                      }}
                      className="mari-editor-field flex-1 px-1.5 py-0.5 text-xs"
                      autoFocus
                    />
                  ) : (
                    <span
                      className="flex-1 cursor-pointer truncate text-xs font-medium"
                      onClick={() => {
                        setEditingGroupId(g.id);
                        setEditingGroupName(g.name);
                      }}
                      title={localizeUi("ui.presets.sectionstab.clickToRename")}
                    >
                      {g.name}
                    </span>
                  )}
                  <span className="text-[0.5625rem] text-[var(--muted-foreground)]">
                    {sections.filter((s: any) => s.groupId === g.id).length}{" "}
                    {localizeUi("ui.presets.sectionstab.sections")}
                  </span>
                  <button
                    onClick={async () => {
                      if (
                        await showConfirmDialog({
                          title: localizeUi("ui.presets.sectionstab.deleteGroup"),
                          message: localizeUi("ui.presets.sectionstab.deleteGroupValue1SectionsWillBeUngrouped", {
                            value1: g.name,
                          }),
                          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                          tone: "destructive",
                        })
                      ) {
                        onDeleteGroup.mutate({ presetId, groupId: g.id });
                      }
                    }}
                    className="rounded p-0.5 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                  >
                    <Trash2 size="0.625rem" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Section list with drag & drop ── (the Add section list takes its place while open) */}
      <div
        ref={containerRef}
        data-preset-section-root
        hidden={showAddMenu}
        className="space-y-1"
        onDragOver={handleContainerDragOver}
        onDrop={commitDrop}
      >
        {sections.length === 0 ? (
          <div className="mari-editor-empty flex flex-col items-center gap-2 py-10 text-center">
            <Layers size="1.5rem" className="text-[var(--muted-foreground)]" />
            <p className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.presets.sectionstab.noSectionsYetAddOneToGetStarted")}
            </p>
          </div>
        ) : (
          sections.map((section: any, idx: number) => {
            const isExpanded = expandedSections.has(section.id);
            const isEnabled = section.enabled === "true" || section.enabled === true;
            const isMarker = section.isMarker === "true" || section.isMarker === true;
            const role = (section.role ?? "system") as string;
            const group = section.groupId ? groupMap.get(section.groupId) : null;
            const RoleIcon = ROLE_ICONS[role] ?? Settings2;
            const markerConfig = isMarker ? readMarkerConfig(section.markerConfig) : null;
            const hasContentTextarea = !isMarker || markerConfig?.type === "agent_data";
            // History markers always send in preset order; a depth setting means nothing for them.
            const isHistoryMarker = markerConfig?.type === "chat_history" || markerConfig?.type === "recent_history";
            const recentMessages =
              markerConfig?.type === "recent_history"
                ? (markerConfig.recentHistoryOptions?.recentMessages ?? RECENT_HISTORY_DEFAULT_MESSAGES)
                : null;
            const sectionTokens = sectionTokenEstimates[idx] ?? null;
            const positionControls = (
              <div
                className={cn(
                  "flex flex-wrap items-center gap-3 text-xs",
                  compact &&
                    "@max-[40rem]/preset-order:gap-x-1.5 @max-[40rem]/preset-order:gap-y-1 @max-[40rem]/preset-order:text-[0.6875rem]",
                )}
              >
                <label
                  className={cn(
                    "text-[var(--muted-foreground)]",
                    compact && "@max-[40rem]/preset-order:text-[0.625rem]",
                  )}
                >
                  {localizeUi("ui.presets.sectionstab.position")}
                </label>
                <Select
                  id={`preset-section-position-${section.id}`}
                  label={localizeUi("ui.presets.sectionstab.positionField")}
                  value={section.injectionPosition ?? "ordered"}
                  onChange={(next) =>
                    onUpdateSection.mutate({
                      presetId,
                      sectionId: section.id,
                      injectionPosition: next,
                    })
                  }
                  className={cn(
                    "mari-editor-field px-2 py-1 text-xs",
                    compact &&
                      "@max-[40rem]/preset-order:h-7 @max-[40rem]/preset-order:min-w-0 @max-[40rem]/preset-order:max-w-[12rem] @max-[40rem]/preset-order:px-1.5 @max-[40rem]/preset-order:py-1 @max-[40rem]/preset-order:text-[0.6875rem]",
                  )}
                  options={[
                    { value: "ordered", label: localizeUi("ui.presets.sectionstab.orderedInSequence") },
                    { value: "depth", label: localizeUi("ui.presets.sectionstab.depthFromEndOfChat") },
                  ]}
                />
                {section.injectionPosition === "depth" && (
                  <>
                    <label
                      className={cn(
                        "text-[var(--muted-foreground)]",
                        compact && "@max-[40rem]/preset-order:text-[0.625rem]",
                      )}
                    >
                      {localizeUi("ui.presets.sectionstab.depth")}
                    </label>
                    <DraftNumberInput
                      value={section.injectionDepth ?? 0}
                      min={0}
                      selectOnFocus
                      onCommit={(nextValue) =>
                        onUpdateSection.mutate({
                          presetId,
                          sectionId: section.id,
                          injectionDepth: nextValue,
                        })
                      }
                      className={cn(
                        "mari-editor-field w-16 px-2 py-1 text-xs",
                        compact &&
                          "@max-[40rem]/preset-order:h-7 @max-[40rem]/preset-order:w-12 @max-[40rem]/preset-order:px-1.5 @max-[40rem]/preset-order:text-[0.6875rem]",
                      )}
                    />
                    <span
                      className={cn(
                        "text-[var(--muted-foreground)]",
                        compact && "@max-[40rem]/preset-order:basis-full @max-[40rem]/preset-order:text-[0.5625rem]",
                      )}
                    >
                      {localizeUi("ui.presets.sectionstab.zeroMeansAfterLastMessage")}
                    </span>
                  </>
                )}
              </div>
            );
            const enableButton = (
              <button
                type="button"
                data-preset-section-enable
                // QC Nov 22 AX2: a named switch with its state. As a switch, the read-only built-in preset locks it.
                role="switch"
                aria-checked={isEnabled}
                aria-label={localizeUi("ui.presets.sectionstab.useSection", { name: section.name })}
                onClick={() =>
                  onUpdateSection.mutate({
                    presetId,
                    sectionId: section.id,
                    enabled: !isEnabled,
                  })
                }
                className="rounded-lg p-1 hover:bg-[var(--accent)]"
                // The tooltip names the switch, like its label; on/off is the eye (QC panel 5, L6).
                title={localizeUi("ui.presets.sectionstab.useSection", { name: section.name })}
              >
                {isEnabled ? (
                  <Eye size="0.75rem" className="text-green-400" />
                ) : (
                  <EyeOff size="0.75rem" className="text-[var(--muted-foreground)]" />
                )}
              </button>
            );
            // Show drop indicator line above this card when dropIdx matches
            const showDropBefore =
              dropIdx === idx && draggingIdx !== null && draggingIdx !== idx && draggingIdx !== idx - 1;
            const showDropAfter =
              idx === sections.length - 1 && dropIdx === sections.length && draggingIdx !== null && draggingIdx !== idx;

            return (
              <div key={section.id}>
                {showDropBefore && (
                  <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mb-1 h-0.5 rounded-full" />
                )}
                <div
                  data-touch-reorder-item="preset-section"
                  data-touch-reorder-index={idx}
                  data-preset-marker-section={compact && isMarker ? "true" : undefined}
                  data-ov-row={masterDetail ? (isExpanded ? "selected" : "") : undefined}
                  draggable={masterDetail || dragReady === idx}
                  onDragStart={(e) => handleDragStart(idx, e)}
                  onDragOver={(e) => {
                    e.stopPropagation();
                    handleDragOver(idx, e);
                  }}
                  onDrop={(e) => {
                    e.stopPropagation();
                    commitDrop(e);
                  }}
                  onDragEnd={() => {
                    handleDragEnd();
                    setDragReady(null);
                  }}
                  className={cn(
                    "mari-editor-panel transition-all",
                    isEnabled
                      ? "border-[var(--marinara-editor-border)]"
                      : "border-[var(--marinara-editor-border)]/50 opacity-50",
                    draggingIdx === idx && "opacity-40",
                  )}
                >
                  {/* Section header */}
                  <div
                    data-touch-editing={touchLayout && touchEditing ? "true" : undefined}
                    onTouchStart={
                      touchLayout && touchEditing
                        ? (event) => {
                            startSectionTouchDrag(event, section.id, {
                              sourceElement: event.currentTarget.closest<HTMLElement>(
                                '[data-touch-reorder-item="preset-section"]',
                              ),
                            });
                          }
                        : undefined
                    }
                    className={cn("flex min-w-0 items-center", compact ? "gap-1.5 px-2 py-2" : "gap-2 px-3 py-2.5")}
                    onClick={
                      masterDetail
                        ? (event) => {
                            // The whole row opens the entry, not only its name.
                            if ((event.target as HTMLElement).closest("button, input, select, a")) return;
                            toggleExpanded(section.id);
                          }
                        : undefined
                    }
                  >
                    {showRowTools ? (
                      <div
                        data-preset-section-grip
                        className="shrink-0 cursor-grab rounded p-0.5 hover:bg-[var(--accent)] active:cursor-grabbing"
                        title={localizeUi("ui.presets.sectionstab.dragToReorder")}
                        aria-hidden="true"
                        onMouseDown={() => setDragReady(idx)}
                        onMouseUp={() => setDragReady(null)}
                        onTouchStart={(event) => {
                          event.stopPropagation();
                          startSectionTouchDrag(event, section.id, {
                            allowInteractiveTarget: true,
                            sourceElement: event.currentTarget.closest<HTMLElement>(
                              '[data-touch-reorder-item="preset-section"]',
                            ),
                          });
                        }}
                      >
                        <GripVertical size="0.875rem" className="text-[var(--muted-foreground)]" />
                      </div>
                    ) : null}
                    <button
                      type="button"
                      data-preset-section-toggle
                      // The name button does the same; one stop per row (QC Nov 22 AX2).
                      tabIndex={-1}
                      aria-hidden="true"
                      onClick={() => toggleExpanded(section.id)}
                      className="shrink-0 rounded p-0.5 hover:bg-[var(--accent)]"
                    >
                      {isExpanded ? (
                        <ChevronDown size="0.875rem" className="text-[var(--muted-foreground)]" />
                      ) : (
                        <ChevronRight size="0.875rem" className="text-[var(--muted-foreground)]" />
                      )}
                    </button>
                    {masterDetail ? enableButton : null}
                    {/* Every entry is System unless said otherwise, so the master-detail list only marks the others. */}
                    {!masterDetail || role !== "system" ? (
                      <RoleIcon size="0.875rem" className={cn("shrink-0", ROLE_COLORS[role])} />
                    ) : null}
                    {/* QC Nov 22 AX2: the name is the row's keyboard stop. Enter/Space opens it like a click on the
                        row; Alt+Up/Down moves it (the keys chat rows use). A span with role="button", not a <button>,
                        so dragging the row by its name keeps working in every browser. */}
                    <span
                      role="button"
                      tabIndex={0}
                      data-preset-section-open={section.id}
                      // Phones in edit mode: holding the name still drags the row.
                      data-drag-surface={touchLayout && touchEditing ? "" : undefined}
                      aria-current={masterDetail && isExpanded ? "true" : undefined}
                      aria-expanded={masterDetail ? undefined : isExpanded}
                      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                      // The name keeps at least 45% of the row: a group badge gives way first, and the token
                      // count and row buttons always stay inside the column.
                      className={cn(
                        "min-w-[45%] flex-1 cursor-pointer truncate rounded-sm font-medium @max-[20rem]/preset-order:min-w-[35%]",
                        compact ? "text-xs" : "text-sm",
                      )}
                      onClick={() => toggleExpanded(section.id)}
                      onKeyDown={(event) => {
                        if ((event.key === "Enter" || event.key === " ") && !event.altKey && !event.ctrlKey) {
                          event.preventDefault();
                          toggleExpanded(section.id);
                          return;
                        }
                        if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                        event.preventDefault();
                        if (event.currentTarget.closest('[data-ov-readonly="true"]')) return;
                        const offset = event.key === "ArrowUp" ? -1 : 1;
                        const target = idx + offset;
                        if (target < 0 || target >= sections.length || onReorderSections.isPending) return;
                        moveSectionByOffset(idx, offset);
                        focusPresetSectionAfterMove(section.id);
                        announce(
                          localizeUi("ui.presets.sectionstab.movedTo", {
                            position: target + 1,
                            total: sections.length,
                          }),
                        );
                      }}
                    >
                      {markerConfig?.type === "recalled_messages" && section.name === "Recalled messages"
                        ? markerLabel("recalled_scenes")
                        : section.name}
                    </span>

                    {isMarker && (
                      <span
                        data-preset-marker-badge
                        className={cn(
                          "mari-chrome-accent-surface mari-accent-animated shrink-0 rounded px-1.5 py-0.5 text-[0.5625rem] font-medium",
                          compact && "@max-[40rem]/preset-order:hidden",
                        )}
                      >
                        {localizeUi("ui.presets.sectionstab.marker")}
                      </span>
                    )}
                    {group && (
                      <span
                        data-preset-section-group-badge
                        title={group.name}
                        className={cn(
                          "mari-editor-chip min-w-[3rem] max-w-[7rem] whitespace-nowrap px-1.5 py-0.5 text-[0.5625rem]",
                          // Important: the chip's own display rule is unlayered and would win over the utility.
                          compact && "@max-[40rem]/preset-order:hidden!",
                        )}
                      >
                        <span className="truncate">{group.name}</span>
                      </span>
                    )}
                    <span className="hidden shrink-0 text-[0.625rem] text-[var(--muted-foreground)] @[40rem]/preset-order:inline">
                      {role}
                    </span>

                    {/* Rough cost of this section's own text. Markers are assembled per chat, so they say so
                        instead of showing a misleading zero; a disabled section keeps its count, struck through
                        to show it is left out of the header total. On a phone the count alone is shown, so the
                        section's name keeps room (#8993); screen readers still hear "tokens". */}
                    <span
                      data-preset-section-tokens
                      className={cn(
                        // The narrowest docked pane drops the per-row count (the toolbar keeps the total), so the
                        // on/off switch stays inside the row.
                        "shrink-0 whitespace-nowrap tabular-nums text-[var(--muted-foreground)] @max-[20rem]/preset-order:hidden",
                        compact ? "text-[0.5625rem]" : "text-[0.625rem]",
                        sectionTokens === null && "italic",
                        !isEnabled && "line-through",
                      )}
                      title={
                        sectionTokens === null
                          ? localizeUi("ui.presets.sectionstab.dynamicSectionDescription")
                          : formatEstimatedTokens(sectionTokens, localizeUi)
                      }
                    >
                      {recentMessages !== null ? (
                        // Recent History says how much history it takes; like every marker, it has no fixed cost.
                        <span data-preset-recent-count>
                          {localizeUi("ui.presets.sectionstab.recentHistoryCount", { count: recentMessages })}
                        </span>
                      ) : sectionTokens === null ? (
                        localizeUi("ui.presets.sectionstab.dynamic")
                      ) : (
                        <>
                          <span aria-hidden="true" className="@[40rem]/preset-order:hidden">
                            {localizeUi("ui.presets.sectionstab.tokenEstimateShort", {
                              tokens: sectionTokens.toLocaleString(),
                            })}
                          </span>
                          <span className="@max-[40rem]/preset-order:sr-only">
                            {formatEstimatedTokens(sectionTokens, localizeUi)}
                          </span>
                        </>
                      )}
                    </span>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {masterDetail ? null : enableButton}
                      {showRowTools ? (
                        <button
                          type="button"
                          data-preset-section-menu={section.id}
                          onClick={(event) => {
                            const rect = event.currentTarget.getBoundingClientRect();
                            setRowMenu({
                              sectionId: section.id,
                              x: rect.right,
                              y: rect.bottom,
                              keyboard: event.detail === 0,
                            });
                          }}
                          aria-haspopup="menu"
                          aria-expanded={rowMenu?.sectionId === section.id}
                          className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                          title={localizeUi("ui.presets.sectionstab.sectionActions", { name: section.name })}
                          aria-label={localizeUi("ui.presets.sectionstab.sectionActions", { name: section.name })}
                        >
                          <MoreHorizontal size="0.875rem" />
                        </button>
                      ) : null}
                      {rowMenu && rowMenu.sectionId === section.id ? (
                        // The menu is portaled, but React still bubbles its clicks to the row, which would open it.
                        <span onClick={(event) => event.stopPropagation()}>
                          <ContextMenu
                            x={rowMenu.x}
                            y={rowMenu.y}
                            align="end"
                            autoFocus={rowMenu.keyboard}
                            onClose={() => setRowMenu(null)}
                            items={[
                              {
                                label: localizeUi("ui.presets.sectionstab.moveUp"),
                                icon: <ArrowUp size="0.8125rem" />,
                                disabled: idx === 0 || onReorderSections.isPending,
                                onSelect: () => {
                                  moveSectionByOffset(idx, -1);
                                  announce(
                                    localizeUi("ui.presets.sectionstab.movedTo", {
                                      position: idx,
                                      total: sections.length,
                                    }),
                                  );
                                },
                              },
                              {
                                label: localizeUi("ui.presets.sectionstab.moveDown"),
                                icon: <ArrowDown size="0.8125rem" />,
                                disabled: idx === sections.length - 1 || onReorderSections.isPending,
                                onSelect: () => {
                                  moveSectionByOffset(idx, 1);
                                  announce(
                                    localizeUi("ui.presets.sectionstab.movedTo", {
                                      position: idx + 2,
                                      total: sections.length,
                                    }),
                                  );
                                },
                              },
                              {
                                label: localizeUi("ui.presets.sectionstab.duplicate"),
                                icon: <Copy size="0.8125rem" />,
                                disabled: onCreateSection.isPending || onReorderSections.isPending,
                                onSelect: () => void duplicateSection(section, idx),
                              },
                              {
                                label: localizeUi("lorebook.editor.batch.delete"),
                                icon: <Trash2 size="0.8125rem" />,
                                destructive: true,
                                onSelect: () => {
                                  void (async () => {
                                    if (
                                      !(await showConfirmDialog({
                                        title: localizeUi("ui.presets.sectionstab.deletePromptBlock"),
                                        message: localizeUi("dialog.delete.namedPermanent", {
                                          name: section.name || localizeUi("ui.presets.sectionstab.promptBlock"),
                                        }),
                                        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                                        tone: "destructive",
                                      }))
                                    ) {
                                      return;
                                    }
                                    onDeleteSection.mutate({ presetId, sectionId: section.id });
                                  })();
                                },
                              },
                            ]}
                          />
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Expanded content */}
                  {isExpanded &&
                    ovDetail(
                      <div
                        className={cn(
                          "space-y-3 border-t border-[var(--marinara-editor-divider)] px-3 py-3",
                          compact &&
                            "@max-[40rem]/preset-order:space-y-2 @max-[40rem]/preset-order:px-2 @max-[40rem]/preset-order:py-2",
                        )}
                      >
                        {/* Name & Role */}
                        <div className={cn("flex gap-2", compact && "flex-col @max-[40rem]/preset-order:gap-1.5")}>
                          <SectionNameInput
                            value={section.name}
                            onCommit={(name) =>
                              onUpdateSection.mutate({
                                presetId,
                                sectionId: section.id,
                                name,
                              })
                            }
                          />
                          <Select
                            id={`preset-section-role-${section.id}`}
                            label={localizeUi("ui.presets.sectionstab.roleField")}
                            value={role}
                            onChange={(next) =>
                              onUpdateSection.mutate({
                                presetId,
                                sectionId: section.id,
                                role: next,
                              })
                            }
                            className={cn(
                              "mari-editor-field px-2 py-1.5 text-xs",
                              compact &&
                                "@max-[40rem]/preset-order:h-7 @max-[40rem]/preset-order:w-fit @max-[40rem]/preset-order:max-w-full @max-[40rem]/preset-order:self-start @max-[40rem]/preset-order:px-1.5 @max-[40rem]/preset-order:py-1 @max-[40rem]/preset-order:text-[0.6875rem]",
                            )}
                            options={[
                              { value: "system", label: localizeUi("ui.presets.sectionstab.system") },
                              { value: "user", label: localizeUi("ui.presets.sectionstab.user") },
                              { value: "assistant", label: localizeUi("ui.presets.sectionstab.assistant") },
                            ]}
                          />
                        </div>

                        {/* Content (not for markers) */}
                        {!isMarker && (
                          <SectionContentTextarea
                            value={section.content}
                            tokenCountFooter={positionControls}
                            sectionName={section.name}
                            onCommit={(content) =>
                              onUpdateSection.mutate({
                                presetId,
                                sectionId: section.id,
                                content,
                              })
                            }
                          />
                        )}

                        {/* Marker config */}
                        {isMarker &&
                          markerConfig &&
                          (() => {
                            const mc = markerConfig;
                            const isAgentMarker = mc.type === "agent_data";
                            return isAgentMarker ? (
                              <div className="space-y-2">
                                <div
                                  className={cn(
                                    "mari-editor-panel mari-editor-panel--soft p-3 text-xs text-[var(--marinara-editor-text)]",
                                    compact &&
                                      "@max-[40rem]/preset-order:p-2 @max-[40rem]/preset-order:text-[0.6875rem]",
                                  )}
                                >
                                  {localizeUi("ui.presets.sectionstab.agentSection")} <strong>{section.name}</strong>
                                  <p className="mt-1 text-[var(--muted-foreground)]">
                                    {localizeUi("ui.presets.sectionstab.the")}{" "}
                                    <code className="rounded bg-black/20 px-1 py-0.5 text-[0.625rem] font-mono text-[var(--marinara-chat-chrome-panel-text)]">
                                      {"{{agent::" + (mc.agentType ?? "agent") + "}}"}
                                    </code>{" "}
                                    {localizeUi("ui.presets.sectionstab.macroWillBeReplacedWithTheLatestOutputFrom")}
                                  </p>
                                </div>
                                <SectionContentTextarea
                                  value={section.content || `{{agent::${mc.agentType ?? "agent"}}}`}
                                  tokenCountFooter={positionControls}
                                  sectionName={section.name}
                                  onCommit={(content) =>
                                    onUpdateSection.mutate({
                                      presetId,
                                      sectionId: section.id,
                                      content,
                                    })
                                  }
                                />
                              </div>
                            ) : (
                              <div
                                className={cn(
                                  "mari-editor-panel mari-editor-panel--soft p-3 text-xs text-[var(--marinara-editor-text)]",
                                  compact && "@max-[40rem]/preset-order:p-2 @max-[40rem]/preset-order:text-[0.6875rem]",
                                )}
                              >
                                {localizeUi("ui.presets.sectionstab.markerType")}{" "}
                                <strong>{markerLabel(mc.type as MarkerType) || "Unknown"}</strong>
                                <p className="mt-1 text-[var(--muted-foreground)]">
                                  {mc.type === "id_macro_cards"
                                    ? localizeUi("ui.presets.sectionstab.idMacroCardsDescription")
                                    : mc.type === "current_scene_summary"
                                      ? localizeUi("ui.presets.sectionstab.currentSceneSummaryDescription")
                                      : mc.type === "current_wardrobe"
                                        ? localizeUi("ui.presets.sectionstab.currentWardrobeDescription")
                                        : mc.type === "recalled_scenes" || mc.type === "recalled_messages"
                                          ? localizeUi("ui.presets.sectionstab.recalledScenesDescription")
                                          : mc.type === "memory_recall"
                                            ? localizeUi("ui.presets.sectionstab.memoryRecallDescription")
                                            : mc.type === "recent_history"
                                              ? localizeUi("ui.presets.sectionstab.recentHistoryDescription")
                                              : mc.type === "other_public_faces"
                                                ? localizeUi("ui.presets.sectionstab.otherPublicFacesDescription")
                                                : mc.type === "chat_summary"
                                                  ? localizeUi(
                                                      "ui.presets.sectionstab.rendersTheCompiledChatSummaryForThisChatIncluding",
                                                    )
                                                  : localizeUi(
                                                      "ui.presets.sectionstab.contentIsAutoGeneratedAtAssemblyTimeFromYour",
                                                    )}
                                </p>
                                {["lorebook", "world_info_before", "world_info_after"].includes(mc.type) && (
                                  <p className="mt-1 text-[var(--warning)]">
                                    {localizeUi("ui.presets.sectionstab.thisIsWhereActiveLorebookEntriesAreInserted")}
                                  </p>
                                )}
                                {isHistoryMarker && (
                                  <HistoryMarkerFields
                                    sectionId={section.id}
                                    markerConfig={mc}
                                    warning={historyMarkerWarnings.get(section.id) ?? null}
                                    compact={compact}
                                    onChange={(nextConfig) =>
                                      onUpdateSection.mutate({
                                        presetId,
                                        sectionId: section.id,
                                        markerConfig: nextConfig,
                                      })
                                    }
                                  />
                                )}
                              </div>
                            );
                          })()}

                        {/* Position & Depth */}
                        {!hasContentTextarea && !isHistoryMarker && positionControls}

                        {/* Group assignment */}
                        <div
                          className={cn(
                            "flex items-center gap-3 text-xs",
                            compact &&
                              "@max-[40rem]/preset-order:flex-wrap @max-[40rem]/preset-order:gap-1.5 @max-[40rem]/preset-order:text-[0.6875rem]",
                          )}
                        >
                          <label
                            className={cn(
                              "text-[var(--muted-foreground)]",
                              compact && "@max-[40rem]/preset-order:text-[0.625rem]",
                            )}
                          >
                            {localizeUi("ui.presets.sectionstab.group")}
                          </label>
                          <Select
                            id={`preset-section-group-${section.id}`}
                            label={localizeUi("ui.presets.sectionstab.groupField")}
                            value={section.groupId ?? ""}
                            onChange={(next) =>
                              onUpdateSection.mutate({
                                presetId,
                                sectionId: section.id,
                                groupId: next || null,
                              })
                            }
                            className={cn(
                              "mari-editor-field px-2 py-1 text-xs",
                              compact &&
                                "@max-[40rem]/preset-order:h-7 @max-[40rem]/preset-order:min-w-0 @max-[40rem]/preset-order:max-w-[12rem] @max-[40rem]/preset-order:px-1.5 @max-[40rem]/preset-order:py-1 @max-[40rem]/preset-order:text-[0.6875rem]",
                            )}
                            options={[
                              { value: "", label: localizeUi("ui.presets.sectionstab.noGroup") },
                              ...[...groupMap.values()].map((g: any) => ({
                                value: g.id as string,
                                label: g.name as string,
                              })),
                            ]}
                          />
                          {groupMap.size === 0 && (
                            <span
                              className={cn(
                                "text-[0.625rem] text-[var(--muted-foreground)]",
                                compact &&
                                  "@max-[40rem]/preset-order:basis-full @max-[40rem]/preset-order:text-[0.5625rem]",
                              )}
                            >
                              {localizeUi("ui.presets.sectionstab.openGroupsPanelToCreateOne")}
                            </span>
                          )}
                        </div>

                        {/* Prompt-block wrap opt-out; markers keep their wrapper, and NONE wraps nothing */}
                        {!isMarker && wrapFormat !== "none" && (
                          <SettingsSwitch
                            label={localizeUi("ui.presets.sectionstab.sendWithoutWrapper")}
                            description={localizeUi("ui.presets.sectionstab.sendWithoutWrapperDescription")}
                            checked={readBoolFlag(section.skipWrap)}
                            onChange={(checked) =>
                              onUpdateSection.mutate({
                                presetId,
                                sectionId: section.id,
                                skipWrap: checked,
                              })
                            }
                            labelClassName="text-xs"
                            className="p-0 hover:bg-transparent"
                          />
                        )}
                      </div>,
                    )}
                </div>
                {showDropAfter && (
                  <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mt-1 h-0.5 rounded-full" />
                )}
              </div>
            );
          })
        )}
      </div>

      {sections.length > 0 && (
        <p className="text-center text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.presets.sectionstab.clickToExpandSectionsAreAssembledTopToBottom")}
        </p>
      )}

      {/* ── Preset Variables ── */}
      {ovVariables(
        <PresetVariablesEditor
          variables={choiceBlocks}
          onCreate={() =>
            onCreateVariable.mutate({
              presetId,
              variableName: `VAR_${Date.now()}`,
              question: "Choose an option",
              options: [
                { id: `opt_${Date.now()}_a`, label: "Option A", value: "value_a" },
                { id: `opt_${Date.now()}_b`, label: "Option B", value: "value_b" },
              ],
            })
          }
          onUpdate={(variableId, patch) => onUpdateVariable.mutate({ presetId, variableId, ...patch })}
          onDelete={(variableId) => onDeleteVariable.mutate({ presetId, variableId })}
          onReorder={(variableIds) => onReorderVariables.mutate({ presetId, variableIds })}
          isSaving={onUpdateVariable.isPending}
          isReordering={onReorderVariables.isPending}
          compact={compact}
        />,
      )}
    </div>
  );
}

// ── Locally-controlled section content textarea (commits on blur) ──
function SectionContentTextarea({
  value,
  sectionName,
  tokenCountFooter,
  onCommit,
}: {
  value: string;
  sectionName?: string;
  tokenCountFooter?: ReactNode;
  onCommit: (v: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [local, setLocal] = useState(value);
  // The latest text, for a commit that runs before the render that would show it: closing the expanded editor
  // sends its text and commits at once, after a refetch may have reset `local` behind it.
  const localRef = useRef(value);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedRef = useRef(false);
  const quoteFormat = useUIStore((s) => s.quoteFormat);

  // Only sync from parent when not actively editing
  useEffect(() => {
    if (focusedRef.current) return;
    localRef.current = value;
    setLocal(value);
  }, [value]);

  const commit = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (localRef.current !== value) onCommit(localRef.current);
  }, [value, onCommit]);

  // Debounced auto-save while typing (800ms)
  const handleChange = (nextRawValue: string) => {
    const nextValue = nextRawValue;
    localRef.current = nextValue;
    setLocal(nextValue);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      if (nextValue !== value) onCommit(nextValue);
    }, 800);
  };

  // Commit on blur immediately
  const handleBlur = () => {
    focusedRef.current = false;
    commit();
  };

  const handleFocus = () => {
    focusedRef.current = true;
  };

  // Cleanup timer on unmount
  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  return (
    <MacroTextarea
      showTokenCount
      value={local}
      tokenCountFooter={tokenCountFooter}
      tokenCountAlign="start"
      onChange={handleChange}
      onBlur={handleBlur}
      onFocus={handleFocus}
      onExpandedClose={commit}
      formatOnChange={(textarea, inputEvent) => applyTextareaQuoteFormat(textarea, quoteFormat, inputEvent)}
      title={
        sectionName
          ? localizeUi("ui.presets.sectioncontenttextarea.editValue1", { value1: sectionName })
          : localizeUi("ui.presets.sectioncontenttextarea.editPrompt")
      }
      showMarkdownPreview
      className="mari-editor-field mari-prompt-font min-h-[7.5rem] w-full p-2.5 text-xs"
      placeholder={localizeUi("ui.presets.sectioncontenttextarea.promptContentSupportsUserCharCommentTrimMacros")}
    />
  );
}

// ── Locally-controlled section name input (commits on blur / Enter) ──
function SectionNameInput({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const [local, setLocal] = useState(value);

  // Sync when the external value changes (e.g. after refetch)
  useEffect(() => {
    setLocal(value);
  }, [value]);

  const commit = () => {
    const trimmed = local.trim();
    if (trimmed && trimmed !== value) onCommit(trimmed);
    else setLocal(value); // revert if empty
  };

  return (
    <input
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit();
          (e.target as HTMLInputElement).blur();
        }
      }}
      className="mari-editor-field min-w-0 flex-1 px-2.5 py-1.5 text-xs"
      placeholder={localizeUi("ui.presets.sectionnameinput.sectionName")}
    />
  );
}

// ═══════════════════════════════════════════════
//  Shared UI Components
// ═══════════════════════════════════════════════

function FieldGroup({
  label,
  help,
  mariField,
  children,
}: {
  label: string;
  help?: string;
  mariField?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mari-editor-panel space-y-2 p-3" data-mari-field={mariField}>
      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)]">
        {label}
        {help && <HelpTooltip text={help} />}
      </label>
      {children}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="mari-editor-panel flex flex-1 flex-col items-center p-3">
      <span className="text-xl font-bold text-[var(--foreground)]">{value}</span>
      <span className="text-[0.625rem] text-[var(--muted-foreground)]">{label}</span>
    </div>
  );
}

type RecentHistoryWarning = "noChatHistory" | "duplicate" | "aboveChatHistory";

const isEnabledFlag = (value: unknown) => value === "true" || value === true;

/** A section the assembler reads: enabled, and not in a disabled group. */
function isActiveHistoryMarkerSection(section: any, groupMap: Map<string, any>): boolean {
  if (!isEnabledFlag(section.enabled)) return false;
  const group = section.groupId ? groupMap.get(section.groupId) : undefined;
  return !group || isEnabledFlag(group.enabled);
}

/** Why a Recent History marker would not split the history, keyed by section id (mirrors the assembler's rules). */
function recentHistoryWarnings(sections: any[], groupMap: Map<string, any>): Map<string, RecentHistoryWarning> {
  const warnings = new Map<string, RecentHistoryWarning>();
  const history = sections.flatMap((section, index) => {
    const type = readMarkerConfig(section.markerConfig)?.type;
    return isActiveHistoryMarkerSection(section, groupMap) && (type === "chat_history" || type === "recent_history")
      ? [{ id: section.id, type, index }]
      : [];
  });
  const chatHistory = history.find((marker) => marker.type === "chat_history");
  let first = true;
  for (const marker of history) {
    if (marker.type !== "recent_history") continue;
    if (!first) warnings.set(marker.id, "duplicate");
    else if (!chatHistory) warnings.set(marker.id, "noChatHistory");
    else if (chatHistory.index > marker.index) warnings.set(marker.id, "aboveChatHistory");
    first = false;
  }
  return warnings;
}

/** Chat History's Max messages and Recent History's Recent messages, edited in the marker's own row. */
function HistoryMarkerFields({
  sectionId,
  markerConfig,
  warning,
  compact,
  onChange,
}: {
  sectionId: string;
  markerConfig: any;
  warning: RecentHistoryWarning | null;
  compact: boolean;
  onChange: (next: any) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const recent = markerConfig.type === "recent_history";
  const fieldId = `preset-section-history-count-${sectionId}`;
  const fieldClass = cn(
    "mari-editor-field w-16 px-2 py-1 text-xs",
    compact && "max-sm:h-7 max-sm:w-14 max-sm:px-1.5 max-sm:text-[0.6875rem]",
  );
  return (
    <div className="mt-2 space-y-1">
      <div className="flex flex-wrap items-center gap-2" data-preset-history-count>
        <label htmlFor={fieldId} className="text-[var(--muted-foreground)]">
          {recent
            ? localizeUi("ui.presets.sectionstab.recentMessages")
            : localizeUi("ui.presets.sectionstab.maxMessages")}
        </label>
        {recent ? (
          <DraftNumberInput
            id={fieldId}
            value={markerConfig.recentHistoryOptions?.recentMessages ?? RECENT_HISTORY_DEFAULT_MESSAGES}
            min={1}
            max={RECENT_HISTORY_MAX_MESSAGES}
            selectOnFocus
            className={fieldClass}
            onCommit={(recentMessages) => onChange({ ...markerConfig, recentHistoryOptions: { recentMessages } })}
          />
        ) : (
          <DraftNumberInput
            id={fieldId}
            allowEmpty
            value={markerConfig.chatHistoryOptions?.maxMessages ?? null}
            min={1}
            selectOnFocus
            placeholder={localizeUi("ui.presets.sectionstab.maxMessagesAll")}
            className={fieldClass}
            onCommit={(maxMessages) => {
              const { maxMessages: _previous, ...options } = markerConfig.chatHistoryOptions ?? {};
              const chatHistoryOptions = maxMessages === null ? options : { ...options, maxMessages };
              onChange({
                ...markerConfig,
                chatHistoryOptions: Object.keys(chatHistoryOptions).length > 0 ? chatHistoryOptions : undefined,
              });
            }}
          />
        )}
        <HelpTooltip
          wide
          text={
            recent
              ? localizeUi("ui.presets.sectionstab.recentMessagesHelp")
              : localizeUi("ui.presets.sectionstab.maxMessagesHelp")
          }
        />
      </div>
      {warning && (
        <p className="text-[var(--warning)]" role="status">
          {localizeUi(`ui.presets.sectionstab.recentHistoryWarning.${warning}`)}
        </p>
      )}
    </div>
  );
}
