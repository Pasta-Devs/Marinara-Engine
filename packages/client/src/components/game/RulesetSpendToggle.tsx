import { useTranslation } from "react-i18next";
import { readStoredText, removeStoredValue, writeStoredText } from "../../lib/stored-settings";
import { cn } from "../../lib/utils";
import { Checkbox } from "../ui/Checkbox";

const SPEND_CHOICE_KEY = "marinara.combat.chooseSpends";

/** Whether this browser's player last chose to pick their own symbol spends (1.382). */
export function readSpendChoice(): boolean {
  return readStoredText(SPEND_CHOICE_KEY) === "1";
}

/** A browser that keeps nothing asks again next fight. */
export function writeSpendChoice(choose: boolean): void {
  if (choose) writeStoredText(SPEND_CHOICE_KEY, "1");
  else removeStoredValue(SPEND_CHOICE_KEY);
}

/** The player picks what their own symbol throws buy (1.382), or leaves it to the Engine, which
 *  picks for everybody else either way. Shown only in a fight thrown in symbol dice. */
export function RulesetSpendToggle({
  choose,
  locked,
  onChange,
  className,
}: {
  choose: boolean;
  locked: boolean;
  onChange: (choose: boolean) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <label
      data-game-section="ruleset-spend-choice"
      className={cn(
        "flex min-h-9 cursor-pointer items-center gap-2 text-xs text-[var(--foreground)] has-[:disabled]:cursor-default has-[:disabled]:opacity-60",
        className,
      )}
    >
      <Checkbox
        checked={choose}
        disabled={locked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 accent-[var(--primary)]"
      />
      <span>
        <span className="block font-medium">{t("game.combat.ruleset.spends.choose")}</span>
        <span className="block text-[0.66rem] text-[var(--muted-foreground)]">
          {t("game.combat.ruleset.spends.chooseHint")}
        </span>
      </span>
    </label>
  );
}
