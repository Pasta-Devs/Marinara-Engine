import {
  DEFAULT_GENERATION_PARAMS,
  RECENT_HISTORY_DEFAULT_MESSAGES,
  RECENT_HISTORY_MAX_MESSAGES,
  parseGamePresetStorySettings,
  withoutPresetTokenLimits,
  type GamePresetStorySettings,
} from "@marinara-engine/shared";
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
  useState,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type ChangeEvent,
  type FC,
  type ReactNode,
} from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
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
  Upload,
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
  Regex,
  Pencil,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { HelpTooltip } from "../ui/HelpTooltip";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Select } from "../ui/Select";
import { applyTextareaQuoteFormat } from "../../lib/textarea-quotes";
import { api } from "../../lib/api-client";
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
import { EditorMoreMenu, EditorSaveButton } from "../ui/EditorHeader";
import { EditorSection, EditorShell } from "../ui/EditorShell";
import { EditorRevertButton, EditorSaveFailedBanner, EditorSaveStatus } from "../ui/EditorSaveState";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { GameStoryBoundariesFields } from "../game/GameStoryBoundariesFields";

// ── Tab definitions ──
const TABS = [
  {
    id: "overview",
    label: "Overview",
    icon: FileText,
    group: "This preset",
    keywordsKey: "editor.keywords.presetOverview",
  },
  {
    id: "parameters",
    label: "Parameters",
    icon: Settings2,
    group: "This preset",
    keywordsKey: "editor.keywords.presetParameters",
  },
  {
    id: "sections",
    label: "Sections",
    icon: Layers,
    group: "The prompt",
    keywordsKey: "editor.keywords.presetSections",
  },
  {
    id: "prompts",
    label: "Prompts",
    icon: MessageSquare,
    group: "The prompt",
    keywordsKey: "editor.keywords.presetPrompts",
  },
  { id: "regex", label: "Regex", icon: Regex, group: "Text rules", keywordsKey: "editor.keywords.presetRegex" },
] as const;
type TabId = (typeof TABS)[number]["id"];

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
  current_scene_summary: "Current Scene Summary",
  recalled_scenes: "Recalled Scenes",
  recalled_messages: "Recalled Scenes",
  memory_recall: "Memory Recall",
  // A locale key: `markerLabel` shows it through `localizeUi`.
  other_public_faces: "ui.presets.sectionstab.otherPublicFaces",
  id_macro_cards: "ID Macro Cards",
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
  const presetDetailId = useUIStore((s) => s.presetDetailId);
  const presetDetailInitialTab = useUIStore((s) => s.presetDetailInitialTab) as TabId | null;
  const closePresetDetail = useUIStore((s) => s.closePresetDetail);
  const activeChatId = useChatStore((s) => s.activeChatId);

  const { data, isLoading, refetch: refetchPreset } = usePresetFull(presetDetailId);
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
    activeTab,
    setActiveTab,
  );
  useEffect(() => {
    setActiveTab(presetDetailInitialTab ?? "overview");
  }, [presetDetailId, presetDetailInitialTab]);
  const [dirty, setDirty] = useState(false);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);

  // Covers Restore defaults from its confirmation to its reload: saves wait and the sections lock.
  const [restoring, setRestoring] = useState(false);
  // The sections a restore replaced but couldn't reload: their ids are gone, so they stay locked until new ones load.
  const [replacedSections, setReplacedSections] = useState<typeof data>();
  const sectionsLocked = restoring || (!!replacedSections && replacedSections === data);

  // Local editable state
  const [localName, setLocalName] = useState("");
  const [localDescription, setLocalDescription] = useState("");
  const [localWrapFormat, setLocalWrapFormat] = useState<WrapFormat>("xml");
  const [localAuthor, setLocalAuthor] = useState("");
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
  const applyPresetForm = useCallback((form: PresetFormFields) => {
    setLocalName(form.name);
    setLocalDescription(form.description);
    setLocalWrapFormat(form.wrapFormat);
    setLocalAuthor(form.author);
    setLocalConversationPrompt(form.conversationPrompt);
    setLocalGamePrompt(form.gamePrompt);
    setLocalGameStorySettings(form.gameStorySettings);
    setLocalParameters(form.parameters);
    setLocalScopedRegexMode(form.scopedRegexMode);
  }, []);
  const adoptPreset = useCallback(
    (preset: unknown) => {
      const form = presetFormFields(preset);
      applyPresetForm(form);
      loadedFormRef.current = form;
    },
    [applyPresetForm],
  );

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
      conversationPrompt: localConversationPrompt,
      gamePrompt: localGamePrompt,
      gameStorySettings: localGameStorySettings,
      parameters: localParameters,
      scopedRegexMode: localScopedRegexMode,
    };
    await updatePreset.mutateAsync({ id: presetDetailId, ...presetSavePatch(form, loadedFormRef.current) });
    loadedFormRef.current = form;
    if (editRevisionRef.current !== revision) return false;
    setDirty(false);
    return true;
  }, [
    presetDetailId,
    localName,
    localDescription,
    localWrapFormat,
    localAuthor,
    localConversationPrompt,
    localGamePrompt,
    localGameStorySettings,
    localParameters,
    localScopedRegexMode,
    restoring,
    updatePreset,
  ]);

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

  useEditorLeaveSave(`presetDetailId:${presetDetailId}`, dirty, handleSave, updatePreset.isPending || restoring);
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

  // Revert covers the preset's own header fields; sections and groups save on their own path.
  const revertCountRef = useRef(0);
  const revertForm = useCallback(() => {
    const form = loadedFormRef.current;
    if (!form) return;
    takenOverRef.current = null;
    revertCountRef.current += 1;
    editRevisionRef.current += 1;
    applyPresetForm(form);
    setDirty(false);
  }, [applyPresetForm]);
  // The hook counts a `false` result as a failed save. `handleSave` also resolves `false` when the user typed during
  // a successful save, which is not a failure.
  const saveForState = useCallback(async () => {
    const revision = editRevisionRef.current;
    const saved = await handleSave();
    if (saved === false && (!presetDetailId || editRevisionRef.current !== revision)) return undefined;
    return saved;
  }, [handleSave, presetDetailId]);
  const saveState = useEditorSaveState({
    itemId: presetDetailId,
    dirty,
    saving: updatePreset.isPending || restoring,
    save: saveForState,
    revert: revertForm,
  });
  const { requestSave } = saveState;
  const handleExportPreset = useCallback(async () => {
    if (!presetDetailId) return;
    if (dirty) {
      const shouldSave = await showConfirmDialog({
        title: localizeUi("ui.presets.preseteditor.saveBeforeExporting"),
        message: localizeUi("ui.presets.preseteditor.youHaveUnsavedPresetEditsSaveThemBeforeExporting"),
        confirmLabel: localizeUi("ui.presets.preseteditor.saveAndExport"),
      });
      if (!shouldSave) return;
      // Through the shared save state, so the header shows Saved or the failed banner like any other save.
      const saved = await requestSave();
      // `undefined` with edits still unsaved means another save was running; exporting now would leave them out.
      if (saved === false || (saved === undefined && dirtyRef.current)) {
        toast.error(localizeUi("ui.presets.preseteditor.couldNotSavePresetBeforeExport"));
        return;
      }
    }
    api.download(`/prompts/${presetDetailId}/export`);
  }, [dirty, requestSave, presetDetailId, localizeUi]);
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
    const reverts = revertCountRef.current;
    const fresh = await refetchPreset();
    if (useUIStore.getState().presetDetailId !== taken.presetId) return;
    // A Revert during the refetch discarded the held text too.
    if (revertCountRef.current !== reverts) return;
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

  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      <EditorShell
        sections={TABS}
        activeSection={activeTab}
        onSectionChange={scrollToSection}
        getSectionStatus={(id) => (id === "sections" ? orderedSections.length : null)}
        getSectionHead={(id) => {
          const help = {
            overview: localizeUi("presets.editor.help.overview"),
            parameters: isStockPreset ? undefined : localizeUi("generationParameters.preset.hint"),
            prompts: localizeUi("presets.editor.help.prompts"),
            regex: localizeUi("presets.editor.help.regex"),
            sections: undefined,
          }[id];
          return help ? { help } : undefined;
        }}
        banner={<EditorSaveFailedBanner state={saveState} />}
        contentRef={contentRef}
        contentInnerClassName="space-y-6"
        bodyOverlay={
          workingOffscreen && (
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
          )
        }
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
        actions={
          <>
            <EditorSaveStatus status={saveState.status} />
            <EditorRevertButton state={saveState} />
            <EditorSaveButton
              label={localizeUi("ui.noodle.noodlehome.save")}
              onClick={() => void saveState.requestSave()}
              disabled={!saveState.canSave || restoring}
            />
            <EditorMoreMenu
              items={[
                {
                  label: localizeUi("professorMari.handoff.ask"),
                  icon: <MessageCircleQuestion size="0.75rem" />,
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
                ...(restoring
                  ? []
                  : [
                      {
                        label: dirty
                          ? localizeUi("ui.presets.preseteditor.saveCurrentEditsBeforeExporting")
                          : localizeUi("ui.presets.preseteditor.exportPreset"),
                        icon: <Upload size="0.75rem" />,
                        onSelect: () => void handleExportPreset(),
                      },
                    ]),
                ...(isStockPreset && data.stockCustomized && !restoring && !updatePreset.isPending
                  ? [
                      {
                        label: localizeUi("presets.builtIn.restoreDefaults"),
                        icon: <RotateCcw size="0.75rem" />,
                        onSelect: () => void handleRestoreDefaults(),
                      },
                    ]
                  : []),
                ...(!isStockPreset
                  ? [
                      {
                        label: localizeUi("ui.panels.presetspanel.deletePreset"),
                        icon: <Trash2 size="0.75rem" />,
                        destructive: true,
                        onSelect: () => void handleDelete(),
                      },
                    ]
                  : []),
              ]}
            />
          </>
        }
      >
        <EditorSection id="overview">
          <MariFieldReviewProvider value={mariReview.value}>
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
          </MariFieldReviewProvider>
        </EditorSection>
        <EditorSection id="parameters">
          {isStockPreset ? (
            <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("presets.builtIn.parametersNote")}</p>
          ) : (
            <div className="mari-editor-card mari-editor-card--columns">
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
        </EditorSection>
        <EditorSection id="sections" inert={sectionsLocked}>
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
          />
        </EditorSection>
        <EditorSection id="prompts">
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
        </EditorSection>
        <EditorSection id="regex">
          <PresetRegexTab
            presetId={presetDetailId}
            mode={localScopedRegexMode}
            onModeChange={(mode) => {
              setLocalScopedRegexMode(mode);
              markDirty();
            }}
          />
        </EditorSection>
      </EditorShell>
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
    <div className="mari-editor-grid" data-preset-regex>
      <div className="mari-editor-card">
        <div className="mari-editor-label flex flex-wrap items-center justify-between gap-3">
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
        <p className="mari-editor-hint">{t("presets.regex.defaultHelp")}</p>
      </div>
      <div className="mari-editor-card">
        <h3 className="mari-editor-card-title">{t("ui.characters.characterregexsection.regexScripts")}</h3>
        <p className="mari-editor-hint">{t("presets.regex.linkedHelp")}</p>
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
    <div className="mari-editor-stack">
      <div className="mari-editor-grid mari-editor-grid--fields">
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
      </div>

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

      <div className="mari-editor-grid">
        <PresetPictureField preset={preset} />
        <FieldGroup
          label={localizeUi("ui.presets.overviewtab.wrapFormat")}
          help={localizeUi("ui.presets.overviewtab.controlsHowPromptSectionsAreFormattedWhenSentTo")}
        >
          <div className="flex flex-wrap gap-2">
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
      </div>

      <div className="mari-editor-grid mari-editor-grid--fields">
        <StatCard label={localizeUi("editor.tabs.sections")} value={sectionCount} />
        <StatCard label={localizeUi("ui.presets.overviewtab.groups")} value={groupCount} />
      </div>
    </div>
  );
}

function PresetPictureField({ preset }: { preset: PromptPreset }) {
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
    <div className="mari-editor-stack">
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
    </div>
  );
}

// ═══════════════════════════════════════════════
//  Sections Tab (with drag-reorder, groups management, choice editing)
// ═══════════════════════════════════════════════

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
}: {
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
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [showAddMenu, setShowAddMenu] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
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
    if (type === "other_public_faces") return localizeUi("ui.presets.sectionstab.otherPublicFaces");
    if (type === "current_wardrobe") return localizeUi("ui.presets.sectionstab.currentWardrobe");
    if (type === "recent_history") return localizeUi("ui.presets.sectionstab.recentHistory");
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

  useEffect(() => {
    if (!showAddMenu) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && addMenuRef.current?.contains(target)) return;
      setShowAddMenu(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Claimed, so the Chat Settings window around the quick editor stays open.
      event.preventDefault();
      setShowAddMenu(false);
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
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

  const toggleExpanded = (id: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
    onCreateGroup.mutate({ presetId, name: "New Group" });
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
    onReorderSections.mutate({ presetId, sectionIds });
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
        name: `${section.name ?? "Prompt Block"} Copy`,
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
        setExpandedSections((prev) => new Set(prev).add(created.id));
      }
      toast.success(localizeUi("ui.presets.sectionstab.duplicatedValue1", { value1: section.name }));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.presets.sectionstab.failedToDuplicatePromptBlock"),
      );
    }
  };

  return (
    <>
      {/* ── Toolbar ── */}
      <div
        className={cn(
          "mari-editor-toolbar flex flex-wrap items-center",
          compact ? "gap-1.5 px-1 pb-2 pt-1.5" : "gap-2 p-2",
        )}
      >
        <HelpTooltip
          text={localizeUi("ui.presets.sectionstab.everythingWeSendToAModelIsJustText")}
          side="right"
          buttonClassName={compact ? "p-1" : undefined}
        />
        <div ref={addMenuRef} className="relative">
          <button
            onClick={() => setShowAddMenu(!showAddMenu)}
            className="mari-editor-action mari-editor-action--primary inline-flex"
          >
            <Plus size="0.8125rem" /> {localizeUi("ui.presets.sectionstab.addSection")}
          </button>
          {showAddMenu && (
            <div className="mari-editor-panel absolute left-0 top-full z-50 mt-1 max-h-80 w-56 overflow-y-auto p-1 shadow-xl">
              <button
                onClick={() => handleAddSection()}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]"
              >
                <MessageSquare size="0.8125rem" /> {localizeUi("ui.presets.sectionstab.promptBlock")}
              </button>
              <div className="my-1 border-t border-[var(--border)]" />
              <p className="px-3 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.presets.sectionstab.markers")}
              </p>
              {(Object.keys(MARKER_LABELS) as MarkerType[])
                .filter((t) => t !== "agent_data" && t !== "recalled_messages")
                .map((type) => (
                  <button
                    key={type}
                    onClick={() => handleAddSection({ isMarker: true, markerType: type })}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]"
                  >
                    <Layers size="0.8125rem" className="mari-chrome-accent-icon mari-accent-animated" />{" "}
                    {markerLabel(type)}
                  </button>
                ))}
              {injectableAgents.length > 0 && (
                <>
                  <div className="my-1 border-t border-[var(--border)]" />
                  <p className="px-3 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.presets.sectionstab.agentSections")}
                  </p>
                  {injectableAgents.map((agent) => (
                    <button
                      key={agent.id}
                      onClick={() => handleAddSection({ agentType: agent.type, agentName: agent.name })}
                      className="flex w-full items-center justify-start gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]"
                    >
                      <Sparkles size="0.8125rem" className="mari-chrome-accent-icon mari-accent-animated" />{" "}
                      {agent.name} {localizeUi("ui.presets.sectionstab.agent")}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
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
            "mari-editor-chip ml-auto shrink-0 whitespace-nowrap px-2 py-1 tabular-nums",
            compact ? "text-[0.625rem] max-sm:basis-full max-sm:whitespace-normal max-sm:px-1.5" : "text-[0.6875rem]",
          )}
          title={localizeUi("ui.presets.sectionstab.enabledStaticPresetValue1TokensDescription")}
        >
          {localizeUi("ui.presets.sectionstab.enabledStaticPresetValue1Tokens", {
            value1: enabledStaticTokens.toLocaleString(),
          })}
        </span>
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

      {/* ── Section list with drag & drop ── */}
      <div
        ref={containerRef}
        data-preset-section-root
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
                  compact && "max-sm:gap-x-1.5 max-sm:gap-y-1 max-sm:text-[0.6875rem]",
                )}
              >
                <label className={cn("text-[var(--muted-foreground)]", compact && "max-sm:text-[0.625rem]")}>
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
                      "max-sm:h-7 max-sm:min-w-0 max-sm:max-w-[12rem] max-sm:px-1.5 max-sm:py-1 max-sm:text-[0.6875rem]",
                  )}
                  options={[
                    { value: "ordered", label: localizeUi("ui.presets.sectionstab.orderedInSequence") },
                    { value: "depth", label: localizeUi("ui.presets.sectionstab.depthFromEndOfChat") },
                  ]}
                />
                {section.injectionPosition === "depth" && (
                  <>
                    <label className={cn("text-[var(--muted-foreground)]", compact && "max-sm:text-[0.625rem]")}>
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
                        compact && "max-sm:h-7 max-sm:w-12 max-sm:px-1.5 max-sm:text-[0.6875rem]",
                      )}
                    />
                    <span
                      className={cn(
                        "text-[var(--muted-foreground)]",
                        compact && "max-sm:basis-full max-sm:text-[0.5625rem]",
                      )}
                    >
                      {localizeUi("ui.presets.sectionstab.zeroMeansAfterLastMessage")}
                    </span>
                  </>
                )}
              </div>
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
                  draggable={dragReady === idx}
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
                  <div className={cn("flex min-w-0 items-center", compact ? "gap-1.5 px-2 py-2" : "gap-2 px-3 py-2.5")}>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <div
                        className="cursor-grab rounded p-0.5 hover:bg-[var(--accent)] active:cursor-grabbing"
                        title={localizeUi("ui.presets.sectionstab.dragToReorder")}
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
                      <button
                        type="button"
                        onClick={() => moveSectionByOffset(idx, -1)}
                        disabled={idx === 0 || onReorderSections.isPending}
                        className="rounded p-0.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-30"
                        title={localizeUi("ui.presets.sectionstab.moveUp")}
                        aria-label={localizeUi("ui.presets.sectionstab.moveValue1Up", { value1: section.name })}
                      >
                        <ArrowUp size="0.75rem" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSectionByOffset(idx, 1)}
                        disabled={idx === sections.length - 1 || onReorderSections.isPending}
                        className="rounded p-0.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-30"
                        title={localizeUi("ui.presets.sectionstab.moveDown")}
                        aria-label={localizeUi("ui.presets.sectionstab.moveValue1Down", { value1: section.name })}
                      >
                        <ArrowDown size="0.75rem" />
                      </button>
                    </div>
                    <button
                      data-preset-section-toggle
                      onClick={() => toggleExpanded(section.id)}
                      className="shrink-0 rounded p-0.5 hover:bg-[var(--accent)]"
                    >
                      {isExpanded ? (
                        <ChevronDown size="0.875rem" className="text-[var(--muted-foreground)]" />
                      ) : (
                        <ChevronRight size="0.875rem" className="text-[var(--muted-foreground)]" />
                      )}
                    </button>
                    <RoleIcon size="0.875rem" className={cn("shrink-0", ROLE_COLORS[role])} />
                    <span
                      className={cn(
                        "min-w-0 flex-1 cursor-pointer truncate font-medium",
                        compact ? "text-xs" : "text-sm",
                      )}
                      onClick={() => toggleExpanded(section.id)}
                    >
                      {markerConfig?.type === "recalled_messages" && section.name === "Recalled Messages"
                        ? markerLabel("recalled_scenes")
                        : section.name}
                    </span>

                    {isMarker && (
                      <span
                        data-preset-marker-badge
                        className={cn(
                          "mari-chrome-accent-surface mari-accent-animated shrink-0 rounded px-1.5 py-0.5 text-[0.5625rem] font-medium",
                          compact && "max-sm:hidden",
                        )}
                      >
                        {localizeUi("ui.presets.sectionstab.marker")}
                      </span>
                    )}
                    {group && (
                      <span
                        data-preset-section-group-badge
                        className={cn(
                          "mari-editor-chip shrink-0 whitespace-nowrap px-1.5 py-0.5 text-[0.5625rem]",
                          compact && "max-sm:hidden",
                        )}
                      >
                        {group.name}
                      </span>
                    )}
                    <span className="hidden shrink-0 text-[0.625rem] text-[var(--muted-foreground)] sm:inline">
                      {role}
                    </span>

                    {/* Rough cost of this section's own text. Markers are assembled per chat, so they say so
                        instead of showing a misleading zero; a disabled section keeps its count, struck through
                        to show it is left out of the header total. On a phone the count alone is shown, so the
                        section's name keeps room (#8993); screen readers still hear "tokens". */}
                    <span
                      data-preset-section-tokens
                      className={cn(
                        "shrink-0 whitespace-nowrap tabular-nums text-[var(--muted-foreground)]",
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
                          <span aria-hidden="true" className="sm:hidden">
                            {localizeUi("ui.presets.sectionstab.tokenEstimateShort", {
                              tokens: sectionTokens.toLocaleString(),
                            })}
                          </span>
                          <span className="max-sm:sr-only">{formatEstimatedTokens(sectionTokens, localizeUi)}</span>
                        </>
                      )}
                    </span>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => void duplicateSection(section, idx)}
                        disabled={onCreateSection.isPending || onReorderSections.isPending}
                        className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-30"
                        title={localizeUi("ui.presets.sectionstab.duplicate")}
                        aria-label={localizeUi("ui.presets.sectionstab.duplicateValue1", { value1: section.name })}
                      >
                        <Copy size="0.75rem" />
                      </button>
                      <button
                        onClick={() =>
                          onUpdateSection.mutate({
                            presetId,
                            sectionId: section.id,
                            enabled: !isEnabled,
                          })
                        }
                        className="rounded-lg p-1 hover:bg-[var(--accent)]"
                        title={
                          isEnabled
                            ? localizeUi("ui.presets.sectionstab.disable")
                            : localizeUi("ui.presets.sectionstab.enable")
                        }
                      >
                        {isEnabled ? (
                          <Eye size="0.75rem" className="text-green-400" />
                        ) : (
                          <EyeOff size="0.75rem" className="text-[var(--muted-foreground)]" />
                        )}
                      </button>
                      <button
                        onClick={async () => {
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
                        }}
                        className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                        title={localizeUi("lorebook.editor.batch.delete")}
                      >
                        <Trash2 size="0.75rem" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded content */}
                  {isExpanded && (
                    <div
                      className={cn(
                        "space-y-3 border-t border-[var(--marinara-editor-divider)] px-3 py-3",
                        compact && "max-sm:space-y-2 max-sm:px-2 max-sm:py-2",
                      )}
                    >
                      {/* Name & Role */}
                      <div className={cn("flex gap-2", compact && "flex-col max-sm:gap-1.5")}>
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
                              "max-sm:h-7 max-sm:w-fit max-sm:max-w-full max-sm:self-start max-sm:px-1.5 max-sm:py-1 max-sm:text-[0.6875rem]",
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
                                  compact && "max-sm:p-2 max-sm:text-[0.6875rem]",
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
                                compact && "max-sm:p-2 max-sm:text-[0.6875rem]",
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
                                          : mc.type === "other_public_faces"
                                            ? localizeUi("ui.presets.sectionstab.otherPublicFacesDescription")
                                            : mc.type === "recent_history"
                                              ? localizeUi("ui.presets.sectionstab.recentHistoryDescription")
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
                          compact && "max-sm:flex-wrap max-sm:gap-1.5 max-sm:text-[0.6875rem]",
                        )}
                      >
                        <label className={cn("text-[var(--muted-foreground)]", compact && "max-sm:text-[0.625rem]")}>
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
                              "max-sm:h-7 max-sm:min-w-0 max-sm:max-w-[12rem] max-sm:px-1.5 max-sm:py-1 max-sm:text-[0.6875rem]",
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
                              compact && "max-sm:basis-full max-sm:text-[0.5625rem]",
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
                    </div>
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
      />
    </>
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
      className="mari-editor-field flex-1 px-2.5 py-1.5 text-xs"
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
    <div className="mari-editor-card" data-mari-field={mariField}>
      <label className="mari-editor-label flex items-center gap-1.5">
        {label}
        {help && <HelpTooltip text={help} />}
      </label>
      {children}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="mari-editor-card items-center">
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
