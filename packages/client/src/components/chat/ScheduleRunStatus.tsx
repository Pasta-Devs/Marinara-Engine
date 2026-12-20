// A row's progress in a schedule run (the Schedule Manager and the editor's redraft panel share it).
import { useTranslation as useUiTranslation } from "react-i18next";
import type { ScheduleRunState } from "../../hooks/use-schedule-run";
import { Spinner } from "../ui/Spinner";

export function ScheduleRunStatus({ state }: { state: ScheduleRunState }) {
  const { t: localizeUi } = useUiTranslation();
  if (state === "planning" || state === "generating") {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Spinner size="sm" />
        {localizeUi(
          state === "planning" ? "ui.characters.schedulemanager.planning" : "ui.characters.schedulemanager.generating",
        )}
      </span>
    );
  }
  if (state === "queued") return <>{localizeUi("ui.characters.schedulemanager.queued")}</>;
  if (state === "failed") {
    return <span className="text-[var(--destructive)]">{localizeUi("ui.characters.schedulemanager.failed")}</span>;
  }
  if (state === "skipped") return <>{localizeUi("ui.characters.schedulemanager.skipped")}</>;
  return <>{localizeUi("ui.characters.schedulemanager.generated")}</>;
}
