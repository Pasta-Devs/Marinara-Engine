import { useId, useRef, useState, type ComponentPropsWithRef } from "react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { rulesetStandardName, type DirectedRulesetOption } from "@marinara-engine/shared";
import { Popover } from "../ui/Popover";
import { rulesetDistanceText, type RulesetBoardDistance } from "../../lib/ruleset-combat-board";
import {
  rulesetOptionCostText,
  rulesetOptionForecastText,
  rulesetOptionLabel,
  rulesetOptionUnaimable,
  rulesetUnaimableKey,
} from "../../lib/ruleset-combat-menu";
import { useRulesetText } from "../../lib/ruleset-text";

interface Inspection {
  option: DirectedRulesetOption;
  budgetLabel: (id: string) => string;
  distance?: RulesetBoardDistance;
  /** A folded row opens a choice. Each variant gives its own numbers after that. */
  variants?: string;
}

const standard = {
  dash: "game.combat.ruleset.inspect.dash",
  disengage: "game.combat.ruleset.inspect.disengage",
  dodge: "game.combat.ruleset.inspect.dodge",
  help: "game.combat.ruleset.inspect.help",
  hide: "game.combat.ruleset.inspect.hide",
  ready: "game.combat.ruleset.inspect.ready",
  search: "game.combat.ruleset.inspect.search",
  disarm: "game.combat.ruleset.inspect.disarm",
};

const durations = {
  instant: "game.combat.ruleset.inspect.duration.instant",
  "this-action": "game.combat.ruleset.inspect.duration.thisAction",
  "until-dispelled": "game.combat.ruleset.inspect.duration.untilDispelled",
  "until-save": "game.combat.ruleset.inspect.duration.untilSave",
};

function roll({ count, sides, flat }: { count: number; sides: number; flat: number }) {
  return count && sides ? `${count}d${sides}${flat > 0 ? "+" : ""}${flat || ""}` : String(flat);
}

function ActionDetails({ option, budgetLabel, distance, variants }: Inspection) {
  const { t } = useTranslation();
  const word = useRulesetText();
  if (variants) return <p>{t("game.combat.ruleset.inspect.variants")}</p>;
  const facts = option.details;
  const name = rulesetStandardName(option.id);
  const summary =
    option.id.startsWith("standard:") && Object.hasOwn(standard, name)
      ? t(standard[name as keyof typeof standard])
      : facts?.summary;
  const effects: string[] = [];
  if (facts?.damage && !option.styles?.length) {
    const amount = [facts.damage, ...(facts.damage.plus ?? [])]
      .map((part) =>
        part.type
          ? t("game.ruleset.catalog.mechanics.amountOfType", { amount: roll(part), type: word(part.type) })
          : roll(part),
      )
      .join(" + ");
    effects.push(t("game.combat.ruleset.inspect.damage", { amount }));
  }
  if (facts?.heal) effects.push(t("game.combat.ruleset.inspect.heal", { amount: roll(facts.heal) }));
  if (facts?.temporary) effects.push(t("game.combat.ruleset.inspect.temporary", { amount: roll(facts.temporary) }));
  for (const { label, duration, self, result } of facts?.conditions ?? []) {
    const condition =
      typeof duration === "number"
        ? t("game.combat.ruleset.board.conditionRounds", { label: word(label), count: duration })
        : duration
          ? t(durations[duration], { label: word(label) })
          : word(label);
    const named = self ? t("game.combat.ruleset.inspect.onSelf", { condition }) : condition;
    effects.push(
      result ? t("game.ruleset.catalog.mechanics.byResult", { result: word(result), conditions: named }) : named,
    );
  }
  for (const { labels, count } of facts?.ends ?? []) {
    const conditions = labels.join(", ");
    effects.push(
      count !== undefined && count < labels.length
        ? t("game.ruleset.catalog.mechanics.endsSome", { count, conditions })
        : t("game.ruleset.catalog.mechanics.ends", { conditions }),
    );
  }
  if (distance && facts?.push)
    effects.push(t("game.combat.ruleset.inspect.push", { distance: rulesetDistanceText(facts.push, distance, t) }));
  for (const { budget, count } of facts?.gives ?? []) {
    effects.push(t("game.ruleset.catalog.mechanics.gives", { count, budget: budgetLabel(budget) }));
  }
  if (facts?.cancels) effects.push(t("game.combat.ruleset.inspect.cancels"));
  const limits: string[] = [];
  if (option.area) {
    limits.push(
      t("game.combat.ruleset.screen.area", {
        size: rulesetDistanceText(option.area.size, distance, t),
        shape: t(`game.combat.ruleset.screen.shape.${option.area.shape}`, { defaultValue: option.area.shape }),
      }),
    );
  } else if (option.targets.count > 0 || option.targets.side === "self") {
    limits.push(t(`game.ruleset.catalog.targets.${option.targets.side}`));
    if (option.targets.count > 1) limits.push(t("game.combat.ruleset.mode.targets", { count: option.targets.count }));
  }
  const range = option.range ?? facts?.range;
  const normal = range?.normal ?? option.area?.range;
  if (distance && normal) {
    const value = rulesetDistanceText(normal, distance, t);
    limits.push(
      range?.long
        ? t("game.ruleset.catalog.mechanics.rangeLong", {
            distance: value,
            long: rulesetDistanceText(range.long, distance, t),
          })
        : t("game.ruleset.catalog.mechanics.range", { distance: value }),
    );
  }
  if (facts?.seen) limits.push(t("game.ruleset.catalog.mechanics.seen"));
  if (facts?.notSelf) limits.push(t("game.combat.ruleset.inspect.notSelf"));
  if (option.concentration) limits.push(t("game.ruleset.catalog.mechanics.concentration"));
  if (facts?.uses)
    limits.push(
      t(facts.uses.per === "day" ? "game.combat.ruleset.inspect.day" : "game.combat.ruleset.inspect.encounter", {
        count: facts.uses.count,
      }),
    );
  if (facts?.recharge)
    limits.push(
      t("game.combat.ruleset.inspect.recharge", {
        roll: roll({ ...facts.recharge.dice, flat: 0 }),
        from: facts.recharge.from,
      }),
    );
  const cost = rulesetOptionCostText(option, budgetLabel, t, distance);
  const forecast = rulesetOptionForecastText(option, t);
  return (
    <>
      {summary && <p>{summary}</p>}
      {effects.length > 0 && (
        <p className="font-medium">{t("game.combat.ruleset.inspect.effects", { effects: effects.join(" · ") })}</p>
      )}
      {limits.length > 0 && <p className="text-[var(--muted-foreground)]">{limits.join(" · ")}</p>}
      {cost && <p className="border-t border-[var(--border)] pt-1.5">{cost}</p>}
      {forecast && <p>{forecast}</p>}
      {rulesetOptionUnaimable(option) && <p className="font-medium">{t(rulesetUnaimableKey(option))}</p>}
    </>
  );
}

/** Information and execution are sibling buttons. A pinned tip consumes its dismissing tap,
 *  including when the tap lands on the action underneath. */
export function RulesetActionButton({
  option,
  budgetLabel,
  distance,
  variants,
  strip,
  ...button
}: Inspection & ComponentPropsWithRef<"button"> & { strip?: boolean }) {
  const { t } = useTranslation();
  const name = variants ?? rulesetOptionLabel(option, t);
  const tip = useId();
  // Use the row for placement. Returning focus to the info button after mouse hover
  // would reopen the tip on Escape, and steal the keyboard from the board.
  const row = useRef<HTMLDivElement>(null);
  const info = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState<"hover" | "focus" | "pinned" | null>(null);
  const hide = () => setShown(null);
  return (
    <div
      ref={row}
      className="flex min-w-0 items-center"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setShown((current) => current ?? "hover");
      }}
      onPointerLeave={() => setShown((current) => (current === "hover" ? null : current))}
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) setShown("focus");
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) hide();
      }}
    >
      <button {...button} aria-describedby={shown ? tip : undefined} />
      <button
        type="button"
        ref={info}
        aria-label={t("game.combat.ruleset.inspect.show")}
        aria-description={name}
        aria-expanded={!!shown}
        aria-describedby={shown ? tip : undefined}
        onClick={() => setShown(shown === "pinned" ? null : "pinned")}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[var(--primary)] md:pointer-fine:h-8 md:pointer-fine:w-8 ${strip ? "text-white/75 hover:bg-white/10" : "text-[var(--muted-foreground)] hover:bg-[var(--foreground)]/10 hover:text-[var(--foreground)]"}`}
      >
        <Info size={16} aria-hidden />
      </button>
      {shown && (
        <Popover
          open
          anchorRef={row}
          align="end"
          side="top"
          gap={0}
          onClose={hide}
          dismiss={{ openerRef: info, openerInside: true, swallowOutsideClick: shown === "pinned" }}
          className="w-72 text-[var(--foreground)]"
        >
          <div
            role="tooltip"
            aria-label={name}
            className="space-y-1.5 rounded-lg bg-[var(--background)] p-3 text-xs leading-relaxed [overflow-wrap:anywhere]"
          >
            <div id={tip} className="space-y-1.5">
              <p className="text-sm font-semibold">{name}</p>
              <ActionDetails option={option} budgetLabel={budgetLabel} distance={distance} variants={variants} />
            </div>
          </div>
        </Popover>
      )}
    </div>
  );
}
