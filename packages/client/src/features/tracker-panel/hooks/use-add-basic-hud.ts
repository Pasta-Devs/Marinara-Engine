// "Add a basic HUD": the tracker agents a Roleplay HUD starts with, downloaded when missing and turned on for a chat.
import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { Chat, InstalledCapabilityPackage, StampedCapabilityCatalog } from "@marinara-engine/shared";
import { api, getPrivilegedActionErrorMessage } from "../../../lib/api-client";
import { showConfirmDialog } from "../../../lib/app-dialogs";
import { chatKeys } from "../../../lib/chat-keys";
import {
  capabilityPackageKeys,
  entryNeedsAppUpdate,
  useInstallAllCapabilityPackages,
} from "../../../hooks/use-capability-packages";
import { useUpdateChatMetadata } from "../../../hooks/use-chats";

/** The scene (place, time, weather) and who is in it: the trackers the catalog's Roleplay starter kit brings. */
export const BASIC_HUD_AGENT_IDS = ["world-state", "character-tracker"] as const;
const BASIC_HUD_NAMES: Record<(typeof BASIC_HUD_AGENT_IDS)[number], string> = {
  "world-state": "World State",
  "character-tracker": "Character Tracker",
};

function activeAgentIdsOf(chat: Chat | undefined): string[] {
  const raw = chat?.metadata;
  const metadata = typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown>) : (raw ?? {});
  const ids = (metadata as { activeAgentIds?: unknown }).activeAgentIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

export function useAddBasicHud(chatId: string | null | undefined) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const installAll = useInstallAllCapabilityPackages();
  const updateMeta = useUpdateChatMetadata({ serialize: true });
  const [busy, setBusy] = useState(false);

  const add = useCallback(async () => {
    if (!chatId || busy) return;
    setBusy(true);
    try {
      const installed = await qc.fetchQuery({
        queryKey: capabilityPackageKeys.installed(),
        queryFn: () => api.get<InstalledCapabilityPackage[]>("/capability-packages/installed"),
      });
      const missing = BASIC_HUD_AGENT_IDS.filter((id) => !installed.some((entry) => entry.id === id));
      let restartRequired = false;
      if (missing.length > 0) {
        const catalog = await qc.fetchQuery({
          queryKey: capabilityPackageKeys.catalog(),
          queryFn: () => api.get<StampedCapabilityCatalog>("/capability-packages/catalog"),
          staleTime: 5 * 60_000,
        });
        const packages = catalog.packages.filter((entry) => (missing as string[]).includes(entry.manifest.id));
        const names = new Intl.ListFormat(i18n.language || "en", { type: "conjunction" }).format(
          missing.map((id) => BASIC_HUD_NAMES[id]),
        );
        if (packages.length < missing.length) {
          toast.error(t("ui.trackerPanel.basicHud.notInCatalog", { names }));
          return;
        }
        // Built for a newer Marinara: say so before asking, rather than fail the download (QC7 p6-04).
        if (packages.some(entryNeedsAppUpdate)) {
          toast.error(t("ui.trackerPanel.basicHud.failed"), {
            description: t("ui.agents.organizer.needsAppUpdateError"),
          });
          return;
        }
        // Nothing is downloaded without a yes.
        const confirmed = await showConfirmDialog({
          title: t("ui.trackerPanel.basicHud.confirmTitle"),
          message: t("ui.trackerPanel.basicHud.confirmMessage", { names }),
          confirmLabel: t("ui.trackerPanel.basicHud.confirmLabel"),
        });
        if (!confirmed) return;
        const result = await installAll.mutateAsync({ packages });
        if (result.failures.length > 0) {
          const first = result.failures[0]!;
          toast.error(t("ui.trackerPanel.basicHud.failed"), {
            description: getPrivilegedActionErrorMessage(first.error, `${first.id} could not be installed.`),
          });
          return;
        }
        restartRequired = result.restartRequired;
      }
      const current = activeAgentIdsOf(qc.getQueryData<Chat>(chatKeys.detail(chatId)));
      await updateMeta.mutateAsync({
        id: chatId,
        enableAgents: true,
        activeAgentIds: Array.from(new Set([...current, ...BASIC_HUD_AGENT_IDS])),
      });
      toast.success(t(restartRequired ? "ui.trackerPanel.basicHud.addedRestart" : "ui.trackerPanel.basicHud.added"));
    } catch (error) {
      toast.error(getPrivilegedActionErrorMessage(error, t("ui.trackerPanel.basicHud.failed")));
    } finally {
      setBusy(false);
    }
  }, [busy, chatId, i18n.language, installAll, qc, t, updateMeta]);

  return { add, busy };
}
