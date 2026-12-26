import { GraduationCap, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { setIntroductionStatus } from "../../lib/ai-introduction";
import { introductionStatus } from "../../lib/ai-introduction-state";
import { useUIStore } from "../../stores/ui.store";

/** Offers to go on with an introduction to AI roleplay that was left before its end (#11696). */
export function HomeIntroductionReminder() {
  const { t } = useTranslation();
  const left = useUIStore((s) => introductionStatus(s.aiIntroduction) === "left");
  if (!left) return null;
  return (
    <div
      data-component="HomeIntroductionReminder"
      className="mari-chrome-control mx-auto mt-2 flex max-w-md items-stretch overflow-hidden rounded-xl border border-[var(--primary)]/40 bg-[var(--primary)]/10 p-0! text-xs font-semibold text-[var(--foreground)]"
    >
      <button
        type="button"
        onClick={() => setIntroductionStatus("running")}
        className="flex min-h-11 items-center gap-2 px-4 py-2 text-left hover:bg-[var(--primary)]/10 sm:min-h-9"
      >
        <GraduationCap size="0.875rem" aria-hidden="true" className="shrink-0" />
        {t("onboarding.introduction.home.goOn")}
      </button>
      <button
        type="button"
        onClick={() => setIntroductionStatus("no")}
        aria-label={t("onboarding.introduction.home.dismiss")}
        title={t("onboarding.introduction.home.dismiss")}
        className="flex min-h-11 w-11 items-center justify-center border-l border-[var(--primary)]/30 hover:bg-[var(--primary)]/10 sm:min-h-9 sm:w-9"
      >
        <X size="0.875rem" aria-hidden="true" />
      </button>
    </div>
  );
}
