import { useTranslation } from "react-i18next";

export function CardDetailsError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-[var(--destructive)]">{t("characters.details.loadFailed")}</span>
      <button type="button" className="font-medium underline" onClick={onRetry}>
        {t("characters.details.retry")}
      </button>
    </div>
  );
}
