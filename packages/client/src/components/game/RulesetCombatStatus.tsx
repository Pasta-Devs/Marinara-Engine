// Where a ruleset fight stands, and what has happened in it so far.
//
// Turn order, the round, every combatant's conditions in the ruleset's own words, what is left of
// each budget for the actor on turn, and the log with the real arithmetic in it. Every number here
// was sent by the server; this file reads the view and prints it.
import { useRulesetText } from "../../lib/ruleset-text";
import {
  rulesetConditionIcons,
  rulesetHideLines,
  type DirectedRulesetView,
  type RulesetDefinition,
} from "@marinara-engine/shared";
import { ArtIcon } from "./ArtIcon";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { rulesetCombatLogLines, rulesetCombatNames, rulesetFightNoteText } from "../../lib/ruleset-combat-log";
import { rulesetConditionName } from "../../lib/ruleset-condition-name";
import { rulesetDistanceText } from "../../lib/ruleset-combat-board";
import { rulesetEffectPhrase } from "./RulesetItemPicker";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { rulesetKindLine } from "./RulesetTurnOrder";
import { RulesetDyingValue } from "./RulesetDyingValue";
import { useRulesetLineNarration } from "../../lib/ruleset-combat-narration";
import { SM_UP_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";

export function RulesetCombatStatus({
  definition,
  view,
}: {
  definition: RulesetDefinition;
  view: DirectedRulesetView;
}) {
  const { t } = useTranslation();
  const text = useRulesetText();
  const names = useMemo(() => rulesetCombatNames(definition, view, t, text), [definition, view, t, text]);
  // Built fresh on every render rather than accumulated, so a saved fight read back, or a language
  // changed mid-battle, prints in the language on screen now. The running number is the key, so a
  // re-render adds only the lines that are new and a reader is told only about those.
  const debugMode = useUIStore((state) => state.debugMode);
  // With Debug on, how the opponents were built goes first: a number held to its tier is why a save
  // in play is not the one its proposed sheet says (DC 11, not 15).
  const lines = [
    ...(debugMode
      ? view.adjustments.map((line, index) => ({
          seq: index - view.adjustments.length - 1,
          text: rulesetFightNoteText(line, t, text),
        }))
      : []),
    ...rulesetCombatLogLines(view.events, names, t, -1, debugMode),
  ];
  const [orderOpen, setOrderOpen] = useState(() => typeof window === "undefined" || matchesMediaQuery(SM_UP_QUERY));
  // Open by default wherever there is room. A window that GROWS past the breakpoint opens it too,
  // because the summary that would open it by hand is visually hidden there.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const wide = window.matchMedia(SM_UP_QUERY);
    const follow = (event: MediaQueryListEvent) => {
      if (event.matches) setOrderOpen(true);
    };
    wide.addEventListener("change", follow);
    return () => wide.removeEventListener("change", follow);
  }, []);
  const logBox = useRef<HTMLElement>(null);
  const told = useRulesetLineNarration();
  const newest = lines.at(-1)?.seq;
  useEffect(() => {
    // The box's own scroll position, never `scrollIntoView`, which would move the page under a
    // player who is reading the menu.
    const box = logBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [newest]);
  const byId = new Map(view.combatants.map((combatant) => [combatant.id, combatant]));
  // One who takes two turns this round (1.238) is listed once.
  const order = [...new Set(view.order)].flatMap((id) => {
    const combatant = byId.get(id);
    return combatant ? [combatant] : [];
  });
  const dyingRule = definition.combat?.dying;
  const dyingSaves = dyingRule?.kind === "saves" ? dyingRule : undefined;
  const budgets = definition.combat?.economy.budgets ?? [];
  const actor = view.actorId ? byId.get(view.actorId) : undefined;
  // Where attacks move initiative, the number is something a player spends, so it is shown.
  const initiativeMoves = !!definition.combat?.initiative.resource;

  // On a wide screen who is who sits beside the log instead of above it: the strip is then one row
  // tall, and the stage above keeps the height its two rows of portraits need.
  return (
    <div className="mt-1 space-y-1 sm:mt-2 sm:space-y-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-4 lg:space-y-0">
      {/* One wrapping row: the round, what the actor has left, and the fold. Folded, the fold sits
          on that same line; open, it takes the next one to itself. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted-foreground)]">
          <span className="font-medium text-[var(--foreground)]">
            {t("game.combat.ruleset.status.round", { round: view.round })}
          </span>
          {actor &&
            budgets
              // A budget of no count is shown only while a condition gives the actor some.
              .filter((budget) => budget.count > 0 || (actor.budgets[budget.id] ?? 0) > 0)
              .map((budget) => (
                <span key={budget.id}>
                  {t("game.combat.ruleset.status.budget", {
                    label: names.budget(budget.id),
                    left: actor.budgets[budget.id] ?? 0,
                  })}
                </span>
              ))}
          {/* What is left of this turn's walking, in the ruleset's own unit. Only a fight on a
              board has any, and then everybody on it does. */}
          {actor && typeof actor.movementLeft === "number" && (
            <span>
              {t("game.combat.ruleset.status.movement", {
                amount: rulesetDistanceText(actor.movementLeft, view.grid?.distance, t),
              })}
            </span>
          )}
          {/* What the actor's actions spend and has left of it (spell slots, ki), so nobody opens
              the sheet mid-fight to count. */}
          {actor?.pools?.map((pool) => (
            <span key={pool.id} data-pool={pool.id} className={cn(pool.value === 0 && "opacity-50")}>
              {t("game.combat.ruleset.status.pool", { label: pool.label, value: pool.value, max: pool.max })}
            </span>
          ))}
        </div>

        {/* Folded away on a phone, where the stage already shows both sides and every row this strip
            takes is a row the stage loses; one tap opens it. Open from the start anywhere wider. */}
        <details
          open={orderOpen}
          onToggle={(event) => setOrderOpen(event.currentTarget.open)}
          className="min-w-0 open:basis-full sm:basis-full"
        >
          <summary className="cursor-pointer text-xs text-[var(--muted-foreground)] sm:sr-only">
            {t("game.combat.ruleset.status.order")}
          </summary>
          <ol
            aria-label={t("game.combat.ruleset.status.order")}
            className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          >
            {order.map((combatant) => {
              const onTurn = combatant.id === view.actorId;
              const deathTrack = combatant.deathTrack;
              const traits = combatant.conditions.filter((condition) => condition.trait);
              const conditions = [
                ...(combatant.stances ?? []).map((stance) => t(`game.combat.ruleset.stance.${stance}`)),
                ...combatant.conditions
                  .filter((condition) => !condition.trait)
                  .map((condition) => rulesetConditionName(condition, t)),
              ];
              const state = combatant.left
                ? t("game.combat.ruleset.status.left")
                : combatant.surrendered
                  ? t("game.combat.ruleset.status.surrendered")
                  : combatant.away
                    ? t("game.combat.ruleset.status.away")
                    : combatant.defeated
                      ? t("game.combat.ruleset.status.defeated")
                      : combatant.stable
                        ? t("game.combat.ruleset.status.stable")
                        : combatant.dying
                          ? t("game.combat.ruleset.status.dying")
                          : combatant.down
                            ? t("game.combat.ruleset.status.down")
                            : combatant.surprised
                              ? t("game.combat.ruleset.status.surprised")
                              : "";
              return (
                <li
                  key={combatant.id}
                  aria-current={onTurn ? "step" : undefined}
                  className={cn(
                    "min-w-[9rem] shrink-0 rounded-lg border px-2 py-1.5 text-xs sm:flex-1 sm:shrink",
                    onTurn
                      ? "border-[var(--primary)]/50 bg-[var(--primary)]/10"
                      : "border-[var(--border)] bg-[var(--secondary)]",
                  )}
                >
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium text-[var(--foreground)]">{combatant.name}</span>
                    <span className="tabular-nums text-[var(--muted-foreground)]">
                      {t("game.combat.ruleset.status.health", {
                        value: combatant.health.value,
                        max: combatant.health.max,
                      })}
                    </span>
                    {combatant.health.temp > 0 && (
                      <span className="text-[var(--muted-foreground)]">
                        {t("game.combat.ruleset.status.temp", { amount: combatant.health.temp })}
                      </span>
                    )}
                    <span className="text-[var(--muted-foreground)]">
                      {t("game.combat.ruleset.status.defense", {
                        label: names.defense || t("game.combat.ruleset.status.defenseFallback"),
                        value: combatant.defense,
                      })}
                    </span>
                    {initiativeMoves && (
                      <span className="tabular-nums text-[var(--muted-foreground)]">
                        {t("game.combat.ruleset.status.initiative", { value: combatant.initiative })}
                      </span>
                    )}
                    {onTurn && <span className="text-[var(--primary)]">{t("game.combat.ruleset.status.turn")}</span>}
                  </span>
                  {combatant.damageModifiers?.map((source, index) => (
                    <span
                      key={`damage-${index}`}
                      className="mt-0.5 block text-[0.65rem] text-[var(--muted-foreground)]"
                    >
                      {rulesetConditionName({ label: source.name, points: source.points }, t)}:{" "}
                      {source.facts.map((fact) => rulesetEffectPhrase(fact, t)).join("; ")}
                    </span>
                  ))}
                  {combatant.conditions.length > 0 && (
                    <span className="mt-0.5 flex flex-wrap gap-0.5" aria-hidden="true">
                      {combatant.conditions.map((condition) => (
                        <ArtIcon
                          key={condition.id}
                          ids={rulesetConditionIcons(definition, condition.id)}
                          className="h-4 w-4"
                        />
                      ))}
                    </span>
                  )}
                  {(state || conditions.length > 0 || combatant.concentrating) && (
                    <span className="mt-0.5 block text-[0.65rem] text-[var(--muted-foreground)]">
                      {[
                        state,
                        ...conditions,
                        combatant.concentrating
                          ? t("game.combat.ruleset.status.concentrating", { label: combatant.concentrating })
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                  {traits.length > 0 && (
                    <span className="mt-0.5 block text-[0.65rem] italic text-[var(--muted-foreground)]">
                      {t("game.combat.ruleset.status.traits", {
                        list: traits.map((condition) => rulesetConditionName(condition, t)).join(", "),
                      })}
                    </span>
                  )}
                  {combatant.kind && (
                    <span className="mt-0.5 block break-words text-[0.65rem] text-[var(--muted-foreground)]">
                      {rulesetKindLine(combatant.kind, text, true)}
                    </span>
                  )}
                  {combatant.hides &&
                    rulesetHideLines(definition, [combatant.hides], t).map((line) => (
                      <span
                        key={line}
                        className="mt-0.5 block break-words text-[0.65rem] text-[var(--muted-foreground)]"
                      >
                        {line}
                      </span>
                    ))}
                  {deathTrack && "dying" in deathTrack && (
                    <RulesetDyingValue
                      track={deathTrack}
                      names={names}
                      t={t}
                      className="mt-0.5 text-[0.65rem] text-[var(--muted-foreground)]"
                    />
                  )}
                  {deathTrack && "successes" in deathTrack && (
                    <span className="mt-0.5 block text-[0.65rem] tabular-nums text-[var(--muted-foreground)]">
                      {t("game.combat.ruleset.status.deathTrack", {
                        successes: names.track(dyingSaves?.successes ?? ""),
                        successesValue: deathTrack.successes,
                        successesMax: deathTrack.successesMax,
                        failures: names.track(dyingSaves?.failures ?? ""),
                        failuresValue: deathTrack.failures,
                        failuresMax: deathTrack.failuresMax,
                      })}
                    </span>
                  )}
                  {combatant.legendary && (
                    <span className="mt-0.5 block text-[0.65rem] tabular-nums text-[var(--muted-foreground)]">
                      {t("game.combat.ruleset.status.legendary", {
                        count: combatant.legendary.max,
                        points: combatant.legendary.points,
                        max: combatant.legendary.max,
                      })}
                    </span>
                  )}
                  {(!!combatant.tier ||
                    (combatant.traits?.length ?? 0) > 0 ||
                    (combatant.saveModifiers?.length ?? 0) > 0) && (
                    <details className="mt-0.5">
                      <summary className="cursor-pointer text-[0.65rem] text-[var(--muted-foreground)]">
                        {t("game.combat.ruleset.status.details")}
                      </summary>
                      <div className="mt-1 space-y-1 text-[0.65rem] text-[var(--muted-foreground)]">
                        {combatant.tier && (
                          <p>{t("game.combat.ruleset.status.tier", { label: names.tier(combatant.tier) })}</p>
                        )}
                        {(combatant.saveModifiers ?? []).map((fact, index) => (
                          <p key={index}>{rulesetEffectPhrase(fact, t)}</p>
                        ))}
                        {(combatant.traits ?? []).map((trait) => (
                          <p key={trait.name}>
                            <span className="font-medium text-[var(--foreground)]">{trait.name}</span> {trait.text}
                          </p>
                        ))}
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
        </details>

        {/* The areas spells left standing (1.172), each with whose it is and how long it has. */}
        {view.zones && view.zones.length > 0 && (
          <ul aria-label={t("game.combat.ruleset.status.zones")} className="space-y-0.5 text-xs">
            {view.zones.map((zone) => (
              <li key={`${zone.casterId}:${zone.label}`} className="text-fuchsia-200/90">
                {zoneLine(zone, view, t)}
              </li>
            ))}
          </ul>
        )}

        {view.adjustments.length > 0 && (
          <details>
            <summary className="cursor-pointer py-1 text-xs">{t("game.combat.ruleset.status.adjustments")}</summary>
            <ul className="mt-1 space-y-0.5 text-xs text-[var(--muted-foreground)]">
              {view.adjustments.map((line) => (
                <li key={line}>{rulesetFightNoteText(line, t, text)}</li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {/* Its own scroll box, kept at the newest line: a log that grew with the fight would take the
          stage's room, and the two sides would end up drawn over each other. */}
      <section
        ref={logBox}
        aria-label={t("game.combat.ruleset.log.title")}
        className={cn(
          "min-w-0 overflow-y-auto pr-1",
          // Once it is over the shell puts its own outcome panel on the stage, and that needs the
          // room more than the last lines do.
          view.summary ? "max-h-[7svh]" : "max-h-[7svh] sm:max-h-[11svh] lg:max-h-[14svh]",
        )}
      >
        <ol aria-live="polite" className="space-y-1 text-xs text-[var(--muted-foreground)]">
          {lines.map((line) => (
            <li key={line.seq}>
              {told.get(line.seq) && (
                <span data-combat-narration="" className="block text-[var(--foreground)]">
                  {told.get(line.seq)}
                </span>
              )}
              <span>{line.text}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** One standing zone, in words: whose it is and how many of its caster's turns are left. */
export function zoneLine(
  zone: NonNullable<DirectedRulesetView["zones"]>[number],
  view: DirectedRulesetView,
  t: TFunction,
): string {
  const caster = view.combatants.find((one) => one.id === zone.casterId)?.name ?? zone.casterId;
  // More turns than a fight runs (Spirit Guardians' ten minutes, ball bearings left for a day) is no
  // count anybody reads: it lasts the fight.
  if (zone.rounds > 20) return t("game.combat.ruleset.status.zoneLasting", { caster, label: zone.label });
  return t("game.combat.ruleset.status.zone", { caster, label: zone.label, count: zone.rounds });
}
