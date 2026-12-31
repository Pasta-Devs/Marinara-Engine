import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRightLeft, Download, ExternalLink, RotateCw, X } from "lucide-react";
import { toast } from "sonner";
import {
  type AppChannelProblem,
  type AppChannelReply,
  useAppChannel,
  useAppChannelAction,
} from "../../../hooks/use-app-channel";
import { PHONE_APP, PHONE_BRANCH, PHONE_CHANNEL } from "../../../lib/build-flags";
import { toastError } from "../../../lib/error-text";
import { Select } from "../../ui/Select";
import { SETTINGS_HINT_CLASS, SettingsButton, SettingsPrimaryButton } from "./SettingControls";

/** The iPhone app's guide, whose Release channels section links each TestFlight group. */
const IPHONE_CHANNELS_GUIDE =
  "https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/installation/iphone-app.md#try-a-pre-release-version";

const commitOf = (commit?: string) => commit?.slice(0, 7) ?? "";

/** What each reason of the app's is called (ChannelBundles.java), with `detail` where the reason has one. */
const PROBLEM_KEYS: Record<AppChannelProblem, string> = {
  unsigned_build: "settings.appChannel.problem.unsignedBuild",
  store_install: "settings.appChannel.problem.unsignedBuild",
  no_bundle: "settings.appChannel.problem.noBundle",
  offline: "settings.appChannel.problem.offline",
  bad_bundle: "settings.appChannel.problem.badBundle",
  needs_newer_app: "settings.appChannel.problem.needsNewerApp",
  needs_older_app: "settings.appChannel.problem.needsOlderApp",
  older_than_data: "settings.appChannel.problem.olderThanData",
  stable_too_old: "settings.appChannel.problem.stableTooOld",
  not_listed: "settings.appChannel.problem.notListed",
  busy: "settings.appChannel.problem.busy",
  no_room: "settings.appChannel.problem.noRoom",
  download_failed: "settings.appChannel.problem.downloadFailed",
  early_stops: "settings.appChannel.problem.earlyStops",
  missing: "settings.appChannel.problem.missing",
  backup_failed: "settings.appChannel.problem.backupFailed",
};

/**
 * Settings > Advanced > Updates > Release channel in the phone apps, on the Engine that runs on the phone. The Android
 * app downloads a listed branch's bundle and runs it after a restart (mobile/README.md, "Release channels on the
 * phones"). The iPhone app downloads no code: each channel is a TestFlight build, so this says which one it is and
 * where the others are.
 */
export function PhoneChannelSettings({ anchorId }: { anchorId?: string }) {
  return PHONE_APP === "ios" ? <IphoneChannel anchorId={anchorId} /> : <AndroidChannel anchorId={anchorId} />;
}

function ChannelLabel({ anchorId }: { anchorId?: string }) {
  const { t } = useTranslation();
  return (
    <div
      id={anchorId}
      className="scroll-mt-3 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]"
    >
      {t("ui.panels.advancedsettings.releaseChannel")}
    </div>
  );
}

function IphoneChannel({ anchorId }: { anchorId?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <ChannelLabel anchorId={anchorId} />
      <p className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
        {PHONE_CHANNEL
          ? t("settings.appChannel.iphone.testflight", { branch: PHONE_BRANCH ?? PHONE_CHANNEL })
          : t("settings.appChannel.iphone.store")}
      </p>
      <a
        href={IPHONE_CHANNELS_GUIDE}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 self-start px-1.5 text-[0.6875rem] text-[var(--primary)] hover:underline max-md:min-h-11"
      >
        {t("settings.appChannel.iphone.guide")} <ExternalLink size="0.6875rem" />
      </a>
    </div>
  );
}

function AndroidChannel({ anchorId }: { anchorId?: string }) {
  const { t } = useTranslation();
  const noteId = useId();
  const state = useAppChannel({ follow: true });
  const [picked, setPicked] = useState<string | null>(null);
  const problemText = (code: AppChannelProblem, detail?: string | null) =>
    t(PROBLEM_KEYS[code] ?? "settings.appChannel.problem.other", { detail: detail ?? "" });
  const action = useAppChannelAction(
    (reply: AppChannelReply) => {
      if (reply.refused) toast.error(problemText(reply.refused));
      else if (reply.answer === "restarting") toast.info(t("settings.appChannel.restarting"));
    },
    (error) => toastError(error, t("settings.appChannel.problem.other")),
  );
  // A copy from Google Play has no channels to pick (Google Play's own updates), so the section is not there at all.
  if (!state || state.reason === "store_install") return null;
  if (!state.available) {
    return (
      <div className="flex flex-col gap-1.5">
        <ChannelLabel anchorId={anchorId} />
        <p className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>{t("settings.appChannel.problem.unsignedBuild")}</p>
      </div>
    );
  }
  const channels = state.channels ?? [];
  const labelOf = (id: string) => channels.find((channel) => channel.id === id)?.label ?? id;
  const running = state.running?.id ?? "stable";
  const next = state.pending?.id ?? state.chosen ?? running;
  const selected = picked ?? next;
  const chosen = channels.find(({ id }) => id === selected);
  const options = channels.map(({ id, label, unavailable }) => ({
    value: id,
    label,
    ...(unavailable && id !== next ? { disabledReason: problemText(unavailable) } : {}),
  }));
  const busy = action.isPending || state.work !== undefined;
  const work = state.work;
  const percent = work && work.total > 0 ? Math.min(100, Math.round((work.done / work.total) * 100)) : 0;
  const runningLine =
    running === "stable"
      ? t("settings.appChannel.runningOwn")
      : t("settings.appChannel.running", { label: labelOf(running), commit: commitOf(state.running?.commit) });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-w-0 flex-col gap-1">
        <ChannelLabel anchorId={anchorId} />
        <Select
          value={selected}
          options={options}
          onChange={setPicked}
          label={t("ui.panels.advancedsettings.releaseChannel")}
          disabled={busy}
          className="w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs font-medium normal-case tracking-normal text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
        />
      </div>
      <p id={noteId} className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
        {chosen?.warning ?? t("settings.appChannel.note")}
        {chosen?.newerFormat && selected !== running && ` ${t("settings.appChannel.newerFormat")}`}
      </p>
      <p role="status" className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
        {runningLine}
        {state.problem && ` ${problemText(state.problem.code, state.problem.detail)}`}
        {!state.online && ` ${t("settings.appChannel.offline")}`}
      </p>

      {work ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
            {t(work.phase === "unpack" ? "settings.appChannel.unpacking" : "settings.appChannel.downloading", {
              label: labelOf(work.id),
              percent,
            })}
          </p>
          <SettingsButton onClick={() => action.mutate({ action: "cancel" })} disabled={action.isPending}>
            <X size="0.75rem" />
            {t("settings.appChannel.cancel")}
          </SettingsButton>
        </div>
      ) : state.pending &&
        // An update of the channel that runs waits with the same id and another commit.
        (state.pending.id !== running || state.pending.commit !== state.running?.commit) ? (
        <div className="flex flex-col gap-1.5">
          <p className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
            {t(state.pending.backup ? "settings.appChannel.readyBackup" : "settings.appChannel.ready", {
              label: labelOf(state.pending.id),
            })}
          </p>
          <SettingsPrimaryButton onClick={() => action.mutate({ action: "restart" })} disabled={action.isPending}>
            <RotateCw size="0.8125rem" />
            {t("settings.appChannel.restart")}
          </SettingsPrimaryButton>
        </div>
      ) : state.update && selected === running ? (
        <div className="flex flex-col gap-1.5">
          <p className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
            {t("settings.appChannel.update", {
              label: labelOf(state.update.id),
              commit: commitOf(state.update.commit),
            })}
          </p>
          <SettingsPrimaryButton
            onClick={() => action.mutate({ action: "switch", id: state.update?.id })}
            disabled={busy}
          >
            <Download size="0.8125rem" />
            {t("settings.appChannel.getUpdate")}
          </SettingsPrimaryButton>
        </div>
      ) : (
        <SettingsButton
          onClick={() => action.mutate({ action: "switch", id: selected })}
          disabled={busy || selected === next}
          aria-describedby={noteId}
          className="self-start"
        >
          <ArrowRightLeft size="0.75rem" />
          {t("settings.desktopChannel.switch")}
        </SettingsButton>
      )}
    </div>
  );
}

/**
 * The question at the Android app's start when the chosen channel has a newer bundle than the one that runs: Download
 * or Later, then Restart once it is there. Asked once per start of the interface; Settings keeps both buttons.
 */
export function AppChannelUpdatePrompt({ allowed }: { allowed: boolean }) {
  const { t } = useTranslation();
  const state = useAppChannel();
  // The commit that the question offered, and the one it asked to restart for.
  const asked = useRef<{ update?: string; restart?: string }>({});
  const { mutate } = useAppChannelAction(
    (reply) => {
      if (reply.refused)
        toast.error(t(PROBLEM_KEYS[reply.refused] ?? "settings.appChannel.problem.other", { detail: "" }));
    },
    (error) => toastError(error, t("settings.appChannel.problem.other")),
  );
  const update = state?.update;
  const pending = state?.pending;
  const channels = state?.channels;
  useEffect(() => {
    if (!allowed || !update || asked.current.update) return;
    asked.current.update = update.commit;
    const label = channels?.find((channel) => channel.id === update.id)?.label ?? update.id;
    toast(t("settings.appChannel.update", { label, commit: commitOf(update.commit) }), {
      duration: Infinity,
      action: { label: t("settings.appChannel.getUpdate"), onClick: () => mutate({ action: "switch", id: update.id }) },
      cancel: { label: t("settings.appChannel.later"), onClick: () => undefined },
    });
  }, [allowed, update, channels, mutate, t]);
  useEffect(() => {
    // Only a download that this question started asks to restart: one from Settings has its own button there.
    const offered = asked.current.update;
    if (!allowed || !pending || !offered || asked.current.restart || pending.commit !== offered) return;
    asked.current.restart = pending.commit;
    const label = channels?.find((channel) => channel.id === pending.id)?.label ?? pending.id;
    toast(t(pending.backup ? "settings.appChannel.readyBackup" : "settings.appChannel.ready", { label }), {
      duration: Infinity,
      action: { label: t("settings.appChannel.restart"), onClick: () => mutate({ action: "restart" }) },
      cancel: { label: t("settings.appChannel.later"), onClick: () => undefined },
    });
  }, [allowed, pending, channels, mutate, t]);
  return null;
}
