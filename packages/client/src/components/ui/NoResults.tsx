import { Button } from "./Button";
import { SearchX } from "lucide-react";
import { useTranslation } from "react-i18next";

/** A search or filter came up empty: say so, and give one tap back to the whole list. */
export function NoResults({ onClear }: { onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <SearchX size="1.5rem" aria-hidden="true" className="text-[var(--muted-foreground)]" />
      <p className="text-sm font-semibold text-[var(--foreground)]">{t("ui.noResults.title")}</p>
      <Button size="panel" onClick={onClear}>
        {t("navigation.chatSidebar.clearFilters")}
      </Button>
    </div>
  );
}
