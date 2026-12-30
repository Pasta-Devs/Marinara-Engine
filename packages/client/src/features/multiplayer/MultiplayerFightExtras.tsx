import { MultiplayerGuestPicker } from "./MultiplayerGuestPicker";
import type { MultiplayerFight, MultiplayerFightCommand } from "@marinara-engine/shared";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";
import { Input } from "../../components/ui/Input";

export type FightOption = MultiplayerFight["options"][number];
export type FightChoices = Omit<
  Extract<MultiplayerFightCommand, { type: "ruleset" }>,
  "type" | "optionId" | "targetIds"
>;

type Pick = { id: string; label: string };

interface Props {
  option: FightOption;
  combatants: MultiplayerFight["combatants"];
  labels: MultiplayerGuestLabels;
  choices: FightChoices;
  change: (next: FightChoices) => void;
  send: (extra: FightChoices) => void;
  buttonClass: string;
}

export function hasFightChoices(option: FightOption) {
  return !!(
    option.payWith ||
    option.styles ||
    option.modes ||
    option.alters ||
    option.amount ||
    option.storage ||
    option.kinds ||
    option.dispels ||
    option.cuts
  );
}

/** Optional parts of a ruleset choice, offered only when the current menu includes them. */
export function MultiplayerFightExtras({ option, combatants, labels, choices, change, send, buttonClass }: Props) {
  const members = combatants.map(({ id, name }) => ({ id, label: name }));
  const single = (
    title: string,
    list: Pick[] | undefined,
    value: string | undefined,
    set: (id: string | undefined) => void,
    required = false,
  ) =>
    list?.length ? (
      <div className="flex items-start gap-2">
        {title}
        <MultiplayerGuestPicker
          label={title}
          value={value ?? ""}
          onChange={(next) => set(next || undefined)}
          options={[
            ...(!required ? [{ value: "", label: labels.fightDefault }] : []),
            ...list.map(({ id, label }) => ({ value: id, label })),
          ]}
        />
      </div>
    ) : null;
  const many = (
    title: string,
    list: Pick[] | undefined,
    value: string[] = [],
    limit: number,
    set: (ids: string[]) => void,
    fixed?: string,
  ) =>
    list?.length && limit > 0 ? (
      <fieldset className="flex flex-wrap gap-2 rounded-lg border border-[var(--border)] px-2">
        <legend>{title}</legend>
        {list.map(({ id, label }) => (
          <label key={id} className="flex min-h-9 items-center gap-1">
            <input
              type="checkbox"
              checked={value.includes(id)}
              disabled={fixed === id || (!value.includes(id) && value.length >= limit)}
              onChange={(e) => set(e.target.checked ? [...value, id] : value.filter((item) => item !== id))}
            />
            {label}
          </label>
        ))}
      </fieldset>
    ) : null;
  const number = (title: string, max: number | undefined, key: "amount" | "rises") =>
    max ? (
      <label className="flex items-center gap-2">
        {title}
        <Input
          type="number"
          min={1}
          max={max}
          placeholder={labels.fightDefault}
          value={choices[key] ?? ""}
          className="w-24"
          onChange={(e) =>
            change({
              [key]: e.target.value ? Math.min(max, Math.max(1, Math.trunc(e.target.valueAsNumber))) : undefined,
            })
          }
        />
      </label>
    ) : null;
  const altered = option.alters?.filter((one) => choices.alters?.includes(one.id)) ?? [];
  const spare = Math.max(0, ...altered.map((one) => one.spares));
  return (
    <>
      {option.wall?.ring && !option.wall.ringOnly && (
        <label className="flex min-h-9 items-center gap-2">
          <input
            type="checkbox"
            checked={!!choices.ring}
            onChange={(e) => change({ ring: e.target.checked || undefined, at: undefined })}
          />
          {labels.fightRing}
        </label>
      )}
      {option.wall?.sided &&
        (["near", "far"] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-pressed={(choices.side ?? "near") === side}
            className={buttonClass}
            onClick={() => change({ side })}
          >
            {side === "near" ? labels.fightNear : labels.fightFar}
          </button>
        ))}
      {single(
        labels.fightPayment,
        option.payWith,
        choices.payWith,
        (payWith) => change({ payWith }),
        option.upcastOnly,
      )}
      {single(labels.fightMode, option.modes, choices.mode, (mode) => change({ mode }), true)}
      {single(labels.fightStyle, option.styles, choices.style, (style) => change({ style }), true)}
      {many(
        labels.fightAlter,
        option.alters,
        choices.alters,
        8,
        (alters) => change({ alters, spares: undefined, heightens: undefined }),
        option.alterNeeded,
      )}
      {many(
        labels.fightSpare,
        members.filter(({ id }) => combatants.some((c) => c.id === id && c.side === "party")),
        choices.spares,
        spare,
        (spares) => change({ spares }),
      )}
      {altered.some((one) => one.heightens) &&
        single(labels.fightHeighten, members, choices.heightens, (heightens) => change({ heightens }))}
      {many(
        labels.fightCarry,
        members.filter(({ id }) => option.carries?.ids.includes(id)),
        choices.carries,
        option.carries?.count ?? 0,
        (carries) => change({ carries }),
      )}
      {many(
        labels.fightDesignate,
        members.filter(({ id }) => option.designates?.ids.includes(id)),
        choices.designates,
        option.designates?.count ?? 0,
        (designates) => change({ designates }),
      )}
      {many(labels.fightKinds, option.kinds, choices.kinds, option.kindsOne ? 1 : 40, (kinds) => change({ kinds }))}
      {number(labels.fightAmount, option.amount, "amount")}
      {number(labels.fightLift, option.rises, "rises")}
      {option.leaves && (
        <button type="button" className={buttonClass} onClick={() => send({})}>
          {labels.fightLeave}
        </button>
      )}
      {option.storage?.map(({ holderId, item, label }, i) => (
        <button key={i} type="button" className={buttonClass} onClick={() => send({ storesIn: { holderId, item } })}>
          {labels.fightStore.replace("{{name}}", () => label)}
        </button>
      ))}
      {option.cuts?.map(({ holderId, condition, label }, i) => (
        <button key={i} type="button" className={buttonClass} onClick={() => send({ cut: { holderId, condition } })}>
          {labels.fightCut.replace("{{name}}", () => label)}
        </button>
      ))}
      {option.dispels?.map(({ casterId, actionId, label }, i) => (
        <button key={i} type="button" className={buttonClass} onClick={() => send({ dispel: { casterId, actionId } })}>
          {labels.fightDispel.replace("{{name}}", () => label)}
        </button>
      ))}
    </>
  );
}
