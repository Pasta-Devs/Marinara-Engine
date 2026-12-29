// The round of a told fight as the player reads it: what the Engine rolled for each fighter, how it came out, and what
// health the opponents have left. The story itself never prints these numbers.
import type { GameFightResult, GameFightRound } from "@marinara-engine/shared";

type Localize = (key: string, options?: Record<string, unknown>) => string;

/** The round kept on a message, or null where there is none. */
export function readGameFightRound(extra: Record<string, unknown>): GameFightRound | null {
  const round = extra.gameFightRound as Partial<GameFightRound> | null | undefined;
  return round && Array.isArray(round.lines) && Array.isArray(round.foes) && round.lines.length + round.foes.length > 0
    ? (round as GameFightRound)
    : null;
}

const RESULTS = {
  hit: "game.fightRound.hit",
  critical: "game.fightRound.critical",
  miss: "game.fightRound.miss",
  saves: "game.fightRound.saves",
  fails: "game.fightRound.fails",
} as const;

const NOTES = {
  notPossible: "game.fightRound.notPossible",
  alreadyDown: "game.fightRound.alreadyDown",
  noHealing: "game.fightRound.noHealing",
} as const;

function outcome(result: GameFightResult, localize: Localize): string {
  const harm = result.harm === undefined ? "" : String(result.harm);
  return [
    result.text ?? "",
    ...(result.rolls ?? []).map(({ total, against, successes, symbols, result: came }) =>
      localize(
        symbols
          ? "game.fightRound.rollSymbols"
          : successes
            ? "game.fightRound.rollSuccesses"
            : "game.fightRound.rollAgainst",
        {
          total,
          against,
          ...(symbols
            ? {
                dice: symbols.dice,
                against: symbols.against || localize("game.fightRound.noDice"),
                left: symbols.left || localize("game.fightRound.noSymbols"),
              }
            : {}),
          result: localize(RESULTS[came]),
        },
      ),
    ),
    result.works === undefined ? "" : localize(result.works ? "game.fightRound.works" : "game.fightRound.worksNot"),
    result.turned ? localize("game.fightRound.turned") : "",
    harm
      ? result.kind
        ? localize("game.fightRound.harmOf", { amount: harm, kind: result.kind })
        : localize("game.fightRound.harm", { amount: harm })
      : "",
    result.healed ? localize("game.fightRound.healed", { amount: result.healed }) : "",
    ...(result.spent ?? []).map(({ who, count, symbol, what }) =>
      localize("game.fightRound.spent", { who, count, symbol, what }),
    ),
    ...(result.points ?? []).map(({ label, by }) =>
      localize("game.fightRound.points", { label, change: `${by > 0 ? "+" : ""}${by}` }),
    ),
    result.now?.length ? localize("game.fightRound.now", { conditions: result.now.join(", ") }) : "",
    result.note ? localize(NOTES[result.note]) : "",
    result.holds ? localize("game.fightRound.holds", { what: result.holds }) : "",
    result.broke ? localize("game.fightRound.broke", { what: result.broke }) : "",
    result.falls ? localize("game.fightRound.falls") : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** The whole list, one thing a fighter did to a line, then the opponents' health. */
export function fightRoundText(round: GameFightRound, localize: Localize): string {
  const lines = round.lines.map(({ who, what, cost, answer, results }) => {
    const did = cost ? localize("game.fightRound.withCost", { what, cost }) : what;
    // Several attacks at one opponent are one entry each, under the same name.
    const came = results
      .map((result) => {
        const text = outcome(result, localize);
        return text ? localize("game.fightRound.result", { to: result.to, outcome: text }) : result.to;
      })
      .join("; ");
    const line = localize(answer ? "game.fightRound.answer" : "game.fightRound.line", { who, what: did });
    return `• ${came ? localize("game.fightRound.lineResult", { line, results: came }) : line}`;
  });
  const health = round.foes.map(({ name, left, max }) =>
    left > 0 ? localize("game.fightRound.health", { name, left, max }) : localize("game.fightRound.out", { name }),
  );
  const lasting = (round.lasting ?? []).map(({ name, items }) =>
    localize("game.fightRound.lasting", {
      name,
      items: items.join(", "),
    }),
  );
  return [
    localize("game.fightRound.title"),
    ...lines,
    ...(health.length ? [`• ${health.join("; ")}`] : []),
    ...lasting.map((line) => `• ${line}`),
  ].join("\n");
}
