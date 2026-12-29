import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ArrowRightLeft } from "lucide-react";
import { toast } from "sonner";
import { useDesktopChannel, useSwitchDesktopChannel } from "../../../hooks/use-desktop-channel";
import { toastError } from "../../../lib/error-text";
import { updateChannelLabel } from "../../../lib/update-channel-label";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { Select } from "../../ui/Select";
import { SETTINGS_HINT_CLASS, SettingsButton } from "./SettingControls";

/**
 * Settings > Advanced > Updates > Release channel, in the installed desktop app's own window. A switch only asks: the
 * app shows its own question, and switches at its next start once that is accepted.
 */
export function DesktopChannelSettings({ anchorId }: { anchorId?: string }) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const noteId = useId();
  // While the app's question is still open, the answer comes later: follow the state until the channel changes, as long
  // as this is on the screen.
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  const state = useDesktopChannel({ followSince: waitingSince });
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = state?.channel?.id ?? "stable";
  useEffect(() => setWaitingSince(null), [chosen]);
  const switchChannel = useSwitchDesktopChannel(
    ({ answer, message }) => {
      if (answer === "busy") toast.info(t("settings.desktopChannel.busy"));
      else if (answer === "refused") toast.error(message || t("settings.sourceMode.failed"));
      else if (answer === "no-answer") {
        setWaitingSince(Date.now());
        toast.info(t("settings.sourceMode.questionOpen"));
      } else if (answer === "not-available") toast.error(t("settings.sourceMode.failed"));
    },
    (error) => toastError(error, t("settings.sourceMode.failed")),
  );
  if (!state) return null;
  const current = state.channel?.id ?? "stable";
  const selected = picked ?? current;
  const options = state.channels.map((channel) => ({
    value: channel.id,
    label: updateChannelLabel(channel, t, localize),
  }));
  const warning = state.channels.find(({ id }) => id === selected)?.warning;
  const label = t("ui.panels.advancedsettings.releaseChannel");
  const status = state.work
    ? t("settings.desktopChannel.working")
    : !state.channel
      ? null
      : state.running
        ? t("settings.desktopChannel.running", {
            label: updateChannelLabel(state.channel, t, localize),
            commit: state.channel.commit?.slice(0, 7) ?? "",
          })
        : state.problem
          ? t("settings.desktopChannel.notRunning", {
              label: updateChannelLabel(state.channel, t, localize),
              problem: state.problem,
            })
          : t("settings.desktopChannel.pending", { label: updateChannelLabel(state.channel, t, localize) });
  return (
    <div className="flex flex-col gap-2">
      <div
        id={anchorId}
        className="flex scroll-mt-3 min-w-0 flex-col gap-1 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]"
      >
        {label}
        <Select
          value={selected}
          options={options}
          onChange={setPicked}
          label={label}
          className="w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs font-medium normal-case tracking-normal text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
        />
      </div>
      {warning ? (
        <div className="flex items-start gap-1.5 rounded-lg bg-[var(--warning)]/10 px-2.5 py-2 text-[0.6875rem] text-[var(--warning)] ring-1 ring-[var(--warning)]/30">
          <AlertTriangle size="0.8125rem" className="mt-0.5 shrink-0" />
          <span id={noteId}>{localize(warning)}</span>
        </div>
      ) : (
        <p id={noteId} className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
          {t("settings.desktopChannel.note")}
        </p>
      )}
      {status && (
        <p role="status" className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
          {status}
        </p>
      )}
      <SettingsButton
        onClick={() => switchChannel.mutate(selected)}
        disabled={selected === current || switchChannel.isPending || state.work !== null}
        aria-describedby={noteId}
        className="self-start"
      >
        <ArrowRightLeft size="0.75rem" />
        {t("settings.desktopChannel.switch")}
      </SettingsButton>
    </div>
  );
}
