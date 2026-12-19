// Where a dying rule kept as a value stands on a fight screen: the track named as the ruleset names it,
// one pip for each step to death (filled for each reached, hollow for the rest, so the count reads
// without colour), and wounded and doomed beside it where they are above 0.
import type { DirectedRulesetCombatant } from "@marinara-engine/shared";
import type { TFunction } from "i18next";
import type { RulesetCombatNames } from "../../lib/ruleset-combat-log";
import { cn } from "../../lib/utils";

export type RulesetDyingValueTrack = Extract<NonNullable<DirectedRulesetCombatant["deathTrack"]>, { dying: number }>;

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
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums", className)}>
      {dying > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <span>{names.dyingValue?.dying}</span>
          <span
            role="img"
            aria-label={t("game.combat.ruleset.screen.ofMax", { value: dying, max })}
            className="flex gap-1"
          >
            {Array.from({ length: max }, (_, index) => (
              <span
                key={index}
                data-pip={index < dying ? "on" : "off"}
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  index < dying ? "bg-red-500" : "ring-[1.5px] ring-inset ring-[var(--border)]",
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
