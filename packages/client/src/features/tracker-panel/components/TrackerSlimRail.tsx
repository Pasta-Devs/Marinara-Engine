// ──────────────────────────────────────────────
// Tracker Panel slim rail (owner's call, Dec 6)
//
// When a narrow window squeezes the docked panel to its minimum, the sections become a column of tiles:
// the scene (place, time, weather), a portrait per person with their mood, and agent activity. Clicking a
// tile widens the panel over the chat at that tracker, so its full card is readable and editable.
// ──────────────────────────────────────────────
import { MapPin, Sparkles, Thermometer } from "lucide-react";
import type { GameState, PresentCharacter } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { visibleText } from "../lib/tracker-display";

export type TrackerSlimTarget = { kind: "world" } | { kind: "character"; index: number } | { kind: "activity" };

const TILE_CLASS =
  "flex w-full flex-col items-center gap-1.5 px-1.5 text-center text-[var(--foreground)] transition-colors hover:bg-[var(--foreground)]/6 focus-visible:bg-[var(--foreground)]/8 focus-visible:outline-none";

export function TrackerSlimRail({
  gameState,
  characters,
  characterPictures,
  resolveSpriteCharacterId,
  showWorld,
  showPeople,
  showActivity,
  onOpen,
}: {
  gameState: Pick<GameState, "location" | "time" | "weather" | "temperature"> | null;
  characters: PresentCharacter[];
  characterPictures: Record<string, string>;
  resolveSpriteCharacterId: (character: PresentCharacter) => string | null;
  showWorld: boolean;
  showPeople: boolean;
  showActivity: boolean;
  onOpen: (target: TrackerSlimTarget) => void;
}) {
  const { t } = useUiTranslation();
  const location = gameState?.location?.trim() || null;
  const time = gameState?.time?.trim() || null;
  const weather = gameState?.weather?.trim() || null;
  const temperature = gameState?.temperature?.trim() || null;

  return (
    <div data-tracker-slim-rail="" className="relative z-10 flex flex-col pb-1">
      {showWorld ? (
        <button
          type="button"
          className={`${TILE_CLASS} border-b border-[var(--border)]/50 py-2.5`}
          onClick={() => onOpen({ kind: "world" })}
          aria-label={t("ui.trackerPanel.slim.openScene")}
          title={t("ui.trackerPanel.slim.openScene")}
        >
          <MapPin size="0.875rem" className="shrink-0 text-[var(--marinara-app-accent-solid)]" aria-hidden="true" />
          <span className="line-clamp-2 break-words text-[0.6875rem] font-semibold leading-tight">
            {location ?? t("ui.trackerPanel.empty.notSetYet")}
          </span>
          {time ? (
            <span className="max-w-full truncate font-mono text-[0.875rem] font-semibold tracking-wide">{time}</span>
          ) : null}
          {weather || temperature ? (
            <span className="flex max-w-full items-center gap-1 text-[0.6875rem] text-[var(--muted-foreground)]">
              <Thermometer size="0.75rem" className="shrink-0" aria-hidden="true" />
              <span className="truncate">{temperature ?? weather}</span>
            </span>
          ) : null}
        </button>
      ) : null}
      {showPeople && characters.length > 0 ? (
        <>
          <span className="px-1 pt-2.5 pb-0.5 text-center text-[0.5625rem] font-bold uppercase tracking-[0.08em] text-[var(--muted-foreground)]">
            {t("ui.trackerPanel.slim.people", { count: characters.length })}
          </span>
          {characters.map((character, index) => {
            const name = visibleText(character.name, "character");
            const spriteId = resolveSpriteCharacterId(character);
            const picture =
              character.scenePortraitPath ??
              (spriteId ? characterPictures[spriteId] : undefined) ??
              character.avatarPath ??
              null;
            const mood = character.mood?.trim();
            return (
              <button
                key={`${character.characterId}-${index}`}
                type="button"
                className={`${TILE_CLASS} py-1.5`}
                onClick={() => onOpen({ kind: "character", index })}
                aria-label={t("ui.trackerPanel.slim.openCharacter", { name })}
                title={
                  mood
                    ? t("ui.agents.featureagentdetailhost.value1Value2", { value1: name, value2: mood })
                    : name
                }
              >
                <span className="relative block h-14 w-14 shrink-0">
                  <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-lg bg-[var(--muted)] text-lg font-semibold text-[var(--foreground)]/80 ring-1 ring-[var(--border)]/60">
                    {picture ? (
                      <img src={picture} alt="" className="h-full w-full object-cover" draggable={false} />
                    ) : (
                      character.emoji || name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  {mood ? (
                    <span className="absolute -bottom-1.5 left-1/2 max-w-[5rem] -translate-x-1/2 truncate rounded-full bg-[var(--popover)] px-1.5 text-[0.5625rem] font-semibold leading-4 text-[var(--foreground)] ring-1 ring-[var(--border)]">
                      {mood}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 max-w-full truncate text-[0.6875rem] font-semibold">{name}</span>
              </button>
            );
          })}
        </>
      ) : null}
      {showActivity ? (
        <button
          type="button"
          className={`${TILE_CLASS} mt-1 flex-row justify-center border-t border-[var(--border)]/50 py-2.5 text-[var(--muted-foreground)]`}
          onClick={() => onOpen({ kind: "activity" })}
          aria-label={t("ui.trackerPanel.slim.openActivity")}
          title={t("ui.trackerPanel.slim.openActivity")}
        >
          <Sparkles size="0.875rem" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
