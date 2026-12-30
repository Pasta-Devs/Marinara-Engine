import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  FEATURE_SWITCH_DEFAULTS,
  resolveFeatureEnabled,
  type FeatureSettings,
  type FeatureSwitchName,
} from "@marinara-engine/shared";
import { getPrivilegedActionErrorMessage } from "../../../lib/api-client";
import { useFeatureSettings, useSaveFeatureSettings } from "../../../hooks/use-feature-settings";
import { ToggleSetting } from "./SettingControls";

/**
 * Each switch's own Settings search anchor (`settings-control-<id>`), so Search lands on the switch asked for rather
 * than on the lorebook switches every one of them used to share (QC panel 8, V-46).
 */
export const FEATURE_SWITCH_CONTROL_IDS: Readonly<Record<FeatureSwitchName, string>> = {
  stableLorebookGroupPicks: "stable-lorebook-picks",
  providerRetry: "provider-retry",
  usageAndActivationStats: "lorebook-activation-stats",
  messageTrash: "recover-deleted-messages",
  newLorebookVectors: "new-lorebook-vectors",
  weightedShuffle: "weighted-shuffle",
};

/** Server switches in display order. */
const SERVER_SWITCHES: ReadonlyArray<FeatureSwitchName> = [
  "stableLorebookGroupPicks",
  "providerRetry",
  "usageAndActivationStats",
  "messageTrash",
  "newLorebookVectors",
  "weightedShuffle",
];

/** Where a switch's texts are, when they are not under its own name. */
const TEXT_KEYS: Partial<Record<FeatureSwitchName, string>> = {
  usageAndActivationStats: "lorebookAndToolStats",
};

/**
 * Optional server behaviours, each shown in the Settings section it belongs to (Timeouts & retries, Lorebooks,
 * Backup & restore). A switch pinned by a server environment variable is shown locked.
 */
export function FeatureSwitchesSettings({
  switches = SERVER_SWITCHES,
}: {
  /** Which switches to show; Settings spreads them over the sections they belong to. */
  switches?: ReadonlyArray<FeatureSwitchName>;
}) {
  const { t } = useTranslation();
  const query = useFeatureSettings();
  const save = useSaveFeatureSettings();
  const settings = query.data?.settings;
  const envOverrides = query.data?.envOverrides ?? {};
  const envEffective = query.data?.effective ?? {};
  const disabled = !query.data || save.isPending;

  const update = (patch: FeatureSettings) => {
    const next: FeatureSettings = { ...(settings ?? {}), ...patch };
    // Store only what differs from the default so a later default change still reaches this install.
    for (const key of Object.keys(next) as FeatureSwitchName[]) {
      if (next[key] === FEATURE_SWITCH_DEFAULTS[key]) delete next[key];
    }
    save.mutate(next, {
      onError: (error) => toast.error(getPrivilegedActionErrorMessage(error, t("settings.features.saveFailed"))),
    });
  };

  return (
    <div className="flex flex-col gap-1">
      {query.isError ? (
        <p className="px-1.5 text-[0.625rem] leading-relaxed text-[var(--destructive)]">
          {t("settings.features.loadFailed")}
        </p>
      ) : null}
      {switches.map((name) => {
        // A switch pinned by an environment variable shows the value in effect, not the saved one.
        const enabled = envEffective[name] ?? resolveFeatureEnabled(settings, name);
        const envVar = envOverrides[name];
        const textKey = TEXT_KEYS[name] ?? name;
        const locked = envVar ? t("settings.features.envLocked", { name: envVar }) : null;
        return (
          <div
            key={name}
            id={`settings-control-${FEATURE_SWITCH_CONTROL_IDS[name]}`}
            className="flex scroll-mt-3 flex-col"
          >
            <ToggleSetting
              label={t(`settings.features.${textKey}.label`)}
              checked={enabled}
              disabled={disabled || !!locked}
              onChange={(value) => update({ [name]: value })}
              help={t(`settings.features.${textKey}.help`)}
            />
            {locked ? (
              <p className="px-1.5 pb-1 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">{locked}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
