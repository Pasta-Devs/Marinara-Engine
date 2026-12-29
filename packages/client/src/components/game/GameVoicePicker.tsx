// Game voice picks are local to the campaign and the source on which they were chosen.
import { useEffect, useId, useMemo, useRef, useState } from "react";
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
import {
  buildTTSVoiceOptions,
  CustomizableVoiceInput,
  ElevenLabsVoiceIdHint,
  needsElevenLabsVoiceId,
  VoiceSelect,
} from "../panels/settings/TTSConfigCard";

const ACTION_CLS =
  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-50";

export function GameVoicePicker({
  npc,
  name,
  gmVoice,
  onChange,
}: {
  npc?: GameNpc;
  /** The name the journal shows. */
  name?: string;
  gmVoice?: GameNpcVoice | null;
  onChange: (voice: GameNpcVoice | null) => void;
}) {
  const { t } = useTranslation();
  const panelId = useId();
  const voiceIdHintId = useId();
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
      buildTTSVoiceOptions(voicesQuery.data, [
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
      voicesQuery.data,
    ],
  );

  const needsVoiceId = enabled && needsElevenLabsVoiceId(source, voicesQuery);
  const sourceKey = voiceSource ? getTTSVoiceSourceKey(voiceSource) : "";
  const changeVoice = (voice: string) => onChange(voice ? { id: voice, source: sourceKey } : null);
  // A typed voice ID, saved once it is finished: on Enter, on leaving the field, or when the picker goes away. The field
  // stays until then, even when a list arrives meanwhile. A draft typed for another source is not used.
  const [draft, setDraft] = useState<{ voice: string; source: string } | null>(null);
  const draftVoice = draft?.source === sourceKey ? draft.voice : null;
  const commitDraftRef = useRef(() => {});
  commitDraftRef.current = () => {
    if (draftVoice === null) return;
    if (draftVoice.trim() === chosenVoice) setDraft(null);
    else changeVoice(draftVoice.trim());
  };
  useEffect(() => () => commitDraftRef.current(), []);
  // The saved voice shows again once the save has arrived; newer typing stays.
  useEffect(() => setDraft((current) => (current?.voice.trim() === chosenVoice ? null : current)), [chosenVoice]);

  if (!voiceSource || !enabled) return null;
  const label = name ?? t("ui.modes.gameMasterShort");
  const ariaLabel = npc ? t("ui.panels.ttsconfigcard.characterVoiceFor", { name: label }) : t("ui.game.gmVoice.label");
  const voiceName = (id: string) => voiceOptions.find((option) => option.id === id)?.name ?? id;
  const automaticLabel = automaticVoice
    ? t("ui.game.npcvoicepicker.automaticVoice", { voice: voiceName(automaticVoice) })
    : t("ui.game.npcvoicepicker.automatic");
  // A voice picked on another voice model (the Voice job moved) is kept, but the automatic voice plays.
  const pickedElsewhere = Boolean(picked?.id) && !chosenVoice;
  const previewVoice = (draftVoice ?? chosenVoice).trim() || automaticVoice;
  // With no pinned connection, an explicit campaign choice uses the TTS card even when a different
  // Audio connection is the default. Show the recipient before either preview or selection.
  const usesCard = !npc && !narratorConnection && !config?.connectionId;
  let recipient = t(`connections.device.ttsSource.${source}`);
  if (usesCard && source !== "builtin" && config?.baseUrl) {
    try {
      recipient = new URL(config.baseUrl).host || recipient;
    } catch {
      // An incomplete address still has a provider label.
    }
  }

  return (
    <div className={npc ? "mt-1" : "mb-2"}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "-ml-1 inline-flex min-h-8 max-w-full items-center gap-1 rounded px-1 transition-colors",
          npc
            ? "text-[0.6rem] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            : "text-xs font-medium text-[var(--foreground)] hover:bg-[var(--secondary)]",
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
        <p className="text-xs leading-relaxed text-[var(--warning)]">{t("ui.game.npcvoicepicker.pickedElsewhere")}</p>
      )}
      {open && (
        <div id={panelId} className="mt-1 space-y-1.5">
          {usesCard && (
            <p className="break-words text-xs text-[var(--muted-foreground)]">
              {t("ui.game.gmVoice.recipient", { recipient })}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex min-w-[min(12rem,100%)] flex-1">
              {needsVoiceId || draftVoice !== null ? (
                <CustomizableVoiceInput
                  value={draftVoice ?? chosenVoice}
                  options={voiceOptions}
                  placeholder={automaticLabel}
                  ariaLabel={ariaLabel}
                  describedBy={needsVoiceId ? voiceIdHintId : undefined}
                  testId="game-voice-id-input"
                  compact
                  onChange={(voice) => setDraft({ voice, source: sourceKey })}
                  onCommit={() => commitDraftRef.current()}
                />
              ) : (
                <VoiceSelect
                  value={chosenVoice}
                  options={voiceOptions}
                  disabled={voicesQuery.isLoading || voiceOptions.length === 0}
                  placeholder={voicesQuery.isLoading ? t("ui.panels.ttsconfigcard.loadingVoices") : automaticLabel}
                  ariaLabel={ariaLabel}
                  compact
                  onChange={changeVoice}
                />
              )}
            </div>
            <VoicePreviewButton
              previewId={npc ? `game-npc-voice-preview:${npc.id || npc.name}` : "game-gm-voice-preview"}
              campaignNarratorSource={!npc && voiceSource ? getTTSVoiceSourceKey(voiceSource) : undefined}
              voice={previewVoice}
              speaker={npc?.name ?? "GM"}
              spokenName={label}
              blocked={source === "elevenlabs" && !previewVoice}
              className={ACTION_CLS}
            />
            {picked && (
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  onChange(null);
                }}
                className={ACTION_CLS}
              >
                <RotateCcw size="0.8rem" />
                {t(npc ? "ui.game.npcvoicepicker.useAutomatic" : "ui.game.gmVoice.reset")}
              </button>
            )}
          </div>
          {voicesQuery.isError && (
            <p className="text-[0.6rem] text-[var(--destructive)]">{t("ui.panels.ttsconfigcard.couldNotLoadVoices")}</p>
          )}
          {needsVoiceId && <ElevenLabsVoiceIdHint id={voiceIdHintId} />}
        </div>
      )}
    </div>
  );
}
