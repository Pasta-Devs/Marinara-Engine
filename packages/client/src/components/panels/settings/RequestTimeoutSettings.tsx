import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { REQUEST_TIMEOUTS, type RequestTimeoutSettings as Values } from "@marinara-engine/shared";
import { api, getPrivilegedActionErrorMessage } from "../../../lib/api-client";
import { RUNS_ON_PHONE } from "../../../lib/build-flags";
import { DraftNumberInput } from "../../ui/DraftNumberInput";
import { SETTINGS_PRIMARY_FULL_BUTTON_CLASS } from "./SettingControls";

const queryKey = ["request-timeouts"];
export function RequestTimeoutSettings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data, isError } = useQuery({ queryKey, queryFn: () => api.get<Values>("/admin/request-timeouts") });
  const [draft, setDraft] = useState<Values | null>(null);
  const save = useMutation({
    mutationFn: (values: Values) => api.put<Values>("/admin/request-timeouts", values),
    onSuccess: (values) => {
      qc.setQueryData(queryKey, values);
      setDraft(null);
      toast.success(t(RUNS_ON_PHONE ? "settings.timeouts.savedReopenApp" : "settings.timeouts.saved"));
    },
    onError: (error) => toast.error(getPrivilegedActionErrorMessage(error, t("settings.timeouts.saveFailed"))),
  });
  const values = draft ?? data;
  if (!values)
    return (
      <p className="text-xs text-[var(--muted-foreground)]">
        {t(isError ? "settings.timeouts.loadFailed" : "settings.timeouts.loading")}
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{t("settings.timeouts.description")}</p>
      {Object.entries(REQUEST_TIMEOUTS).map(([key, spec]) => {
        const name = key as keyof Values;
        return (
          <label key={key} className="flex items-center justify-between gap-3 text-xs">
            <span>{t(`settings.timeouts.${key}`)}</span>
            {/* Each field names its unit, not only the paragraph above (QC panel 7, p3-09). */}
            <span className="flex shrink-0 items-center gap-1.5">
              <DraftNumberInput
                value={values[name]}
                min={10}
                max={spec.maxSeconds}
                disabled={save.isPending}
                ariaLabel={t("settings.timeouts.fieldLabel", { name: t(`settings.timeouts.${key}`) })}
                onCommit={(value) => setDraft((current) => ({ ...(current ?? values), [key]: value }))}
                className="w-24 shrink-0 rounded-lg bg-[var(--secondary)] px-2.5 py-2 text-xs outline-none ring-1 ring-[var(--border)] focus:ring-[var(--ring)]"
              />
              <span className="text-[var(--muted-foreground)]" aria-hidden="true">
                {t("settings.units.secondsAfterField")}
              </span>
            </span>
          </label>
        );
      })}
      <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
        {t(RUNS_ON_PHONE ? "settings.timeouts.reopenApp" : "settings.timeouts.restart")}
      </p>
      {/* The rest of Settings saves at once; these wait for Save (a privileged server change), so say when a change
          is waiting (QC panel 7, p2-12). */}
      {draft ? (
        <p role="status" className="text-xs font-medium text-[var(--primary)]">
          ● {t("editor.save.unsaved")}
        </p>
      ) : null}
      <button
        type="button"
        disabled={!draft || save.isPending}
        onClick={() => save.mutate(values)}
        className={SETTINGS_PRIMARY_FULL_BUTTON_CLASS}
      >
        <Save size="0.8125rem" />
        {t("settings.timeouts.save")}
      </button>
    </div>
  );
}
