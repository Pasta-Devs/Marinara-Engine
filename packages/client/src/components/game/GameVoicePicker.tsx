// Game voice picks are local to the campaign and the source on which they were chosen.
import { useId, useMemo, useState } from "react";
import { ChevronDown, RotateCcw, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GameNpc, GameNpcVoice } from "@marinara-engine/shared";
import { useTTSConfig, useTTSSourceVoices, useTTSVoices } from "../../hooks/use-tts";
import {
  gameGmVoiceSource,
  getTTSNarratorSource,
  getTTSNpcChosenVoice,
  getTTSVoiceSourceKey,
  resolveTTSVoiceForSpeaker,
} from "../../lib/tts-dialogue";
import { cn } from "../../lib/utils";
import { VoicePreviewButton } from "../characters/CharacterVoicePicker";
import { buildTTSVoiceOptions, VoiceSelect } from "../panels/settings/TTSConfigCard";

const ACTION_CLS =
  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs ring-1 transition-colors disabled:cursor-not-allowed disabled:opacity-50";

export function GameVoicePicker({
  npc,
  name,
  gmVoice,
  setup = false,
  onChange,
}: {
  npc?: GameNpc;
  /** The name the journal shows. */
  name?: string;
  gmVoice?: GameNpcVoice | null;
  setup?: boolean;
  onChange: (voice: GameNpcVoice | null) => void;
}) {
  const { t } = useTranslation();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const { data: config } = useTTSConfig();
  const enabled = config?.enabled === true;
  const voiceSource = config && !npc ? gameGmVoiceSource(config) : config;
  const narratorConnection = !npc && config ? getTTSNarratorSource(config) : "";
  const source = voiceSource?.source ?? "openai";
  const mainVoices = useTTSVoices(
    source,
    config?.baseUrl ?? "",
    enabled && !narratorConnection,
    config?.connectionId ?? "",
  );
  const narratorVoices = useTTSSourceVoices(narratorConnection, enabled);
  const voicesQuery = narratorConnection ? narratorVoices : mainVoices;
  const picked = npc ? npc.ttsVoice : gmVoice;
  const chosenVoice = voiceSource && typeof picked?.id === "string" ? getTTSNpcChosenVoice(voiceSource, picked) : "";
  const automaticVoice =
    config && npc
      ? resolveTTSVoiceForSpeaker(config, npc.name, undefined, {
          name: npc.name,
          description: npc.description,
          gender: npc.gender,
          pronouns: npc.pronouns,
          notes: npc.notes,
        })
      : (voiceSource?.voice ?? "");
  const voiceOptions = useMemo(
    () =>
      buildTTSVoiceOptions(voicesQuery.data, source, [
        chosenVoice,
        voiceSource?.voice ?? "",
        ...(!narratorConnection ? (config?.npcDefaultMaleVoices ?? []) : []),
        ...(!narratorConnection ? (config?.npcDefaultFemaleVoices ?? []) : []),
      ]),
    [
      chosenVoice,
      config?.npcDefaultFemaleVoices,
      config?.npcDefaultMaleVoices,
      narratorConnection,
      voiceSource?.voice,
      source,
      voicesQuery.data,
    ],
  );

  if (!voiceSource || !enabled) return null;
  const label = name ?? t("ui.modes.gameMasterShort");
  const actions = cn(
    ACTION_CLS,
    setup
      ? "text-[var(--foreground)] ring-[var(--border)] hover:bg-[var(--secondary)]"
      : "text-white/70 ring-white/10 hover:bg-white/10 hover:text-white",
  );

  const voiceName = (id: string) => voiceOptions.find((option) => option.id === id)?.name ?? id;
  const automaticLabel = automaticVoice
    ? t("ui.game.npcvoicepicker.automaticVoice", { voice: voiceName(automaticVoice) })
    : t("ui.game.npcvoicepicker.automatic");
  // A voice picked on another voice model (the Voice job moved) is kept, but the automatic voice plays.
  const pickedElsewhere = Boolean(picked?.id) && !chosenVoice;
  const previewVoice = chosenVoice || automaticVoice;

  const changeVoice = (voice: string) => {
    onChange(voice ? { id: voice, source: getTTSVoiceSourceKey(voiceSource) } : null);
  };

  return (
    <div className={npc ? "mt-1" : "mb-2"}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "-ml-1 inline-flex min-h-8 max-w-full items-center gap-1 rounded px-1 transition-colors",
          npc ? "text-[0.6rem] text-white/45 hover:text-white/75" : "text-xs font-medium",
          !npc && (setup ? "text-[var(--foreground)] hover:bg-[var(--secondary)]" : "text-white/80 hover:text-white"),
        )}
      >
        <Volume2 size="0.7rem" className="shrink-0" />
        <span className="truncate">
          {t(npc ? "ui.game.npcvoicepicker.summary" : "ui.game.gmVoice.summary", {
            voice: chosenVoice ? voiceName(chosenVoice) : automaticLabel,
          })}
        </span>
        <ChevronDown size="0.7rem" className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {pickedElsewhere && (
        <p
          className={
            setup ? "text-xs text-[var(--muted-foreground)]" : "text-[0.6rem] leading-relaxed text-amber-300/80"
          }
        >
          {t("ui.game.npcvoicepicker.pickedElsewhere")}
        </p>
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
                ariaLabel={
                  npc ? t("ui.panels.ttsconfigcard.characterVoiceFor", { name: label }) : t("ui.game.gmVoice.label")
                }
                compact
                onChange={changeVoice}
              />
            </div>
            <VoicePreviewButton
              previewId={npc ? `game-npc-voice-preview:${npc.id || npc.name}` : "game-gm-voice-preview"}
              audioConnectionId={narratorConnection}
              voice={previewVoice}
              speaker={npc?.name ?? "GM"}
              spokenName={label}
              blocked={source === "elevenlabs" && !previewVoice}
              className={actions}
            />
            {picked && (
              <button type="button" onClick={() => onChange(null)} className={actions}>
                <RotateCcw size="0.8rem" />
                {t(npc ? "ui.game.npcvoicepicker.useAutomatic" : "ui.game.gmVoice.reset")}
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
