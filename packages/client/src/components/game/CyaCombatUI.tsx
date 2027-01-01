// Choose Your Action on the screen: foes and party at its sides, what has happened down the middle,
// and what the player may do under that. The server plays the fight (/game/cya); this shows it and sends one command at
// a time.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LogOut, MessageCircle, Package, ScanEye, Sparkles, Swords, type LucideIcon } from "lucide-react";
import type { CyaAction, CyaCommand, CyaMeter, CyaRoll, CyaView } from "@marinara-engine/shared";
import { useRulesetStrings } from "../../hooks/use-capability-packages";
import { createEmptyGameState } from "../../hooks/use-game-state-patcher";
import { leaveCyaSetup, useCyaCommand, useCyaStart, type CyaFightView as Fight } from "../../hooks/use-cya-fight";
import { ApiError } from "../../lib/api-client";
import { useCyaText } from "../../lib/cya-text";
import { formatNumber } from "../../lib/format";
import { RulesetTextContext, rulesetTextLookup } from "../../lib/ruleset-text";
import { cn } from "../../lib/utils";
import { useGameStateStore } from "../../stores/game-state.store";
import type { CombatSurfaceContext } from "./combat-styles";
import {
  FightBar,
  FightEnd,
  FightMenu,
  FightNotice,
  FightOrder,
  FightPortrait,
  type CyaFighter,
  type FightCommand,
} from "./CyaFightParts";
import "../../styles/game-cya.css";

type Unit = CyaView["units"][number];

/** How long a line stays the newest while a round is told, in ms. */
const TELLING = 650;
/** How long a fight is set up before the way out of it shows. */
const LONG_SETUP = 20_000;
/** How many lost requests in a row are made again before the player is told. */
const LOST_SETUPS = 3;
const GROUPS: ReadonlyArray<{ id: CyaAction["group"]; icon: LucideIcon }> = [
  { id: "attack", icon: Swords },
  { id: "act", icon: Sparkles },
  { id: "opening", icon: ScanEye },
  { id: "talk", icon: MessageCircle },
  { id: "item", icon: Package },
  { id: "leave", icon: LogOut },
];
/** With this many actions or fewer the menu lists them all at once. */
const FLAT = 7;

/** A log code as its text's key: `out_dead` is `outDead`. */
const keyOf = (code: string) => code.replace(/[_-](\w)/g, (_, letter: string) => letter.toUpperCase());

/** A fighter as the portraits and the order know one. */
const fighterOf = (unit: Unit, pictures: Readonly<Record<string, string>>): CyaFighter => ({
  id: unit.id,
  name: unit.name,
  foe: unit.side === "foe",
  ...(unit.side === "party" && pictures[unit.name] ? { picture: pictures[unit.name] } : {}),
});

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The fight, with the ruleset's own words in the player's language where it ships a translation. */
export function CyaCombatUI({ ctx }: { ctx: CombatSurfaceContext }) {
  const { i18n } = useTranslation();
  const ruleset = ctx.chatMeta.gameRuleset as { id?: string; version?: number } | null | undefined;
  const strings = useRulesetStrings(ruleset?.id, ruleset?.version, i18n.resolvedLanguage ?? i18n.language);
  const text = useMemo(() => rulesetTextLookup(strings.data?.strings), [strings.data]);
  return (
    <RulesetTextContext.Provider value={text}>
      <div className="gm-cya-frame">
        <CyaFight ctx={ctx} />
      </div>
    </RulesetTextContext.Provider>
  );
}

function CyaFight({ ctx }: { ctx: CombatSurfaceContext }) {
  const { t } = useTranslation();
  const { chatId, anchorMessageId: anchor } = ctx;
  const [fight, setFight] = useState<Fight | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The newest line of the log that is on screen; a round is told line by line. */
  const [told, setTold] = useState(0);
  /** The fighters as they stood before the lines still to be told. */
  const [before, setBefore] = useState<Unit[] | null>(null);
  const last = fight?.log.at(-1)?.id ?? 0;
  const telling = told < last;

  const show = useCallback(
    (next: Fight, tell: boolean) => {
      // The sheets on the other screens stand as the fight left them.
      const { current, setGameState } = useGameStateStore.getState();
      if (next.lives && (!current || current.chatId === chatId))
        setGameState({ ...(current ?? createEmptyGameState(chatId)), rulesetLive: next.lives });
      setFight((had) => {
        if (tell && had) setBefore(had.units);
        return next;
      });
      if (!tell || prefersReducedMotion()) setTold(next.log.at(-1)?.id ?? 0);
    },
    [chatId],
  );

  const refused = useCallback(
    (failed: Error) => setError(failed instanceof ApiError ? failed.message : t("game.cya.failed")),
    [t],
  );
  const { mutate: startFight, isPending: starting } = useCyaStart();
  const { mutate: sendCommand, isPending: sending } = useCyaCommand();
  const busy = starting || sending;
  // How often in a row the setup's request never reached the Engine: a few times it is made again by itself.
  const lost = useRef(0);
  const start = useCallback(() => {
    if (!anchor) return;
    setError(null);
    startFight(
      { chatId, anchor },
      {
        onSuccess: (next) => show(next, false),
        onError: (failed) => {
          if (!(failed instanceof ApiError) && lost.current++ < LOST_SETUPS) return;
          lost.current = 0;
          refused(failed);
        },
      },
    );
  }, [anchor, chatId, refused, show, startFight]);
  useEffect(() => start(), [start]);
  // Nothing on its way and nothing said: the request was lost, so it is made again. One that is on its way has no time
  // limit, for a slow model may take minutes: the player leaves that one to the story.
  const [leaving, setLeaving] = useState(false);
  const stalled = !fight && !error && !starting && !leaving;
  useEffect(() => {
    if (!stalled) return;
    const wait = setTimeout(start, 3000);
    return () => clearTimeout(wait);
  }, [stalled, start]);
  // A setup that takes long can be left to the story, as a failed one can.
  const [long, setLong] = useState(false);
  useEffect(() => {
    setLong(false);
    if (fight || error) return;
    const wait = setTimeout(() => setLong(true), LONG_SETUP);
    return () => clearTimeout(wait);
  }, [fight, error, anchor]);

  const visit = useRef(0);
  useEffect(() => {
    setLeaving(false);
    return () => void visit.current++;
  }, [chatId, anchor]);
  const leave = async () => {
    const from = visit.current;
    setLeaving(true);
    // The Engine gives the setup up as soon as it hears of this, before it answers: a slow answer holds nobody here.
    const begun = await Promise.race([
      anchor ? leaveCyaSetup(chatId, anchor) : null,
      new Promise<null>((done) => setTimeout(done, 5000, null)),
    ]);
    // (another fight, or none, has the screen by now)
    if (visit.current !== from) return;
    if (begun) {
      setLeaving(false);
      return show(begun, false);
    }
    ctx.onCombatEnd("flee", {
      outcome: "flee",
      rounds: 0,
      party: [],
      enemies: [],
      cya: {
        kind: "ended",
        lines: [
          "The fight could not be played on its own screen, so nothing of it has happened yet: nobody has won, lost or got away.",
          "Go on from what the player last said their character does, and play the fight out in the story. Its screen stays closed: write no [state: combat] for it.",
        ],
      },
    });
  };

  const send = (command: CyaCommand) => {
    if (!fight || busy) return;
    setError(null);
    sendCommand(
      { chatId, anchor: fight.anchor, revision: fight.revision, command },
      {
        onSuccess: (next) => show(next, true),
        onError: (failed) => {
          // The fight as it is now comes with the refusal: another tab may have played on.
          const now = failed instanceof ApiError ? (failed.payload as { fight?: Fight } | undefined)?.fight : undefined;
          if (now) show(now, false);
          refused(failed);
        },
      },
    );
  };

  useEffect(() => {
    if (!telling || !fight) return;
    const next = fight.log.find((entry) => entry.id > told)!;
    const wait = setTimeout(() => setTold(next.id), TELLING);
    return () => clearTimeout(wait);
  }, [fight, told, telling]);

  const units = telling && before ? before : (fight?.units ?? []);
  const party = units.filter((unit) => unit.side === "party");
  const foes = units.filter((unit) => unit.side === "foe");
  const zones = useMemo(() => new Map(fight?.zones.map((zone) => [zone.id, zone.label])), [fight?.zones]);
  const order = useMemo(
    () =>
      fight
        ? [...(fight.turn ? [fight.turn.unit] : []), ...fight.coming].flatMap((id) => {
            const unit = fight.units.find((one) => one.id === id);
            return unit ? [fighterOf(unit, ctx.portraits)] : [];
          })
        : [],
    [ctx.portraits, fight],
  );

  if (!fight) {
    const toStory = (
      <button type="button" className="gm-button" disabled={leaving} onClick={() => void leave()}>
        {t("game.cya.toStory")}
      </button>
    );
    return (
      <div className="gm-cya" data-testid="cya-fight">
        <div className="gm-cya-wait">
          {error ? (
            <FightNotice alert text={error}>
              <button type="button" className="gm-button is-primary" disabled={busy || leaving} onClick={start}>
                {t("game.cya.retry")}
              </button>
              {toStory}
            </FightNotice>
          ) : (
            <>
              {ctx.story ? <p className="gm-cya-told">{ctx.story}</p> : null}
              <FightNotice text={t("game.cya.starting")}>{long && toStory}</FightNotice>
            </>
          )}
        </div>
        <div className="gm-fighttools">{ctx.controlsSlot}</div>
      </div>
    );
  }

  const { outcome, summary } = fight;
  return (
    <div className="gm-cya" data-testid="cya-fight">
      <header className="gm-cya-top">
        <FightOrder order={order} label={t("game.cya.order")} />
        <span className="gm-cya-round">{t("game.cya.round", { round: fight.round })}</span>
        <div className="gm-cya-tools">{ctx.controlsSlot}</div>
      </header>
      <CyaSide
        label={t("game.cya.foes")}
        pictures={ctx.portraits}
        side="foe"
        units={foes}
        zones={zones}
        fight={fight}
      />
      <CyaStory fight={fight} told={told} onSkip={telling ? () => setTold(last) : undefined} />
      <CyaSide
        label={t("game.cya.party")}
        pictures={ctx.portraits}
        side="party"
        units={party}
        zones={zones}
        fight={fight}
        onRun={outcome || busy ? undefined : (unit, run) => send({ type: "run", unit, run })}
      />
      <div className="gm-cya-do" data-toast-bottom-obstacle>
        {error ? <FightNotice alert text={error} /> : null}
        {telling ? (
          <button type="button" className="gm-button" onClick={() => setTold(last)}>
            {t("game.cya.skip")}
          </button>
        ) : outcome && summary ? (
          <FightEnd
            title={t(`game.cya.end.${outcome.kind}`)}
            note={outcome.text}
            onContinue={() => ctx.onCombatEnd(summary.outcome, summary)}
          >
            {fight.earned?.length ? (
              <ul className="gm-cya-earned">
                {fight.earned.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
          </FightEnd>
        ) : (
          <CyaMenu key={fight.revision} fight={fight} busy={busy} onSend={send} />
        )}
      </div>
    </div>
  );
}

/** How likely it is, as the rules say it: two dice of which the worse counts are said in words. */
const chanceOf = (t: (key: string, values: Record<string, string>) => string, chance?: string) =>
  chance?.replace(/worst:(\S+)/u, (_, dice: string) => t("game.cya.worstOf", { dice }));

/** Meters of boxes whose names end in the same word ("Mild Consequence", "Severe Consequence") belong together: those of
 *  one box each share a row, and the others leave the word out where there is no room for it. */
function CyaMeters({ meters }: { meters: CyaMeter[] }) {
  const text = useCyaText();
  const last = (meter: CyaMeter) => /\s(\S+)$/u.exec(text(meter.label))?.[1];
  const boxes = (meter: CyaMeter) => meter.shape === "boxes" && meter.max <= 12;
  const alike = (meter: CyaMeter) =>
    boxes(meter) && last(meter)
      ? meters.filter((one) => boxes(one) && last(one) === last(meter) && (one.max === 1) === (meter.max === 1))
      : [];
  return meters.map((meter) => {
    const group = alike(meter);
    if (group.length < 2) return <CyaMeterView key={meter.id} meter={meter} />;
    if (meter.max > 1) return <CyaMeterView key={meter.id} meter={meter} shared={last(meter)} />;
    if (group[0] !== meter) return null;
    return (
      <span
        key={meter.id}
        className="gm-cya-boxes"
        role="img"
        aria-label={group.map((one) => `${text(one.label)} ${one.value}/${one.max}`).join(", ")}
      >
        <bdi>{last(meter)}</bdi>
        <span aria-hidden="true">
          {group.map((one) => (
            <i
              key={one.id}
              title={text(one.label)}
              className={cn(one.value > 0 && (one.tone === "bad" ? "is-bad" : "is-full"))}
            />
          ))}
        </span>
      </span>
    );
  });
}

function CyaMeterView({ meter, shared }: { meter: CyaMeter; shared?: string }) {
  const text = useCyaText();
  const label = text(meter.label);
  if (meter.shape === "bar")
    return (
      <FightBar
        label={label}
        value={meter.value}
        max={meter.max}
        className={
          meter.id === "stamina" ? "is-st" : meter.tone === "good" ? "is-hp" : meter.tone === "bad" ? "is-bad" : "is-mp"
        }
      />
    );
  const stands =
    meter.shape === "number" ? formatNumber(meter.value) : `${formatNumber(meter.value)}/${formatNumber(meter.max)}`;
  if (meter.shape === "number" || meter.max > 12)
    return (
      <span className="gm-cya-number">
        {label} <b>{stands}</b>
      </span>
    );
  return (
    <span className="gm-cya-boxes" role="img" aria-label={[label, stands].join(" ")}>
      <bdi>
        {shared ? label.slice(0, -shared.length) : label}
        {shared ? <span className="gm-cya-shared">{shared}</span> : null}
      </bdi>
      <span aria-hidden="true">
        {Array.from({ length: meter.max }, (_, at) => (
          <i
            key={at}
            className={cn(
              (meter.filled ? meter.filled[at] : at < meter.value) && (meter.tone === "bad" ? "is-bad" : "is-full"),
            )}
          />
        ))}
      </span>
    </span>
  );
}

/** Something of the scene to be used, and which side may still use it for nothing. */
function CyaOpeningChip({ opening }: { opening: Fight["openings"][number] }) {
  const text = useCyaText();
  const { t } = useTranslation();
  const free = [
    opening.free?.party ? t("game.cya.freeYours", { count: opening.free.party }) : "",
    opening.free?.foe ? t("game.cya.freeTheirs", { count: opening.free.foe }) : "",
  ].filter(Boolean);
  return (
    <span className="gm-cya-opening" title={opening.text}>
      {text(opening.label)}
      {free.length ? <small> {free.join(", ")}</small> : null}
    </span>
  );
}

function CyaSide({
  label,
  side,
  units,
  zones,
  fight,
  pictures,
  onRun,
}: {
  label: string;
  side: Unit["side"];
  units: Unit[];
  zones: ReadonlyMap<string, string>;
  fight: Fight;
  pictures: Readonly<Record<string, string>>;
  onRun?: (unit: string, run: Unit["run"]) => void;
}) {
  const text = useCyaText();
  const { t } = useTranslation();
  // On a small screen a side may be wider than there is room: whoever acts is brought into view.
  const row = useRef<HTMLElement>(null);
  const acting = fight.asking?.unit ?? fight.turn?.unit;
  useEffect(() => {
    const at = units.findIndex((unit) => unit.id === acting);
    const card = at >= 0 ? row.current?.children[at] : undefined;
    if (!(card instanceof HTMLElement) || !row.current) return;
    if (row.current.scrollWidth > row.current.clientWidth) row.current.scrollLeft = card.offsetLeft - 8;
  }, [acting, units]);
  return (
    <section ref={row} className={cn("gm-cya-side", side === "foe" ? "is-foes" : "is-party")} aria-label={label}>
      {units.map((unit) => {
        // What already stands under the name ("Conceded") is not said again as a condition.
        const out = unit.out ? t(`game.cya.out.${unit.out}`) : "";
        const marks = unit.marks.filter((mark) => text(mark).toLowerCase() !== out.toLowerCase());
        return (
          <article
            key={unit.id}
            className={cn("gm-cya-card", unit.out && "is-out", fight.turn?.unit === unit.id && "is-acting")}
          >
            <FightPortrait who={fighterOf(unit, pictures)} />
            <div>
              <h3>{unit.name}</h3>
              {unit.helper && side === "party" ? <small>{t("game.cya.helps")}</small> : null}
              {unit.at && zones.size > 1 && zones.has(unit.at) ? <small>{text(zones.get(unit.at)!)}</small> : null}
              {out ? <em>{out}</em> : null}
              {!unit.out || (side === "party" && ["down", "dying"].includes(unit.out)) ? (
                // (a box somebody does not have, like Fate's second mild consequence, is not listed)
                <CyaMeters meters={unit.meters.filter((meter) => meter.max > 0 || meter.shape === "number")} />
              ) : null}
              {marks.length ? (
                <span className="gm-statuses">
                  {marks.map((mark) => (
                    <span key={mark} className={side === "party" ? "is-bad" : undefined}>
                      {text(mark)}
                    </span>
                  ))}
                </span>
              ) : null}
              {fight.openings
                .filter((one) => one.on === unit.id)
                .map((one) => (
                  <CyaOpeningChip key={one.id} opening={one} />
                ))}
              {unit.held && !unit.out && !fight.outcome ? (
                <small className="gm-cya-leans">
                  {t(side === "party" ? "game.cya.heldParty" : "game.cya.held", {
                    who: text(fight.units.find((one) => one.id === unit.held!.id)?.name ?? unit.held.with),
                  })}
                </small>
              ) : null}
              {unit.leans?.length && !unit.out && !fight.outcome ? (
                <small className="gm-cya-leans">
                  {t(unit.leans.every((one) => one.turn) ? "game.cya.nextRolls" : "game.cya.nextRoll", {
                    what: unit.leans.map((one) => `${one.by} (${text(one.from)})`).join("; "),
                  })}
                </small>
              ) : null}
              {onRun && !unit.out ? (
                <button
                  type="button"
                  className="gm-cya-run"
                  aria-pressed={unit.run === "auto"}
                  onClick={() => onRun(unit.id, unit.run === "auto" ? "player" : "auto")}
                >
                  {t(unit.run === "auto" ? "game.cya.runAuto" : "game.cya.runPlayer")}
                </button>
              ) : null}
            </div>
          </article>
        );
      })}
      {side === "foe" ? <CyaPlace fight={fight} /> : null}
    </section>
  );
}

/** What is true of the place, for anybody to use: beside the foes, or over the story where the screen is narrow. */
function CyaPlace({ fight }: { fight: Fight }) {
  const { t } = useTranslation();
  const placed = fight.openings.filter((one) => !one.on);
  if (!placed.length) return null;
  return (
    <p className="gm-cya-place">
      <b>{t("game.cya.place")}</b>
      {placed.map((one) => (
        <CyaOpeningChip key={one.id} opening={one} />
      ))}
    </p>
  );
}

/** A throw as it fell: the dice, what they came to, and what the rules call that. */
function CyaDice({ roll, name, again }: { roll: CyaRoll; name: string; again?: boolean }) {
  const text = useCyaText();
  const { t } = useTranslation();
  const dark = roll.faces.length - (roll.dark ?? 0);
  // A bonus or penalty die on percentile dice gives several results, of which one counts: the others are crossed out.
  const kept = roll.dice.endsWith("d100") && roll.faces.length > 1 ? roll.faces.indexOf(roll.total) : -1;
  return (
    <span className={cn("gm-cya-roll", roll.good === true && "is-good", roll.good === false && "is-bad")}>
      <span>{[name, text(roll.label)].filter(Boolean).join(": ")}</span>
      {again ? null : (
        <span className="gm-cya-faces" aria-hidden="true">
          {roll.faces.map((face, at) => (
            <i key={at} className={cn(at >= dark && "is-dark", kept >= 0 && at !== kept && "is-unused")}>
              {roll.dice.endsWith("dF") ? (face > 0 ? "+" : face < 0 ? "−" : "") : face}
            </i>
          ))}
        </span>
      )}
      <b>
        {roll.against === undefined ? roll.total : t("game.cya.against", { total: roll.total, against: roll.against })}
      </b>
      {roll.short ? <em>{t("game.cya.notEnough")}</em> : roll.result ? <em>{text(roll.result)}</em> : null}
      {roll.note ? <small>{text(roll.note)}</small> : null}
      {roll.why?.map((one, at) => (
        <small key={at}>
          {t(one.dice > 0 ? "game.cya.diceMore" : "game.cya.diceFewer", {
            count: Math.abs(one.dice),
            why: one.code ? t(`game.cya.why.${one.code}`) : text(one.label ?? ""),
          })}
        </small>
      ))}
    </span>
  );
}

const sameRoll = (a: CyaRoll, b: CyaRoll) =>
  a.who === b.who &&
  a.label === b.label &&
  a.total === b.total &&
  a.against === b.against &&
  a.result === b.result &&
  a.good === b.good &&
  a.faces.join() === b.faces.join();

/** The very dice of an earlier line of the same action, with something spent on them since. */
const sameDice = (a: CyaRoll, b: CyaRoll) =>
  a.who === b.who && a.label === b.label && a.faces.length > 0 && a.faces.join() === b.faces.join();

function CyaStory({ fight, told, onSkip }: { fight: Fight; told: number; onSkip?: () => void }) {
  const text = useCyaText();
  const { t, i18n } = useTranslation();
  const list = useRef<HTMLOListElement>(null);
  const name = (id?: string) => fight.units.find((unit) => unit.id === id)?.name ?? "";
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [told, fight.revision]);
  // The menu under it grows and shrinks: the newest line stays in sight.
  useEffect(() => {
    const seen = new ResizeObserver(() => list.current?.scrollTo({ top: list.current.scrollHeight }));
    if (list.current) seen.observe(list.current);
    return () => seen.disconnect();
  }, []);
  return (
    <section className="gm-cya-story" aria-label={t("game.cya.story")} onClick={onSkip}>
      <CyaPlace fight={fight} />
      <ol ref={list} aria-live="polite" tabIndex={0}>
        {fight.scene ? <li className="gm-cya-scene">{fight.scene}</li> : null}
        {fight.log
          .filter((entry) => entry.id <= told)
          .map((entry, at, all) => {
            const said = entry.code ? `game.cya.log.${keyOf(entry.code)}` : "";
            // ("Isaac spends Luck −1: Luck": what a better roll costs says it all.)
            const { cost, what } = entry.values ?? {};
            const plain = entry.code === "spends" && typeof cost === "string" && cost.startsWith(`${what} −`);
            const key = plain
              ? `${said}Only`
              : entry.values?.answer && i18n.exists(`${said}With`)
                ? `${said}With`
                : entry.target && i18n.exists(`${said}At`)
                  ? `${said}At`
                  : said;
            // The dice somebody spent something on were shown with it, and stand as they are.
            const before = all[at - 1];
            const rolls = entry.rolls?.filter((roll) => !before?.rolls?.some((one) => sameRoll(one, roll)));
            // An action's rolls stand in lines one after the other: its dice are shown once, then only what they come to.
            let since = at;
            while (since > 0 && all[since - 1]!.rolls?.length) since--;
            const shown = all.slice(since, at).flatMap((one) => one.rolls ?? []);
            const values = Object.fromEntries(
              Object.entries(entry.values ?? {}).map(([id, value]) => [
                id,
                typeof value === "string" && id !== "words" ? text(plain ? value.replace("−", "") : value) : value,
              ]),
            );
            const line =
              key && i18n.exists(key)
                ? t(key, { ...values, actor: name(entry.actor), target: name(entry.target) })
                : null;
            return (
              <li key={entry.id} className={cn(entry.tone && `is-${entry.tone}`, entry.code === "round" && "is-round")}>
                {line ? <p>{line}</p> : null}
                {entry.text ? <p className={cn(line && "gm-cya-words")}>{text(entry.text)}</p> : null}
                {rolls?.map((roll, at) => (
                  <CyaDice
                    key={at}
                    roll={roll}
                    name={name(roll.who)}
                    again={shown.some((one) => sameDice(one, roll))}
                  />
                ))}
              </li>
            );
          })}
      </ol>
    </section>
  );
}

/** What the player may do now: a question to answer, or an action, whom it is aimed at, and what is added to it. */
function CyaMenu({ fight, busy, onSend }: { fight: Fight; busy: boolean; onSend: (command: CyaCommand) => void }) {
  const text = useCyaText();
  const { t } = useTranslation();
  const [group, setGroup] = useState<CyaAction["group"] | null>(null);
  const [picked, setPicked] = useState<CyaAction | null>(null);
  const [aimed, setAimed] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [words, setWords] = useState("");
  /** The answer that is being put into words: a way out is asked for only from who takes it. */
  const [saying, setSaying] = useState("");
  // An action may be aimed at somebody, at a place, or at something to be used.
  const name = (id: string) =>
    fight.units.find((unit) => unit.id === id)?.name ??
    text([...fight.zones, ...fight.openings].find((one) => one.id === id)?.label ?? id);

  const why = (off?: string) => {
    if (off === "cost") return t("game.cya.offCost");
    if (off === "reach") return t("game.cya.offReach");
    if (off === "empty") return t("game.cya.offEmpty");
    if (off === "unhurt") return t("game.cya.offUnhurt");
    if (off === "jammed") return t("game.cya.offJammed");
    return off && text(off);
  };

  const { asking, turn } = fight;
  if (asking) {
    const values = Object.fromEntries(
      Object.entries(asking.values ?? {}).map(([id, value]) => [id, typeof value === "string" ? text(value) : value]),
    );
    const code = asking.code?.startsWith("marinara.") ? undefined : asking.code;
    return (
      <FightMenu
        title={name(asking.unit)}
        note={code ? t(`game.cya.ask.${keyOf(code)}`, values) : asking.text && text(asking.text)}
        commands={asking.options.map((option) => ({
          id: option.id,
          label:
            option.label === "keep"
              ? t("game.cya.keep")
              : option.label === "taken_out"
                ? t("game.cya.takenOut")
                : text(option.label),
          detail: why(option.off) || (option.text && text(option.text)) || undefined,
          note: [option.cost && text(option.cost), chanceOf(t, option.chance)].filter(Boolean).join(" · ") || undefined,
          disabled: busy || !!option.off,
          onPick: () =>
            option.words && asking.kind !== "harm" && saying !== `${asking.id}:${option.id}`
              ? setSaying(`${asking.id}:${option.id}`)
              : onSend({
                  type: "answer",
                  asking: asking.id,
                  option: option.id,
                  ...(option.words && words.trim() ? { words: words.trim() } : {}),
                }),
        }))}
      >
        {code && asking.text ? <p>{text(asking.text)}</p> : null}
        {asking.rolls?.map((roll, at) => (
          <CyaDice key={at} roll={roll} name={name(roll.who)} />
        ))}
        {asking.options.some(
          (option) => option.words && (asking.kind === "harm" || saying === `${asking.id}:${option.id}`),
        ) ? (
          <label className="gm-cya-say">
            {t(asking.kind === "harm" ? "game.cya.wordsWound" : "game.cya.wordsLeave")}
            <input value={words} maxLength={200} onChange={(event) => setWords(event.target.value)} />
          </label>
        ) : null}
      </FightMenu>
    );
  }
  if (!turn) return <FightNotice text={t("game.cya.waiting")} />;

  const oddsOf = (targets: CyaAction["targets"], id = "") => {
    const odds = targets?.odds?.[id];
    return odds && t("game.cya.odds", odds);
  };
  /** What was added and counts against whoever is picked now. */
  const extrasFor = (action: CyaAction, targets: string[]) =>
    added.filter((id) => {
      const only = action.extras?.find((one) => one.id === id)?.only;
      return !only || !targets.length || targets.some((one) => only.includes(one));
    });
  const act = (action: CyaAction, targets: string[]) =>
    onSend({
      type: "act",
      unit: turn.unit,
      action: action.id,
      ...(targets.length ? { targets } : {}),
      ...(extrasFor(action, targets).length ? { extras: extrasFor(action, targets) } : {}),
      ...(words.trim() ? { words: words.trim() } : {}),
    });
  const clear = () => {
    setPicked(null);
    setAimed([]);
    setAdded([]);
    setWords("");
  };
  const pick = (action: CyaAction) => {
    const only = action.targets && action.targets.ids.length <= action.targets.min ? action.targets.ids : [];
    if ((!action.targets || only.length) && !action.extras?.length && !action.words) return act(action, only);
    setPicked(action);
    setAimed(only);
  };

  if (picked) {
    const { targets, extras } = picked;
    const several = (targets?.max ?? 0) > 1;
    const plain = !extras?.length && !picked.words;
    const counts = extrasFor(picked, aimed);
    const ready = (!targets || aimed.length >= targets.min) && (picked.words !== "required" || !!words.trim());
    const aim = (id: string) => {
      if (!several && plain) return act(picked, [id]);
      // The only one there is stays picked.
      if (targets!.ids.length <= targets!.min) return setAimed(targets!.ids);
      setAimed((had) =>
        had.includes(id) ? had.filter((one) => one !== id) : several ? [...had, id].slice(-targets!.max) : [id],
      );
    };
    const commands: FightCommand[] = [
      ...(targets?.ids ?? []).map((id) => ({
        id: `at-${id}`,
        label: name(id),
        detail:
          fight.units
            .find((unit) => unit.id === id)
            ?.marks.map(text)
            .join(", ") || undefined,
        note:
          [
            aimed.includes(id) && t("game.cya.chosen"),
            targets?.walk?.includes(id) && t("game.cya.walk"),
            // Dice taken for what was added count for whoever it is aimed at.
            [
              chanceOf(t, targets?.chance?.[id]),
              ...(targets?.chance?.[id] ? counts : []).flatMap(
                (one) => extras?.find((extra) => extra.id === one)?.chance?.match(/^[+−]\d+d$/u)?.[0] ?? [],
              ),
            ]
              .filter(Boolean)
              .join(" "),
            oddsOf(targets, id),
          ]
            .filter(Boolean)
            .join(" · ") || undefined,
        disabled: busy,
        onPick: () => aim(id),
      })),
      ...(extras ?? []).map((extra) => ({
        id: `with-${extra.id}`,
        label: t("game.cya.add", { extra: text(extra.label) }),
        wide: true,
        detail:
          why(
            extra.off ??
              (extra.only && aimed.length && !aimed.some((id) => extra.only!.includes(id)) ? "unhurt" : undefined),
          ) ||
          (extra.text && text(extra.text)) ||
          undefined,
        note:
          [counts.includes(extra.id) && t("game.cya.chosen"), extra.chance, extra.cost && text(extra.cost)]
            .filter(Boolean)
            .join(" · ") || undefined,
        disabled:
          busy || !!extra.off || (!!extra.only && !!aimed.length && !aimed.some((id) => extra.only!.includes(id))),
        onPick: () =>
          setAdded((had) => (had.includes(extra.id) ? had.filter((one) => one !== extra.id) : [...had, extra.id])),
      })),
      ...(several || !plain
        ? [
            {
              id: "go",
              label: t("game.cya.go"),
              main: true,
              disabled: busy || !ready,
              onPick: () => act(picked, aimed),
            },
          ]
        : []),
    ];
    return (
      <FightMenu
        title={text(picked.label)}
        note={chanceOf(t, (counts.length === 1 && extras?.find((one) => one.id === counts[0])?.makes) || picked.chance)}
        commands={commands}
        onBack={clear}
      >
        {picked.text ? <p className="gm-cya-read">{text(picked.text)}</p> : null}
        {picked.words ? (
          <label className="gm-cya-say">
            {t(picked.words === "required" ? "game.cya.words" : "game.cya.wordsOptional")}
            <input value={words} maxLength={200} onChange={(event) => setWords(event.target.value)} />
          </label>
        ) : null}
      </FightMenu>
    );
  }

  // What cannot be done now stands last, so the first key is something that can.
  const listed = (actions: CyaAction[]): FightCommand[] =>
    [...actions]
      .sort((a, b) => Number(!!a.off) - Number(!!b.off))
      .map((action) => ({
        id: action.id,
        // Two foes with the same opening: each row says whose it is.
        label:
          action.targets?.ids.length === 1 && actions.some((one) => one !== action && one.label === action.label)
            ? [text(action.label), name(action.targets.ids[0]!)].join(": ")
            : text(action.label),
        icon: GROUPS.find((one) => one.id === action.group)!.icon,
        detail: why(action.off) || (action.text && text(action.text)) || undefined,
        note:
          [
            action.uses === "bonus" ? t("game.cya.bonus") : action.uses === "free" ? t("game.cya.free") : "",
            action.targets?.walk?.length === action.targets?.ids.length && action.targets && t("game.cya.walk"),
            action.cost && text(action.cost),
            chanceOf(
              t,
              (action.targets?.ids.length === 1 && action.targets.chance?.[action.targets.ids[0]!]) || action.chance,
            ),
            // With one foe left there is nobody to choose from, and its odds stand here.
            action.targets?.ids.length === 1 && oddsOf(action.targets, action.targets.ids[0]),
            action.damage && t("game.cya.damage", { least: action.damage[0], most: action.damage[1] }),
          ]
            .filter(Boolean)
            .join(" · ") || undefined,
        disabled: busy || !!action.off,
        onPick: () => pick(action),
      }));
  if (group)
    return (
      <FightMenu
        title={t(`game.cya.group.${group}`)}
        commands={listed(fight.actions.filter((action) => action.group === group))}
        onBack={() => setGroup(null)}
      />
    );
  const pass: FightCommand = {
    id: "pass",
    label: t("game.cya.pass"),
    main: true,
    icon: LogOut,
    disabled: busy,
    onPick: () => onSend({ type: "pass", unit: turn.unit }),
  };
  const groups = GROUPS.map((one) => ({ ...one, of: fight.actions.filter((action) => action.group === one.id) }));
  return (
    <FightMenu
      title={t("game.cya.turn", { name: name(turn.unit) })}
      note={turn.bonus ? t("game.cya.budget", { main: turn.main, bonus: turn.bonus }) : undefined}
      commands={
        fight.actions.length <= FLAT
          ? [...listed(fight.actions), pass]
          : [
              ...groups.flatMap(({ id, icon, of }): FightCommand[] =>
                of.length < 2
                  ? listed(of)
                  : [
                      {
                        id: `group-${id}`,
                        label: t(`game.cya.group.${id}`),
                        icon,
                        note: t("game.cya.choices", { count: of.filter((action) => !action.off).length }),
                        disabled: busy,
                        onPick: () => setGroup(id),
                      },
                    ],
              ),
              pass,
            ]
      }
    />
  );
}
