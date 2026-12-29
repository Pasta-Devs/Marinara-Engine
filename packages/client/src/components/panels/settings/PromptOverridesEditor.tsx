import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronDown, Code2, FileText, RotateCcw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { estimateTextTokens } from "@marinara-engine/shared";
import { formatEstimatedTokens } from "../../../lib/character-token-count";
import {
  usePromptOverride,
  usePromptOverrideDefault,
  usePromptOverrides,
  useResetPromptOverride,
  useSavePromptOverride,
  type PromptOverrideSummary,
} from "../../../hooks/use-prompt-overrides";
import { ApiError } from "../../../lib/api-client";
import { showConfirmDialog } from "../../../lib/app-dialogs";
import { cn } from "../../../lib/utils";
import { HelpTooltip } from "../../ui/HelpTooltip";
import { Select } from "../../ui/Select";
import { SettingsSwitch, SettingsButton } from "./SettingControls";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../../ui/Spinner";
import { uiLocale } from "../../../lib/format";
import { translate } from "../../../localization/i18n";

const PREFERRED_PROMPT_KEY = "conversation.selfie";
const ROLEPLAY_GALLERY_VIDEO_DIRECTOR_PROMPT_KEY = "roleplay.galleryVideoDirector";

type PromptOverridesEditorProps = {
  title: string;
  description?: string;
  help: string;
  keys?: readonly string[];
  preferredKey?: string;
  defaultOpen?: boolean;
};

function humanizePromptKey(key: string) {
  return key
    .replace(/\./g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function promptOverrideLabel(entry: Pick<PromptOverrideSummary, "key" | "label"> | null | undefined) {
  return (
    entry?.label?.trim() ||
    (entry?.key ? humanizePromptKey(entry.key) : translate("ui.panels.promptoverrideseditorbody.promptOverride"))
  );
}

function promptOverrideStatus(entry: PromptOverrideSummary | undefined) {
  if (!entry?.hasOverride)
    return {
      label: translate("ui.panels.promptoverrideseditorbody.statusDefault"),
      className: "bg-[var(--secondary)] text-[var(--muted-foreground)]",
    };
  if (entry.enabled) {
    return {
      label: translate("ui.panels.promptoverrideseditorbody.statusActive"),
      className: "bg-[var(--primary)]/15 text-[var(--primary)]",
    };
  }
  return {
    label: translate("ui.panels.promptoverrideseditorbody.statusPaused"),
    className: "bg-amber-500/15 text-amber-300",
  };
}

function getPromptOverrideErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.payload && typeof error.payload === "object") {
    const payload = error.payload as { unknownVariables?: unknown; error?: unknown };
    if (Array.isArray(payload.unknownVariables) && payload.unknownVariables.length > 0) {
      return translate("ui.panels.promptoverrideseditorbody.unknownVariable", {
        count: payload.unknownVariables.length,
        names: payload.unknownVariables.join(", "),
      });
    }
    if (typeof payload.error === "string" && payload.error.trim()) return payload.error;
  }
  return error instanceof Error ? error.message : translate("ui.panels.promptoverrideseditorbody.failedToSave");
}

function buildEditableDefaultTemplate(
  renderedDefault: string,
  exampleContext: Record<string, string | number | undefined> | undefined,
  variables: Array<{ name: string; example?: string }>,
) {
  if (!renderedDefault || !exampleContext) return renderedDefault;
  let template = renderedDefault;
  const candidates = variables.map((variable) => {
    const value = exampleContext[variable.name] ?? variable.example;
    const example = value === undefined || value === null ? "" : String(value);
    return { example, token: "$" + "{" + variable.name + "}" };
  });
  const exampleCounts = candidates.reduce<Record<string, number>>(
    (counts, item) => {
      if (item.example.length > 1) counts[item.example] = (counts[item.example] ?? 0) + 1;
      return counts;
    },
    Object.create(null) as Record<string, number>,
  );
  const replacements = candidates
    .filter((item) => item.example.length > 1 && exampleCounts[item.example] === 1)
    .sort((a, b) => b.example.length - a.example.length);

  for (const { example, token } of replacements) {
    template = template.split(example).join(token);
  }
  return template;
}

function renderTemplatePreview(
  template: string,
  exampleContext: Record<string, string | number | undefined> | undefined,
  variables: Array<{ name: string; example?: string }>,
) {
  const declared = new Set(variables.map((variable) => variable.name));
  const unknownVariables = new Set<string>();
  const rendered = template.replace(/\$\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (token, name: string) => {
    if (!declared.has(name)) {
      unknownVariables.add(name);
      return token;
    }
    const value = exampleContext?.[name] ?? variables.find((variable) => variable.name === name)?.example ?? "";
    return String(value);
  });
  return { rendered, unknownVariables: Array.from(unknownVariables) };
}

export function PromptOverridesEditor({
  title,
  description = "Edit the templates used by image and sprite prompt builders.",
  help,
  keys,
  preferredKey = PREFERRED_PROMPT_KEY,
  defaultOpen = false,
}: PromptOverridesEditorProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [hasOpened, setHasOpened] = useState(defaultOpen);
  const contentId = useId();

  const toggleOpen = () => {
    setHasOpened(true);
    setIsOpen((open) => !open);
  };

  return (
    <section className="overflow-hidden rounded-xl bg-[var(--secondary)]/40 ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-2 p-3">
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={isOpen}
          aria-controls={contentId}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-lg text-left transition-colors hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          <ChevronDown
            size="0.875rem"
            className={cn(
              "mt-0.5 shrink-0 text-[var(--muted-foreground)] transition-transform",
              !isOpen && "-rotate-90",
            )}
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <FileText size="0.75rem" className="text-[var(--muted-foreground)]" />
              <span className="text-xs font-medium text-[var(--foreground)]">{title}</span>
            </span>
            <span className="mt-1 block text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
              {description}
            </span>
          </span>
        </button>
        <HelpTooltip text={help} />
      </div>

      {hasOpened && (
        <div id={contentId} hidden={!isOpen} className="border-t border-[var(--border)]/70 p-3 pt-2.5">
          <PromptOverridesEditorBody keys={keys} preferredKey={preferredKey} />
        </div>
      )}
    </section>
  );
}

/** The template editor on its own; `split` lists the templates beside it, grouped by feature, for a wide window. */
export function PromptOverridesEditorBody({
  keys,
  excludeKeys,
  preferredKey = PREFERRED_PROMPT_KEY,
  split = false,
  hideList = false,
  selectedKey: controlledKey,
  onSelectKey,
}: {
  keys?: readonly string[];
  excludeKeys?: readonly string[];
  preferredKey?: string;
  split?: boolean;
  /** Split without its own list: the page shows `PromptTemplateList` elsewhere (phones still get the dropdown). */
  hideList?: boolean;
  selectedKey?: string | null;
  onSelectKey?: (key: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: entries = [], isLoading: loadingEntries, isError: listFailed } = usePromptOverrides();
  const [ownKey, setOwnKey] = useState<string | null>(null);
  const selectedKey = controlledKey !== undefined ? controlledKey : ownKey;
  const setSelectedKey = onSelectKey ?? setOwnKey;
  const keySet = useMemo(() => (keys ? new Set(keys) : null), [keys]);
  const filteredEntries = useMemo(
    () => entries.filter((entry) => (!keySet || keySet.has(entry.key)) && !(excludeKeys ?? []).includes(entry.key)),
    [entries, excludeKeys, keySet],
  );
  const selectedEntry = useMemo(
    () => filteredEntries.find((entry) => entry.key === selectedKey),
    [filteredEntries, selectedKey],
  );
  const localizedEntryLabel = (entry: PromptOverrideSummary | null | undefined) =>
    entry?.key === ROLEPLAY_GALLERY_VIDEO_DIRECTOR_PROMPT_KEY
      ? localizeUi("settings.promptOverrides.roleplayGalleryVideoDirector.label")
      : promptOverrideLabel(entry);
  const selectedEntryDescription =
    selectedEntry?.key === ROLEPLAY_GALLERY_VIDEO_DIRECTOR_PROMPT_KEY
      ? localizeUi("settings.promptOverrides.roleplayGalleryVideoDirector.description")
      : selectedEntry?.description;
  const detailQuery = usePromptOverride(selectedKey);
  const defaultQuery = usePromptOverrideDefault(selectedKey);
  const saveOverride = useSavePromptOverride();
  const resetOverride = useResetPromptOverride();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [lastError, setLastError] = useState<string | null>(null);
  // The key whose saved or built-in template the draft was filled from. Until it matches, Save stays off, so a draft
  // that never loaded (a failed request) can't overwrite a saved template, blank included.
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);

  useEffect(() => {
    if (selectedKey || filteredEntries.length === 0) return;
    setSelectedKey(filteredEntries.some((entry) => entry.key === preferredKey) ? preferredKey : filteredEntries[0].key);
  }, [filteredEntries, preferredKey, selectedKey, setSelectedKey]);

  useEffect(() => {
    if (!selectedKey || filteredEntries.length === 0) return;
    if (!filteredEntries.some((entry) => entry.key === selectedKey)) setSelectedKey(filteredEntries[0].key);
  }, [filteredEntries, selectedKey, setSelectedKey]);

  const detail = detailQuery.data;
  const variables = useMemo(
    () => detail?.variables ?? selectedEntry?.variables ?? [],
    [detail?.variables, selectedEntry?.variables],
  );
  const defaultTemplate = useMemo(
    () => buildEditableDefaultTemplate(defaultQuery.data?.template ?? "", defaultQuery.data?.exampleContext, variables),
    [defaultQuery.data?.exampleContext, defaultQuery.data?.template, variables],
  );
  const sourceTemplate = detail?.override?.template ?? defaultTemplate;
  const sourceEnabled = detail?.override?.enabled ?? true;
  const loadingPrompt = !!selectedKey && (detailQuery.isLoading || defaultQuery.isLoading);
  const status = promptOverrideStatus(selectedEntry);
  const isDirty = draft !== sourceTemplate || enabled !== sourceEnabled;
  const allowEmpty = selectedEntry?.allowEmpty === true;
  const canSave =
    !!selectedKey &&
    hydratedKey === selectedKey &&
    (allowEmpty || draft.trim().length > 0) &&
    isDirty &&
    !saveOverride.isPending &&
    !loadingPrompt;
  const canReset = !!selectedKey && (detail?.override || draft !== defaultTemplate) && !resetOverride.isPending;
  const renderedPreview = useMemo(
    () => renderTemplatePreview(draft, defaultQuery.data?.exampleContext, variables),
    [defaultQuery.data?.exampleContext, draft, variables],
  );

  useEffect(() => {
    if (!selectedKey || !defaultQuery.data || !detailQuery.data) return;
    setDraft(sourceTemplate);
    setEnabled(sourceEnabled);
    setHydratedKey(selectedKey);
    setLastError(null);
  }, [defaultQuery.data, detailQuery.data, selectedKey, sourceEnabled, sourceTemplate]);

  const insertVariable = (name: string) => {
    const token = "$" + "{" + name + "}";
    const textarea = textareaRef.current;
    if (!textarea) {
      setDraft((current) => `${current}${token}`);
      return;
    }
    const start = textarea.selectionStart ?? draft.length;
    const end = textarea.selectionEnd ?? draft.length;
    const nextDraft = `${draft.slice(0, start)}${token}${draft.slice(end)}`;
    setDraft(nextDraft);
    setLastError(null);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + token.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleSave = async () => {
    if (!selectedKey || hydratedKey !== selectedKey) return;
    if (!allowEmpty && !draft.trim()) {
      setLastError(localizeUi("ui.panels.promptoverrideseditorbody.templateMustNotBeEmpty"));
      return;
    }
    try {
      setLastError(null);
      await saveOverride.mutateAsync({ key: selectedKey, template: draft, enabled });
      toast.success(localizeUi("ui.panels.promptoverrideseditorbody.promptOverrideSaved"));
    } catch (error) {
      const message = getPromptOverrideErrorMessage(error);
      setLastError(message);
      toast.error(message);
    }
  };

  const handleReset = async () => {
    if (!selectedKey) return;
    if (!detail?.override) {
      setDraft(defaultTemplate);
      setEnabled(true);
      setLastError(null);
      return;
    }

    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.panels.promptoverrideseditorbody.resetPromptOverride"),
      message: localizeUi("ui.panels.promptoverrideseditorbody.value1WillUseItsBuiltInDefaultAgainYour", {
        value1: localizedEntryLabel(selectedEntry),
      }),
      confirmLabel: localizeUi("ui.panels.promptoverrideseditorbody.resetToDefault"),
      tone: "destructive",
    });
    if (!confirmed) return;

    try {
      setLastError(null);
      await resetOverride.mutateAsync(selectedKey);
      setDraft(defaultTemplate);
      setEnabled(true);
      toast.success(localizeUi("ui.panels.promptoverrideseditorbody.promptOverrideResetToDefault"));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : localizeUi("ui.panels.promptoverrideseditorbody.failedToReset");
      setLastError(message);
      toast.error(message);
    }
  };

  if (listFailed) {
    return (
      <div className="flex items-start gap-2 text-xs text-[var(--destructive)]">
        <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0" />
        {localizeUi("ui.panels.promptoverrideseditorbody.couldNotLoadRegisteredPromptOverrides")}
      </div>
    );
  }

  const picker = (
    <div className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-2">
        <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.promptoverrideseditorbody.registeredPrompt")}
        </span>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[0.5625rem] font-semibold", status.className)}>
          {loadingEntries ? localizeUi("ui.panels.promptoverrideseditorbody.loading") : status.label}
        </span>
      </span>
      <Select
        value={selectedKey}
        options={filteredEntries.map((entry) => ({ value: entry.key, label: localizedEntryLabel(entry) }))}
        disabled={loadingEntries || filteredEntries.length === 0}
        onChange={setSelectedKey}
        label={localizeUi("ui.panels.promptoverrideseditorbody.registeredPrompt")}
        placeholder={
          loadingEntries
            ? localizeUi("ui.panels.promptoverrideseditorbody.loadingPrompts")
            : filteredEntries.length === 0
              ? localizeUi("ui.panels.promptoverrideseditorbody.noRegisteredPrompts")
              : undefined
        }
        className="w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)] disabled:opacity-60"
      />
    </div>
  );
  const editor = (
    <>
      {selectedEntry && (
        <p className="rounded-lg bg-[var(--background)]/50 px-2.5 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]/70">
          {selectedEntryDescription}
        </p>
      )}

      {variables.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {variables.map((variable) => (
              <SettingsButton
                variant="chip"
                key={variable.name}
                onClick={() => insertVariable(variable.name)}
                title={
                  selectedEntry?.key === ROLEPLAY_GALLERY_VIDEO_DIRECTOR_PROMPT_KEY &&
                  variable.name === "durationSeconds"
                    ? localizeUi("settings.promptOverrides.roleplayGalleryVideoDirector.durationSeconds")
                    : variable.description
                }
                // Compact regular-weight chips keep two per row in the default panel width (#7174).
                className="mari-chrome-control--regular-label font-mono text-[0.6rem]"
              >
                <Code2 size="0.625rem" />
                {"${" + variable.name + "}"}
              </SettingsButton>
            ))}
          </div>
        </div>
      )}

      <label className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.promptoverrideseditorbody.template")}
          </span>
          <span className="text-[0.5625rem] text-[var(--muted-foreground)]">
            {formatEstimatedTokens(loadingPrompt ? 0 : estimateTextTokens(draft), localizeUi)}
          </span>
        </div>
        <textarea
          ref={textareaRef}
          value={loadingPrompt ? "" : draft}
          disabled={loadingPrompt || !selectedKey}
          onChange={(event) => {
            setDraft(event.target.value);
            setLastError(null);
          }}
          placeholder={
            loadingPrompt
              ? localizeUi("ui.panels.promptoverrideseditorbody.loadingTemplate")
              : localizeUi("ui.panels.promptoverrideseditorbody.writeAPromptTemplate")
          }
          className="min-h-52 resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] p-2.5 font-mono text-[0.6875rem] leading-relaxed text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)]/45 focus:border-[var(--primary)]/50 disabled:cursor-wait disabled:opacity-60"
        />
      </label>

      <div className="rounded-lg bg-[var(--background)]/55 p-2.5 ring-1 ring-[var(--border)]/70">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.promptoverrideseditorbody.renderedPreview")}
          </span>
          <span className="text-[0.5625rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.promptoverrideseditorbody.exampleValues")}
          </span>
        </div>
        <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--secondary)]/70 p-2 font-mono text-[0.625rem] leading-relaxed text-[var(--foreground)]">
          {loadingPrompt
            ? localizeUi("ui.panels.promptoverrideseditorbody.loadingPreview")
            : renderedPreview.rendered || localizeUi("ui.panels.promptoverrideseditorbody.nothingToPreview")}
        </pre>
        {renderedPreview.unknownVariables.length > 0 && (
          <p className="mt-1.5 text-[0.5625rem] text-amber-500">
            {localizeUi("ui.panels.promptoverrideseditorbody.unknownVariables")}{" "}
            {renderedPreview.unknownVariables.join(", ")}
          </p>
        )}
      </div>

      <SettingsSwitch
        label={localizeUi("ui.panels.promptoverrideseditorbody.applyThisOverride")}
        description={localizeUi("ui.panels.promptoverrideseditorbody.turnThisOffToKeepTheTemplateSavedWithout")}
        checked={enabled}
        disabled={loadingPrompt || !selectedKey}
        onChange={setEnabled}
        labelPosition="start"
        className="justify-between rounded-lg bg-[var(--background)]/45 px-2.5 py-2 ring-1 ring-[var(--border)]/70"
        labelClassName="text-xs font-medium text-[var(--foreground)]"
      />

      {lastError && (
        <div className="flex items-start gap-1.5 rounded-lg bg-[var(--destructive)]/10 px-2.5 py-2 text-[0.625rem] text-[var(--destructive)] ring-1 ring-[var(--destructive)]/20">
          <AlertTriangle size="0.75rem" className="mt-0.5 shrink-0" />
          <span>{lastError}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <SettingsButton onClick={() => void handleSave()} disabled={!canSave} variant="primary" className="flex-auto">
          {saveOverride.isPending ? <Spinner size="sm" /> : <Save size="0.75rem" />}
          {localizeUi("ui.noodle.noodlehome.save")}
        </SettingsButton>
        <SettingsButton onClick={() => void handleReset()} disabled={!canReset} className="flex-auto">
          {resetOverride.isPending ? (
            <Spinner size="sm" />
          ) : detail?.override ? (
            <RotateCcw size="0.75rem" />
          ) : (
            <Sparkles size="0.75rem" />
          )}
          {localizeUi("ui.panels.promptoverrideseditorbody.resetToDefault")}
        </SettingsButton>
      </div>

      {detail?.override && !isDirty && (
        <div className="flex items-center gap-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
          <Check size="0.6875rem" className="text-green-500" />
          {localizeUi("chat.settings.inlineEditor.saved")}{" "}
          {new Date(detail.override.updatedAt).toLocaleString(uiLocale())}
        </div>
      )}
    </>
  );

  if (split)
    return (
      <div className={cn("grid gap-3", !hideList && "md:grid-cols-[minmax(11rem,15rem)_minmax(0,1fr)]")}>
        {!hideList && (
          <PromptTemplateList
            keys={keys}
            excludeKeys={excludeKeys}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            className="hidden md:flex md:max-h-[min(34rem,60vh)] md:overflow-y-auto md:pe-1"
          />
        )}
        <div className="flex min-w-0 flex-col gap-2.5">
          {/* Phones and tablets: the dropdown instead of the long list. */}
          <div className="md:hidden">{picker}</div>
          <span
            className={cn(
              "hidden self-start rounded-full px-2 py-0.5 text-[0.5625rem] font-semibold md:block",
              status.className,
            )}
          >
            {status.label}
          </span>
          {editor}
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-2.5">
      {picker}
      {editor}
    </div>
  );
}

/** The templates as a list, under one heading per feature (the key before the dot), with a dot on changed ones. */
export function PromptTemplateList({
  keys,
  excludeKeys,
  selectedKey,
  onSelect,
  className,
}: {
  keys?: readonly string[];
  excludeKeys?: readonly string[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  className?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: entries = [], isLoading } = usePromptOverrides();
  const shown = entries.filter(
    (entry) => (!keys || keys.includes(entry.key)) && !(excludeKeys ?? []).includes(entry.key),
  );
  const groups = [...new Set(shown.map((entry) => entry.key.split(".")[0]!))].map((group) => ({
    group,
    entries: shown.filter((entry) => entry.key.split(".")[0] === group),
  }));
  const label = (entry: PromptOverrideSummary) =>
    entry.key === ROLEPLAY_GALLERY_VIDEO_DIRECTOR_PROMPT_KEY
      ? localizeUi("settings.promptOverrides.roleplayGalleryVideoDirector.label")
      : promptOverrideLabel(entry);
  return (
    <nav
      aria-label={localizeUi("ui.panels.promptoverrideseditorbody.registeredPrompt")}
      data-prompt-template-list
      className={cn("min-w-0 flex-col gap-2", className ?? "flex")}
    >
      {isLoading && <Spinner size="sm" />}
      {groups.map(({ group, entries: groupEntries }) => (
        <div key={group} className="flex flex-col">
          <p className="px-2 pb-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {humanizePromptKey(group)}
          </p>
          {groupEntries.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => onSelect(entry.key)}
              aria-current={entry.key === selectedKey ? "true" : undefined}
              className={cn(
                "flex min-h-8 items-center gap-2 rounded-md px-2 text-start text-xs transition-colors",
                entry.key === selectedKey
                  ? "bg-[var(--primary)]/12 text-[var(--foreground)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)] hover:text-[var(--foreground)]",
              )}
            >
              <span className="min-w-0 flex-1 truncate">{label(entry)}</span>
              {entry.hasOverride && (
                <span
                  aria-label={promptOverrideStatus(entry).label}
                  title={promptOverrideStatus(entry).label}
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    entry.enabled ? "bg-[var(--primary)]" : "bg-amber-400",
                  )}
                />
              )}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
