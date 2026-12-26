import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Dices, Flag, Gift, Heart, MapPin, Swords, UserPlus, Zap } from "lucide-react";
import { resolveGameDmMode, type GameDmMoveKind } from "@marinara-engine/shared";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { cn } from "../../lib/utils";
import { GameDmFields, gameDmConfigFields, gameDmFieldsFromConfig, type GameDmFieldsValue } from "./GameDmFields";
import { openGameDmMove } from "./GameDmTools";

/** What the DM screen shows at a glance, read from the running game. */
export interface GameDmScreenData {
  party: Array<{ name: string; stats?: Array<{ name: string; value: number; max?: number }> }>;
  people: Array<{ name: string; emoji?: string; location?: string; reputation?: number }>;
  place?: string | null;
  time?: string | null;
  weather?: string | null;
}

interface GameDmPanelProps {
  chatId: string;
  /** The game's setup config, as its metadata keeps it. */
  setupConfig: Record<string, unknown> | null | undefined;
  multiplayer?: boolean;
  /** The running game, for the DM screen. Leave out to show only the settings. */
  screen?: GameDmScreenData;
  /** The DM's private notes (metadata.gameDmNotes): never sent to the Game Master or to other players. */
  notes?: string;
}

const SMALL_BUTTON =
  "inline-flex size-7 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40";
const CHIP_BUTTON =
  "inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:ring-[var(--primary)]/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40";
const SECTION_TITLE = "mb-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]";

function stance(reputation: number | undefined): "hostile" | "unfriendly" | "neutral" | "friendly" | "close" {
  const value = reputation ?? 0;
  if (value <= -50) return "hostile";
  if (value < -10) return "unfriendly";
  if (value <= 10) return "neutral";
  if (value < 50) return "friendly";
  return "close";
}

/** The game's DM panel: the DM screen (the game at a glance, one-tap moves, private notes), and who runs the game
 *  and the story the human wrote, changed at any point in the game. */
export function GameDmPanel({ chatId, setupConfig, multiplayer, screen, notes = "" }: GameDmPanelProps) {
  const { t } = useTranslation();
  const updateChatMetadata = useUpdateChatMetadata();
  const [draft, setDraft] = useState<GameDmFieldsValue>(() => gameDmFieldsFromConfig(setupConfig));
  useEffect(() => setDraft(gameDmFieldsFromConfig(setupConfig)), [setupConfig]);
  const humanDm = resolveGameDmMode(setupConfig) !== "ai";
  const [view, setView] = useState<"screen" | "settings">(humanDm && screen ? "screen" : "settings");
  const showScreen = humanDm && !!screen && view === "screen";
  const [notesDraft, setNotesDraft] = useState(notes);
  useEffect(() => setNotesDraft(notes), [notes]);
  const saved = gameDmFieldsFromConfig(setupConfig);
  const changed = JSON.stringify(gameDmConfigFields(draft)) !== JSON.stringify(gameDmConfigFields(saved));
  const save = async () => {
    const rest = Object.fromEntries(
      Object.entries(setupConfig ?? {}).filter(
        ([key]) => !["dmMode", "dmAiStartsFights", "dmAiPlaysParty", "dmStory"].includes(key),
      ),
    );
    try {
      await updateChatMetadata.mutateAsync({ id: chatId, gameSetupConfig: { ...rest, ...gameDmConfigFields(draft) } });
      toast.success(t("game.dm.panel.saved"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("game.dm.panel.saveFailed"));
    }
  };
  const saveNotes = async () => {
    if (notesDraft === notes) return;
    try {
      await updateChatMetadata.mutateAsync({ id: chatId, gameDmNotes: notesDraft });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("game.dm.panel.saveFailed"));
    }
  };
  const move = (kind: GameDmMoveKind, fields: { who?: string; what?: string } = {}) =>
    openGameDmMove({ kind, ...fields });

  return (
    <div className="flex flex-col gap-3 p-3">
      {humanDm && screen && (
        <div className="flex gap-1 rounded-lg bg-[var(--secondary)] p-1" role="tablist">
          {(["screen", "settings"] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={cn(
                "flex-1 rounded-md px-2 py-1.5 text-[0.6875rem] font-medium transition-colors",
                view === id
                  ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
              )}
            >
              {t(`game.dm.screen.view.${id}`)}
            </button>
          ))}
        </div>
      )}

      {showScreen && screen ? (
        <>
          <p className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">{t("game.dm.screen.intro")}</p>
          {(screen.place || screen.time || screen.weather) && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--foreground)]">
              <MapPin size={12} className="shrink-0 text-[var(--muted-foreground)]" />
              {[
                screen.place,
                screen.time && t("game.dm.screen.time", { value: screen.time }),
                screen.weather && t("game.dm.screen.weather", { value: screen.weather }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}

          <section>
            <h3 className={SECTION_TITLE}>{t("game.dm.screen.quick")}</h3>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={CHIP_BUTTON} onClick={() => move("fight")}>
                <Swords size={12} />
                {t("game.dm.moves.kind.fight")}
              </button>
              <button type="button" className={CHIP_BUTTON} onClick={() => move("check")}>
                <Dices size={12} />
                {t("game.dm.moves.kind.check")}
              </button>
              <button type="button" className={CHIP_BUTTON} onClick={() => move("scene")}>
                <MapPin size={12} />
                {t("game.dm.moves.kind.scene")}
              </button>
              <button type="button" className={CHIP_BUTTON} onClick={() => move("npc")}>
                <UserPlus size={12} />
                {t("game.dm.moves.kind.npc")}
              </button>
              <button type="button" className={CHIP_BUTTON} onClick={() => move("end")}>
                <Flag size={12} />
                {t("game.dm.moves.kind.end")}
              </button>
            </div>
          </section>

          <section>
            <h3 className={SECTION_TITLE}>{t("game.dm.screen.party")}</h3>
            {screen.party.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noParty")}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border)] rounded-lg ring-1 ring-[var(--border)]">
                {screen.party.map((member) => (
                  <li key={member.name} className="flex items-center gap-2 px-2.5 py-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--foreground)]">{member.name}</p>
                      {member.stats?.length ? (
                        <p className="truncate text-[0.625rem] text-[var(--muted-foreground)]">
                          {member.stats
                            .slice(0, 3)
                            .map((stat) => `${stat.name} ${stat.value}${stat.max != null ? `/${stat.max}` : ""}`)
                            .join(" · ")}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className={SMALL_BUTTON}
                      title={t("game.dm.moves.kind.check")}
                      aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.check"), name: member.name })}
                      onClick={() => move("check", { who: member.name })}
                    >
                      <Dices size={13} />
                    </button>
                    <button
                      type="button"
                      className={SMALL_BUTTON}
                      title={t("game.dm.moves.kind.heal")}
                      aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.heal"), name: member.name })}
                      onClick={() => move("heal", { who: member.name })}
                    >
                      <Heart size={13} />
                    </button>
                    <button
                      type="button"
                      className={SMALL_BUTTON}
                      title={t("game.dm.moves.kind.hurt")}
                      aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.hurt"), name: member.name })}
                      onClick={() => move("hurt", { who: member.name })}
                    >
                      <Zap size={13} />
                    </button>
                    <button
                      type="button"
                      className={SMALL_BUTTON}
                      title={t("game.dm.moves.kind.give")}
                      aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.give"), name: member.name })}
                      onClick={() => move("give", { who: member.name })}
                    >
                      <Gift size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className={SECTION_TITLE}>{t("game.dm.screen.people")}</h3>
            {screen.people.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noPeople")}</p>
            ) : (
              <ul className="flex max-h-56 flex-col divide-y divide-[var(--border)] overflow-y-auto rounded-lg ring-1 ring-[var(--border)]">
                {screen.people.map((person) => (
                  <li key={person.name} className="flex items-center gap-2 px-2.5 py-1.5">
                    <span aria-hidden="true">{person.emoji || "•"}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--foreground)]">{person.name}</p>
                      <p className="truncate text-[0.625rem] text-[var(--muted-foreground)]">
                        {[person.location, t(`game.dm.screen.stance.${stance(person.reputation)}`)]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={SMALL_BUTTON}
                      title={t("game.dm.moves.kind.npc")}
                      aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.npc"), name: person.name })}
                      onClick={() => move("npc", { what: person.name })}
                    >
                      <UserPlus size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <label htmlFor={`${chatId}-dm-notes`} className={cn(SECTION_TITLE, "block")}>
              {t("game.dm.screen.notes")}
            </label>
            <textarea
              id={`${chatId}-dm-notes`}
              value={notesDraft}
              onChange={(event) => setNotesDraft(event.target.value)}
              onBlur={() => void saveNotes()}
              rows={5}
              maxLength={12000}
              placeholder={t("game.dm.screen.notesPlaceholder")}
              className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
            />
            <p className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]">{t("game.dm.screen.notesHelp")}</p>
          </section>
        </>
      ) : (
        <>
          <p className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">{t("game.dm.panel.intro")}</p>
          <GameDmFields
            value={draft}
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            multiplayer={multiplayer}
          />
          {/* Save stays in view while the DM scrolls through a long story. */}
          <div className="sticky bottom-0 -mx-3 -mb-3 flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--card)] px-3 py-2">
            {changed && (
              <span className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("game.dm.panel.unsaved")}</span>
            )}
            <button
              type="button"
              disabled={!changed || updateChatMetadata.isPending}
              onClick={() => void save()}
              className="rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("game.dm.panel.save")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
