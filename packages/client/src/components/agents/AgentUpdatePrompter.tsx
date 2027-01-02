import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { CapabilityPackageUpdate } from "@marinara-engine/shared";
import {
  useDeclineCapabilityPackageUpdates,
  useInstallCapabilityPackage,
  usePendingCapabilityPackageUpdates,
} from "../../hooks/use-capability-packages";
import { ApiError, getPrivilegedActionErrorMessage } from "../../lib/api-client";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { formatBytes } from "./organizer/organizer-model";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { useCanRestartServer, useRestartServer } from "../../hooks/use-server-restart";
import { useUIStore } from "../../stores/ui.store";
import { AgentUpdateDialog, type AgentUpdatePhase, type AgentUpdateResult } from "./AgentUpdateDialog";
import { useTranslation as useUiTranslation } from "react-i18next";

export function AgentUpdatePrompter({
  presentationAllowed,
  onOpenChange,
  onResolved,
}: {
  presentationAllowed: boolean;
  onOpenChange?: (open: boolean) => void;
  onResolved?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: pendingUpdateData, isFetched, refetch: refetchPendingUpdates } = usePendingCapabilityPackageUpdates();
  const install = useInstallCapabilityPackage();
  const decline = useDeclineCapabilityPackageUpdates();
  const restartServer = useRestartServer();
  const openAgentCatalog = useUIStore((state) => state.openAgentCatalog);
  // Kept as a ref, not state: a dismissed update must not re-prompt this session,
  // and marking it must not schedule another render of the queue effect.
  const handledUpdates = useRef(new Set<string>());
  const [prompted, setPrompted] = useState<CapabilityPackageUpdate[] | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [phase, setPhase] = useState<AgentUpdatePhase>("ask");
  const [results, setResults] = useState<Record<string, AgentUpdateResult>>({});

  useEffect(() => {
    onOpenChange?.(prompted !== null);
  }, [onOpenChange, prompted]);

  useEffect(() => {
    if (!isFetched) return;
    const updates = (pendingUpdateData ?? []).filter(
      (update) => !handledUpdates.current.has(`${update.id}@${update.version}`),
    );
    if (updates.length === 0) {
      onResolved?.();
      return;
    }
    if (!presentationAllowed || prompted) return;
    setSelected(new Set(updates.map((update) => update.id)));
    setPhase("ask");
    setResults({});
    setPrompted(updates);
  }, [isFetched, onResolved, pendingUpdateData, presentationAllowed, prompted]);

  const finish = useCallback(
    async (updates: CapabilityPackageUpdate[]) => {
      updates.forEach((update) => handledUpdates.current.add(`${update.id}@${update.version}`));
      setPrompted(null);
      await refetchPendingUpdates();
    },
    [refetchPendingUpdates],
  );

  /** Installs one by one so each row can show its own result; returns whether all passed without a restart. */
  const run = useCallback(
    async (updates: CapabilityPackageUpdate[]) => {
      setPhase("running");
      let clean = true;
      for (const update of updates) {
        setResults((current) => ({ ...current, [update.id]: { status: "running" } }));
        try {
          const installed = await install.mutateAsync({
            id: update.id,
            expectedVersion: update.version,
            expectedArtifactSha256: update.artifactSha256,
            expectedContentPacks: update.contentPacks,
          });
          const restartRequired = installed.status === "restart-required";
          clean &&= !restartRequired;
          setResults((current) => ({ ...current, [update.id]: { status: "updated", restartRequired } }));
        } catch (error) {
          clean = false;
          const message = getPrivilegedActionErrorMessage(
            error,
            localizeUi("ui.agents.agentupdateprompter.someUpdatesCouldNotBeApplied"),
          );
          const refresh = error instanceof ApiError && error.status === 409;
          setResults((current) => ({ ...current, [update.id]: { status: "failed", error: message, refresh } }));
        }
      }
      setPhase("done");
      return clean;
    },
    [install, localizeUi],
  );

  const retry = async (id: string) => {
    const previous = prompted?.find((item) => item.id === id);
    const result = results[id];
    if (!prompted || !previous || phase !== "done" || result?.status !== "failed") return;
    if (!result.refresh) return run([previous]);

    // Another client may have changed the selection. Retry cannot consent to a different download.
    setPhase("running");
    const pending = await refetchPendingUpdates();
    if (pending.isError) {
      setPhase("done");
      toast.error(
        getPrivilegedActionErrorMessage(
          pending.error,
          localizeUi("ui.agents.agentupdateprompter.someUpdatesCouldNotBeApplied"),
        ),
      );
      return;
    }
    const current = pending.data?.find((item) => item.id === id);
    if (!current) {
      const remaining = prompted.filter((item) => item.id !== id);
      if (!remaining.length) return finish(prompted);
      setPhase("done");
      setPrompted(remaining);
      setResults((rows) => {
        const next = { ...rows };
        delete next[id];
        return next;
      });
      return;
    }
    setPrompted(prompted.map((item) => (item.id === id ? current : item)));
    const packs = current.contentPacks?.map((pack) => pack.name).join(", ");
    const approved = await showConfirmDialog({
      title: current.downloadBytes
        ? localizeUi("ui.agents.packs.reviewTitle", { size: formatBytes(current.downloadBytes) })
        : localizeUi("ui.agents.agentupdatedialog.agentUpdatesAvailable"),
      message: [
        current.name,
        localizeUi("ui.agents.organizer.versionChange", { from: current.installedVersion, to: current.version }),
        packs && localizeUi("ui.agents.packs.review", { packs }),
        current.restartRequired &&
          localizeUi(
            RUNS_ON_PHONE ? "ui.agents.agentupdatedialog.thenReopenApp" : "ui.agents.agentupdatedialog.restartRequired",
          ),
      ]
        .filter(Boolean)
        .join("\n\n"),
      confirmLabel: localizeUi("ui.agents.packs.confirm"),
    });
    if (approved) return run([current]);
    setPhase("done");
  };

  const handleUpdate = useCallback(async () => {
    if (!prompted || phase !== "ask") return;
    setPhase("running");
    const chosen = prompted.filter((update) => selected.has(update.id));
    const skipped = prompted.filter((update) => !selected.has(update.id));
    if (skipped.length > 0) {
      try {
        await decline.mutateAsync(skipped);
      } catch (error) {
        toast.error(
          getPrivilegedActionErrorMessage(
            error,
            localizeUi("ui.agents.agentupdateprompter.someUpdateNoticesCouldNotBeDismissed"),
          ),
        );
      }
    }
    if (await run(chosen)) {
      toast.success(localizeUi("ui.agents.agentupdateprompter.updatesAppliedReadyToUse"));
      await finish(prompted);
    }
  }, [decline, finish, localizeUi, phase, prompted, run, selected]);

  const handleNotNow = useCallback(async () => {
    if (!prompted || phase !== "ask") return;
    // Close first, then decline them all in one request: a reload right after "Not now"
    // must not bring back updates a one-by-one loop had not reached yet. A failed
    // decline only means the notice can return next session (this one already treats them as handled).
    const updates = prompted;
    const closed = finish(updates);
    try {
      await decline.mutateAsync(updates);
    } catch (error) {
      toast.error(
        getPrivilegedActionErrorMessage(
          error,
          localizeUi("ui.agents.agentupdateprompter.someUpdateNoticesCouldNotBeDismissed"),
        ),
      );
    }
    await closed;
  }, [decline, finish, localizeUi, phase, prompted]);

  const canRestart = useCanRestartServer(prompted !== null);
  const restartNeeded = Object.values(results).some((result) => result.status === "updated" && result.restartRequired);

  // Leaving after a run that needs a restart keeps the old reminder toast.
  const leave = (updates: CapabilityPackageUpdate[]) => {
    if (restartNeeded)
      toast.info(
        localizeUi(
          RUNS_ON_PHONE
            ? "ui.agents.agentupdateprompter.updatesAppliedReopenApp"
            : "ui.agents.agentupdateprompter.updatesAppliedRestartRequired",
        ),
      );
    void finish(updates);
  };

  if (!prompted) return null;

  return (
    <AgentUpdateDialog
      open
      updates={prompted}
      selected={selected}
      phase={phase}
      results={results}
      onToggle={(id) =>
        setSelected((current) => {
          const next = new Set(current);
          if (!next.delete(id)) next.add(id);
          return next;
        })
      }
      onUpdate={() => void handleUpdate()}
      onNotNow={() => void handleNotNow()}
      onRetry={(id) => void retry(id)}
      onClose={() => leave(prompted)}
      onRestart={
        restartNeeded && canRestart
          ? () => {
              // The restart sheet opens in this step with its backdrop at full strength, so nothing flashes.
              restartServer.mutate();
              void finish(prompted);
            }
          : undefined
      }
      onShowInOrganizer={(id) => {
        leave(prompted);
        openAgentCatalog(id);
      }}
    />
  );
}
