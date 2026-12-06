// ──────────────────────────────────────────────
// "No embedding model yet": the lorebook's Vectors need one, and it is chosen in Connections › Jobs › Embeddings.
// The note names that place and opens its picker (feature discoverability panel p5-05), in Book settings and in
// Create lorebook while Vectors is on.
// ──────────────────────────────────────────────
import { useTranslation as useUiTranslation } from "react-i18next";
import { useConnections, useDefaultEmbeddingConnection } from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";

/** False only once both lists have loaded and nothing can make embeddings: no Embeddings job, no connection with one. */
export function useHasEmbeddingModel(): boolean {
  const { data: connections } = useConnections();
  const { data: defaultEmbedding } = useDefaultEmbeddingConnection();
  if (!connections || !defaultEmbedding) return true;
  if (defaultEmbedding.connectionId) return true;
  return (connections as Array<{ embeddingModel?: string; embeddingConnectionId?: string | null }>).some(
    (connection) => connection.embeddingModel?.trim() || connection.embeddingConnectionId?.trim(),
  );
}

export function EmbeddingModelNote({ className }: { className?: string }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <p className={className}>
      {localizeUi("ui.lorebooks.vectorizesection.noConnectionsWithAnEmbeddingModelConfiguredSetAn")}{" "}
      <button
        type="button"
        className="text-[var(--primary)] underline"
        onClick={() => useUIStore.getState().openModal("job-picker", { job: "embeddings" })}
      >
        {localizeUi("ui.lorebooks.vectorizesection.openEmbeddingsJob")}
      </button>
    </p>
  );
}
