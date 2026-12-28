import { GraduationCap, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { setIntroductionStatus } from "../../lib/ai-introduction";
import { introductionStatus } from "../../lib/ai-introduction-state";
import { useUIStore } from "../../stores/ui.store";

/** Offers to go on with an introduction to AI roleplay that was left before its end (#11696), in Home's button row. */
export function HomeIntroductionReminder() {
  const { t } = useTranslation();
  const left = useUIStore((s) => introductionStatus(s.aiIntroduction) === "left");
  if (!left) return null;
  return (
    <span data-component="HomeIntroductionReminder" className="ov-home-reminder">
      <button type="button" onClick={() => setIntroductionStatus("running")} className="ov-btn">
        <GraduationCap size={14} aria-hidden="true" />
        {t("onboarding.introduction.home.goOn")}
      </button>
      <button
        type="button"
        onClick={() => setIntroductionStatus("no")}
        aria-label={t("onboarding.introduction.home.dismiss")}
        title={t("onboarding.introduction.home.dismiss")}
        className="ov-btn ov-btn--icon"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </span>
  );
}
