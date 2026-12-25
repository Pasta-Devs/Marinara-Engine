import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { PhoneSwitches } from "@marinara-engine/shared";
import { usePhoneSwitches, useSavePhoneSwitches } from "../../../hooks/use-phone-switches";
import { toastError } from "../../../lib/error-text";
import { Switch } from "../../ui/Switch";
import { SETTINGS_HINT_CLASS } from "./SettingControls";

const SWITCHES = ["notices", "modelListRefresh"] as const satisfies ReadonlyArray<keyof PhoneSwitches>;

/**
 * Settings > Advanced > Background Requests, on a phone's own Engine: a phone has no .env, where a computer turns these
 * off (#11607). A switch moves once its choice is saved, so one that could not be saved stays where it was.
 */
export function PhoneSwitchesSettings() {
  const { t } = useTranslation();
  const id = useId();
  const { data, isError } = usePhoneSwitches();
  const save = useSavePhoneSwitches((error) => toastError(error, t("settings.backgroundRequests.saveFailed")));
  if (!data)
    return (
      <p className="text-xs text-[var(--muted-foreground)]">
        {t(isError ? "settings.backgroundRequests.loadFailed" : "settings.backgroundRequests.loading")}
      </p>
    );
  return (
    <div className="space-y-3">
      {SWITCHES.map((name) => (
        <div key={name} className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <label htmlFor={`${id}-${name}`} className="cursor-pointer text-xs">
              {t(`settings.backgroundRequests.${name}.label`)}
            </label>
            <p id={`${id}-${name}-note`} className={SETTINGS_HINT_CLASS}>
              {t(`settings.backgroundRequests.${name}.note`)}
            </p>
          </div>
          <Switch
            id={`${id}-${name}`}
            aria-describedby={`${id}-${name}-note`}
            checked={data[name]}
            onCheckedChange={(on) => save.mutate({ [name]: on })}
          />
        </div>
      ))}
    </div>
  );
}
