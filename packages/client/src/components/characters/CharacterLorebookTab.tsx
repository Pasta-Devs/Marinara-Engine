// A character's Lorebook section: the embedded character book and its entries.
// ──────────────────────────────────────────────
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
// ──────────────────────────────────────────────
import { useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { characterKeys } from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { lorebookKeys, useLorebook, useUpdateLorebook } from "../../hooks/use-lorebooks";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { Library, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { api } from "../../lib/api-client";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { type CharacterData } from "@marinara-engine/shared";
import { LorebookAssignmentSection } from "../lorebooks/LorebookAssignmentSection";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";

export function LorebookTab({
  characterId,
  formData,
  embedding,
  isEmbeddingInFlight,
  onEmbedded,
  onEmbeddingChange,
  onUnembed,
}: {
  characterId: string | null;
  formData: CharacterData;
  embedding?: boolean;
  isEmbeddingInFlight?: () => boolean;
  onEmbedded?: (lorebookId: string, characterBook: unknown) => void;
  onEmbeddingChange?: (embedding: boolean) => void;
  onUnembed?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const book = formData.character_book;
  const entries = book?.entries ?? [];
  const qc = useQueryClient();
  const openLorebookDetail = useUIStore((s) => s.openLorebookDetail);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const importMetadata =
    formData.extensions.importMetadata && typeof formData.extensions.importMetadata === "object"
      ? (formData.extensions.importMetadata as Record<string, unknown>)
      : {};
  const embeddedLorebookMetadata =
    importMetadata.embeddedLorebook && typeof importMetadata.embeddedLorebook === "object"
      ? (importMetadata.embeddedLorebook as Record<string, unknown>)
      : {};
  const rawLinkedLorebookId =
    typeof embeddedLorebookMetadata.lorebookId === "string" ? embeddedLorebookMetadata.lorebookId : null;
  // Verify the pointed-to lorebook actually exists. Cards exported from
  // another Marinara instance can carry a stale `lorebookId` in their
  // extensions, and an auto-import that errored silently can leave the
  // pointer set without a real DB row. If we trust the raw pointer the
  // "Edit Embedded Lorebook" button opens an editor that can never resolve
  // (its loading state is `isLoading || !lorebook`, and a 404'd query
  // satisfies the second clause forever), so verify before showing it.
  const linkedLorebookQuery = useLorebook(rawLinkedLorebookId);
  const updateLorebook = useUpdateLorebook();
  const linkedLorebookId =
    rawLinkedLorebookId && (linkedLorebookQuery.isLoading || linkedLorebookQuery.data) ? rawLinkedLorebookId : null;
  const hasEmbeddedLorebook = entries.length > 0 || embeddedLorebookMetadata.hasEmbeddedLorebook === true;

  const isRemoveBlockedByEmbedding = () => {
    if (embedding || isEmbeddingInFlight?.()) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheEmbeddedLorebookUpdateToFinishBefore"));
      return true;
    }
    return false;
  };

  const handleImportEmbeddedLorebook = async () => {
    if (!characterId) return;
    if (removing) {
      toast.error(localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookRemovalToFinishBefore"));
      return;
    }
    setImporting(true);
    try {
      const result = await api.post<{
        success: boolean;
        lorebookId: string;
        entriesImported: number;
        reimported?: boolean;
      }>(`/characters/${characterId}/embedded-lorebook/import`);
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      if (result.lorebookId) {
        qc.invalidateQueries({ queryKey: characterKeys.detail(characterId) });
      }
      toast.success(
        result.reimported
          ? localizeUi("ui.characters.lorebooktab.reimportedEmbeddedLorebookEntries", {
              count: result.entriesImported,
            })
          : localizeUi("ui.characters.lorebooktab.importedEmbeddedLorebookEntries", {
              count: result.entriesImported,
            }),
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.characters.lorebooktab.failedToImportEmbeddedLorebook"),
      );
    } finally {
      setImporting(false);
    }
  };

  const handleRemoveFromCard = async () => {
    if (!characterId || removing) return;
    if (importing) {
      toast.error(localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookImportToFinishBefore"));
      return;
    }
    if (isRemoveBlockedByEmbedding()) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.characters.lorebooktab.removeEmbeddedLorebook"),
        message: localizeUi("ui.characters.lorebooktab.removeTheEmbeddedLorebookFromThisCharacterSCard"),
        confirmLabel: localizeUi("ui.characters.lorebooktab.removeFromCard"),
        tone: "destructive",
      }))
    )
      return;
    if (isRemoveBlockedByEmbedding()) return;
    setRemoving(true);
    try {
      await api.delete(`/characters/${characterId}/embedded-lorebook`);
      // Reconcile the editor (patches formData when dirty) then refresh caches so
      // the tab, entries list, and Embedded badge update from server state.
      onUnembed?.();
      qc.invalidateQueries({ queryKey: characterKeys.detail(characterId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      toast.success(localizeUi("ui.characters.lorebooktab.removedTheEmbeddedLorebookFromTheCard"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.characters.lorebooktab.failedToRemoveEmbeddedLorebook"),
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="mari-editor-grid">
      <LorebookAssignmentSection
        ownerType="character"
        ownerId={characterId}
        ownerName={formData.name}
        embeddedLorebookId={linkedLorebookId}
        slotOccupied={hasEmbeddedLorebook}
        onEmbedded={(result) => onEmbedded?.(result.lorebookId, result.characterBook)}
        onEmbeddingChange={onEmbeddingChange}
      />

      {(hasEmbeddedLorebook || entries.length > 0) && (
        <div className="mari-editor-stack">
          {hasEmbeddedLorebook && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
              <button
                type="button"
                onClick={handleImportEmbeddedLorebook}
                disabled={!characterId || importing || removing}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                  importing || removing || !characterId
                    ? "cursor-not-allowed bg-[var(--accent)] text-[var(--muted-foreground)]"
                    : "bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25",
                )}
              >
                {importing ? <Spinner size="sm" /> : <Library size="0.75rem" />}
                {linkedLorebookId
                  ? localizeUi("ui.characters.lorebooktab.reimportEmbeddedLorebook")
                  : localizeUi("ui.characters.lorebooktab.importEmbeddedLorebook")}
              </button>
              {linkedLorebookId && (
                <button
                  type="button"
                  onClick={() => openLorebookDetail(linkedLorebookId)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)]/15 px-3 py-1.5 text-xs font-medium text-[var(--primary)] transition-all hover:bg-[var(--primary)]/25"
                >
                  <Library size="0.75rem" />
                  {localizeUi("ui.characters.lorebooktab.editEmbeddedLorebook")}
                </button>
              )}
              {linkedLorebookId && linkedLorebookQuery.data && (
                <SettingsSwitch
                  label={localizeUi("ui.characters.lorebooktab.showInLorebookLibrary")}
                  description={localizeUi("ui.characters.lorebooktab.hiddenLorebooksRemainEmbeddedAndEditable")}
                  checked={!linkedLorebookQuery.data.hiddenFromLibrary}
                  disabled={updateLorebook.isPending}
                  onChange={(visible) => {
                    updateLorebook.mutate(
                      { id: linkedLorebookId, hiddenFromLibrary: !visible },
                      {
                        onError: (error) =>
                          toast.error(
                            error instanceof Error
                              ? error.message
                              : localizeUi("ui.characters.lorebooktab.failedToUpdateLorebookVisibility"),
                          ),
                      },
                    );
                  }}
                  labelPosition="start"
                  className="w-full justify-between rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:w-auto sm:min-w-72"
                  labelClassName="text-xs"
                />
              )}
              <button
                type="button"
                onClick={handleRemoveFromCard}
                disabled={!characterId || removing || importing || embedding}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-xs font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
                title={
                  embedding
                    ? localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookUpdateToFinish")
                    : localizeUi("ui.characters.lorebooktab.removeTheEmbeddedLorebookDataCharacterBookFromThe")
                }
              >
                {removing || embedding ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
                {localizeUi("ui.characters.lorebooktab.removeFromCard")}
              </button>
              <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                {linkedLorebookId
                  ? localizeUi("ui.characters.lorebooktab.editOpensTheLorebookEditorChangesSyncBackInto")
                  : localizeUi("ui.characters.lorebooktab.importBakesThisEmbeddedLorebookIntoMarinaraAsAn")}
              </span>
            </div>
          )}

          {entries.length > 0 && (
            <div className="space-y-2">
              {entries.map((entry, i) => (
                <div key={entry.id ?? i} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {entry.name || localizeUi("ui.characters.lorebooktab.entryNumber", { number: i + 1 })}
                      </p>
                      <p className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.characters.lorebooktab.keys")} {entry.keys.join(", ")}{" "}
                        {entry.secondary_keys.length > 0 &&
                          `· ${localizeUi("lorebook.editor.keywordTest.secondaryKeys", { keys: entry.secondary_keys.join(", ") })}`}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-medium",
                        entry.enabled
                          ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                          : "bg-[var(--muted-foreground)]/15 text-[var(--muted-foreground)]",
                      )}
                    >
                      {entry.enabled
                        ? localizeUi("ui.characters.lorebooktab.active")
                        : localizeUi("ui.characters.lorebooktab.disabled")}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--muted-foreground)] line-clamp-3">{entry.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
