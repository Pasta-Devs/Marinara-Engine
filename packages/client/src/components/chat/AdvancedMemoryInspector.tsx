import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, RefreshCw, Trash2, Upload } from "lucide-react";
import { SearchInput } from "../ui/SearchInput";
import { toast } from "sonner";
import {
  ADVANCED_MEMORY_SCENE_AUDIENCE as SCENE_AUDIENCE,
  ADVANCED_MEMORY_SCENE_AUDIENCE_UNMATCHED as SCENE_AUDIENCE_UNMATCHED,
  type AdvancedMemoryRecord,
  isNarratorMessage,
} from "@marinara-engine/shared";
import {
  advancedMemorySceneNumbers,
  useAdvancedMemoryAction,
  useAdvancedMemorySources,
  useAdvancedMemoryStatus,
  useExportAdvancedMemory,
} from "../../hooks/use-advanced-memory";
import { useUIStore } from "../../stores/ui.store";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { showConfirmDialog } from "../../lib/app-dialogs";
import type { MemoryCharacterOption } from "./AdvancedMemorySettings";
import { pickFiles } from "../../lib/pick-files";

const buttonClass =
  "mari-chrome-control inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs disabled:opacity-50";
export const reasonKeys: Record<string, string> = {
  "decision-recall": "chat.advancedMemory.reason.decisionRecall",
  "decision-recall-fallback": "chat.advancedMemory.reason.decisionRecallFallback",
  "decision-recall-partial": "chat.advancedMemory.reason.decisionRecallPartial",
  "decision-recall-preview": "chat.advancedMemory.reason.decisionRecallPreview",
  "decision-excerpt-fallback": "chat.advancedMemory.reason.decisionExcerptFallback",
  "excerpt-no-room": "chat.advancedMemory.reason.excerptNoRoom",
  "excerpt-no-source": "chat.advancedMemory.reason.excerptNoSource",
  "preparation-needed": "chat.advancedMemory.reason.preparationNeeded",
  "unverified-summary-omitted": "chat.advancedMemory.reason.unverifiedSummaryOmitted",
  "scene-boundary-rollover": "chat.advancedMemory.reason.sceneBoundaryRollover",
  "open-scene-prefix-summary": "chat.advancedMemory.reason.openScenePrefixSummary",
  "open-scene-prefix-excerpts": "chat.advancedMemory.reason.openScenePrefixExcerpts",
  "constant-summary-excerpts-until-background-combine": "chat.advancedMemory.reason.constantSummaryExcerpts",
  "reused-swipe-memory": "chat.advancedMemory.reason.reusedSwipeMemory",
  // The one reason the server saves as a sentence.
  "Optional recall omitted to fit the complete formatted request.": "chat.advancedMemory.reason.recallOmitted",
  "no-relevant-recall": "chat.advancedMemory.reason.noRelevantRecall",
  "no-recall-candidates": "chat.advancedMemory.reason.noRecallCandidates",
  "no-recall-budget": "chat.advancedMemory.reason.noRecallBudget",
};

export function AdvancedMemoryInspector({
  chatId,
  characters,
}: {
  chatId: string;
  characters: MemoryCharacterOption[];
  individual: boolean;
}) {
  const { t } = useTranslation();
  const status = useAdvancedMemoryStatus(chatId);
  const action = useAdvancedMemoryAction(chatId);
  const exportMemory = useExportAdvancedMemory(chatId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftTimeline, setDraftTimeline] = useState("");
  const [draftAudience, setDraftAudience] = useState<string[]>([]);
  const [editAudience, setEditAudience] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [search, setSearch] = useState("");
  const [recollectionDrafts, setRecollectionDrafts] = useState<Record<string, string>>({});
  const sources = useAdvancedMemorySources(chatId, showSources ? selectedId : null);
  const records = useMemo(() => {
    const all = status.data?.records ?? [];
    // Recollections show inside their scene, not as cards of their own.
    return all
      .filter((record) => record.kind !== "excerpt" && record.kind !== "recollection")
      .sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex);
  }, [status.data?.records]);
  const sceneNumbers = advancedMemorySceneNumbers(status.data);
  const recordTitle = (record: AdvancedMemoryRecord) =>
    record.kind === "scene"
      ? t("chat.advancedMemory.sceneNumber", { number: sceneNumbers.get(record.sceneId) })
      : t(`chat.advancedMemory.kind.${record.kind}`);
  const selected = records.find((record) => record.id === selectedId);
  // The selected scene's recollections, in the chat's character order.
  const characterOrder = (id: string | undefined) => {
    const index = characters.findIndex((character) => character.id === id);
    return index < 0 ? characters.length : index;
  };
  const recollections =
    selected?.kind === "scene" && selected.id !== selected.sceneId
      ? (status.data?.records ?? [])
          .filter((record) => record.kind === "recollection" && record.sceneId === selected.sceneId)
          .sort((a, b) => characterOrder(a.audienceCharacterIds[0]) - characterOrder(b.audienceCharacterIds[0]))
      : [];
  const editableTimeline = selected?.kind === "scene" && selected.id !== selected.sceneId;
  const timelineChanged = editableTimeline && draftTimeline.trim() !== (selected.timeline ?? "").trim();
  const blockedRecord = records.find((record) => record.id === status.data?.job.reviewRecordId);
  // Helper-assigned participants Advanced Memory couldn't confirm; the list marks these scenes too.
  const unconfirmedAudience = (record: AdvancedMemoryRecord) =>
    record.kind === "scene" &&
    !!record.content &&
    !record.manualOverride &&
    record.dependencies.some((item) => item.id === SCENE_AUDIENCE_UNMATCHED);
  const generatedScene = selected?.kind === "scene" && !!selected.content && !selected.manualOverride;
  const unmatchedAudience = !!selected && unconfirmedAudience(selected);
  const reviewAudience =
    unmatchedAudience ||
    (generatedScene &&
      !selected.dependencies.some(
        (item) => item.id === SCENE_AUDIENCE.id && item.revision === SCENE_AUDIENCE.revision,
      ));
  const reviewCorrection =
    selected?.kind === "scene" &&
    selected.manualOverride &&
    (selected.embeddingStatus === "stale" || selected.id === blockedRecord?.id);
  const audienceChanged =
    !!selected && [...draftAudience].sort().join("\0") !== [...selected.audienceCharacterIds].sort().join("\0");
  const receipt = status.data?.latestReceipt;
  const pending = action.isPending || status.data?.job.status === "running";
  const characterName = (id: string) => characters.find((character) => character.id === id)?.name ?? id;
  const audience = (record: AdvancedMemoryRecord) =>
    record.audienceCharacterIds.length > 0
      ? record.audienceCharacterIds.map(characterName).join(", ")
      : t("chat.advancedMemory.narratorOnly");
  const query = search.trim().toLocaleLowerCase();
  const filteredRecords = records.filter((record) =>
    [
      recordTitle(record),
      record.title,
      record.content,
      record.timeline,
      audience(record),
      unconfirmedAudience(record) ? t("chat.advancedMemory.audienceUnconfirmed") : "",
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query),
  );
  const resetMemory = async () => {
    const confirmed = await showConfirmDialog({
      title: t("chat.advancedMemory.deleteAll"),
      message: t("chat.advancedMemory.deleteAllConfirm"),
      confirmLabel: t("chat.advancedMemory.deleteAll"),
      cancelLabel: t("chat.advancedMemory.cancelSetup"),
      tone: "destructive",
    });
    if (!confirmed) return;
    action.mutate(
      { action: "reset" },
      {
        onSuccess: () => {
          setSelectedId(null);
          setShowSources(false);
          setSearch("");
        },
      },
    );
  };
  const openRecord = (record: AdvancedMemoryRecord) => {
    setSelectedId(record.id);
    setDraft(record.content);
    setDraftTimeline(record.timeline ?? "");
    setDraftAudience(record.audienceCharacterIds);
    setEditAudience(false);
    setShowSources(false);
    setRecollectionDrafts({});
  };
  // A scene number from the Fix box opens that scene, or its missing-summary card, and moves focus there.
  const sceneRequest = useUIStore((state) =>
    state.advancedMemoryRequest?.chatId === chatId ? state.advancedMemoryRequest.sceneId : undefined,
  );
  const focusRef = useRef<HTMLElement | null>(null);
  const setFocusElement = (element: HTMLElement | null) => {
    focusRef.current = element;
  };
  // A new object per request, so asking for the same scene again moves focus again.
  const [focusScene, setFocusScene] = useState<{ sceneId: string } | null>(null);
  useEffect(() => {
    // Read the store, not this render's value: the request is taken once.
    if (!sceneRequest || !status.data || useUIStore.getState().advancedMemoryRequest?.sceneId !== sceneRequest) return;
    useUIStore.getState().setAdvancedMemoryRequest(null);
    const record =
      records.find((item) => item.kind === "scene" && item.sceneId === sceneRequest && item.id !== item.sceneId) ??
      records.find((item) => item.kind === "scene" && item.sceneId === sceneRequest);
    setSearch("");
    if (record) openRecord(record);
    else setSelectedId(null);
    setFocusScene({ sceneId: sceneRequest });
  }, [records, sceneRequest, status.data]);
  useEffect(() => {
    if (!focusScene) return;
    const frame = window.requestAnimationFrame(() => {
      focusRef.current?.scrollIntoView({ block: "nearest" });
      focusRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusScene]);
  const focusedScene = focusScene?.sceneId;
  const deleteSummary = async (record: AdvancedMemoryRecord) => {
    const confirmed = await showConfirmDialog({
      title: t("chat.advancedMemory.deleteSummary"),
      message: t("chat.advancedMemory.deleteSummaryConfirm", {
        scene: recordTitle(record),
        audience: audience(record),
      }),
      confirmLabel: t("chat.advancedMemory.deleteSummary"),
      cancelLabel: t("chat.advancedMemory.cancelSetup"),
      tone: "destructive",
    });
    if (!confirmed) return;
    action.mutate(
      { action: "delete-record", recordId: record.id },
      {
        onSuccess: () => {
          setSelectedId(null);
          setShowSources(false);
        },
      },
    );
  };
  // Saved empty, a recollection is deleted: it leaves prompts and is never written again, until one is typed in.
  const deleteRecollection = async (recollection: AdvancedMemoryRecord, name: string) => {
    const confirmed = await showConfirmDialog({
      title: t("chat.advancedMemory.recollections.deleteFor", { name }),
      message: t("chat.advancedMemory.recollections.deleteConfirm"),
      confirmLabel: t("chat.advancedMemory.recollections.delete"),
      cancelLabel: t("chat.advancedMemory.cancelSetup"),
      tone: "destructive",
    });
    if (!confirmed) return;
    action.mutate(
      { action: "record", recordId: recollection.id, patch: { content: "" } },
      { onSuccess: () => setRecollectionDrafts(({ [recollection.id]: _deleted, ...rest }) => rest) },
    );
  };
  const importFile = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      toast.error(t("chat.advancedMemory.importSize"));
      return;
    }
    try {
      const envelope: unknown = JSON.parse(await file.text());
      await action.mutateAsync({ action: "import", envelope });
    } catch (error) {
      if (error instanceof SyntaxError) toast.error(t("chat.advancedMemory.invalidImport"));
    }
  };

  return (
    <section
      className="space-y-3 border-t border-[var(--border)] pt-3"
      aria-label={t("chat.advancedMemory.archive")}
      data-component="AdvancedMemoryInspector"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">{t("chat.advancedMemory.archive")}</h4>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className={buttonClass}
            disabled={!status.data?.records.length || exportMemory.isPending}
            onClick={() => exportMemory.mutate()}
          >
            <Upload size="0.75rem" />
            {t("chat.advancedMemory.export")}
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={pending}
            onClick={() => pickFiles({ accept: ".json,.marinara", onSelect: (files) => void importFile(files) })}
          >
            <Download size="0.75rem" />
            {t("chat.advancedMemory.import")}
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={pending || !status.data?.records.length}
            onClick={() => action.mutate({ action: "reindex" })}
          >
            <RefreshCw size="0.75rem" />
            {t("chat.advancedMemory.reindex")}
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={
              action.isPending ||
              status.isLoading ||
              status.isError ||
              (!status.data?.records.length && status.data?.job.status === "idle")
            }
            onClick={() => void resetMemory()}
          >
            <Trash2 size="0.75rem" />
            {t("chat.advancedMemory.deleteAll")}
          </button>
        </div>
      </div>
      {status.isLoading && (
        <p role="status" className="text-xs">
          {t("chat.advancedMemory.loading")}
        </p>
      )}
      {status.isError && (
        <p role="alert" className="text-xs text-[var(--destructive)]">
          {t("chat.advancedMemory.failed", { message: status.error.message })}
        </p>
      )}
      {blockedRecord && selectedId !== blockedRecord.id && (
        <button
          type="button"
          className={`${buttonClass} min-h-11 w-full text-left`}
          onClick={() => openRecord(blockedRecord)}
        >
          {t("chat.advancedMemory.reviewMemory", {
            scene: recordTitle(blockedRecord),
            start: blockedRecord.startIndex,
            end: blockedRecord.endIndex,
            audience: audience(blockedRecord),
          })}
        </button>
      )}
      <div aria-live="polite" className="space-y-3 empty:my-0">
        {!selected &&
          (status.data?.unpreparedScenes ?? []).map((scene) => (
            <div
              key={scene.sceneId}
              ref={scene.sceneId === focusedScene ? setFocusElement : undefined}
              tabIndex={scene.sceneId === focusedScene ? -1 : undefined}
              className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <p className="font-medium">
                {t(scene.deleted ? "chat.advancedMemory.deletedScene" : "chat.advancedMemory.missingScene", {
                  number: sceneNumbers.get(scene.sceneId),
                  start: scene.startIndex,
                  end: scene.endIndex,
                })}
              </p>
              <p className="text-[var(--muted-foreground)]">
                {t(scene.deleted ? "chat.advancedMemory.deletedSceneHelp" : "chat.advancedMemory.missingSceneHelp")}
              </p>
              <button
                type="button"
                className={`${buttonClass} min-h-11`}
                disabled={
                  pending || !status.data?.settings.enabled || !!status.data?.missingKnowledgeCharacterIds.length
                }
                onClick={() => action.mutate({ action: "initialize", sceneId: scene.sceneId })}
              >
                {t(scene.deleted ? "chat.advancedMemory.regenerateScene" : "chat.advancedMemory.prepareScene")}
              </button>
            </div>
          ))}
      </div>
      {!status.isLoading && !status.isError && records.length === 0 && (
        <p className="text-xs text-[var(--muted-foreground)]">{t("chat.advancedMemory.emptyArchive")}</p>
      )}
      {receipt && (
        <details className="rounded-lg bg-[var(--secondary)] p-3 text-xs">
          <summary className="cursor-pointer font-medium">{t("chat.advancedMemory.receipt")}</summary>
          <div className="mt-2 space-y-2 text-[var(--muted-foreground)]">
            <p>
              {t("chat.advancedMemory.receiptBudget", {
                count: receipt.estimatedTokensAfter,
                before: receipt.estimatedTokensBefore,
                after: receipt.estimatedTokensAfter,
                budget: receipt.budgetTokens,
              })}
            </p>
            <p>
              {t("chat.advancedMemory.receiptScenes", { count: receipt.recalledSceneIds.length })}
              {" · "}
              {t("chat.advancedMemory.receiptSourceMessages", { count: receipt.recalledMessageIds.length })}
            </p>
            <p className="break-all">
              {t("chat.advancedMemory.boundary")}: {receipt.boundaryMessageId ?? t("chat.advancedMemory.none")}
            </p>
            <p className="break-all">
              {t("chat.advancedMemory.checkpoint")}: {receipt.checkpointId ?? t("chat.advancedMemory.none")}
            </p>
            <p className="break-all">
              {t("chat.advancedMemory.recalledSceneIds")}:{" "}
              {receipt.recalledSceneIds.join(", ") || t("chat.advancedMemory.none")}
            </p>
            <p className="break-all">
              {t("chat.advancedMemory.recalledMessageIds")}:{" "}
              {receipt.recalledMessageIds.join(", ") || t("chat.advancedMemory.none")}
            </p>
            {receipt.reasons.length > 0 && (
              <ul className="list-disc space-y-1 pl-4">
                {receipt.reasons.map((reason, index) => (
                  <li key={index}>{t(reasonKeys[reason] ?? reason, { defaultValue: reason })}</li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}
      {selected ? (
        <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3">
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              setSelectedId(null);
              setShowSources(false);
            }}
          >
            {t("chat.advancedMemory.backToArchive")}
          </button>
          <h5
            ref={selected.sceneId === focusedScene ? setFocusElement : undefined}
            tabIndex={-1}
            className="break-words text-sm font-semibold focus-visible:outline-none"
          >
            {recordTitle(selected)}
          </h5>
          {selected.kind === "scene" && (
            <p className="text-xs text-[var(--muted-foreground)]">
              {t(selected.status === "open" ? "chat.advancedMemory.sceneOpen" : "chat.advancedMemory.sceneClosed")}
            </p>
          )}
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("chat.advancedMemory.range", { start: selected.startIndex, end: selected.endIndex })} ·{" "}
            {audience(selected)}
          </p>
          {editableTimeline ? (
            <label className="block space-y-1 text-xs">
              <span>{t("chat.advancedMemory.timeframe")}</span>
              <textarea
                value={draftTimeline}
                onChange={(event) => setDraftTimeline(event.target.value)}
                rows={2}
                maxLength={2000}
                disabled={action.isPending}
                placeholder={t("chat.advancedMemory.timeframeUnknown")}
                className="mari-chrome-field min-h-11 w-full resize-y rounded-lg px-3 py-2 text-xs leading-relaxed disabled:opacity-50"
              />
            </label>
          ) : (
            <p className="text-xs text-[var(--muted-foreground)]">
              {t("chat.advancedMemory.timeframe")}: {selected.timeline || t("chat.advancedMemory.timeframeUnknown")}
            </p>
          )}
          <SettingsSwitch
            label={t("chat.advancedMemory.includeInRecall")}
            checked={selected.enabled}
            disabled={action.isPending}
            onChange={(enabled) => action.mutate({ action: "record", recordId: selected.id, patch: { enabled } })}
            labelPosition="start"
            className="justify-between"
          />
          {reviewAudience && (
            <p role="status" className="text-xs text-[var(--muted-foreground)]">
              {t(
                unmatchedAudience
                  ? "chat.advancedMemory.unmatchedAudienceHelp"
                  : "chat.advancedMemory.reviewAudienceHelp",
              )}
            </p>
          )}
          {selected.kind === "scene" && selected.id !== selected.sceneId && (
            <div className="space-y-2">
              <button
                type="button"
                className={`${buttonClass} w-full`}
                aria-expanded={editAudience}
                onClick={() => setEditAudience((value) => !value)}
              >
                {t("chat.advancedMemory.editAudience")}
              </button>
              {editAudience && (
                <fieldset className="space-y-2 rounded-lg border border-[var(--border)] p-3">
                  <legend className="px-1 text-xs font-medium">{t("chat.advancedMemory.audienceLegend")}</legend>
                  <p className="text-xs text-[var(--muted-foreground)]">{t("chat.advancedMemory.audienceHelp")}</p>
                  {characters
                    .filter((character) => character.id !== status.data?.settings.narratorCharacterId)
                    .map((character) => (
                      <SettingsSwitch
                        key={character.id}
                        label={character.name}
                        checked={draftAudience.includes(character.id)}
                        disabled={action.isPending}
                        labelPosition="start"
                        className="min-h-11 justify-between"
                        onChange={(checked) =>
                          setDraftAudience((current) =>
                            checked ? [...current, character.id] : current.filter((id) => id !== character.id),
                          )
                        }
                      />
                    ))}
                  {audienceChanged && !draftAudience.length && (
                    <p role="status" className="text-xs text-[var(--muted-foreground)]">
                      {t("chat.advancedMemory.audienceEmpty")}
                    </p>
                  )}
                </fieldset>
              )}
            </div>
          )}
          <label className="block space-y-1 text-xs">
            <span>{t("chat.advancedMemory.summaryText")}</span>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={8}
              className="mari-chrome-field min-h-40 w-full resize-y rounded-lg px-3 py-2 text-xs leading-relaxed"
            />
          </label>
          {selected.kind === "scene" && !selected.content && selected.status === "open" && (
            <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("chat.advancedMemory.openSceneHelp")}</p>
          )}
          <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("chat.advancedMemory.editHelp")}</p>
          {reviewCorrection && (
            <p role="status" className="text-xs text-[var(--muted-foreground)]">
              {t("chat.advancedMemory.reviewCorrectionHelp")}
            </p>
          )}
          <button
            type="button"
            className={`${buttonClass} w-full`}
            disabled={
              action.isPending ||
              (draft !== selected.content && !draft.trim()) ||
              (draft === selected.content &&
                !timelineChanged &&
                !audienceChanged &&
                !reviewCorrection &&
                !reviewAudience)
            }
            onClick={() =>
              action.mutate({
                action: "record",
                recordId: selected.id,
                patch: {
                  ...(draft !== selected.content || reviewCorrection ? { content: draft } : {}),
                  ...(timelineChanged ? { timeline: draftTimeline.trim() } : {}),
                  ...(audienceChanged || reviewAudience ? { audienceCharacterIds: draftAudience } : {}),
                },
              })
            }
          >
            {t("chat.advancedMemory.save")}
          </button>
          {recollections.length > 0 && (
            <section
              className="space-y-3 border-t border-[var(--border)] pt-3"
              aria-label={t("chat.advancedMemory.recollections.title")}
              data-component="AdvancedMemoryRecollections"
            >
              <h6 className="text-xs font-semibold">{t("chat.advancedMemory.recollections.title")}</h6>
              <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                {t("chat.advancedMemory.recollections.help")}
              </p>
              {recollections.map((recollection) => {
                const name = characterName(recollection.audienceCharacterIds[0] ?? "");
                const draftText = recollectionDrafts[recollection.id] ?? recollection.content;
                // An edited one is left out of prompts once what its character could read changes, until saved again.
                const review = recollection.manualOverride && recollection.embeddingStatus === "stale";
                const deleted = recollection.manualOverride && !recollection.content;
                return (
                  <div key={recollection.id} className="space-y-1.5">
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium">{name}</span>
                      <textarea
                        value={draftText}
                        onChange={(event) =>
                          setRecollectionDrafts((current) => ({ ...current, [recollection.id]: event.target.value }))
                        }
                        rows={4}
                        aria-label={t("chat.advancedMemory.recollections.label", { name })}
                        className="mari-chrome-field min-h-24 w-full resize-y rounded-lg px-3 py-2 text-xs leading-relaxed"
                      />
                    </label>
                    <p className="text-[0.6875rem] text-[var(--muted-foreground)]">
                      {!recollection.content ? (
                        t(
                          deleted
                            ? "chat.advancedMemory.recollections.deleted"
                            : "chat.advancedMemory.recollections.empty",
                        )
                      ) : (
                        <>
                          {t(
                            recollection.manualOverride
                              ? "chat.advancedMemory.manual"
                              : "chat.advancedMemory.generated",
                          )}
                          {recollection.embeddingStatus === "stale" && (
                            <>
                              {" · "}
                              {t(
                                review
                                  ? "chat.advancedMemory.recollections.review"
                                  : "chat.advancedMemory.recollections.stale",
                              )}
                            </>
                          )}
                        </>
                      )}
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        className={`${buttonClass} flex-1`}
                        aria-label={t("chat.advancedMemory.recollections.saveFor", { name })}
                        disabled={
                          action.isPending || !draftText.trim() || (draftText === recollection.content && !review)
                        }
                        onClick={() =>
                          action.mutate(
                            { action: "record", recordId: recollection.id, patch: { content: draftText } },
                            {
                              onSuccess: () => setRecollectionDrafts(({ [recollection.id]: _saved, ...rest }) => rest),
                            },
                          )
                        }
                      >
                        {t("chat.advancedMemory.save")}
                      </button>
                      {!deleted && (
                        <button
                          type="button"
                          className={`${buttonClass} text-[var(--destructive)]`}
                          aria-label={t("chat.advancedMemory.recollections.deleteFor", { name })}
                          disabled={action.isPending}
                          onClick={() => void deleteRecollection(recollection, name)}
                        >
                          <Trash2 size="0.75rem" aria-hidden="true" />
                          {t("chat.advancedMemory.recollections.delete")}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
          <button
            type="button"
            className={`${buttonClass} w-full`}
            aria-expanded={showSources}
            onClick={() => setShowSources((value) => !value)}
          >
            {t("chat.advancedMemory.inspectSources")}
          </button>
          {showSources && (
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {sources.isLoading && (
                <p role="status" className="text-xs">
                  {t("chat.advancedMemory.loading")}
                </p>
              )}
              {sources.isError && (
                <p role="alert" className="text-xs text-[var(--destructive)]">
                  {t("chat.advancedMemory.failed", { message: sources.error.message })}
                </p>
              )}
              {(sources.data ?? []).map((message) => (
                <article key={message.id} className="rounded-lg bg-[var(--secondary)] p-2">
                  <p className="mb-1 text-[0.6875rem] font-medium">
                    {isNarratorMessage(message)
                      ? t("chat.advancedMemory.speaker.narrator")
                      : message.characterId
                        ? characterName(message.characterId)
                        : t(`chat.advancedMemory.speaker.${message.role}`)}
                  </p>
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
                    {message.content}
                  </pre>
                </article>
              ))}
            </div>
          )}
          {selected.kind !== "excerpt" && selected.id !== selected.sceneId && (
            <button
              type="button"
              className={`${buttonClass} min-h-11 w-full text-[var(--destructive)]`}
              disabled={action.isPending}
              onClick={() => void deleteSummary(selected)}
            >
              <Trash2 size="0.875rem" aria-hidden="true" />
              {t("chat.advancedMemory.deleteSummary")}
            </button>
          )}
        </div>
      ) : (
        <>
          {records.length > 0 && (
            <SearchInput
              value={search}
              onChange={setSearch}
              label={t("chat.advancedMemory.searchScenes")}
              placeholder={t("chat.advancedMemory.searchScenes")}
              size="compact"
            />
          )}
          {records.length > 0 && filteredRecords.length === 0 && (
            <p role="status" className="text-xs text-[var(--muted-foreground)]">
              {t("chat.advancedMemory.noSearchResults")}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {filteredRecords.map((record) => (
              <li key={record.id}>
                <button
                  type="button"
                  onClick={() => openRecord(record)}
                  className="block w-full space-y-1 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-left hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <span className="block break-words text-xs font-semibold">{recordTitle(record)}</span>
                  <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                    {t(`chat.advancedMemory.kind.${record.kind}`)} ·{" "}
                    {t("chat.advancedMemory.range", { start: record.startIndex, end: record.endIndex })}
                    {record.kind === "scene" && (
                      <>
                        {" "}
                        ·{" "}
                        {t(
                          record.status === "open"
                            ? "chat.advancedMemory.sceneOpen"
                            : "chat.advancedMemory.sceneClosed",
                        )}
                      </>
                    )}
                  </span>
                  <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                    {audience(record)}
                    {unconfirmedAudience(record) && (
                      <>
                        {" "}
                        ·{" "}
                        <span className="text-[var(--marinara-app-accent-static)]">
                          {t("chat.advancedMemory.audienceUnconfirmed")}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                    {t("chat.advancedMemory.timeframe")}: {record.timeline || t("chat.advancedMemory.timeframeUnknown")}
                  </span>
                  {record.kind === "scene" && !record.content && record.status === "open" ? (
                    <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                      {t("chat.advancedMemory.openSceneHelp")}
                    </span>
                  ) : (
                    <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                      {t(record.manualOverride ? "chat.advancedMemory.manual" : "chat.advancedMemory.generated")} ·{" "}
                      {t(
                        status.data?.settings.decisionEnabled && record.embeddingStatus === "pending"
                          ? "chat.advancedMemory.embedding.decision"
                          : `chat.advancedMemory.embedding.${record.embeddingStatus}`,
                      )}
                      {!record.enabled ? <> · {t("chat.advancedMemory.disabled")}</> : null}
                    </span>
                  )}
                  <span className="line-clamp-3 text-xs leading-relaxed">{record.content}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
