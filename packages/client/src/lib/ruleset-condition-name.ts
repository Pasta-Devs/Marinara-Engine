import type { TFunction } from "i18next";

/** A condition as it is named everywhere: with the number it is held at (1.860) and the rounds it has
 *  left, where it has them. `label` is already in the player's language. */
export function rulesetConditionName(
  condition: { label: string; points?: number; rounds?: number },
  t: TFunction,
): string {
  const { label, points, rounds } = condition;
  if (points !== undefined)
    return rounds !== undefined
      ? t("game.combat.ruleset.status.conditionPointsRounds", { label, points, rounds })
      : t("game.combat.ruleset.status.conditionPoints", { label, points });
  return rounds !== undefined ? t("game.combat.ruleset.status.conditionRounds", { label, rounds }) : label;
}
