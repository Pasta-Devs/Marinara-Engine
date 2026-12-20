// Where a dying rule kept as a value stands on a fight screen: the track named as the ruleset names it,
// one pip for each step to death (filled for each reached, hollow for the rest, so the count reads
// without colour), and wounded and doomed beside it where they are above 0. A limit too far off for a
// row of pips is written out.
import type { DirectedRulesetCombatant } from "@marinara-engine/shared";
import type { TFunction } from "i18next";
import type { RulesetCombatNames } from "../../lib/ruleset-combat-log";
import { cn } from "../../lib/utils";

export type RulesetDyingValueTrack = Extract<NonNullable<DirectedRulesetCombatant["deathTrack"]>, { dying: number }>;

const MOST_PIPS = 10;

export function RulesetDyingValue({
  track,
  names,
  t,
  className,
}: {
  track: RulesetDyingValueTrack;
  names: RulesetCombatNames;
  t: TFunction;
  className?: string;
}) {
  const { dying, wounded = 0, doomed = 0 } = track;
  if (dying <= 0 && wounded <= 0 && doomed <= 0) return null;
  const max = Math.max(track.diesAt, dying);
  const counts = [
    [names.dyingValue?.wounded, wounded],
    [names.dyingValue?.doomed, doomed],
  ] as const;
  const reading = t("game.combat.ruleset.status.dyingValueLabel", {
    label: names.dyingValue?.dying,
    value: dying,
    max,
  });
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums", className)}>
      {dying > 0 && max > MOST_PIPS && <span>{reading}</span>}
      {dying > 0 && max <= MOST_PIPS && (
        <span className="inline-flex items-center gap-1.5">
          <span>{names.dyingValue?.dying}</span>
          <span role="img" aria-label={reading} className="flex gap-1">
            {Array.from({ length: max }, (_, index) => (
              <span
                key={index}
                data-pip={index < dying ? "on" : "off"}
                className={cn(
                  // A real border on each, and system colours where the page's own are overridden.
                  "h-2.5 w-2.5 rounded-full border-[1.5px]",
                  index < dying
                    ? "border-[var(--marinara-app-accent-static)] bg-[var(--marinara-app-accent-static)] forced-colors:border-[CanvasText] forced-colors:bg-[CanvasText] forced-colors:[forced-color-adjust:none]"
                    : "border-[var(--border)] forced-colors:border-[CanvasText]",
                )}
              />
            ))}
          </span>
        </span>
      )}
      {counts.map(
        ([label, value]) =>
          label &&
          value > 0 && <span key={label}>{t("game.combat.ruleset.status.dyingValueCount", { label, value })}</span>,
      )}
    </span>
  );
}
