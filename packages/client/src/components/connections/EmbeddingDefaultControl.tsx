import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import { useDefaultEmbeddingConnection, useSetDefaultEmbeddingConnection } from "../../hooks/use-connections";
import { useSmallModelsRun } from "../../hooks/use-local-models";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useBuiltinEmbeddingOption } from "./BuiltinEmbeddingDetail";
import { ConnectionSelect } from "./ConnectionSelect";
import { useLocalModelUnavailableText } from "./LocalModelUnavailable";
import { HAS_LOCAL_MODELS } from "../../lib/build-flags";

/**
 * The Embeddings job's Model picker: the embedding source for Models that set none of their own. Offers the
 * catalog's embedding models, the built-in embedding model and the local sidecar once their models are downloaded.
 * Marinara's own search is what an empty choice uses; where the device can't run it, it is a row that says so.
 */
export function EmbeddingDefaultControl({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const current = useDefaultEmbeddingConnection();
  const select = useSetDefaultEmbeddingConnection();
  const sidecarModelDownloaded = useSidecarStore((state) => state.modelDownloaded);
  const selectedId = current.data?.connectionId ?? "";
  const builtinEmbedding = useBuiltinEmbeddingOption(selectedId);
  const ownSearchRuns = useSmallModelsRun();
  const unavailableText = useLocalModelUnavailableText();
  const ownSearch = t("connections.embeddingDefault.none");
  const showSidecar = HAS_LOCAL_MODELS && (sidecarModelDownloaded || selectedId === LOCAL_SIDECAR_CONNECTION_ID);

  return (
    <ConnectionSelect
      jobKey="embeddings"
      variant="controlled"
      open={open}
      onOpenChange={onOpenChange}
      job={t("connections.picker.job.embeddings")}
      kind="chat"
      embedding
      value={selectedId || null}
      onChange={(id) =>
        void select.mutateAsync(id ?? null).catch(() => toast.error(t("connections.embeddingDefault.saveFailed")))
      }
      defaultLabel={ownSearchRuns ? ownSearch : t("connections.defaults.none")}
      includeLocalSidecar={showSidecar}
      extraOptions={[
        ...(builtinEmbedding ? [builtinEmbedding] : []),
        ...(ownSearchRuns ? [] : [{ value: "own-search", label: ownSearch, unavailable: unavailableText("search") }]),
      ]}
      disabled={select.isPending || current.isPending}
      aria-label={t("connections.embeddingDefault.label")}
    />
  );
}
