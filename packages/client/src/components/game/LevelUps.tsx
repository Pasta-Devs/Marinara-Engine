// Each level a fighter reached in a won fight, as its own row, with what max HP and MP grew by.
import type { MarinaraFightGrowth } from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";

export function LevelUps({ ups }: { ups: MarinaraFightGrowth["levelUps"] }) {
  const { t } = useTranslation();
  return ups.map((up) => (
    <div
      key={up.level}
      data-level-up={up.level}
      className="mt-0.5 rounded-md border border-amber-300/40 bg-amber-300/15 px-2 py-1"
    >
      <strong className="font-semibold">
        {t("game.combat.marinara.levelUp", { from: up.level - 1, level: up.level })}
      </strong>{" "}
      {[
        up.pools?.hp ? t("game.combat.marinara.maxHpUp", { amount: up.pools.hp }) : null,
        up.pools?.mp ? t("game.combat.marinara.maxMpUp", { amount: up.pools.mp }) : null,
        ...Object.entries(up.gains)
          // the HP stat's gain is told as what max HP grew by, when that is known
          .filter(([stat, gain]) => gain && !(stat === "hp" && up.pools?.hp))
          .map(([stat, gain]) => `${t(`game.combat.marinara.stat.${stat}`, { defaultValue: stat })} +${gain}`),
      ]
        .filter(Boolean)
        .join(", ")}
    </div>
  ));
}
