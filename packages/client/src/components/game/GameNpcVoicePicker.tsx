// An NPC's voice in the Adventure Journal (#10907): the automatic one (Random NPC voices, or the default voice), or one
// the player picks. The pick is saved on the NPC in this game, for the voice source it was picked on.
import { useId, useMemo, useState } from "react";
import { ChevronDown, RotateCcw, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GameNpc, GameNpcVoice } from "@marinara-engine/shared";
import { useTTSConfig, useTTSVoices } from "../../hooks/use-tts";
import { getTTSNpcChosenVoice, getTTSVoiceSourceKey, resolveTTSVoiceForSpeaker } from "../../lib/tts-dialogue";
import { cn } from "../../lib/utils";
import { VoicePreviewButton } from "../characters/CharacterVoicePicker";
import { buildTTSVoiceOptions, VoiceSelect } from "../panels/settings/TTSConfigCard";

const ACTION_CLS =
  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs text-white/70 ring-1 ring-white/10 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

export function GameNpcVoicePicker({
  npc,
  name,
  onChange,
}: {
  npc: GameNpc;
  /** The name the journal shows. */
  name: string;
  /** A voice to save for this NPC, or null to go back to the automatic voice. */
  onChange: (voice: GameNpcVoice | null) => void;
}) {
  const { t } = useTranslation();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const { data: config } = useTTSConfig();
  const enabled = config?.enabled === true;
  const source = config?.source ?? "openai";
  const voicesQuery = useTTSVoices(source, config?.baseUrl ?? "", enabled, config?.connectionId ?? "");

  const chosenVoice = config ? getTTSNpcChosenVoice(config, npc.ttsVoice) : "";
  // What Game narration reads this NPC with when nothing is picked.
  const automaticVoice = config
    ? resolveTTSVoiceForSpeaker(config, npc.name, undefined, {
        name: npc.name,
        description: npc.description,
        gender: npc.gender,
        pronouns: npc.pronouns,
        notes: npc.notes,
      })
    : "";
  const voiceOptions = useMemo(
    () =>
      buildTTSVoiceOptions(voicesQuery.data, source, [
        chosenVoice,
        config?.voice ?? "",
        ...(config?.npcDefaultMaleVoices ?? []),
        ...(config?.npcDefaultFemaleVoices ?? []),
      ]),
    [
      chosenVoice,
      config?.npcDefaultFemaleVoices,
      config?.npcDefaultMaleVoices,
      config?.voice,
      source,
      voicesQuery.data,
    ],
  );

  if (!config || !enabled) return null;

  const voiceName = (id: string) => voiceOptions.find((option) => option.id === id)?.name ?? id;
  const automaticLabel = automaticVoice
    ? t("ui.game.npcvoicepicker.automaticVoice", { voice: voiceName(automaticVoice) })
    : t("ui.game.npcvoicepicker.automatic");
  // A voice picked on another voice model (the Voice job moved) is kept, but the automatic voice plays.
  const pickedElsewhere = Boolean(npc.ttsVoice?.id) && !chosenVoice;
  const previewVoice = chosenVoice || automaticVoice;

  const changeVoice = (voice: string) => {
    onChange(voice ? { id: voice, source: getTTSVoiceSourceKey(config) } : null);
  };

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        className="-ml-1 inline-flex min-h-8 max-w-full items-center gap-1 rounded px-1 text-[0.6rem] text-white/45 transition-colors hover:text-white/75"
      >
        <Volume2 size="0.7rem" className="shrink-0" />
        <span className="truncate">
          {t("ui.game.npcvoicepicker.summary", { voice: chosenVoice ? voiceName(chosenVoice) : automaticLabel })}
        </span>
        <ChevronDown size="0.7rem" className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {pickedElsewhere && (
        <p className="text-[0.6rem] leading-relaxed text-amber-300/80">{t("ui.game.npcvoicepicker.pickedElsewhere")}</p>
      )}
      {open && (
        <div id={panelId} className="mt-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex min-w-[12rem] flex-1">
              <VoiceSelect
                value={chosenVoice}
                options={voiceOptions}
                disabled={voicesQuery.isLoading || voiceOptions.length === 0}
                placeholder={voicesQuery.isLoading ? t("ui.panels.ttsconfigcard.loadingVoices") : automaticLabel}
                ariaLabel={t("ui.panels.ttsconfigcard.characterVoiceFor", { name })}
                compact
                onChange={changeVoice}
              />
            </div>
            <VoicePreviewButton
              previewId={`game-npc-voice-preview:${npc.id || npc.name}`}
              voice={previewVoice}
              speaker={npc.name}
              spokenName={name}
              blocked={source === "elevenlabs" && !previewVoice}
              className={ACTION_CLS}
            />
            {npc.ttsVoice && (
              <button type="button" onClick={() => onChange(null)} className={ACTION_CLS}>
                <RotateCcw size="0.8rem" />
                {t("ui.game.npcvoicepicker.useAutomatic")}
              </button>
            )}
          </div>
          {voicesQuery.isError && (
            <p className="text-[0.6rem] text-[var(--destructive)]">{t("ui.panels.ttsconfigcard.couldNotLoadVoices")}</p>
          )}
        </div>
      )}
    </div>
  );
}
