// Character Regex Scripts — scoped-regex manager for the Advanced tab.
// Lists, creates, edits, deletes, imports and exports the regex scripts that
// target THIS character. These scripts are intentionally kept off the global
// Presets → Regexes list; they apply only when a chat's "Scoped Regex Scripts"
// mode includes this character.
import { useCallback, useMemo, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { Download, Pencil, Plus, Regex, Trash2, Upload } from "lucide-react";
import {
  useRegexScripts,
  useImportRegexScripts,
  useDeleteRegexScript,
  useUpdateRegexScript,
  type RegexScriptRow,
} from "../../hooks/use-regex-scripts";
import { useUIStore } from "../../stores/ui.store";
import { hasEditorLeaveHandler } from "../../lib/editor-leave";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { downloadJsonFile } from "../../lib/download-json";
import { isPatternSafe } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import {
  createRegexScriptExport,
  describeImportProblem,
  getNextRegexOrderBase,
  getRegexImportEntries,
  getUnsupportedStRegexPlacements,
  normalizeRegexImportEntry,
  parseStringArray,
  regexImportSkipReason,
} from "../../lib/regex-script-transfer";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { useTranslation as useUiTranslation } from "react-i18next";

export function CharacterRegexSection({
  characterId,
  characterName,
}: {
  characterId: string | null;
  characterName?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: regexScripts } = useRegexScripts();
  const importRegexes = useImportRegexScripts();
  const updateRegex = useUpdateRegexScript();
  const deleteRegex = useDeleteRegexScript();
  const openRegexDetail = useUIStore((s) => s.openRegexDetail);
  const editorDirty = useUIStore((s) => s.editorDirty);
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarning, setImportWarning] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const scopedScripts = useMemo(() => {
    if (!characterId) return [];
    return ((regexScripts ?? []) as RegexScriptRow[])
      .filter((script) => parseStringArray(script.targetCharacterIds).includes(characterId))
      .sort((a, b) => a.order - b.order);
  }, [regexScripts, characterId]);

  // Opening the full regex editor leaves (and unmounts) the character editor.
  // Warn first if the character has unsaved changes so they aren't lost silently.
  const openEditorGuarded = useCallback(
    async (id: string, options?: { defaultCharacterIds?: string[] }) => {
      if (editorDirty && !hasEditorLeaveHandler(useUIStore.getState())) {
        const proceed = await showConfirmDialog({
          title: localizeUi("ui.characters.characterregexsection.unsavedChanges"),
          message: localizeUi(
            "ui.characters.characterregexsection.thisCharacterHasUnsavedChangesOpeningTheRegexEditor",
          ),
          confirmLabel: localizeUi("ui.characters.characterregexsection.discardContinue"),
          tone: "destructive",
        });
        if (!proceed) return;
      }
      openRegexDetail(id, {
        ...options,
        ...(characterId ? { returnTo: { characterId, tab: "advanced" } } : {}),
      });
    },
    [editorDirty, openRegexDetail, characterId, localizeUi],
  );

  const handleCreate = useCallback(() => {
    if (!characterId) return;
    void openEditorGuarded("__new__", { defaultCharacterIds: [characterId] });
  }, [characterId, openEditorGuarded]);

  const handleExport = useCallback(() => {
    if (scopedScripts.length === 0) {
      toast.error(localizeUi("ui.characters.characterregexsection.noRegexesToExport"));
      return;
    }
    const safeName =
      (characterName ?? "character")
        .trim()
        .replace(/[^a-z0-9_-]+/gi, "-")
        .toLowerCase() || "character";
    void downloadJsonFile(
      createRegexScriptExport(scopedScripts, { withCharacterIds: false }),
      `${safeName}-regexes.json`,
    ).then((saveStatus) => {
      if (saveStatus === "saved")
        toast.success(localizeUi("regex.library.exportedRegexes", { count: scopedScripts.length }));
    });
  }, [scopedScripts, characterName, localizeUi]);

  const handleImport = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      setImportError(null);
      setImportWarning(null);
      setImportSuccess(null);
      const file = event.target.files?.[0];
      if (!file || !characterId) return;

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const entries = getRegexImportEntries(parsed);
        if (entries.length === 0)
          throw new Error(localizeUi("ui.characters.characterregexsection.noRegexScriptsFoundInFile"));

        let imported = 0;
        const failed: string[] = [];
        const warnings: string[] = [];
        const orderBase = getNextRegexOrderBase((regexScripts ?? []) as RegexScriptRow[]);
        // Force-scope every imported script to this character.
        const scripts = entries.map((entry, index) => {
          const script = normalizeRegexImportEntry(entry, orderBase + index);
          return script && { ...script, targetCharacterIds: [characterId] };
        });
        const results = await importRegexes.mutateAsync(scripts.filter((script) => script !== null));
        for (const [index, entry] of entries.entries()) {
          const unsupportedPlacements = getUnsupportedStRegexPlacements(entry);
          const normalized = scripts[index];
          if (!normalized) {
            const skipReason = regexImportSkipReason(entry);
            failed.push(
              localizeUi("ui.regex.importEntryRejected", {
                number: index + 1,
                reason: skipReason ?? localizeUi("ui.regex.importEntryMissingFields"),
              }),
            );
            continue;
          }
          const result = results.shift()!;
          if ("details" in result) {
            failed.push(
              localizeUi("ui.characters.characterregexsection.importEntryFailed", {
                number: index + 1,
                name: normalized.name,
                reason: describeImportProblem(result),
              }),
            );
            continue;
          }
          imported++;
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
                count: unsupportedPlacements.length,
                value1: index + 1,
                value2: unsupportedPlacements.join(", "),
              }),
            );
          }
        }

        if (imported > 0) {
          setImportSuccess(localizeUi("ui.characters.characterregexsection.imported", { count: imported }));
        }
        if (failed.length > 0) {
          setImportError(
            localizeUi("ui.characters.characterregexsection.skipped", { count: failed.length, reason: failed[0] }),
          );
        }
        if (warnings.length > 0) {
          setImportWarning(warnings.join(" "));
        }
        if (imported === 0 && failed.length === 0) {
          setImportError(localizeUi("ui.panels.regexsection.noValidScriptsFound"));
        }
      } catch (error) {
        setImportError(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.characterregexsection.failedToImportRegexScripts"),
        );
      }

      event.target.value = "";
    },
    [characterId, importRegexes, regexScripts, localizeUi],
  );

  const handleDelete = useCallback(
    async (script: RegexScriptRow) => {
      if (
        await showConfirmDialog({
          title: localizeUi("ui.characters.characterregexsection.deleteRegex_80a90f1"),
          message: localizeUi("ui.characters.characterregexsection.deleteValue1", { value1: script.name }),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        })
      ) {
        deleteRegex.mutate(script.id);
      }
    },
    [deleteRegex, localizeUi],
  );

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Regex size="0.875rem" className="mari-chrome-accent-icon mari-accent-animated" />
          {localizeUi("ui.characters.characterregexsection.regexScripts")}
        </span>
        {characterId && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCreate}
              className="mari-chrome-accent-text-muted mari-accent-animated rounded-lg p-1.5 transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]"
              title={localizeUi("ui.characters.characterregexsection.createRegex")}
            >
              <Plus size="0.8125rem" />
            </button>
            <label
              className="mari-chrome-accent-text-muted mari-accent-animated inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]"
              title={localizeUi("ui.characters.characterregexsection.importRegexesFromJson")}
            >
              <input type="file" accept="application/json" className="hidden" onChange={handleImport} />
              <Upload size="0.8125rem" />
            </label>
            <button
              type="button"
              onClick={handleExport}
              disabled={scopedScripts.length === 0}
              className="mari-chrome-accent-text-muted mari-accent-animated rounded-lg p-1.5 transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] disabled:cursor-not-allowed disabled:opacity-35"
              title={localizeUi("ui.characters.characterregexsection.exportRegexesToJson")}
            >
              <Download size="0.8125rem" />
            </button>
          </div>
        )}
      </div>

      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
        {localizeUi("ui.characters.characterregexsection.findReplacePatternsScopedToThisCharacterTheyStay")}
      </p>

      {!characterId ? (
        <p className="py-1 text-[0.6875rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.characterregexsection.saveThisCharacterFirstToAddScopedRegexScripts")}
        </p>
      ) : (
        <>
          {importError && <div className="text-xs text-red-500">{importError}</div>}
          {importWarning && <div className="text-xs text-amber-500">{importWarning}</div>}
          {importSuccess && <div className="text-xs text-green-500">{importSuccess}</div>}
          {scopedScripts.length === 0 ? (
            <p className="py-1 text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.characterregexsection.noRegexScriptsForThisCharacterYet")}
            </p>
          ) : (
            <div className="space-y-1">
              {scopedScripts.map((script) => {
                const placements = parseStringArray(script.placement);
                const enabled = script.enabled === "true";
                return (
                  <div
                    key={script.id}
                    className={cn(
                      "flex items-start gap-2.5 rounded-xl p-2 transition-colors hover:bg-[var(--secondary)]",
                      !enabled && "opacity-50",
                    )}
                  >
                    <Regex size="0.875rem" className="mari-chrome-accent-icon mari-accent-animated mt-0.5 shrink-0" />
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => void openEditorGuarded(script.id)}
                    >
                      <div className="text-xs font-medium">{script.name}</div>
                      <div className="mt-0.5 flex items-center gap-1">
                        {placements.map((placement) => (
                          <span
                            key={placement}
                            className="rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]"
                          >
                            {placement === "ai_output"
                              ? localizeUi("ui.characters.characterregexsection.ai")
                              : localizeUi("ui.characters.advancedtab.user")}
                          </span>
                        ))}
                        <span className="max-w-[6.25rem] truncate font-mono text-[0.5625rem] text-[var(--muted-foreground)]">
                          /{script.findRegex}/{script.flags}
                        </span>
                      </div>
                    </button>
                    <SettingsSwitch
                      ariaLabel={enabled ? "Disable regex" : "Enable regex"}
                      title={
                        enabled
                          ? localizeUi("ui.characters.characterregexsection.disableRegex")
                          : localizeUi("ui.characters.characterregexsection.enableRegex")
                      }
                      checked={enabled}
                      onChange={(checked) => updateRegex.mutate({ id: script.id, enabled: checked })}
                      className="mt-0.5 shrink-0 p-0 hover:bg-transparent"
                    />
                    <button
                      type="button"
                      className="mari-chrome-accent-text-muted mari-accent-animated mt-1.5 shrink-0 transition-colors hover:text-[var(--marinara-chat-chrome-button-text-hover)]"
                      title={localizeUi("ui.characters.characterregexsection.editRegex")}
                      onClick={() => void openEditorGuarded(script.id)}
                    >
                      <Pencil size="0.8125rem" />
                    </button>
                    <button
                      type="button"
                      className="mt-1.5 shrink-0 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                      title={localizeUi("ui.characters.characterregexsection.deleteRegex")}
                      onClick={() => handleDelete(script)}
                    >
                      <Trash2 size="0.8125rem" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
