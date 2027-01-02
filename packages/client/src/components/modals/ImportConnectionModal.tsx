import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  connectionKeys,
  connectionListQuery,
  useCreateConnection,
  useSaveConnectionDefaults,
  useUpdateConnection,
} from "../../hooks/use-connections";
import type { FeatureModelConnections } from "@marinara-engine/shared";
import {
  connectionAccountKeys,
  FEATURE_MODELS_PATH,
  useCreateConnectionAccount,
  useSetFeatureModels,
} from "../../hooks/use-connection-accounts";
import {
  defaultsToApply,
  featuresToApply,
  getConnectionImportPlan,
  type ConnectionImportPayload,
} from "../../lib/connection-transfer";
import { api } from "../../lib/api-client";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { JOB, JOBS, jobLabelKey } from "../../lib/connection-jobs";
import { formatZipReadError, isZipFile, readTextFilesFromZip } from "../../lib/read-zip-text";
import { ImportFileModal, type ImportFileResult } from "./ImportFileModal";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ImportConnectionModal({ open, onClose }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const createConnection = useCreateConnection();
  const saveConnectionDefaults = useSaveConnectionDefaults();
  const createAccount = useCreateConnectionAccount();
  const updateConnection = useUpdateConnection();
  const setFeatureModels = useSetFeatureModels();
  const importedRef = useRef<
    Array<{
      id: string;
      provider: string;
      flags: ConnectionImportPayload["flags"];
      features: ConnectionImportPayload["features"];
    }>
  >([]);
  const queryClient = useQueryClient();

  /** Creates one Model and returns its id; a Model whose defaults fail is removed again. */
  const importModel = async (normalized: ConnectionImportPayload, accountId?: string) => {
    const result = await createConnection.mutateAsync(
      accountId ? { ...normalized.connection, accountId } : normalized.connection,
    );
    const connectionId = (result as { id?: string } | null)?.id ?? null;
    if (connectionId)
      importedRef.current.push({
        id: connectionId,
        provider: normalized.connection.provider,
        flags: normalized.flags,
        features: normalized.features,
      });
    if (connectionId && normalized.hasDefaultParameters) {
      try {
        await saveConnectionDefaults.mutateAsync({ id: connectionId, params: normalized.defaultParameters });
      } catch (error) {
        await api.delete(`/connections/${connectionId}`).catch(() => undefined);
        throw error;
      }
    }
    return connectionId;
  };

  const handleImportFiles = async (files: File[]): Promise<ImportFileResult[]> => {
    importedRef.current = [];
    const nextResults: ImportFileResult[] = [];

    for (const file of files) {
      try {
        const texts = isZipFile(file)
          ? await readTextFilesFromZip(file)
          : [{ path: file.name, text: await file.text() }];
        const jsonFile = texts.find((entry) => entry.path.toLowerCase().endsWith(".json"));
        if (!jsonFile) throw new Error(localizeUi("ui.modals.import.zipNoMatchingFiles"));
        const parsed = JSON.parse(jsonFile.text) as unknown;
        const plan = getConnectionImportPlan(parsed);
        if (plan.accounts.length === 0 && plan.models.length === 0) {
          throw new Error(localizeUi("connections.transfer.noData"));
        }

        let importedConnections = 0;
        let importedModels = 0;
        let failed = 0;
        const names: string[] = [];
        // A Connection is one entry: if one of its Models fails, the Connection and its new Models are removed.
        for (const entry of plan.accounts) {
          if (!entry.account) {
            failed += 1;
            continue;
          }
          let accountId: string | null = null;
          const createdIds: string[] = [];
          try {
            const result = await createAccount.mutateAsync({ ...entry.account, model: "" });
            accountId = result.account.id;
            if (result.connectionId) createdIds.push(result.connectionId);
            let added = 0;
            for (const model of entry.models) {
              if (!model) {
                failed += 1;
                continue;
              }
              const connectionId = await importModel(model, accountId);
              if (connectionId) createdIds.push(connectionId);
              added += 1;
            }
            if (result.connectionId) await api.delete(`/connections/${result.connectionId}`);
            importedConnections += 1;
            importedModels += added;
            names.push(entry.account.name);
          } catch {
            for (const id of createdIds) await api.delete(`/connections/${id}`).catch(() => undefined);
            if (accountId) await api.delete(`/connection-accounts/${accountId}`).catch(() => undefined);
            failed += 1;
          }
        }

        for (const model of plan.models) {
          if (!model) {
            failed += 1;
            continue;
          }
          try {
            await importModel(model);
            importedModels += 1;
            names.push(model.connection.name);
          } catch {
            failed += 1;
          }
        }

        if (importedConnections === 0 && importedModels === 0) {
          throw new Error(localizeUi("connections.transfer.noEntries"));
        }
        const summary = [
          localizeUi("connections.transfer.importedModels", { count: importedModels }),
          importedConnections > 0 &&
            localizeUi("connections.transfer.importedConnections", { count: importedConnections }),
          failed > 0 && localizeUi("connections.transfer.skipped", { count: failed }),
        ]
          .filter(Boolean)
          .join(" ");
        nextResults.push({
          filename: file.name,
          success: true,
          ...(names.length === 1
            ? {
                message: localizeUi("ui.modals.importcharactermodal.importedName", { name: names[0] }),
                details: [summary],
              }
            : { message: summary }),
          count: names.length,
          partial: failed > 0,
        });
      } catch (error) {
        nextResults.push({
          filename: file.name,
          success: false,
          message: isZipFile(file)
            ? formatZipReadError(error, localizeUi)
            : error instanceof Error
              ? error.message
              : localizeUi("connections.transfer.failed"),
        });
      }
    }

    try {
      const rows = (await queryClient.fetchQuery(connectionListQuery)) as Array<
        Record<string, unknown> & { id: string; provider: string }
      >;
      const picks = defaultsToApply(importedRef.current, rows);
      // Unreadable settings fill no job: they may hold picks the import would replace.
      const current = await api.get<FeatureModelConnections | null>(FEATURE_MODELS_PATH).catch(() => undefined);
      const featurePicks = current === undefined ? {} : featuresToApply(importedRef.current, current);
      const jobNames = [
        ...picks.map((pick) => JOB[pick.job as keyof typeof JOB]),
        ...JOBS.filter((job) => job.feature && job.feature in featurePicks),
      ].map((job) => localizeUi(jobLabelKey(job)));
      if (
        jobNames.length > 0 &&
        (await showConfirmDialog({
          title: localizeUi("connections.transfer.defaultsTitle"),
          message: localizeUi("connections.transfer.defaultsMessage", { jobs: [...new Set(jobNames)].join(", ") }),
          confirmLabel: localizeUi("connections.transfer.defaultsApply"),
        }))
      ) {
        for (const pick of picks)
          await updateConnection.mutateAsync({ id: pick.id, [pick.flag]: true }).catch(() => undefined);
        if (Object.keys(featurePicks).length > 0)
          await setFeatureModels.mutateAsync(featurePicks).catch(() => undefined);
      }
    } catch {
      // Defaults discovery is best-effort; never discard completed per-file import results.
    }
    void queryClient.invalidateQueries({ queryKey: connectionKeys.all });
    void queryClient.invalidateQueries({ queryKey: connectionAccountKeys.all });
    return nextResults;
  };

  return (
    <ImportFileModal
      open={open}
      onClose={onClose}
      opaque
      title={localizeUi("connections.transfer.title")}
      prompt={localizeUi("ui.modals.importconnectionmodal.dropOneOrMoreConnectionFilesHereOrClick")}
      subtitle={localizeUi("ui.modals.importconnectionmodal.importedConnectionsNeverIncludeApiKeysAddEachKey")}
      accept=".json,.jsonl,.zip,application/json,application/zip"
      badges={[
        { label: localizeUi("ui.modals.importcharactermodal.json") },
        { label: localizeUi("ui.modals.import.zip") },
      ]}
      onImportFiles={handleImportFiles}
    />
  );
}
