// Diagnostic: "the last import did not finish" banner
// Shown after a crash or a power cut in the middle of Import Profile or its Undo. The Engine puts nothing back by
// itself, so this leads to Undo Last Import. Dismissing it holds until the next session.
import { useTranslation } from "react-i18next";
import { useProfileImportUndoOffer } from "../../hooks/use-profile-import-undo";
import { executeStateNavigation } from "../../lib/state-navigation";
import type { AppBannerCandidate } from "../ui/AppBanner";

export function useUnfinishedImportBanner(): AppBannerCandidate | null {
  const { t } = useTranslation();
  const { data } = useProfileImportUndoOffer();
  if (!data?.unfinished || !data.copy) return null;

  return {
    id: `import-unfinished:${data.copy}`,
    severity: "critical",
    title: t("ui.diagnostics.unfinishedImportBanner.title"),
    body: t("ui.diagnostics.unfinishedImportBanner.body"),
    actions: (
      <button
        type="button"
        onClick={() => executeStateNavigation({ kind: "settings", tab: "advanced", sectionId: "backup-export" })}
        className="min-h-11 shrink-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
      >
        {t("ui.diagnostics.unfinishedImportBanner.open")}
      </button>
    ),
  };
}
