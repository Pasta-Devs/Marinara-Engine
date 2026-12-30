// ──────────────────────────────────────────────
// Full-Page Custom Tool Editor
// ──────────────────────────────────────────────
import { useState, useCallback, useEffect, useMemo } from "react";
import { useUIStore } from "../../stores/ui.store";
import { showConfirmDialog } from "../../lib/app-dialogs";
import {
  useCustomTools,
  useCreateCustomTool,
  useUpdateCustomTool,
  useDeleteCustomTool,
  useCustomToolCapabilities,
  type CustomToolRow,
} from "../../hooks/use-custom-tools";
import {
  Wrench,
  Check,
  AlertCircle,
  X,
  Info,
  Globe,
  FileText,
  Code2,
  Trash2,
  Plus,
  Minus,
  Upload,
  KeyRound,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { formatFirstApiValidationIssue } from "../../lib/api-client";
import { buildCustomToolPatch, exportableWebhookUrl } from "../../lib/custom-tool-transfer";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { KeysEditor } from "../lorebooks/LorebookFormFields";
import { FieldGroup } from "../ui/FieldGroup";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Select } from "../ui/Select";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { createFolderEntry } from "@marinara-engine/shared";
import { Trans, useTranslation as useUiTranslation } from "react-i18next";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { OvEditorHead } from "../overhaul/EditorChrome";
import { EditorHeader, EditorHeaderAction, EditorSaveButton } from "../ui/EditorHeader";
import { toastDeleted } from "../../lib/deleted-toast";
import { ToolUsageSection } from "./ToolUsageSection";

const SCRIPT_TOOLS_SETTING = "CUSTOM_TOOL_SCRIPT_ENABLED=true";
const HELP_CODE_CLASS = "rounded bg-[var(--secondary)] px-1";

const EXEC_TYPES = [
  {
    value: "static",
    label: "ui.agents.tooleditor.staticResult",
    icon: FileText,
    description: "ui.agents.tooleditor.returnsAFixedStringWhenCalled",
  },
  {
    value: "webhook",
    label: "ui.panels.functionssection.webhook",
    icon: Globe,
    description: "ui.agents.tooleditor.sendsAPostRequestToAnExternalUrl",
  },
  {
    value: "script",
    label: "ui.panels.functionssection.script",
    icon: Code2,
    description: "ui.agents.tooleditor.runsAJavascriptExpressionServerSide",
  },
] as const;

// ═══════════════════════════════════════════════
//  Main Editor
// ═══════════════════════════════════════════════
export function ToolEditor() {
  const { t: localizeUi } = useUiTranslation();
  // A phone's own Engine has a switch in Settings where a computer has a line in its .env.
  const scriptToolsDisabledMessage = RUNS_ON_PHONE
    ? `${localizeUi("ui.agents.tooleditor.scriptToolsOffOnPhone")} ${localizeUi("ui.agents.tooleditor.turnOnScriptToolsOnPhone")}`
    : `${localizeUi("ui.agents.tooleditor.scriptToolsAreDisabledOnThisServer")} ${localizeUi("ui.agents.tooleditor.turnOnScriptTools", { setting: SCRIPT_TOOLS_SETTING })}`;
  const toolDetailId = useUIStore((s) => s.toolDetailId);
  const closeToolDetail = useUIStore((s) => s.closeToolDetail);

  const { data: allTools } = useCustomTools();
  const createTool = useCreateCustomTool();
  const updateTool = useUpdateCustomTool();
  const deleteTool = useDeleteCustomTool();
  const { data: toolCapabilities } = useCustomToolCapabilities({ fresh: true });
  const scriptToolsEnabled = toolCapabilities?.scriptExecutionEnabled === true;

  const dbTool = useMemo(() => {
    if (!toolDetailId || !allTools) return null;
    return (allTools as CustomToolRow[]).find((t) => t.id === toolDetailId) ?? null;
  }, [toolDetailId, allTools]);

  const isNew = toolDetailId === "__new__";

  const [localName, setLocalName] = useState("");
  const [localDesc, setLocalDesc] = useState("");
  const [localExecType, setLocalExecType] = useState<"static" | "webhook" | "script">("static");
  const [localWebhookUrl, setLocalWebhookUrl] = useState("");
  const [localStaticResult, setLocalStaticResult] = useState("");
  const [localScriptBody, setLocalScriptBody] = useState("");
  const [localIncludeHiddenContext, setLocalIncludeHiddenContext] = useState(false);
  const [localParams, setLocalParams] = useState<ParamDef[]>([]);
  const [rawParamsSchema, setRawParamsSchema] = useState<Record<string, unknown>>({});
  // Counts up when the parameter rows stand for other parameters, so refused text in a row doesn't stay behind.
  const [paramsKey, setParamsKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const overhaulActive = useOverhaulLook();

  useEffect(() => {
    if (dbTool) {
      setLocalName(dbTool.name);
      setLocalDesc(dbTool.description);
      setLocalExecType(dbTool.executionType as "static" | "webhook" | "script");
      setLocalWebhookUrl(dbTool.webhookUrl ?? "");
      setLocalStaticResult(dbTool.staticResult ?? "");
      setLocalScriptBody(dbTool.scriptBody ?? "");
      setLocalIncludeHiddenContext(dbTool.includeHiddenContext === "true" || dbTool.includeHiddenContext === "1");
      try {
        const parsed = JSON.parse(dbTool.parametersSchema || "{}");
        const schema =
          parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
        const props =
          schema.properties && typeof schema.properties === "object" && !Array.isArray(schema.properties)
            ? (schema.properties as Record<string, unknown>)
            : {};
        const req = Array.isArray(schema.required)
          ? schema.required.filter((entry): entry is string => typeof entry === "string")
          : [];
        setRawParamsSchema(schema);
        setLocalParams(
          Object.entries(props).map(([name, p]) => {
            const prop = p && typeof p === "object" && !Array.isArray(p) ? (p as Record<string, unknown>) : {};
            return {
              name,
              type: typeof prop.type === "string" ? prop.type : "string",
              description: typeof prop.description === "string" ? prop.description : "",
              required: req.includes(name),
              raw: prop,
            };
          }),
        );
      } catch {
        setRawParamsSchema({});
        setLocalParams([]);
      }
    } else if (isNew) {
      setLocalName("");
      setLocalDesc("");
      setLocalExecType("static");
      setLocalWebhookUrl("");
      setLocalStaticResult("");
      setLocalScriptBody("");
      setLocalIncludeHiddenContext(false);
      setRawParamsSchema({});
      setLocalParams([]);
    }
    setParamsKey((key) => key + 1);
    setDirty(false);
    setSaveError(null);
  }, [toolDetailId, dbTool, isNew]);

  const markDirty = useCallback(() => setDirty(true), []);

  const handleClose = useCallback(() => {
    if (dirty) {
      setShowUnsavedWarning(true);
      return;
    }
    closeToolDetail();
  }, [dirty, closeToolDetail]);

  const openToolDetail = useUIStore((s) => s.openToolDetail);

  const buildParamsSchema = useCallback(() => {
    const properties: Record<string, Record<string, unknown>> = {};
    const required: string[] = [];
    for (const p of localParams) {
      if (!p.name.trim()) continue;
      const property: Record<string, unknown> = { ...(p.raw ?? {}), type: p.type, description: p.description };
      if (Array.isArray(property.enum)) {
        // The server leaves out a tool whose enum is empty or has a value twice.
        const values = new Set(property.enum.map((value) => JSON.stringify(value)));
        if (values.size > 0) property.enum = [...values].map((value) => JSON.parse(value));
        else delete property.enum;
      }
      properties[p.name] = property;
      if (p.required) required.push(p.name);
    }
    const { properties: _properties, required: _required, ...rootRest } = rawParamsSchema;
    return { ...rootRest, type: "object", properties, required };
  }, [localParams, rawParamsSchema]);

  const currentEnabled = dbTool ? dbTool.enabled === "true" || dbTool.enabled === "1" : true;

  const handleSave = useCallback(async () => {
    if (!toolDetailId) return false;
    setSaveError(null);

    const payload = {
      name: localName,
      description: localDesc,
      parametersSchema: buildParamsSchema(),
      executionType: localExecType,
      webhookUrl: localExecType === "webhook" ? localWebhookUrl.trim() || null : null,
      staticResult: localExecType === "static" ? localStaticResult || null : null,
      scriptBody: localExecType === "script" ? localScriptBody || null : null,
      includeHiddenContext: localIncludeHiddenContext,
      enabled: currentEnabled,
    };
    // An existing tool saves only what changed, and only that is checked: a value stored by an import or by Professor
    // Mari that the editor would reject never blocks an unrelated edit, such as a toggle.
    const body = dbTool ? buildCustomToolPatch(dbTool, payload) : payload;
    const sends = (field: keyof typeof payload) => field in body;

    if (sends("name") && !localName.trim()) {
      setSaveError(localizeUi("ui.agents.tooleditor.toolNameIsRequired"));
      return false;
    }
    if (sends("name") && !/^[a-z][a-z0-9_]*$/.test(localName)) {
      setSaveError(localizeUi("ui.agents.tooleditor.toolNameMustBeLowercaseSnakeCaseE"));
      return false;
    }
    if (sends("description") && !localDesc.trim()) {
      setSaveError(localizeUi("ui.agents.tooleditor.descriptionIsRequired"));
      return false;
    }
    if (localExecType === "script" && !scriptToolsEnabled) {
      setSaveError(scriptToolsDisabledMessage);
      return false;
    }
    if (localExecType === "webhook" && (sends("webhookUrl") || sends("executionType")) && !localWebhookUrl.trim()) {
      setSaveError(localizeUi("ui.agents.tooleditor.webhookUrlIsRequired"));
      return false;
    }
    if (localExecType === "script" && (sends("scriptBody") || sends("executionType")) && !localScriptBody.trim()) {
      setSaveError(localizeUi("ui.agents.tooleditor.scriptBodyIsRequired"));
      return false;
    }

    try {
      if (dbTool) {
        await updateTool.mutateAsync({ id: dbTool.id, ...body });
      } else {
        const created = (await createTool.mutateAsync(payload)) as { id?: string } | undefined;
        if (created?.id) openToolDetail(created.id);
      }
      setDirty(false);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
      return true;
    } catch (err) {
      setSaveError(formatFirstApiValidationIssue(err, localizeUi("ui.agents.tooleditor.failedToSaveTool")));
      return false;
    }
  }, [
    toolDetailId,
    localName,
    localDesc,
    localExecType,
    localWebhookUrl,
    localStaticResult,
    localScriptBody,
    localIncludeHiddenContext,
    dbTool,
    currentEnabled,
    createTool,
    updateTool,
    buildParamsSchema,
    openToolDetail,
    scriptToolsEnabled,
    scriptToolsDisabledMessage,
    localizeUi,
  ]);

  const handleExport = useCallback(async () => {
    const webhookUrl = exportableWebhookUrl(localExecType, localWebhookUrl);
    if (
      webhookUrl &&
      !(await showConfirmDialog({
        title: localizeUi("ui.panels.presetspanel.exportWebhookCredentials"),
        message: localizeUi("ui.panels.presetspanel.exportWebhookCredentialsWarning"),
        confirmLabel: localizeUi("ui.panels.presetspanel.exportWithCredentials"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    const config = {
      name: localName,
      description: localDesc,
      parametersSchema: buildParamsSchema(),
      executionType: localExecType,
      webhookUrl,
      staticResult: localExecType === "static" ? localStaticResult || null : null,
      scriptBody: localExecType === "script" ? localScriptBody || null : null,
      includeHiddenContext: localIncludeHiddenContext,
      enabled: currentEnabled,
    };
    downloadJsonFile(
      {
        kind: "marinara.function-folder",
        version: 1,
        exportedAt: new Date().toISOString(),
        folderName: "Function Calls",
        functions: [
          createFolderEntry({
            folderName: "Function Calls",
            itemName: localName,
            itemKind: "marinara.function",
            config,
            fallbackName: "function",
          }),
        ],
      },
      `${sanitizeExportFilenamePart(localName, "function")}.json`,
    );
  }, [
    currentEnabled,
    localName,
    localDesc,
    localExecType,
    localWebhookUrl,
    localStaticResult,
    localScriptBody,
    localIncludeHiddenContext,
    buildParamsSchema,
    localizeUi,
  ]);

  const handleDelete = async () => {
    if (!dbTool) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.agents.tooleditor.deleteTool"),
        message: localizeUi("dialog.delete.namedPermanent", {
          name: dbTool.name,
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    await deleteTool.mutateAsync(dbTool.id);
    toastDeleted(dbTool.name);
    closeToolDetail();
  };

  if (!toolDetailId || (!dbTool && !isNew)) {
    return (
      <div className="mari-editor-shell flex flex-1 items-center justify-center">
        <p className="mari-editor-empty px-4 py-3 text-sm">{localizeUi("ui.agents.tooleditor.toolNotFound")}</p>
      </div>
    );
  }

  const isPending = createTool.isPending || updateTool.isPending;
  const execMeta = EXEC_TYPES.find((e) => e.value === localExecType) ?? EXEC_TYPES[0];

  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      {/* ── Header ── */}
      {overhaulActive ? (
        <OvEditorHead
          section="tools"
          sectionLabel="Custom tools"
          title={localName}
          titlePlaceholder={localizeUi("ui.agents.tooleditor.toolName")}
          onTitleChange={(next) => {
            setLocalName(next);
            markDirty();
          }}
          meta={localizeUi(execMeta.label)}
          save={{ dirty: dirty || isNew, saving: isPending, error: !!saveError, onSave: () => void handleSave() }}
          menu={[
            { label: "Back to Custom tools", onSelect: handleClose },
            // Export lives in ⋯ in every editor (QC panel 8, V-84).
            ...(dbTool
              ? [
                  {
                    label: localizeUi("chat.advancedMemory.export"),
                    icon: <Upload size={13} aria-hidden="true" />,
                    onSelect: () => void handleExport(),
                  },
                ]
              : []),
            ...(dbTool ? [{ label: "Delete tool", danger: true, onSelect: () => void handleDelete() }] : []),
          ]}
        />
      ) : (
        <EditorHeader
          onBack={handleClose}
          icon={<Wrench size="1.125rem" className="max-md:!h-[0.875rem] max-md:!w-[0.875rem]" />}
          title={
            <input
              value={localName}
              onChange={(e) => {
                setLocalName(e.target.value);
                markDirty();
              }}
              className="mari-editor-title-input min-w-0 flex-1 font-mono placeholder:text-[var(--marinara-editor-muted)]"
              placeholder={localizeUi("ui.agents.tooleditor.toolName")}
            />
          }
          actions={
            <>
              {saveError && (
                <span className="mari-editor-status mr-2 text-red-400">
                  <AlertCircle size="0.6875rem" /> {localizeUi("ui.agents.tooleditor.error")}
                </span>
              )}
              {savedFlash && !dirty && (
                <span className="mari-editor-status mr-2 text-emerald-400">
                  <Check size="0.6875rem" /> {localizeUi("chat.settings.inlineEditor.saved")}
                </span>
              )}
              {dirty && !saveError && (
                <span className="mari-editor-status mr-2 text-amber-400">
                  {localizeUi("ui.agents.agenteditor.unsaved")}
                </span>
              )}
              <EditorSaveButton
                label={localizeUi("ui.noodle.noodlehome.save")}
                ariaLabel={localizeUi("ui.agents.tooleditor.saveTool")}
                onClick={handleSave}
                disabled={isPending}
              />
              {dbTool && (
                <EditorHeaderAction
                  icon={<Upload size="0.9375rem" />}
                  label={localizeUi("ui.agents.tooleditor.exportFunction")}
                  onClick={handleExport}
                />
              )}
              {dbTool && (
                <EditorHeaderAction
                  icon={<Trash2 size="0.9375rem" />}
                  label={localizeUi("ui.agents.tooleditor.deleteFunction")}
                  onClick={handleDelete}
                />
              )}
            </>
          }
        />
      )}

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
              onClick={() => closeToolDetail()}
              className="rounded-lg px-3 py-1 text-[var(--destructive)] hover:bg-[var(--destructive)]/15"
            >
              {localizeUi("ui.agents.agenteditor.discard")}
            </button>
            <button
              onClick={async () => {
                if (await handleSave()) closeToolDetail();
              }}
              className="rounded-lg bg-[var(--marinara-app-accent-static)]/20 px-3 py-1 text-[var(--marinara-app-accent-static)] hover:bg-[var(--marinara-app-accent-static)]/30"
            >
              {localizeUi("ui.agents.agenteditor.saveClose")}
            </button>
          </div>
        </div>
      )}

      {/* Save error banner */}
      {saveError && (
        <div className="flex items-center gap-2 bg-red-500/10 px-4 py-2 text-xs text-red-400">
          <AlertCircle size="0.8125rem" />
          <span className="flex-1">{saveError}</span>
          <button
            onClick={() => setSaveError(null)}
            aria-label={localizeUi("editor.save.dismissError")}
            className="rounded-lg px-2 py-0.5 text-[var(--marinara-app-accent-static)] hover:bg-[var(--marinara-app-accent-static)]/20"
          >
            <X size="0.75rem" />
          </button>
        </div>
      )}

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mari-editor-content-inner--fill mx-auto max-w-3xl space-y-6">
          {/* ── Name hint ── */}
          <p className="text-[0.625rem] text-[var(--muted-foreground)]">
            <Trans
              i18nKey="ui.agents.tooleditor.toolNameHelp"
              components={{ example: <code className={HELP_CODE_CLASS}>check_weather</code> }}
            />
          </p>

          <FieldGroup
            clip={false}
            label={localizeUi("chat.settings.inlineEditor.fields.description")}
            icon={<Info size="0.875rem" className="text-[var(--primary)]" />}
            help={localizeUi("ui.agents.tooleditor.tellTheAiWhatThisToolDoesBeDescriptive")}
          >
            <input
              value={localDesc}
              onChange={(e) => {
                setLocalDesc(e.target.value);
                markDirty();
              }}
              className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
              placeholder={localizeUi("ui.agents.tooleditor.describeWhatThisToolDoesTheAiReadsThis")}
            />
          </FieldGroup>

          <FieldGroup
            clip={false}
            label={localizeUi("ui.agents.tooleditor.parameters")}
            icon={<Code2 size="0.875rem" className="text-[var(--primary)]" />}
            help={localizeUi("ui.agents.tooleditor.theInputArgumentsTheAiCanPassWhenCalling")}
          >
            <p className="text-[0.625rem] text-[var(--muted-foreground)] mb-3">
              {localizeUi("ui.agents.tooleditor.defineTheArgumentsTheAiCanPassWhenCalling")}
            </p>
            <div className="space-y-2">
              {localParams.map((param, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 rounded-xl bg-[var(--card)] p-3 ring-1 ring-[var(--border)]"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={param.name}
                        onChange={(e) => {
                          const next = [...localParams];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setLocalParams(next);
                          markDirty();
                        }}
                        placeholder={localizeUi("ui.agents.tooleditor.paramName")}
                        className="w-32 rounded-lg bg-[var(--secondary)] px-2 py-1.5 font-mono text-xs ring-1 ring-[var(--border)] focus:outline-none focus:ring-[var(--ring)]"
                      />
                      <Select
                        label={localizeUi("ui.agents.tooleditor.paramType")}
                        value={param.type}
                        onChange={(next) => {
                          const nextParams = [...localParams];
                          nextParams[idx] = { ...nextParams[idx], type: next, raw: undefined };
                          setLocalParams(nextParams);
                          markDirty();
                        }}
                        className="rounded-lg bg-[var(--secondary)] px-2 py-1.5 text-xs ring-1 ring-[var(--border)] focus:outline-none focus:ring-[var(--ring)]"
                        options={[
                          { value: "string", label: localizeUi("ui.agents.tooleditor.string") },
                          { value: "number", label: localizeUi("ui.agents.tooleditor.number") },
                          { value: "boolean", label: localizeUi("ui.agents.tooleditor.boolean") },
                          { value: "array", label: localizeUi("ui.agents.tooleditor.array") },
                          { value: "object", label: localizeUi("ui.agents.tooleditor.object") },
                        ]}
                      />
                      <SettingsSwitch
                        label={localizeUi("ui.agents.tooleditor.required")}
                        checked={param.required}
                        onChange={(checked) => {
                          const next = [...localParams];
                          next[idx] = { ...next[idx], required: checked };
                          setLocalParams(next);
                          markDirty();
                        }}
                        className="p-0 text-[0.625rem] text-[var(--muted-foreground)] hover:bg-transparent"
                        labelClassName="text-[0.625rem]"
                      />
                    </div>
                    <input
                      value={param.description}
                      onChange={(e) => {
                        const next = [...localParams];
                        next[idx] = { ...next[idx], description: e.target.value };
                        setLocalParams(next);
                        markDirty();
                      }}
                      placeholder={localizeUi("ui.agents.tooleditor.descriptionOfThisParameter")}
                      className="w-full rounded-lg bg-[var(--secondary)] px-2 py-1.5 text-xs ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-[var(--ring)]"
                    />
                    {(param.type === "string" || param.type === "number" || param.type === "integer") && (
                      <AllowedValuesField
                        key={`${paramsKey}:${param.type}`}
                        type={param.type}
                        values={Array.isArray(param.raw?.enum) ? param.raw.enum : []}
                        onChange={(values) => {
                          const next = [...localParams];
                          next[idx] = { ...next[idx], raw: { ...next[idx].raw, enum: values } };
                          setLocalParams(next);
                          markDirty();
                        }}
                      />
                    )}
                  </div>
                  <button
                    aria-label={localizeUi("ui.agents.tooleditor.removeParameter")}
                    onClick={() => {
                      setLocalParams(localParams.filter((_, i) => i !== idx));
                      setParamsKey((key) => key + 1);
                      markDirty();
                    }}
                    className="mt-1 rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)]"
                  >
                    <Minus size="0.75rem" />
                  </button>
                </div>
              ))}
              <button
                onClick={() => {
                  setLocalParams([...localParams, { name: "", type: "string", description: "", required: false }]);
                  markDirty();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
              >
                <Plus size="0.75rem" /> {localizeUi("ui.agents.tooleditor.addParameter")}
              </button>
            </div>
          </FieldGroup>

          <FieldGroup
            clip={false}
            label={localizeUi("ui.agents.tooleditor.executionType")}
            icon={<Wrench size="0.875rem" className="text-[var(--primary)]" />}
          >
            {/* New layout: one dropdown (the picked type's description shows below the section), not a card grid. */}
            {overhaulActive ? (
              <>
                <Select
                  label={localizeUi("ui.agents.tooleditor.executionType")}
                  value={localExecType}
                  onChange={(next) => {
                    if (next === "script" && !scriptToolsEnabled) return;
                    setLocalExecType(next);
                    markDirty();
                  }}
                  options={EXEC_TYPES.map((et) => {
                    const Icon = et.icon;
                    return {
                      value: et.value,
                      label: localizeUi(et.label),
                      icon: <Icon size="0.875rem" />,
                      disabledReason:
                        et.value === "script" && !scriptToolsEnabled && localExecType !== "script"
                          ? localizeUi(
                              RUNS_ON_PHONE
                                ? "ui.agents.tooleditor.scriptToolsOffOnPhone"
                                : "ui.agents.tooleditor.scriptToolsAreDisabledOnThisServer",
                            )
                          : undefined,
                    };
                  })}
                  className="w-full rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-xs ring-1 ring-[var(--border)] focus:outline-none focus:ring-[var(--ring)]"
                />
              </>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {EXEC_TYPES.map((et) => {
                  const isActive = localExecType === et.value;
                  const isDisabledScript = et.value === "script" && !scriptToolsEnabled && !isActive;
                  const Icon = et.icon;
                  return (
                    <button
                      key={et.value}
                      type="button"
                      disabled={isDisabledScript}
                      title={isDisabledScript ? scriptToolsDisabledMessage : localizeUi(et.description)}
                      onClick={() => {
                        if (isDisabledScript) return;
                        setLocalExecType(et.value);
                        markDirty();
                      }}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl p-3 text-xs ring-1 transition-all",
                        isActive
                          ? "bg-[var(--primary)]/10 ring-[var(--primary)] text-[var(--primary)]"
                          : "ring-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--accent)]",
                        isDisabledScript && "cursor-not-allowed opacity-45 hover:bg-transparent",
                      )}
                    >
                      <Icon size="1rem" />
                      <span className="font-medium">{localizeUi(et.label)}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {!scriptToolsEnabled && (
              <div
                className={cn(
                  "mt-3 flex gap-2 rounded-xl border p-3 text-xs",
                  RUNS_ON_PHONE
                    ? "border-[var(--marinara-app-accent-static)]/25 bg-[var(--marinara-app-accent-static)]/10 text-[var(--foreground)]"
                    : "border-amber-500/25 bg-amber-500/10 text-amber-200",
                )}
              >
                <AlertCircle size="0.875rem" className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium">
                    {localizeUi(
                      RUNS_ON_PHONE
                        ? "ui.agents.tooleditor.scriptToolsOffOnPhone"
                        : "ui.agents.tooleditor.scriptToolsAreDisabledOnThisServer",
                    )}
                  </div>
                  {RUNS_ON_PHONE ? (
                    <div className="mt-1 text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.tooleditor.turnOnScriptToolsOnPhone")}
                    </div>
                  ) : (
                    <div className="mt-1 text-amber-100/80">
                      <Trans
                        i18nKey="ui.agents.tooleditor.turnOnScriptToolsInFile"
                        components={{
                          setting: <code className="rounded bg-black/20 px-1">{SCRIPT_TOOLS_SETTING}</code>,
                          file: <code className="rounded bg-black/20 px-1">.env</code>,
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
            <p className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]">{localizeUi(execMeta.description)}</p>
          </FieldGroup>

          <FieldGroup
            clip={false}
            label={localizeUi("ui.agents.tooleditor.hiddenMarinaraContext")}
            icon={<KeyRound size="0.875rem" className="text-[var(--primary)]" />}
            help={localizeUi("ui.agents.tooleditor.addsASeparateServerProvidedContextObjectToWebhook")}
          >
            <SettingsSwitch
              label={
                <span className="block font-medium text-[var(--foreground)]">
                  {localizeUi("ui.agents.tooleditor.includeHiddenChatContext")}
                </span>
              }
              description={
                <span>
                  <Trans
                    i18nKey="ui.agents.tooleditor.hiddenContextHelp"
                    components={{
                      context: <code className={HELP_CODE_CLASS}>context</code>,
                      arguments: <code className={HELP_CODE_CLASS}>arguments</code>,
                    }}
                  />
                </span>
              }
              checked={localIncludeHiddenContext}
              onChange={(checked) => {
                setLocalIncludeHiddenContext(checked);
                markDirty();
              }}
              labelPosition="start"
              className="items-start justify-between rounded-xl bg-[var(--card)] p-3 text-sm ring-1 ring-[var(--border)]"
              labelClassName="text-sm"
            />
          </FieldGroup>

          {/* Execution Config */}
          {localExecType === "static" && (
            <FieldGroup
              clip={false}
              label={localizeUi("ui.agents.tooleditor.staticResult")}
              icon={<FileText size="0.875rem" className="text-[var(--primary)]" />}
            >
              <textarea
                value={localStaticResult}
                onChange={(e) => {
                  setLocalStaticResult(e.target.value);
                  markDirty();
                }}
                rows={5}
                placeholder={localizeUi("ui.agents.tooleditor.resultOk")}
                className="w-full resize-y rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
              />
              <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.agents.tooleditor.thisStringIsReturnedAsIsWhenTheAi")}
              </p>
            </FieldGroup>
          )}

          {localExecType === "webhook" && (
            <FieldGroup
              clip={false}
              label={localizeUi("ui.agents.tooleditor.webhookUrl")}
              icon={<Globe size="0.875rem" className="text-[var(--primary)]" />}
            >
              <input
                value={localWebhookUrl}
                onChange={(e) => {
                  setLocalWebhookUrl(e.target.value);
                  markDirty();
                }}
                placeholder={localizeUi("ui.agents.tooleditor.httpsApiExampleComMyTool")}
                className="w-full rounded-xl bg-[var(--secondary)] px-3 py-2.5 font-mono text-sm ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
              />
              <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                <Trans
                  i18nKey="ui.agents.tooleditor.webhookBodyHelp"
                  components={{ body: <code className={HELP_CODE_CLASS}>{"{ tool, arguments, context? }"}</code> }}
                />
              </p>
            </FieldGroup>
          )}

          {localExecType === "script" && (
            <FieldGroup
              clip={false}
              label={localizeUi("ui.agents.tooleditor.scriptBody")}
              icon={<Code2 size="0.875rem" className="text-[var(--primary)]" />}
            >
              <textarea
                value={localScriptBody}
                onChange={(e) => {
                  setLocalScriptBody(e.target.value);
                  markDirty();
                }}
                rows={10}
                placeholder={localizeUi("ui.agents.tooleditor.argsIsAnObjectWithTheParametersReturnA")}
                className="w-full resize-y rounded-xl bg-[var(--secondary)] px-4 py-3 font-mono text-xs leading-relaxed ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
              />
              <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                <Trans
                  i18nKey="ui.agents.tooleditor.scriptBodyHelp"
                  components={{
                    args: <code className={HELP_CODE_CLASS}>args</code>,
                    context: <code className={HELP_CODE_CLASS}>context</code>,
                    json: <code className={HELP_CODE_CLASS}>JSON</code>,
                    math: <code className={HELP_CODE_CLASS}>Math</code>,
                    date: <code className={HELP_CODE_CLASS}>Date</code>,
                    return: <code className={HELP_CODE_CLASS}>return</code>,
                  }}
                />
              </p>
            </FieldGroup>
          )}

          {dbTool && <ToolUsageSection toolId={dbTool.id} />}
        </div>
      </div>
    </div>
  );
}

// Shared Components

/** A parameter's `enum`: the values a call may use. "integer" only comes from an import. */
function AllowedValuesField({
  type,
  values,
  onChange,
}: {
  type: "string" | "number" | "integer";
  values: unknown[];
  onChange: (values: unknown[]) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const label = localizeUi("ui.agents.tooleditor.allowedValues");
  // A list with anything but text in it shows every value as JSON, so the text "5" and the number 5 look different.
  const plainText = type === "string" && values.every((value) => typeof value === "string" && value.trim());
  return (
    <div>
      <div className="mb-1 flex items-center gap-1 text-[0.625rem] text-[var(--muted-foreground)]">
        {label}
        <HelpTooltip text={localizeUi("ui.agents.tooleditor.allowedValuesHelp")} />
      </div>
      {/* The keys are the values as JSON, so an imported value the field can't make (null, an object) stays as it is. */}
      <KeysEditor
        label={label}
        placeholder={localizeUi("ui.agents.tooleditor.allowedValuesPlaceholder")}
        keys={values.map((value) => JSON.stringify(value))}
        show={(key) => (plainText ? JSON.parse(key) : key)}
        onChange={(keys) => onChange(keys.map((key) => JSON.parse(key)))}
        append={(keys, input) => {
          // ponytail: a comma always separates values, as in the app's other chip fields; quote parsing would allow one.
          const entries = input
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean);
          if (type !== "string") {
            const fits = type === "integer" ? Number.isInteger : Number.isFinite;
            const value = entries.find((entry) => !fits(Number(entry)));
            if (value !== undefined) {
              return {
                refused: localizeUi(
                  type === "integer"
                    ? "ui.agents.tooleditor.allowedValueNotWhole"
                    : "ui.agents.tooleditor.allowedValueNotNumber",
                  { value },
                ),
              };
            }
          }
          const added = entries.map((entry) => JSON.stringify(type === "string" ? entry : Number(entry)));
          return [...keys, ...[...new Set(added)].filter((key) => !keys.includes(key))];
        }}
      />
    </div>
  );
}

interface ParamDef {
  name: string;
  type: string;
  description: string;
  required: boolean;
  raw?: Record<string, unknown>;
}
