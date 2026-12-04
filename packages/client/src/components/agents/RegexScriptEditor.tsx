// ──────────────────────────────────────────────
// Full-Page Regex Script Editor
// ──────────────────────────────────────────────
import { useState, useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useUIStore } from "../../stores/ui.store";
import { showConfirmDialog } from "../../lib/app-dialogs";
import {
  useRegexScripts,
  useUpdateRegexScript,
  useCreateRegexScript,
  useDeleteRegexScript,
  type RegexScriptRow,
} from "../../hooks/use-regex-scripts";
import { usePresets } from "../../hooks/use-presets";
import { AlertCircle, X, Trash2, Info, Regex, Play, Plus, Minus, Users, FileText, Upload } from "lucide-react";
import { cn } from "../../lib/utils";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { ApiError } from "../../lib/api-client";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Select } from "../ui/Select";
import { CharacterSelect } from "../characters/CharacterSelect";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import {
  applyRegexScriptReplacement,
  type RegexTrimScope,
  formatTextQuotes,
  isPatternSafe,
  resolveRegexPatternLiteralMacros,
  resolveMacros,
  type MacroContext,
  type RegexPlacement,
  type RegexApplyMode,
} from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { EditorHeaderAction, EditorSaveButton } from "../ui/EditorHeader";
import { EditorShell } from "../ui/EditorShell";
import { EditorRevertButton, EditorSaveFailedBanner, EditorSaveStatus } from "../ui/EditorSaveState";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useEditorSections } from "../../hooks/use-editor-sections";

// ═══════════════════════════════════════════════
//  Placement metadata
// ═══════════════════════════════════════════════
const PLACEMENT_META: Record<RegexPlacement, { label: string; description: string }> = {
  ai_output: {
    label: "ui.agents.regexscripteditor.placementAiOutput",
    description: "ui.agents.regexscripteditor.placementAiOutputHint",
  },
  user_input: {
    label: "ui.agents.regexscripteditor.placementUserInput",
    description: "ui.agents.regexscripteditor.placementUserInputHint",
  },
};

const REGEX_FIELD_ICON_CLASS = "mari-chrome-accent-icon mari-accent-animated";
const REGEX_ACTIVE_OPTION_CLASS =
  "mari-chrome-accent-surface mari-accent-animated ring-[var(--marinara-chat-chrome-button-border-active)]";
const APPLY_MODE_META: Record<RegexApplyMode, { label: string; description: string }> = {
  display: {
    label: "ui.agents.regexscripteditor.applyModeDisplay",
    description: "ui.agents.regexscripteditor.applyModeDisplayHint",
  },
  prompt: {
    label: "ui.agents.regexscripteditor.applyModePrompt",
    description: "ui.agents.regexscripteditor.applyModePromptHint",
  },
  both: {
    label: "ui.agents.regexscripteditor.applyModeBoth",
    description: "ui.agents.regexscripteditor.applyModeBothHint",
  },
};

function deriveRegexApplyMode(
  row: Pick<RegexScriptRow, "applyMode" | "promptOnly"> | null | undefined,
): RegexApplyMode {
  if (row?.applyMode === "prompt" || row?.applyMode === "display" || row?.applyMode === "both") {
    return row.applyMode;
  }
  return row?.promptOnly === "true" ? "prompt" : "display";
}

function createLiveTestMacroContext(input: string): MacroContext {
  return {
    user: "User",
    char: "Character",
    characters: ["Character"],
    variables: {},
    lastInput: input || "Sample input",
    characterFields: {
      description: "Character description",
      personality: "Character personality",
      backstory: "Character backstory",
      appearance: "Character appearance",
      scenario: "Character scenario",
      example: "Character example",
    },
    personaFields: {
      description: "Persona description",
      personality: "Persona personality",
      backstory: "Persona backstory",
      appearance: "Persona appearance",
      scenario: "Persona scenario",
    },
  };
}

function resolveLiveTestMacros(value: string, context: MacroContext): string {
  return resolveMacros(value, context, { trimResult: false });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string" && entry !== "");
  if (typeof value !== "string") return [];
  try {
    return parseStringArray(JSON.parse(value) as unknown);
  } catch {
    return [];
  }
}

function formatValidationIssue(issue: unknown): string | null {
  if (!isRecord(issue)) return null;
  const message = typeof issue.message === "string" ? issue.message : null;
  if (!message) return null;
  const path = Array.isArray(issue.path)
    ? issue.path.filter((part) => typeof part === "string" || typeof part === "number").join(".")
    : typeof issue.path === "string"
      ? issue.path
      : "";
  return path ? `${path}: ${message}` : message;
}

function describeRegexEditorError(error: unknown): string {
  if (error instanceof ApiError && isRecord(error.payload)) {
    const details = error.payload.details ?? error.payload.issues;
    if (Array.isArray(details)) {
      const messages = details.map(formatValidationIssue).filter((message): message is string => !!message);
      if (messages.length > 0) return messages.slice(0, 3).join("; ");
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return "Failed to save regex script";
}

function ScopeTargetPicker({
  icon,
  options,
  selectedIds,
  addLabel,
  emptyLabel,
  removeLabel,
  onAdd,
  onRemove,
}: {
  icon: ReactNode;
  options: Array<{ id: string; name: string }>;
  selectedIds: string[];
  addLabel: string;
  emptyLabel: string;
  removeLabel: (name: string) => string;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const selected = selectedIds.map((id) => options.find((option) => option.id === id) ?? { id, name: id });
  const available = options.filter((option) => !selectedIds.includes(option.id));

  return (
    <div className="mt-3 space-y-2">
      {selected.map((option) => (
        <div key={option.id} className="mari-editor-panel mari-editor-panel--soft flex items-center gap-2.5 px-3 py-2">
          <span className={REGEX_FIELD_ICON_CLASS}>{icon}</span>
          <span className="min-w-0 flex-1 truncate text-xs">{option.name}</span>
          <button
            type="button"
            onClick={() => onRemove(option.id)}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)]"
            aria-label={removeLabel(option.name)}
            title={removeLabel(option.name)}
          >
            <X size="0.75rem" />
          </button>
        </div>
      ))}
      <Select
        label={addLabel}
        value={null}
        placeholder={available.length > 0 ? addLabel : emptyLabel}
        disabled={available.length === 0}
        onChange={onAdd}
        className="w-full rounded-xl bg-[var(--background)] px-3 py-2 text-xs ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:opacity-60"
        options={available.map((option) => ({ value: option.id, label: option.name }))}
      />
    </div>
  );
}

// The editor has one section, so the shell shows no side panel.
const SECTIONS = [{ id: "script", label: "Script", icon: Regex }] as const;
const keepSection = () => {};

// ═══════════════════════════════════════════════
//  Main Editor
// ═══════════════════════════════════════════════
export function RegexScriptEditor() {
  const { t: localizeUi } = useUiTranslation();
  const regexDetailId = useUIStore((s) => s.regexDetailId);
  const regexDetailDefaultCharacterIds = useUIStore((s) => s.regexDetailDefaultCharacterIds);
  const regexDetailDefaultPresetIds = useUIStore((s) => s.regexDetailDefaultPresetIds);
  const regexDetailReturn = useUIStore((s) => s.regexDetailReturn);
  const closeRegexDetail = useUIStore((s) => s.closeRegexDetail);
  const openRegexDetail = useUIStore((s) => s.openRegexDetail);
  const quoteFormat = useUIStore((s) => s.quoteFormat);

  const { data: regexScripts } = useRegexScripts();
  const { data: promptPresets } = usePresets();
  const updateScript = useUpdateRegexScript();
  const createScript = useCreateRegexScript();
  const deleteScript = useDeleteRegexScript();

  const isNew = regexDetailId === "__new__";

  // Find existing DB row
  const dbRow = useMemo(() => {
    if (!regexDetailId || isNew || !regexScripts) return null;
    return (regexScripts as RegexScriptRow[]).find((r) => r.id === regexDetailId) ?? null;
  }, [regexDetailId, isNew, regexScripts]);

  // ── Local editable state ──
  const [localName, setLocalName] = useState("");
  const [localEnabled, setLocalEnabled] = useState(true);
  const [localFindRegex, setLocalFindRegex] = useState("");
  const [localReplaceString, setLocalReplaceString] = useState("");
  const [localTrimStrings, setLocalTrimStrings] = useState<string[]>([]);
  const [localTrimScope, setLocalTrimScope] = useState<RegexTrimScope>("result");
  const [localPlacement, setLocalPlacement] = useState<RegexPlacement[]>(["ai_output"]);
  const [localFlags, setLocalFlags] = useState("gi");
  const [localApplyMode, setLocalApplyMode] = useState<RegexApplyMode>("display");
  const [localCharacterScopeEnabled, setLocalCharacterScopeEnabled] = useState(false);
  const [localTargetCharacterIds, setLocalTargetCharacterIds] = useState<string[]>([]);
  const [localPromptPresetScopeEnabled, setLocalPromptPresetScopeEnabled] = useState(false);
  const [localTargetPromptPresetIds, setLocalTargetPromptPresetIds] = useState<string[]>([]);
  const [localOrder, setLocalOrder] = useState(0);
  const [localMinDepth, setLocalMinDepth] = useState<number | null>(null);
  const [localMaxDepth, setLocalMaxDepth] = useState<number | null>(null);

  const [dirty, setDirty] = useState(false);
  const editRevision = useRef(0);
  const loadedItemId = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  useEffect(() => {
    dirtyRef.current = dirty;
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // ── Test area ──
  const [testInput, setTestInput] = useState("");

  const promptPresetOptions = useMemo(
    () =>
      (promptPresets ?? [])
        .map((preset) => ({ id: preset.id, name: preset.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [promptPresets],
  );

  // Puts the form on the saved row (or the new-script defaults). Revert uses it too, so it always reads the row as
  // it is now, not a copy from an earlier load. `withNavigationPresets` adds the preset targets navigation supplied.
  const loadForm = useCallback(
    (withNavigationPresets: boolean) => {
      const presetIds = withNavigationPresets ? (regexDetailDefaultPresetIds ?? []) : [];
      if (dbRow) {
        setLocalName(dbRow.name);
        setLocalEnabled(dbRow.enabled === "true");
        setLocalFindRegex(dbRow.findRegex);
        setLocalReplaceString(dbRow.replaceString);
        try {
          setLocalTrimStrings(JSON.parse(dbRow.trimStrings));
        } catch {
          setLocalTrimStrings([]);
        }
        setLocalTrimScope(dbRow.trimScope === "match" ? "match" : "result");
        try {
          setLocalPlacement(JSON.parse(dbRow.placement));
        } catch {
          setLocalPlacement(["ai_output"]);
        }
        setLocalFlags(dbRow.flags);
        setLocalApplyMode(deriveRegexApplyMode(dbRow));
        const targetCharacterIds = parseStringArray(dbRow.targetCharacterIds);
        setLocalTargetCharacterIds(targetCharacterIds);
        setLocalCharacterScopeEnabled(targetCharacterIds.length > 0);
        const targetPromptPresetIds = parseStringArray(dbRow.targetPromptPresetIds);
        const presetScope = [...new Set([...targetPromptPresetIds, ...presetIds])];
        setLocalTargetPromptPresetIds(presetScope);
        setLocalPromptPresetScopeEnabled(presetScope.length > 0);
        setLocalOrder(dbRow.order);
        setLocalMinDepth(dbRow.minDepth);
        setLocalMaxDepth(dbRow.maxDepth);
      } else {
        // New script defaults
        setLocalName("New Regex Script");
        setLocalEnabled(true);
        setLocalFindRegex("");
        setLocalReplaceString("");
        setLocalTrimStrings([]);
        setLocalTrimScope("result");
        setLocalPlacement(["ai_output"]);
        setLocalFlags("gi");
        setLocalApplyMode("display");
        // Pre-scope when opened from a character's scoped-regex manager.
        const defaultScope = regexDetailDefaultCharacterIds ?? [];
        setLocalTargetCharacterIds(defaultScope);
        setLocalCharacterScopeEnabled(defaultScope.length > 0);
        setLocalTargetPromptPresetIds(presetIds);
        setLocalPromptPresetScopeEnabled(presetIds.length > 0);
        setLocalOrder(0);
        setLocalMinDepth(null);
        setLocalMaxDepth(null);
      }
    },
    [dbRow, regexDetailDefaultCharacterIds, regexDetailDefaultPresetIds],
  );

  // Populate from DB row or defaults for new
  useEffect(() => {
    if (!regexDetailId) return;
    // A save refetch updates the baseline without replacing edits made while it was in flight.
    if (loadedItemId.current === regexDetailId && dirtyRef.current) return;
    loadedItemId.current = regexDetailId;
    loadForm(true);
    setDirty(
      !!dbRow &&
        (regexDetailDefaultPresetIds ?? []).some((id) => !parseStringArray(dbRow.targetPromptPresetIds).includes(id)),
    );
    setSaveError(null);
    setTestInput("");
  }, [regexDetailId, dbRow, regexDetailDefaultPresetIds, loadForm]);

  // Regex validity check
  const regexError = useMemo(() => {
    if (!localFindRegex) return null;
    try {
      const macroContext = createLiveTestMacroContext(testInput);
      const findRegex = resolveRegexPatternLiteralMacros(localFindRegex, (value) =>
        resolveLiveTestMacros(value, macroContext),
      );
      if (!findRegex) return null;
      if (!isPatternSafe(findRegex)) {
        return "Regex pattern is unsafe: avoid nested quantifiers, ambiguous quantified alternatives, and oversized patterns.";
      }
      new RegExp(findRegex, localFlags);
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }, [localFindRegex, localFlags, testInput]);

  const unchangedUnsafePattern =
    !!dbRow && dbRow.findRegex === localFindRegex && regexError?.startsWith("Regex pattern is unsafe:") === true;
  const blockingRegexError = unchangedUnsafePattern ? null : regexError;
  const depthRangeError =
    localMinDepth != null && localMaxDepth != null && localMinDepth > localMaxDepth
      ? "Minimum depth cannot be greater than maximum depth."
      : null;

  // Test result
  const testResult = useMemo(() => {
    if (!testInput || !localFindRegex || regexError) return testInput;
    try {
      const macroContext = createLiveTestMacroContext(testInput);
      const resolveTestMacros = (value: string) => resolveLiveTestMacros(value, macroContext);
      const findRegex = resolveRegexPatternLiteralMacros(localFindRegex, resolveTestMacros);
      if (!findRegex) return testInput;
      const re = new RegExp(findRegex, localFlags);
      const result = applyRegexScriptReplacement(testInput, re, localReplaceString, {
        trimStrings: localTrimStrings,
        trimScope: localTrimScope,
        resolve: resolveTestMacros,
      });
      return formatTextQuotes(result, quoteFormat);
    } catch {
      return testInput;
    }
  }, [
    testInput,
    localFindRegex,
    localReplaceString,
    localFlags,
    localTrimStrings,
    localTrimScope,
    quoteFormat,
    regexError,
  ]);

  const trimScopeHint = localizeUi(
    localTrimScope === "match"
      ? "ui.agents.regexscripteditor.trimFromMatchHint"
      : "ui.agents.regexscripteditor.trimFromResultHint",
  );

  const handleClose = useCallback(() => {
    if (dirty) {
      setShowUnsavedWarning(true);
      return;
    }
    closeRegexDetail();
  }, [dirty, closeRegexDetail]);

  // Resolves `false` for every way it did not save, so the save state can show the failure.
  const handleSave = useCallback(async (): Promise<boolean | string | void> => {
    if (!regexDetailId) return false;
    const revision = editRevision.current;
    setSaveError(null);
    if (localCharacterScopeEnabled && localTargetCharacterIds.length === 0) {
      setSaveError(localizeUi("ui.agents.regexscripteditor.chooseAtLeastOneCharacter"));
      return false;
    }
    if (localPromptPresetScopeEnabled && localTargetPromptPresetIds.length === 0) {
      setSaveError(localizeUi("ui.agents.regexscripteditor.chooseAtLeastOnePromptPreset"));
      return false;
    }
    if (blockingRegexError) {
      setSaveError(blockingRegexError);
      return false;
    }
    if (depthRangeError) {
      setSaveError(depthRangeError);
      return false;
    }

    const payload: Record<string, unknown> = {
      name: localName,
      enabled: localEnabled,
      findRegex: localFindRegex,
      replaceString: localReplaceString,
      trimStrings: localTrimStrings,
      trimScope: localTrimScope,
      placement: localPlacement,
      flags: localFlags,
      promptOnly: localApplyMode === "prompt",
      applyMode: localApplyMode,
      targetCharacterIds: localCharacterScopeEnabled ? localTargetCharacterIds : [],
      targetPromptPresetIds: localPromptPresetScopeEnabled ? localTargetPromptPresetIds : [],
      minDepth: localMinDepth,
      maxDepth: localMaxDepth,
    };
    if (dbRow || localOrder !== 0) payload.order = localOrder;

    try {
      let savedId = regexDetailId;
      if (dbRow) {
        const updatePayload = { ...payload };
        if (dbRow.findRegex === localFindRegex) delete updatePayload.findRegex;
        await updateScript.mutateAsync({ id: dbRow.id, ...updatePayload });
        // Preset targets supplied by navigation are a one-shot draft, not a permanent constraint.
        if (useUIStore.getState().regexDetailId === dbRow.id) {
          useUIStore.setState({ regexDetailDefaultPresetIds: null });
        }
      } else {
        const created = (await createScript.mutateAsync(payload)) as RegexScriptRow | undefined;
        if (created?.id) {
          savedId = created.id;
          loadedItemId.current = created.id;
          // Preserve the return target (e.g. back to the character card) across the post-save re-open.
          openRegexDetail(created.id, regexDetailReturn ? { returnTo: regexDetailReturn } : undefined);
        }
      }
      if (editRevision.current !== revision) return;
      setDirty(false);
      return dbRow ? true : savedId;
    } catch (err) {
      setSaveError(describeRegexEditorError(err));
      return false;
    }
  }, [
    regexDetailId,
    localName,
    localEnabled,
    localFindRegex,
    localReplaceString,
    localTrimStrings,
    localTrimScope,
    localPlacement,
    localFlags,
    localApplyMode,
    localCharacterScopeEnabled,
    localTargetCharacterIds,
    localPromptPresetScopeEnabled,
    localTargetPromptPresetIds,
    localOrder,
    localMinDepth,
    localMaxDepth,
    blockingRegexError,
    depthRangeError,
    dbRow,
    updateScript,
    createScript,
    openRegexDetail,
    regexDetailReturn,
    localizeUi,
  ]);

  const markDirty = useCallback(() => {
    editRevision.current += 1;
    setDirty(true);
  }, []);

  // Back to the saved row. On a saved row the preset targets navigation supplied were an unsaved draft too, so they
  // go with it. A new script keeps them: they are part of the clean state it opened with.
  const revertForm = useCallback(() => {
    if (dbRow && useUIStore.getState().regexDetailId === regexDetailId)
      useUIStore.setState({ regexDetailDefaultPresetIds: null });
    loadForm(!dbRow);
    setDirty(false);
    setSaveError(null);
  }, [dbRow, loadForm, regexDetailId]);
  const saveState = useEditorSaveState({
    itemId: regexDetailId,
    dirty,
    saving: updateScript.isPending || createScript.isPending,
    save: handleSave,
    revert: revertForm,
  });
  const { contentRef } = useEditorSections(
    regexDetailId,
    !!regexDetailId && (isNew || !!dbRow),
    "script",
    "script",
    keepSection,
  );

  const handleDelete = async () => {
    if (!dbRow) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.agents.regexscripteditor.deleteRegexScript_d694998"),
        message: localizeUi("dialog.delete.namedPermanent", {
          name: dbRow.name,
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    await deleteScript.mutateAsync(dbRow.id);
    closeRegexDetail();
  };

  const togglePlacement = (p: RegexPlacement) => {
    setLocalPlacement((prev) => {
      const has = prev.includes(p);
      if (has && prev.length <= 1) return prev; // Must have at least one
      return has ? prev.filter((x) => x !== p) : [...prev, p];
    });
    markDirty();
  };

  const handleExport = () => {
    downloadJsonFile(
      {
        kind: "marinara.regex-script",
        version: 1,
        exportedAt: new Date().toISOString(),
        name: localName,
        enabled: localEnabled,
        findRegex: localFindRegex,
        replaceString: localReplaceString,
        trimStrings: localTrimStrings,
        trimScope: localTrimScope,
        placement: localPlacement,
        flags: localFlags,
        promptOnly: localApplyMode === "prompt",
        applyMode: localApplyMode,
        targetCharacterIds: localCharacterScopeEnabled ? localTargetCharacterIds : [],
        targetPromptPresetIds: localPromptPresetScopeEnabled ? localTargetPromptPresetIds : [],
        order: localOrder,
        minDepth: localMinDepth,
        maxDepth: localMaxDepth,
      },
      `${sanitizeExportFilenamePart(localName, "regex-script")}.json`,
    );
  };

  // ── Loading / not found ──
  if (!regexDetailId || (!dbRow && !isNew)) {
    return (
      <div className="mari-editor-shell flex flex-1 items-center justify-center">
        <p className="mari-editor-empty px-4 py-3 text-sm">
          {localizeUi("ui.agents.regexscripteditor.regexScriptNotFound")}
        </p>
      </div>
    );
  }

  const characterScopeError =
    localCharacterScopeEnabled && localTargetCharacterIds.length === 0
      ? localizeUi("ui.agents.regexscripteditor.chooseAtLeastOneCharacter")
      : null;
  const promptPresetScopeError =
    localPromptPresetScopeEnabled && localTargetPromptPresetIds.length === 0
      ? localizeUi("ui.agents.regexscripteditor.chooseAtLeastOnePromptPreset")
      : null;

  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      <EditorShell
        sections={SECTIONS}
        activeSection="script"
        onSectionChange={keepSection}
        contentRef={contentRef}
        banner={
          <>
            <EditorSaveFailedBanner state={saveState} message={saveError} />
            {/* Unsaved warning */}
            {showUnsavedWarning && (
              <div className="flex items-center justify-between bg-amber-500/10 px-4 py-2 text-xs text-amber-400">
                <span>{localizeUi("ui.agents.agenteditor.youHaveUnsavedChanges")}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowUnsavedWarning(false)}
                    className="rounded-lg px-3 py-1 hover:bg-[var(--accent)]"
                  >
                    {localizeUi("ui.agents.agenteditor.keepEditing")}
                  </button>
                  <button
                    onClick={() => closeRegexDetail()}
                    className="rounded-lg px-3 py-1 text-[var(--destructive)] hover:bg-[var(--destructive)]/15"
                  >
                    {localizeUi("ui.agents.agenteditor.discard")}
                  </button>
                  <button
                    onClick={async () => {
                      // Only a finished save closes the editor; a failed one keeps the draft and shows the banner.
                      if ((await saveState.requestSave()) === true) closeRegexDetail();
                      else setShowUnsavedWarning(false);
                    }}
                    className="rounded-lg bg-[var(--marinara-app-accent-static)]/20 px-3 py-1 text-[var(--marinara-app-accent-static)] hover:bg-[var(--marinara-app-accent-static)]/30"
                  >
                    {localizeUi("ui.agents.agenteditor.saveClose")}
                  </button>
                </div>
              </div>
            )}
          </>
        }
        onBack={handleClose}
        icon={<Regex size="1.125rem" className="max-md:!h-[0.875rem] max-md:!w-[0.875rem]" />}
        title={
          <input
            value={localName}
            onChange={(e) => {
              setLocalName(e.target.value);
              markDirty();
            }}
            className="mari-editor-title-input min-w-0 flex-1 placeholder:text-[var(--marinara-editor-muted)]"
            placeholder={localizeUi("ui.agents.regexscripteditor.scriptName")}
          />
        }
        actions={
          <>
            <SettingsSwitch
              ariaLabel={localEnabled ? "Disable regex script" : "Enable regex script"}
              title={
                localEnabled ? localizeUi("ui.noodle.noodlehome.enabled") : localizeUi("ui.agents.agenteditor.disabled")
              }
              checked={localEnabled}
              onChange={(checked) => {
                setLocalEnabled(checked);
                markDirty();
              }}
              className="mari-editor-action inline-flex p-1.5 max-md:mr-auto"
            />
            <EditorSaveStatus status={saveState.status} />
            <EditorRevertButton state={saveState} />
            <EditorSaveButton
              label={localizeUi("ui.noodle.noodlehome.save")}
              ariaLabel={localizeUi("ui.agents.regexscripteditor.saveRegexScript")}
              onClick={() => void saveState.requestSave()}
              disabled={
                !saveState.canSave ||
                !!blockingRegexError ||
                !!characterScopeError ||
                !!promptPresetScopeError ||
                !!depthRangeError
              }
            />
            <EditorHeaderAction
              icon={<Upload size="0.9375rem" />}
              label={localizeUi("ui.agents.regexscripteditor.exportRegexScript")}
              onClick={handleExport}
            />
            {dbRow && (
              <EditorHeaderAction
                icon={<Trash2 size="0.9375rem" />}
                label={localizeUi("ui.agents.regexscripteditor.deleteRegexScript")}
                onClick={handleDelete}
              />
            )}
          </>
        }
      >
        {/* ── Body ── */}
        <div data-editor-section="script" className="mx-auto max-w-3xl space-y-6">
          {/* ── Find Regex ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.findPatternRegex")}
            icon={<Regex size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={localizeUi("ui.agents.regexscripteditor.theRegularExpressionPatternToSearchForWrittenWithout")}
          >
            <div className="relative">
              <input
                value={localFindRegex}
                onChange={(e) => {
                  setLocalFindRegex(e.target.value);
                  markDirty();
                }}
                className={cn(
                  "w-full rounded-xl bg-[var(--secondary)] px-4 py-2.5 font-mono text-sm ring-1 placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2",
                  regexError ? "ring-red-500/50 focus:ring-red-500" : "ring-[var(--border)] focus:ring-[var(--ring)]",
                )}
                placeholder={localizeUi("ui.agents.regexscripteditor.eG")}
              />
              {regexError && <p className="mt-1 text-[0.625rem] text-red-400">{regexError}</p>}
            </div>
          </FieldGroup>

          {/* ── Replace String ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.replaceWith")}
            icon={<Info size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={localizeUi("ui.agents.regexscripteditor.theReplacementStringSupportsCaptureGroups12Named")}
          >
            <input
              value={localReplaceString}
              onChange={(e) => {
                setLocalReplaceString(e.target.value);
                markDirty();
              }}
              className="w-full rounded-xl bg-[var(--secondary)] px-4 py-2.5 font-mono text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
              placeholder={localizeUi("ui.agents.regexscripteditor.eG1OrLeaveEmptyToRemove")}
            />
          </FieldGroup>

          {/* ── Flags ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.regexFlags")}
            icon={<Info size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={localizeUi("ui.agents.regexscripteditor.standardRegexFlagsGGlobalICaseInsensitiveM")}
          >
            <div className="flex items-center gap-2">
              {["g", "i", "m", "s", "u", "y", "d"].map((flag) => {
                const active = localFlags.includes(flag);
                return (
                  <button
                    key={flag}
                    onClick={() => {
                      setLocalFlags((prev) => (active ? prev.replace(flag, "") : prev + flag));
                      markDirty();
                    }}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-md font-mono text-sm font-bold ring-1 transition-all",
                      active
                        ? REGEX_ACTIVE_OPTION_CLASS
                        : "text-[var(--muted-foreground)] ring-[var(--border)] hover:bg-[var(--accent)]",
                    )}
                  >
                    {flag}
                  </button>
                );
              })}
            </div>
          </FieldGroup>

          {/* ── Placement ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.applyTo")}
            icon={<Play size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={localizeUi("ui.agents.regexscripteditor.whereThisRegexIsAppliedAiOutputTransformsIncoming")}
          >
            <div className="grid grid-cols-2 gap-2">
              {(Object.entries(PLACEMENT_META) as [RegexPlacement, { label: string; description: string }][]).map(
                ([placement, meta]) => {
                  const active = localPlacement.includes(placement);
                  return (
                    <button
                      key={placement}
                      onClick={() => togglePlacement(placement)}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-xl p-3 text-xs ring-1 transition-all",
                        active
                          ? REGEX_ACTIVE_OPTION_CLASS
                          : "ring-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                      )}
                    >
                      <span className="font-medium">{localizeUi(meta.label)}</span>
                      <span className="text-[0.5625rem] opacity-70">{localizeUi(meta.description)}</span>
                    </button>
                  );
                },
              )}
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/60 p-3 ring-1 ring-[var(--border)]">
              <div className="flex items-start gap-2.5">
                <SettingsSwitch
                  ariaLabel="Toggle character target scope"
                  checked={localCharacterScopeEnabled}
                  onChange={(checked) => {
                    setLocalCharacterScopeEnabled(checked);
                    markDirty();
                  }}
                  className="mt-0.5 shrink-0 p-0 hover:bg-transparent"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <Users size="0.75rem" className={REGEX_FIELD_ICON_CLASS} />
                    {localizeUi("ui.agents.regexscripteditor.specificCharacters")}
                    <HelpTooltip
                      text={localizeUi("ui.agents.regexscripteditor.limitThisScriptToTheSelectedCharactersPromptOnly")}
                    />
                  </div>
                  <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localCharacterScopeEnabled
                      ? localizeUi("ui.agents.regexscripteditor.value1Selected", {
                          value1: localTargetCharacterIds.length,
                        })
                      : localizeUi("ui.agents.regexscripteditor.appliesToAllCharacters")}
                  </div>
                </div>
              </div>
              {localCharacterScopeEnabled && (
                <div>
                  <CharacterSelect
                    kind="character"
                    multiple
                    variant="picker"
                    placeholder={localizeUi("ui.agents.regexscripteditor.addCharacter")}
                    aria-label={localizeUi("ui.agents.regexscripteditor.addCharacter")}
                    value={localTargetCharacterIds}
                    onChange={(ids) => {
                      setLocalTargetCharacterIds(ids);
                      markDirty();
                    }}
                  />
                  {characterScopeError && (
                    <div className="mt-2 flex items-center gap-1 text-[0.625rem] font-medium text-amber-400">
                      <AlertCircle size="0.6875rem" /> {characterScopeError}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-[var(--secondary)]/60 p-3 ring-1 ring-[var(--border)]">
              <div className="flex items-start gap-2.5">
                <SettingsSwitch
                  ariaLabel={localizeUi("ui.agents.regexscripteditor.togglePromptPresetScope")}
                  checked={localPromptPresetScopeEnabled}
                  onChange={(checked) => {
                    setLocalPromptPresetScopeEnabled(checked);
                    markDirty();
                  }}
                  className="mt-0.5 shrink-0 p-0 hover:bg-transparent"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <FileText size="0.75rem" className={REGEX_FIELD_ICON_CLASS} />
                    {localizeUi("ui.agents.regexscripteditor.specificPromptPresets")}
                    <HelpTooltip
                      text={localizeUi("ui.agents.regexscripteditor.limitThisScriptToSelectedPromptPresets")}
                    />
                  </div>
                  <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                    {localPromptPresetScopeEnabled
                      ? localizeUi("ui.agents.regexscripteditor.value1Selected", {
                          value1: localTargetPromptPresetIds.length,
                        })
                      : localizeUi("ui.agents.regexscripteditor.appliesToAllPromptPresets")}
                  </div>
                </div>
              </div>
              {localPromptPresetScopeEnabled && (
                <div>
                  <ScopeTargetPicker
                    icon={<FileText size="0.75rem" />}
                    options={promptPresetOptions}
                    selectedIds={localTargetPromptPresetIds}
                    addLabel={localizeUi("ui.agents.regexscripteditor.addPromptPreset")}
                    emptyLabel={localizeUi("ui.agents.regexscripteditor.noPromptPresetsFound")}
                    removeLabel={(name) => localizeUi("ui.agents.regexscripteditor.removeValue1", { value1: name })}
                    onAdd={(id) => {
                      setLocalTargetPromptPresetIds((previous) => [...previous, id]);
                      markDirty();
                    }}
                    onRemove={(id) => {
                      setLocalTargetPromptPresetIds((previous) => previous.filter((value) => value !== id));
                      markDirty();
                    }}
                  />
                  {promptPresetScopeError && (
                    <div className="mt-2 flex items-center gap-1 text-[0.625rem] font-medium text-amber-400">
                      <AlertCircle size="0.6875rem" /> {promptPresetScopeError}
                    </div>
                  )}
                </div>
              )}
            </div>
          </FieldGroup>

          {/* ── Trim Strings ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.trimStrings")}
            icon={<Minus size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={trimScopeHint}
          >
            <div className="flex flex-col gap-1.5">
              {localTrimStrings.length > 0 ? (
                <label className="flex items-center gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.regexscripteditor.trimFrom")}
                  <select
                    value={localTrimScope}
                    onChange={(e) => {
                      setLocalTrimScope(e.target.value === "match" ? "match" : "result");
                      markDirty();
                    }}
                    className="rounded-lg bg-[var(--secondary)] px-2 py-1 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  >
                    <option value="match">{localizeUi("ui.agents.regexscripteditor.trimFromMatch")}</option>
                    <option value="result">{localizeUi("ui.agents.regexscripteditor.trimFromResult")}</option>
                  </select>
                </label>
              ) : null}
              {localTrimStrings.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    value={s}
                    onChange={(e) => {
                      const updated = [...localTrimStrings];
                      updated[i] = e.target.value;
                      setLocalTrimStrings(updated);
                      markDirty();
                    }}
                    className="flex-1 rounded-lg bg-[var(--secondary)] px-3 py-1.5 font-mono text-xs ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    placeholder={localizeUi("ui.agents.regexscripteditor.stringToTrim")}
                  />
                  <button
                    onClick={() => {
                      setLocalTrimStrings((prev) => prev.filter((_, j) => j !== i));
                      markDirty();
                    }}
                    className="rounded-md p-1 text-[var(--destructive)] hover:bg-[var(--destructive)]/15"
                  >
                    <X size="0.75rem" />
                  </button>
                </div>
              ))}
              <button
                onClick={() => {
                  setLocalTrimStrings((prev) => [...prev, ""]);
                  markDirty();
                }}
                className="flex items-center gap-1 self-start rounded-lg px-2.5 py-1.5 text-[0.625rem] font-medium text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              >
                <Plus size="0.625rem" /> {localizeUi("ui.agents.regexscripteditor.addTrimString")}
              </button>
            </div>
          </FieldGroup>

          {/* ── Advanced Options ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.advancedOptions")}
            icon={<Info size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={localizeUi("ui.agents.regexscripteditor.fineTuneWhenAndHowTheRegexRuns")}
          >
            <div className="space-y-3">
              {/* Apply mode */}
              <div className="space-y-2">
                <div className="text-xs font-medium">{localizeUi("ui.agents.regexscripteditor.applyMode")}</div>
                <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-1">
                  {(Object.entries(APPLY_MODE_META) as [RegexApplyMode, { label: string; description: string }][]).map(
                    ([mode, meta]) => {
                      const active = localApplyMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setLocalApplyMode(mode);
                            markDirty();
                          }}
                          className={cn(
                            "flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-3 py-2 text-center text-xs ring-1 transition-all",
                            active
                              ? REGEX_ACTIVE_OPTION_CLASS
                              : "ring-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                          )}
                        >
                          <span className="font-medium">{localizeUi(meta.label)}</span>
                          <span className="text-[0.5625rem] leading-snug opacity-70">
                            {localizeUi(meta.description)}
                          </span>
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Order */}
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium w-24">
                  {localizeUi("ui.agents.regexscripteditor.executionOrder")}
                </span>
                <DraftNumberInput
                  value={localOrder}
                  onCommit={(value) => {
                    setLocalOrder(value);
                    markDirty();
                  }}
                  selectOnFocus
                  className="w-20 rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-xs ring-1 ring-transparent focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                />
                <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.regexscripteditor.lowerNumbersRunFirst")}
                </span>
              </div>

              {/* Depth range */}
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium w-24">{localizeUi("ui.agents.regexscripteditor.depthRange")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={localMinDepth ?? ""}
                  onChange={(e) => {
                    if (!/^\d*$/.test(e.target.value)) return;
                    setLocalMinDepth(e.target.value ? parseInt(e.target.value, 10) : null);
                    markDirty();
                  }}
                  className="w-16 rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-xs ring-1 ring-transparent focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  placeholder={localizeUi("ui.agents.regexscripteditor.min")}
                />
                <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.noodle.wizardfooter.to")}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={localMaxDepth ?? ""}
                  onChange={(e) => {
                    if (!/^\d*$/.test(e.target.value)) return;
                    setLocalMaxDepth(e.target.value ? parseInt(e.target.value, 10) : null);
                    markDirty();
                  }}
                  className="w-16 rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-xs ring-1 ring-transparent focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                  placeholder={localizeUi("ui.agents.regexscripteditor.max")}
                />
                <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.agents.regexscripteditor.messageDepthEmptyUnlimited")}
                </span>
              </div>
              {depthRangeError && (
                <div className="flex items-center gap-1 text-[0.625rem] font-medium text-red-400">
                  <AlertCircle size="0.6875rem" /> {depthRangeError}
                </div>
              )}
            </div>
          </FieldGroup>

          {/* ── Live Test ── */}
          <FieldGroup
            label={localizeUi("ui.agents.regexscripteditor.liveTest")}
            icon={<Play size="0.875rem" className={REGEX_FIELD_ICON_CLASS} />}
            help={localizeUi("ui.agents.regexscripteditor.testYourRegexPatternAgainstSampleTextMacrosUse")}
          >
            <div className="space-y-2">
              <textarea
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                rows={3}
                className="w-full resize-y rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                placeholder={localizeUi("ui.agents.regexscripteditor.pasteSampleTextToTest")}
              />
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.agents.regexscripteditor.patternPreviewOnlyPlacementEnabledStateCharacterScopeAnd")}
              </p>
              {testInput && (
                <div className="rounded-xl bg-[var(--card)] p-4 ring-1 ring-[var(--border)]">
                  <div className="mb-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.agents.regexscripteditor.result")}
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-emerald-400">
                    {testResult}
                  </pre>
                </div>
              )}
            </div>
          </FieldGroup>

          {/* ── Info Card ── */}
          <div className="rounded-xl bg-[var(--card)] p-4 ring-1 ring-[var(--border)]">
            <h3 className="mb-2 text-xs font-semibold text-[var(--foreground)]">
              {localizeUi("ui.agents.regexscripteditor.aboutRegexScripts")}
            </h3>
            <div className="space-y-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
              <p>{localizeUi("ui.agents.regexscripteditor.regexScriptsAreAppliedToTextDuringChatEither")}</p>
              <p>
                {localizeUi("ui.agents.regexscripteditor.scriptsRunInOrderLowestFirstUseCaptureGroups")}
                <code className="rounded bg-[var(--secondary)] px-1">$1</code>,{" "}
                <code className="rounded bg-[var(--secondary)] px-1">$2</code>
                {localizeUi("ui.agents.regexscripteditor.inTheReplacementToReferenceMatchedGroupsUse")}{" "}
                <code className="rounded bg-[var(--secondary)] px-1">{"\\u$1"}</code>{" "}
                {localizeUi("ui.agents.regexscripteditor.toCapitalizeTheFirstCharacterOfACaptureOr")}{" "}
                <code className="rounded bg-[var(--secondary)] px-1">{"\\U$1\\E"}</code>{" "}
                {localizeUi("ui.agents.regexscripteditor.toUppercaseACapture")}
              </p>
              <p>
                <strong className="text-[var(--foreground)]">
                  {localizeUi("ui.agents.regexscripteditor.examples")}
                </strong>
              </p>
              <ul className="ml-4 list-disc space-y-0.5">
                <li>
                  {localizeUi("ui.agents.regexscripteditor.removeAsterisks")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"\\*([^*]+)\\*"}</code> →{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">$1</code>
                </li>
                <li>
                  {localizeUi("ui.agents.regexscripteditor.removeOoc")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"\\(OOC:.*?\\)"}</code>{" "}
                  {localizeUi("ui.agents.regexscripteditor.empty")}
                </li>
                <li>
                  {localizeUi("ui.agents.regexscripteditor.censorWords")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"\\bbadword\\b"}</code> →{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">***</code>
                </li>
                <li>
                  {localizeUi("ui.agents.regexscripteditor.capitalizeReplacement")}{" "}
                  <code className="rounded bg-[var(--secondary)] px-1">{"\\U$1"}</code>
                </li>
              </ul>
              {dbRow && (
                <p className="mt-2">
                  <strong className="text-[var(--foreground)]">{localizeUi("ui.agents.regexscripteditor.id")}</strong>{" "}
                  {dbRow.id}
                </p>
              )}
            </div>
          </div>
        </div>
      </EditorShell>
    </div>
  );
}

// ═══════════════════════════════════════════════
//  Field Group wrapper (same pattern as AgentEditor)
// ═══════════════════════════════════════════════
function FieldGroup({
  label,
  icon,
  help,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mari-editor-panel space-y-2 p-3">
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-sm font-semibold">{label}</span>
        {help && <HelpTooltip text={help} />}
      </div>
      {children}
    </div>
  );
}
