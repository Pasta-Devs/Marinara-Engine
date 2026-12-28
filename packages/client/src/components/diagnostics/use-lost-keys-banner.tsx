// Diagnostic: "some API keys are needed again" banner
// On an iPhone the key that opens the saved API keys is in the keychain, apart from the data, so data that came from
// another iPhone may arrive without it. The Engine marks those Connections (keyLost), and this names them until each
// has its key again. Dismissing it holds until the next session.
import { useTranslation } from "react-i18next";
import { useConnectionAccounts } from "../../hooks/use-connection-accounts";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { useUIStore } from "../../stores/ui.store";
import type { AppBannerCandidate } from "../ui/AppBanner";

export function useLostKeysBanner(): AppBannerCandidate | null {
  const { t, i18n } = useTranslation();
  const { data } = useConnectionAccounts(RUNS_ON_PHONE);
  const lost = RUNS_ON_PHONE ? (data ?? []).filter((account) => account.keyLost) : [];
  if (lost.length === 0) return null;

  return {
    id: `keys-lost:${lost.map((account) => account.id).join(",")}`,
    severity: "critical",
    title: t("ui.diagnostics.lostKeysBanner.title"),
    body: t("ui.diagnostics.lostKeysBanner.body", {
      list: new Intl.ListFormat(i18n.language).format(lost.map((account) => account.name)),
    }),
    actions: (
      <button
        type="button"
        onClick={() => useUIStore.getState().openRightPanel("connections")}
        className="min-h-11 shrink-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
      >
        {t("ui.diagnostics.lostKeysBanner.open")}
      </button>
    ),
  };
}
