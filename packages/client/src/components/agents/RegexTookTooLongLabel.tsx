import { useTranslation } from "react-i18next";
import { useRegexTookTooLong } from "../../lib/slow-regex";

/** Marks a script that was stopped since the page was loaded (lib/slow-regex.ts). */
export function RegexTookTooLongLabel({ findRegex, flags }: { findRegex: string; flags: string }) {
  const { t } = useTranslation();
  if (!useRegexTookTooLong(findRegex, flags)) return null;
  return (
    <span
      title={t("ui.regex.tookTooLongHint")}
      className="inline-block shrink-0 rounded bg-[var(--secondary)] px-1 py-0.5 text-[0.5rem] text-[var(--muted-foreground)]"
    >
      {t("ui.regex.tookTooLong")}
    </span>
  );
}
