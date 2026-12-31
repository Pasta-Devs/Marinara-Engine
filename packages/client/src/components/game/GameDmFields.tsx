import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Bot, Feather, Handshake } from "lucide-react";
import { GAME_DM_OPENING_MAX_CHARS, GAME_DM_STORY_MAX_CHARS, type GameDmMode } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { Checkbox } from "../ui/Checkbox";

export interface GameDmFieldsValue {
  dmMode: GameDmMode;
  dmAiStartsFights: boolean;
  dmAiPlaysParty: boolean;
  dmStory: string;
  dmOpening: string;
}

/** The setup config fields a value writes: nothing for the AI Game Master alone with no story, so its saves stay as they were. */
export function gameDmConfigFields(value: GameDmFieldsValue) {
  return {
    ...(value.dmMode !== "ai" ? { dmMode: value.dmMode } : {}),
    ...(value.dmMode !== "ai" && value.dmAiStartsFights ? { dmAiStartsFights: true } : {}),
    // Kept in every mode (the game reads them only when the player is the DM), so a switch to another mode and back
    // loses nothing the DM wrote or chose.
    ...(value.dmMode !== "ai" && !value.dmAiPlaysParty ? { dmAiPlaysParty: false } : {}),
    ...(value.dmStory.trim() ? { dmStory: value.dmStory.trim() } : {}),
    ...(value.dmOpening.trim() ? { dmOpening: value.dmOpening.trim() } : {}),
  };
}

export function gameDmFieldsFromConfig(config: Record<string, unknown> | null | undefined): GameDmFieldsValue {
  const mode = config?.dmMode;
  return {
    dmMode: mode === "co" || mode === "player" ? mode : "ai",
    dmAiStartsFights: config?.dmAiStartsFights === true,
    dmAiPlaysParty: config?.dmAiPlaysParty !== false,
    dmStory: typeof config?.dmStory === "string" ? config.dmStory : "",
    dmOpening: typeof config?.dmOpening === "string" ? config.dmOpening : "",
  };
}

interface GameDmFieldsProps {
  value: GameDmFieldsValue;
  onChange: (patch: Partial<GameDmFieldsValue>) => void;
  /** A shared room: the host is the DM. */
  multiplayer?: boolean;
  /** Leave out the story box (the wizard shows it on its story step). */
  hideStory?: boolean;
  /** Leave out the mode choice (the wizard's story step shows only the story). */
  storyOnly?: boolean;
}

const MODES: Array<{ mode: GameDmMode; icon: typeof Bot }> = [
  { mode: "ai", icon: Bot },
  { mode: "co", icon: Handshake },
  { mode: "player", icon: Feather },
];

/** Who runs the game, and the story the human wrote: the setup wizard and the game's DM panel show the same fields. */
export function GameDmFields({ value, onChange, multiplayer, hideStory, storyOnly }: GameDmFieldsProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const storyId = useId();
  return (
    <div className="flex flex-col gap-3">
      {!storyOnly && (
        <div>
          <label id={labelId} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
            {t("game.dm.fields.whoRuns")}
          </label>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby={labelId}>
            {MODES.map(({ mode, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={value.dmMode === mode}
                onClick={() => onChange({ dmMode: mode })}
                className={cn(
                  "flex flex-col justify-start rounded-lg p-3 text-left text-xs ring-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/60",
                  value.dmMode === mode
                    ? "bg-[var(--primary)]/10 ring-[var(--primary)]/40"
                    : "bg-[var(--secondary)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                )}
              >
                <div className="flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                  <Icon size={13} className="shrink-0" />
                  {t(`game.dm.fields.mode.${mode}.label`)}
                </div>
                <div className="mt-1 text-[var(--muted-foreground)]">{t(`game.dm.fields.mode.${mode}.help`)}</div>
              </button>
            ))}
          </div>
          {value.dmMode !== "ai" && (
            <div className="mt-2 flex flex-col gap-2">
              {multiplayer && (
                <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("game.dm.fields.hostIsDm")}</p>
              )}
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
                <Checkbox
                  checked={value.dmAiStartsFights}
                  onChange={(event) => onChange({ dmAiStartsFights: event.target.checked })}
                  className="mt-1 size-4 accent-[var(--primary)]"
                />
                <span>
                  {t("game.dm.fields.aiFightsLabel")}
                  <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                    {t("game.dm.fields.aiFightsHelp")}
                  </span>
                </span>
              </label>
              {value.dmMode === "player" && (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] p-3 text-sm text-[var(--foreground)]">
                  <Checkbox
                    checked={value.dmAiPlaysParty}
                    onChange={(event) => onChange({ dmAiPlaysParty: event.target.checked })}
                    className="mt-1 size-4 accent-[var(--primary)]"
                  />
                  <span>
                    {t("game.dm.fields.aiPartyLabel")}
                    <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                      {t("game.dm.fields.aiPartyHelp")}
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      )}
      {!hideStory && (
        <div>
          <label htmlFor={storyId} className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
            {t("game.dm.fields.storyLabel")}
          </label>
          <textarea
            id={storyId}
            value={value.dmStory}
            maxLength={GAME_DM_STORY_MAX_CHARS}
            onChange={(event) => onChange({ dmStory: event.target.value })}
            placeholder={t("game.dm.fields.storyPlaceholder")}
            rows={6}
            className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
          />
          <p className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]">{t("game.dm.fields.storyHelp")}</p>
          {value.dmMode === "player" && (
            <>
              <label
                htmlFor={`${storyId}-opening`}
                className="mb-1.5 mt-3 block text-xs font-medium text-[var(--foreground)]"
              >
                {t("game.dm.fields.openingLabel")}
              </label>
              <textarea
                id={`${storyId}-opening`}
                value={value.dmOpening}
                maxLength={GAME_DM_OPENING_MAX_CHARS}
                onChange={(event) => onChange({ dmOpening: event.target.value })}
                placeholder={t("game.dm.fields.openingPlaceholder")}
                rows={3}
                className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
              />
              <p className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]">{t("game.dm.fields.openingHelp")}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
