import {
  isJsonRecord,
  type ExportEnvelope,
  type ChatMemoryRecallExportPayload,
  type ChatMemoryChunk,
  estimateTextTokens,
  looksMostlyNonEnglish,
} from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { translate } from "../../localization/i18n";
import {
  useChatMemories,
  useDeleteChatMemory,
  useClearChatMemories,
  useRefreshChatMemories,
  useExportChatMemories,
  useImportChatMemories,
  useChatMemoryEmbeddingSource,
  useMemoryRecallCannotRun,
} from "../../hooks/use-chats";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { useMemo } from "react";
import { toast } from "sonner";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { LocalModelUnavailable } from "../../components/connections/LocalModelUnavailable";
import { ChatSettingsEditorSurface } from "./ChatSettingsEditorSurface";
import { Upload, Download, RefreshCw, Trash2, Languages } from "lucide-react";
import { cn } from "../../lib/utils";
import { formatMemoryDate } from "./lib/memory-format";
import { pickFiles } from "../../lib/pick-files";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { formatNumber } from "../../lib/format";

function isMemoryRecallExportEnvelope(value: unknown): value is ExportEnvelope<ChatMemoryRecallExportPayload> {
  if (!isJsonRecord(value) || value.type !== "marinara_memory_recall" || value.version !== 1) return false;
  const data = value.data;
  return isJsonRecord(data) && Array.isArray(data.chunks);
}

function estimateMemoryTokens(memories: ChatMemoryChunk[]): number {
  const text = memories.map((memory) => memory.content).join("\n\n");
  return estimateTextTokens(text);
}

function formatMemoryChunkCount(count: number): string {
  return translate("ui.chat.memoryRecall.chunkCount", { count, formatted: formatNumber(count) });
}

const MEMORY_CONTENT_CLASS =
  "max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[var(--secondary)]/50 px-3 py-2 text-[0.6875rem] leading-relaxed text-[var(--foreground)]";

const MAX_MEMORY_RECALL_IMPORT_FILE_BYTES = 25 * 1024 * 1024;

const MAX_MEMORY_RECALL_IMPORT_FILE_LABEL = "25 MB";

export function MemoryRecallMemoriesModal({
  chatId,
  open,
  onClose,
  chatFloatingPanel = false,
  asPage = false,
}: {
  chatId: string;
  open: boolean;
  onClose: () => void;
  chatFloatingPanel?: boolean;
  /** New layout: a page inside Chat settings instead of a window. */
  asPage?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const memoriesQuery = useChatMemories(chatId, open);
  const deleteMemory = useDeleteChatMemory(chatId);
  const clearMemories = useClearChatMemories(chatId);
  const refreshMemories = useRefreshChatMemories(chatId);
  const exportMemories = useExportChatMemories(chatId);
  const importMemories = useImportChatMemories(chatId);
  const memories = useMemo(() => memoriesQuery.data ?? [], [memoriesQuery.data]);
  const totalTokens = useMemo(() => estimateMemoryTokens(memories), [memories]);
  const embeddingSourceQuery = useChatMemoryEmbeddingSource(chatId, open && memories.length > 0);
  const cannotRun = useMemoryRecallCannotRun(chatId, open);
  // Marinara's own search was trained on English; memories in another language match poorly with it. The notice offers
  // the built-in embedding model, which a phone cannot run.
  const showLanguageNotice = useMemo(
    () =>
      !RUNS_ON_PHONE &&
      embeddingSourceQuery.data?.ownSearch === true &&
      looksMostlyNonEnglish(memories.map((memory) => memory.content)),
    [embeddingSourceQuery.data?.ownSearch, memories],
  );

  const overhaulActive = useOverhaulLook();

  const openBuiltinEmbeddings = () => {
    onClose();
    useUIStore.getState().openConnectionDetail("device:embeddings");
  };

  const handleExport = async () => {
    if (memories.length === 0) {
      toast.error(localizeUi("ui.chat.memoryrecallmemoriesmodal.thereAreNoRecallMemoriesToExportYet"));
      return;
    }

    try {
      const saveStatus = await exportMemories.mutateAsync();
      if (saveStatus === "saved") toast.success(localizeUi("ui.chat.memoryrecallmemoriesmodal.memoryRecallExported"));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? localizeUi("ui.chat.memoryrecallmemoriesmodal.exportFailedValue1", { value1: err.message })
          : localizeUi("ui.chat.memoryrecallmemoriesmodal.exportFailed"),
        { id: EXPORT_FAILED_TOAST_ID },
      );
    }
  };

  const handleImportFile = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    if (file.size > MAX_MEMORY_RECALL_IMPORT_FILE_BYTES) {
      toast.error(
        localizeUi("ui.chat.memoryrecallmemoriesmodal.memoryRecallImportFilesMustBeValue1OrSmaller", {
          value1: MAX_MEMORY_RECALL_IMPORT_FILE_LABEL,
        }),
      );
      return;
    }

    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      if (!isMemoryRecallExportEnvelope(parsed)) {
        toast.error(localizeUi("ui.chat.memoryrecallmemoriesmodal.chooseAMemoryRecallExportFile"));
        return;
      }

      const result = await importMemories.mutateAsync({ envelope: parsed });
      if (result.imported > 0) {
        toast.success(
          localizeUi("ui.chat.memoryrecallmemoriesmodal.importedValue1", {
            value1: formatMemoryChunkCount(result.imported),
          }),
        );
      } else {
        toast.info(localizeUi("ui.chat.memoryrecallmemoriesmodal.noNewRecallMemoriesWereImported"));
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? localizeUi("ui.chat.memoryrecallmemoriesmodal.importFailedValue1", { value1: err.message })
          : localizeUi("chat.branches.importFailed"),
      );
    }
  };

  const handleDelete = async (memory: ChatMemoryChunk) => {
    const ok = await showConfirmDialog({
      title: localizeUi("ui.chat.memoryrecallmemoriesmodal.forgetMemory"),
      message: localizeUi("ui.chat.memoryrecallmemoriesmodal.removeThisRecallMemoryFromThisChat"),
      confirmLabel: localizeUi("ui.chat.memoryrecallmemoriesmodal.forget"),
      tone: "destructive",
    });
    if (ok) deleteMemory.mutate(memory.id);
  };

  const handleClear = async () => {
    if (memories.length === 0) return;
    const ok = await showConfirmDialog({
      title: localizeUi("ui.chat.memoryrecallmemoriesmodal.clearMemories"),
      message: localizeUi("ui.chat.memoryrecallmemoriesmodal.removeAllRecallMemoriesForThisChatThisDoes"),
      confirmLabel: localizeUi("lorebook.editor.batch.clear"),
      tone: "destructive",
    });
    if (ok) clearMemories.mutate();
  };

  const handleRevectorize = async () => {
    if (memories.length > 0) {
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAllMemories"),
        message: localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAllMemoriesDescription"),
        confirmLabel: localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAll"),
        tone: "default",
      });
      if (!confirmed) return;
    }

    try {
      const result = await refreshMemories.mutateAsync();
      toast.success(
        localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizedValue1MemoryChunks", {
          value1: result.rebuilt,
        }),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizationFailedValue1", { value1: error.message })
          : localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizationFailed"),
      );
    }
  };

  const statusLabel = (memory: ChatMemoryChunk) =>
    memory.hasEmbedding
      ? localizeUi("ui.chat.memoryrecallmemoriesmodal.vectorized")
      : memory.embeddingStatus === "unavailable"
        ? localizeUi("ui.chat.memoryrecallmemoriesmodal.embeddingUnavailable")
        : localizeUi("ui.chat.memoryrecallmemoriesmodal.waitingForVector");

  if (overhaulActive) {
    // The new layout's window look: a summary row with labelled actions, a thin-line notice, one lined list.
    return (
      <ChatSettingsEditorSurface
        asPage={asPage}
        pageBodyClassName="px-4 py-3"
        open={open}
        onClose={onClose}
        title={localizeUi("ui.chat.memoryrecallmemoriesmodal.memoriesForThisChat")}
        width="max-w-3xl"
        chatFloatingPanel={chatFloatingPanel}
      >
        <div className="ov-mem">
          <div className="ov-mem__bar">
            <span className="ov-mem__count">
              {localizeUi("ui.chat.scheduletimeline.value1Value2", {
                value1: memories.length.toLocaleString(),
                value2: localizeUi(
                  memories.length === 1
                    ? "ui.chat.memoryrecallmemoriesmodal.memoryChunk"
                    : "ui.chat.memoryrecallmemoriesmodal.memoryChunks",
                ),
              })}
              {memories.length > 0 && (
                <>
                  {" · ~"}
                  {localizeUi("ui.chat.scheduletimeline.value1Value2", {
                    value1: totalTokens.toLocaleString(),
                    value2: localizeUi("ui.agents.agenteditor.tokens"),
                  })}
                </>
              )}
            </span>
            <span className="ov-mem__actions">
              <button
                type="button"
                onClick={() => void handleRevectorize()}
                disabled={
                  cannotRun || memoriesQuery.isFetching || refreshMemories.isPending || importMemories.isPending
                }
                className="mari-chrome-control px-2.5"
                title={localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAllMemoriesDescription")}
              >
                <RefreshCw
                  size="0.75rem"
                  className={cn((memoriesQuery.isFetching || refreshMemories.isPending) && "animate-spin")}
                />
                {localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAll")}
              </button>
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={memories.length === 0 || exportMemories.isPending}
                className="mari-chrome-control px-2.5"
              >
                <Upload size="0.75rem" />
                {localizeUi("ui.chat.memoryrecallmemoriesmodal.export")}
              </button>
              <button
                type="button"
                onClick={() =>
                  pickFiles({ accept: ".json,.marinara", onSelect: (files) => void handleImportFile(files) })
                }
                disabled={importMemories.isPending}
                className="mari-chrome-control px-2.5"
              >
                <Download size="0.75rem" />
                {localizeUi("ui.chat.memoryrecallmemoriesmodal.import")}
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={memories.length === 0 || clearMemories.isPending}
                className="mari-chrome-control ov-mem__danger px-2.5"
              >
                <Trash2 size="0.75rem" />
                {localizeUi("ui.chat.memoryrecallmemoriesmodal.clearAll")}
              </button>
            </span>
          </div>

          {showLanguageNotice && (
            <div role="status" className="ov-mem__warn">
              <p>{localizeUi("ui.chat.memoryrecallmemoriesmodal.nonEnglishNotice")}</p>
              <button type="button" onClick={openBuiltinEmbeddings} className="mari-chrome-control px-2.5">
                <Languages size="0.75rem" />
                {localizeUi("ui.chat.memoryrecallmemoriesmodal.openBuiltinEmbeddings")}
              </button>
            </div>
          )}

          {memoriesQuery.isLoading ? (
            <p className="ov-mem__empty">{localizeUi("ui.chat.memoryrecallmemoriesmodal.loadingMemories")}</p>
          ) : memoriesQuery.error ? (
            <p className="ov-mem__empty ov-mem__empty--error">
              {localizeUi("ui.chat.memoryrecallmemoriesmodal.failedToLoadMemories")}
            </p>
          ) : memories.length === 0 ? (
            <p className="ov-mem__empty">
              {localizeUi("ui.chat.memoryrecallmemoriesmodal.noRecallMemoriesHaveBeenCreatedForThisChat")}
            </p>
          ) : (
            <ul className="ov-mem__list">
              {memories.map((memory) => (
                <li key={memory.id} className="ov-mem__item">
                  <div className="ov-mem__head">
                    <span className="ov-mem__headline">
                      <span
                        className="ov-mem__when"
                        title={localizeUi("ui.chat.scheduletimeline.value1Value2", {
                          value1: localizeUi("ui.chat.memoryrecallmemoriesmodal.created"),
                          value2: formatMemoryDate(memory.createdAt),
                        })}
                      >
                        {formatMemoryDate(memory.firstMessageAt)} – {formatMemoryDate(memory.lastMessageAt)}
                      </span>
                      <span className="ov-mem__meta">
                        {[
                          `${memory.messageCount} ${localizeUi("ui.agents.agenteditor.messages")}`,
                          statusLabel(memory),
                        ].join(" · ")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(memory)}
                      disabled={deleteMemory.isPending}
                      className="ov-mem__forget"
                      title={localizeUi("ui.chat.memoryrecallmemoriesmodal.forgetThisMemory")}
                      aria-label={localizeUi("ui.chat.memoryrecallmemoriesmodal.forgetThisMemory")}
                    >
                      <Trash2 size="0.8125rem" />
                    </button>
                  </div>
                  <p className="ov-mem__text">{memory.content}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </ChatSettingsEditorSurface>
    );
  }

  return (
    <ChatSettingsEditorSurface
      asPage={asPage}
      pageBodyClassName="px-4 py-3"
      open={open}
      onClose={onClose}
      title={localizeUi("ui.chat.memoryrecallmemoriesmodal.memoriesForThisChat")}
      width="max-w-3xl"
      chatFloatingPanel={chatFloatingPanel}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--secondary)]/70 px-3 py-2 ring-1 ring-[var(--border)]">
          <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
            <span className="font-semibold text-[var(--foreground)]">{memories.length}</span>{" "}
            {memories.length === 1
              ? localizeUi("ui.chat.memoryrecallmemoriesmodal.memoryChunk")
              : localizeUi("ui.chat.memoryrecallmemoriesmodal.memoryChunks")}
            {memories.length > 0 && (
              <>
                {" "}
                ·{" "}
                <span className="tabular-nums">
                  ~{formatNumber(totalTokens)} {localizeUi("ui.agents.agenteditor.tokens")}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={memories.length === 0 || exportMemories.isPending}
              className="max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40"
              title={localizeUi("ui.chat.memoryrecallmemoriesmodal.exportMemories")}
              aria-label={localizeUi("ui.chat.memoryrecallmemoriesmodal.exportMemories")}
            >
              <Upload size="0.8125rem" />
            </button>
            <button
              type="button"
              onClick={() =>
                pickFiles({ accept: ".json,.marinara", onSelect: (files) => void handleImportFile(files) })
              }
              disabled={importMemories.isPending}
              className="max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40"
              title={localizeUi("ui.chat.memoryrecallmemoriesmodal.importMemories")}
              aria-label={localizeUi("ui.chat.memoryrecallmemoriesmodal.importMemories")}
            >
              <Download size="0.8125rem" />
            </button>
            <button
              type="button"
              onClick={() => void handleRevectorize()}
              // With nothing to make the vectors it could only fail; the note under this row says why.
              disabled={cannotRun || memoriesQuery.isFetching || refreshMemories.isPending || importMemories.isPending}
              className="max-sm:min-h-11 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2 py-1.5 text-[0.625rem] max-sm:text-[13px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]/80 disabled:opacity-50"
              title={localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAllMemoriesDescription")}
              aria-label={localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAllMemories")}
            >
              <RefreshCw
                size="0.8125rem"
                className={cn((memoriesQuery.isFetching || refreshMemories.isPending) && "animate-spin")}
              />
              <span>{localizeUi("ui.chat.memoryrecallmemoriesmodal.reVectorizeAll")}</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={memories.length === 0 || clearMemories.isPending}
              className="max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)] disabled:opacity-40"
              title={localizeUi("ui.chat.memoryrecallmemoriesmodal.clearAllMemories")}
            >
              <Trash2 size="0.8125rem" />
            </button>
          </div>
        </div>

        {cannotRun && <LocalModelUnavailable use="memoryRecall" />}

        {showLanguageNotice && (
          <div
            role="status"
            className="rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 p-2.5 text-[0.6875rem] max-sm:text-[13px]"
          >
            <p className="flex items-start gap-1.5 text-[var(--foreground)]">
              <Languages size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--warning)]" />
              <span>{localizeUi("ui.chat.memoryrecallmemoriesmodal.nonEnglishNotice")}</span>
            </p>
            <button
              type="button"
              onClick={openBuiltinEmbeddings}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] active:scale-[0.98] max-sm:min-h-11"
            >
              {localizeUi("ui.chat.memoryrecallmemoriesmodal.openBuiltinEmbeddings")}
            </button>
          </div>
        )}

        {memoriesQuery.isLoading && (
          <div className="rounded-xl bg-[var(--secondary)]/60 px-4 py-8 text-center text-xs max-sm:text-[13px] text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.memoryrecallmemoriesmodal.loadingMemories")}
          </div>
        )}

        {memoriesQuery.error && (
          <div className="rounded-xl bg-[var(--destructive)]/10 px-4 py-3 text-xs max-sm:text-[13px] text-[var(--destructive)] ring-1 ring-[var(--destructive)]/25">
            {localizeUi("ui.chat.memoryrecallmemoriesmodal.failedToLoadMemories")}
          </div>
        )}

        {!memoriesQuery.isLoading && !memoriesQuery.error && memories.length === 0 && (
          <div className="rounded-xl bg-[var(--secondary)]/60 px-4 py-8 text-center text-xs max-sm:text-[13px] text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.memoryrecallmemoriesmodal.noRecallMemoriesHaveBeenCreatedForThisChat")}
          </div>
        )}

        {memories.length > 0 && (
          <div className="space-y-2">
            {memories.map((memory) => (
              <article key={memory.id} className="rounded-xl bg-[var(--card)] px-3 py-3 ring-1 ring-[var(--border)]">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    <div className="font-medium text-[var(--foreground)]">
                      {formatMemoryDate(memory.firstMessageAt)} - {formatMemoryDate(memory.lastMessageAt)}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>
                        {memory.messageCount} {localizeUi("ui.agents.agenteditor.messages")}
                      </span>
                      <span>
                        {memory.hasEmbedding
                          ? localizeUi("ui.chat.memoryrecallmemoriesmodal.vectorized")
                          : memory.embeddingStatus === "unavailable"
                            ? localizeUi("ui.chat.memoryrecallmemoriesmodal.embeddingUnavailable")
                            : localizeUi("ui.chat.memoryrecallmemoriesmodal.waitingForVector")}
                      </span>
                      <span>
                        {localizeUi("ui.chat.memoryrecallmemoriesmodal.created")} {formatMemoryDate(memory.createdAt)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(memory)}
                    disabled={deleteMemory.isPending}
                    className="max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center shrink-0 rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)] disabled:opacity-40"
                    title={localizeUi("ui.chat.memoryrecallmemoriesmodal.forgetThisMemory")}
                  >
                    <Trash2 size="0.75rem" />
                  </button>
                </div>
                <pre className={MEMORY_CONTENT_CLASS}>{memory.content}</pre>
              </article>
            ))}
          </div>
        )}
      </div>
    </ChatSettingsEditorSurface>
  );
}
