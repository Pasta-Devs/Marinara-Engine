import { useId } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Hammer } from "lucide-react";
import { toast } from "sonner";
import type { SourceModeState } from "@marinara-engine/shared";
import { useAskForSourceMode, useSourceMode } from "../../../hooks/use-source-mode";
import { toastError } from "../../../lib/error-text";
import { HelpTooltip } from "../../ui/HelpTooltip";
import { SETTINGS_HINT_CLASS, SettingsButton, ToggleSetting } from "./SettingControls";

function stateKey({ on, running, work }: Extract<SourceModeState, { available: true }>) {
  if (work) return work === "turning-on" ? "turningOn" : work;
  if (!on) return "off";
  return running ? "on" : "builtIn";
}

/**
 * Settings > Advanced > Source mode, in the installed desktop app's own window (#11632). A press only asks: the app
 * shows its own question, and the switch moves once that is accepted.
 */
export function SourceModeSettings() {
  const { t } = useTranslation();
  const noteId = useId();
  const state = useSourceMode({ follow: true });
  const ask = useAskForSourceMode(
    ({ answer }, press) => {
      // The app itself says why it refuses a build, and a Decline needs no answer.
      if (answer === "busy") toast.info(t("settings.sourceMode.busy"));
      if (answer !== "no-answer") return;
      if (press === "rebuild") toast.error(t("settings.sourceMode.failed"));
      else toast.info(t("settings.sourceMode.questionOpen"));
    },
    (error) => toastError(error, t("settings.sourceMode.failed")),
  );
  if (!state) return null;
  const { on, work, folder, leftOut, problem } = state;
  const waits = ask.isPending || work !== null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <ToggleSetting
          label={t("settings.sourceMode.label")}
          checked={on || work === "turning-on"}
          disabled={waits}
          onChange={(to) => ask.mutate(to ? "on" : "off")}
          describedBy={noteId}
        />
        <p id={noteId} className={`px-1.5 ${SETTINGS_HINT_CLASS}`}>
          {t("settings.sourceMode.note")}
        </p>
      </div>
      <div className="flex flex-col gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-2 text-[0.6875rem] leading-relaxed ring-1 ring-[var(--border)]">
        <div role="status" className="flex flex-col gap-1.5">
          <p>{t(`settings.sourceMode.${stateKey(state)}`)}</p>
          {problem && <p>{problem.message}</p>}
        </div>
        {folder && (
          <p>
            <Trans
              i18nKey="settings.sourceMode.folderPath"
              components={{ folder: <span className="select-text break-all">{folder}</span> }}
            />
          </p>
        )}
        {leftOut && (
          <p>
            <Trans
              i18nKey="settings.sourceMode.leftOutPath"
              components={{ folder: <span className="select-text break-all">{leftOut}</span> }}
            />
          </p>
        )}
      </div>
      {on && (
        <div className="flex items-center gap-2">
          <SettingsButton onClick={() => ask.mutate("rebuild")} disabled={waits}>
            <Hammer size="0.75rem" />
            {t("settings.sourceMode.rebuild")}
          </SettingsButton>
          <HelpTooltip text={t("settings.sourceMode.rebuildHelp")} />
        </div>
      )}
    </div>
  );
}
