// ──────────────────────────────────────────────
// Card version history: the saved versions under a card's metadata, with compare, rename, restore, delete and
// reset. One panel for both libraries; each editor passes its own snapshot shape, compare fields and formatter.
// ──────────────────────────────────────────────
import { useState } from "react";
import { VersionDiffText } from "./VersionDiffText";
import { toast } from "sonner";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Columns2, History, Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { CardLibrary, CharacterCardVersion } from "@marinara-engine/shared";
import {
  useCardVersions,
  useDeleteCardVersion,
  useRenameCardVersion,
  useResetCardVersions,
  useRestoreCardVersion,
} from "../../hooks/use-characters";
import { showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { formatCardVersionTimestamp, getCardVersionTitle } from "../../lib/card-version-history";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";
import { Spinner } from "../ui/Spinner";

/** A saved version, whatever its library: the shared fields plus that library's snapshot. */
export type CardVersionRow<TData> = Omit<CharacterCardVersion, "characterId" | "data"> & { data: TData };

export type CardVersionCompareField = { key: string; label: string; labelKey?: string };

// Copy that names the library; everything else is shared.
const CARD_VERSION_COPY = {
  character: {
    restoreTitle: "ui.characters.characterversionhistorypanel.restoreCharacterVersion",
    restoreMessage: "ui.characters.characterversionhistorypanel.restoreValue1ToValue2TheCurrentCardWillBecome",
    restoreFailed: "ui.characters.characterversionhistorypanel.failedToRestoreCharacterVersion",
    deleteMessage: "ui.characters.characterversionhistorypanel.deleteValue1FromVersionHistoryThisDoesNotChange",
    deleteFailed: "ui.characters.characterversionhistorypanel.failedToDeleteCharacterVersion",
    thisCard: "ui.characters.charactereditor.thisCharacter",
    emptyHint: "ui.characters.characterversionhistorypanel.previousCardStatesWillAppearHereAfterTheNext",
    compareWithCurrent: "ui.characters.characterversionhistorypanel.compareWithCurrentCard",
    currentCard: "ui.characters.characterversionhistorypanel.currentCard",
  },
  persona: {
    restoreTitle: "ui.personas.personaversionhistorypanel.restorePersonaVersion",
    restoreMessage: "ui.personas.personaversionhistorypanel.restoreValue1ToValue2TheCurrentPersonaCardWill",
    restoreFailed: "ui.personas.personaversionhistorypanel.failedToRestorePersonaVersion",
    deleteMessage: "ui.personas.personaversionhistorypanel.deleteValue1FromVersionHistoryThisDoesNotChange",
    deleteFailed: "ui.personas.personaversionhistorypanel.failedToDeletePersonaVersion",
    thisCard: "ui.personas.personaversionhistorypanel.thisPersona",
    emptyHint: "ui.personas.personaversionhistorypanel.previousPersonaStatesWillAppearHereAfterTheNext",
    compareWithCurrent: "ui.personas.personaversionhistorypanel.compareWithCurrentPersona",
    currentCard: "ui.personas.personaversionhistorypanel.currentPersona",
  },
} as const;

export function CardVersionHistoryPanel<TData>({
  library,
  cardId,
  cardName,
  currentData,
  currentVersionLabel,
  currentComment,
  currentAvatarPath,
  hasUnsavedChanges,
  compareFields,
  formatField,
}: {
  library: CardLibrary;
  cardId: string | null;
  cardName: string;
  /** The live card in the same shape as a saved version's `data`, so `formatField` reads both alike. */
  currentData: TData;
  currentVersionLabel: string;
  currentComment: string;
  currentAvatarPath: string | null;
  hasUnsavedChanges: boolean;
  compareFields: readonly CardVersionCompareField[];
  formatField: (data: TData, key: string) => string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const copy = CARD_VERSION_COPY[library];
  const { data: versions = [], isLoading } = useCardVersions<CardVersionRow<TData>>(library, cardId);
  const restoreVersion = useRestoreCardVersion(library);
  const deleteVersion = useDeleteCardVersion(library);
  const renameVersion = useRenameCardVersion(library);
  const resetVersions = useResetCardVersions(library);
  const [selectedVersion, setSelectedVersion] = useState<CardVersionRow<TData> | null>(null);
  const savedVersionCount = versions.filter((version) => !version.isCurrent).length;
  const getVersionTitle = (version: CardVersionRow<TData>) => getCardVersionTitle(version, localizeUi);
  const versionMutationPending =
    restoreVersion.isPending || deleteVersion.isPending || renameVersion.isPending || resetVersions.isPending;

  if (!cardId) return null;

  const displayName = cardName || localizeUi(copy.thisCard);

  const handleRestore = async (version: CardVersionRow<TData>) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi(copy.restoreTitle),
      message: localizeUi(copy.restoreMessage, { value1: displayName, value2: getVersionTitle(version) }),
      confirmLabel: localizeUi("ui.chat.databaseworkspaceapprovalcard.restore"),
    });
    if (!confirmed) return;
    try {
      await restoreVersion.mutateAsync({ id: cardId, versionId: version.id });
      toast.success(
        localizeUi("ui.characters.characterversionhistorypanel.restoredValue1", { value1: getVersionTitle(version) }),
      );
      setSelectedVersion(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi(copy.restoreFailed));
    }
  };

  const handleDeleteVersion = async (version: CardVersionRow<TData>) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.characters.characterversionhistorypanel.deleteSavedVersion"),
      message: localizeUi(copy.deleteMessage, { value1: getVersionTitle(version) }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteVersion.mutateAsync({ id: cardId, versionId: version.id });
      toast.success(
        localizeUi("ui.characters.characterversionhistorypanel.deletedValue1", { value1: getVersionTitle(version) }),
      );
      setSelectedVersion((current) => (current?.id === version.id ? null : current));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi(copy.deleteFailed));
    }
  };

  const handleRenameVersion = async (version: CardVersionRow<TData>) => {
    const nextVersion = await showPromptDialog({
      title: localizeUi("ui.cardversionhistory.renameVersion"),
      message: localizeUi("ui.cardversionhistory.renameVersionMessage", { value1: getVersionTitle(version) }),
      defaultValue: version.version,
      placeholder: localizeUi("ui.cardversionhistory.versionPlaceholder"),
      confirmLabel: localizeUi("ui.cardversionhistory.save"),
      tone: "accent",
    });
    const trimmedVersion = nextVersion?.trim();
    if (!trimmedVersion || trimmedVersion === version.version) return;
    try {
      await renameVersion.mutateAsync({ id: cardId, versionId: version.id, version: trimmedVersion });
      toast.success(
        localizeUi("ui.cardversionhistory.renamedVersion", {
          value1: getVersionTitle(version),
          value2: trimmedVersion,
        }),
      );
      setSelectedVersion(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("ui.cardversionhistory.failedToRenameVersion"));
    }
  };

  const handleResetVersions = async () => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.cardversionhistory.resetVersioningForValue1", { value1: displayName }),
      message: localizeUi("ui.cardversionhistory.resetVersioningMessage", { value1: displayName }),
      confirmLabel: localizeUi("ui.cardversionhistory.reset"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await resetVersions.mutateAsync(cardId);
      toast.success(localizeUi("ui.cardversionhistory.resetVersioningSuccess", { value1: displayName }));
      setSelectedVersion(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("ui.cardversionhistory.failedToResetVersioning"));
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
          <History size="0.75rem" />
          {localizeUi("ui.characters.characterversionhistorypanel.versionHistory")}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleResetVersions}
            disabled={isLoading || versionMutationPending || hasUnsavedChanges}
            className="mari-editor-action mari-editor-action--compact inline-flex h-7 px-2 text-[0.625rem]"
            title={localizeUi(
              hasUnsavedChanges
                ? "ui.cardversionhistory.saveOrDiscardEditsBeforeResettingVersioning"
                : "ui.cardversionhistory.resetVersioning",
            )}
          >
            {resetVersions.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
            {localizeUi("ui.cardversionhistory.reset")}
          </button>
          <span className="mari-editor-chip mari-editor-chip--accent px-2 py-0.5 text-[0.625rem]">
            {isLoading
              ? localizeUi("ui.characters.characterversionhistorypanel.loading")
              : localizeUi("ui.characters.characterversionhistorypanel.value1Saved", { value1: savedVersionCount })}
          </span>
        </div>
      </div>

      {versions.length === 0 ? (
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi(copy.emptyHint)}
        </p>
      ) : (
        <div className="mt-2 flex max-h-36 flex-col gap-1.5 overflow-y-auto pr-1">
          {versions.map((version) => (
            <div
              key={version.id}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (!version.isCurrent) setSelectedVersion(version);
                }}
                disabled={version.isCurrent}
                className="min-w-0 flex-1 text-left disabled:cursor-default"
                title={version.isCurrent ? undefined : localizeUi(copy.compareWithCurrent)}
              >
                <span className="block truncate text-[0.6875rem] font-medium text-[var(--foreground)]">
                  {getVersionTitle(version)}
                </span>
                <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
                  {formatCardVersionTimestamp(version.createdAt)}
                  {!version.isCurrent && version.source && version.source !== "manual"
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", { value1: version.source })
                    : ""}
                </span>
              </button>
              {!version.isCurrent && (
                <>
                  {/* A visible Compare, not only a click on the row (QC panel 6, p3-07). */}
                  <button
                    type="button"
                    onClick={() => setSelectedVersion(version)}
                    className="mari-editor-action mari-editor-action--compact inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi(copy.compareWithCurrent)}
                    aria-label={localizeUi(copy.compareWithCurrent)}
                  >
                    <Columns2 size="0.75rem" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRenameVersion(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.cardversionhistory.renameThisSavedVersion")}
                  >
                    {renameVersion.isPending && renameVersion.variables?.versionId === version.id ? (
                      <Spinner size="sm" />
                    ) : (
                      <Pencil size="0.75rem" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRestore(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.characters.characterversionhistorypanel.restoreThisVersion")}
                  >
                    {restoreVersion.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteVersion(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact mari-editor-action--accent inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.characters.characterversionhistorypanel.deleteThisSavedVersion")}
                  >
                    {deleteVersion.isPending && deleteVersion.variables?.versionId === version.id ? (
                      <Spinner size="sm" />
                    ) : (
                      <Trash2 size="0.75rem" />
                    )}
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!selectedVersion}
        onClose={() => setSelectedVersion(null)}
        title={
          selectedVersion
            ? localizeUi("ui.characters.characterversionhistorypanel.compareValue1", {
                value1: getVersionTitle(selectedVersion),
              })
            : localizeUi("ui.characters.characterversionhistorypanel.compareVersion")
        }
        width="max-w-5xl"
        footer={
          selectedVersion ? (
            <button
              type="button"
              onClick={() => handleRestore(selectedVersion)}
              disabled={restoreVersion.isPending}
              className={SHEET_BUTTON_PRIMARY}
            >
              {restoreVersion.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
              {localizeUi("ui.characters.characterversionhistorypanel.restoreThisVersion")}
            </button>
          ) : undefined
        }
      >
        {selectedVersion && (
          <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto">
            <div className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-xs md:grid-cols-2">
              <div>
                <p className="font-semibold text-[var(--foreground)]">{localizeUi(copy.currentCard)}</p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.charactereditor.v")}
                  {currentVersionLabel || "1.0"}
                  {currentComment
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", { value1: currentComment })
                    : ""}
                  {currentAvatarPath ? localizeUi("ui.characters.characterversionhistorypanel.hasAvatar") : ""}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[var(--foreground)]">{getVersionTitle(selectedVersion)}</p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {formatCardVersionTimestamp(selectedVersion.createdAt)}
                  {selectedVersion.reason
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", {
                        value1: selectedVersion.reason,
                      })
                    : ""}
                  {selectedVersion.avatarPath ? localizeUi("ui.characters.characterversionhistorypanel.hasAvatar") : ""}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {compareFields.map((field) => {
                const currentValue = formatField(currentData, field.key);
                const savedValue = formatField(selectedVersion.data, field.key);
                const changed = currentValue !== savedValue;
                if (!changed && !currentValue && !savedValue) return null;
                return (
                  <div key={field.key} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        {field.labelKey ? localizeUi(field.labelKey) : field.label}
                      </span>
                      {changed && (
                        <span className="rounded-full bg-[var(--primary)]/10 px-2 py-0.5 text-[0.625rem] font-medium text-[var(--primary)]">
                          {localizeUi("ui.characters.characterversionhistorypanel.changed")}
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      <div className="min-h-20 min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg bg-[var(--secondary)] p-2 text-xs leading-relaxed text-[var(--foreground)]">
                        {currentValue ? (
                          <VersionDiffText current={currentValue} saved={savedValue} side="current" />
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {localizeUi("ui.characters.characterversionhistorypanel.empty")}
                          </span>
                        )}
                      </div>
                      <div className="min-h-20 min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg bg-[var(--secondary)] p-2 text-xs leading-relaxed text-[var(--foreground)]">
                        {savedValue ? (
                          <VersionDiffText current={currentValue} saved={savedValue} side="saved" />
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {localizeUi("ui.characters.characterversionhistorypanel.empty")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
