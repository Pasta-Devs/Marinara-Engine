// What a finished fight was, for the Game Master to tell the rest from: the same whichever rules played it.
import type { CombatSummary } from "../../types/game.js";
import type { CyaOut, CyaOutcomeKind, CyaState, CyaUnit } from "./types.js";

const FOE_OUT: Record<CyaOut, string> = {
  down: "beaten",
  dying: "beaten and dying",
  dead: "killed",
  fled: "got away",
  yielded: "gave up and is alive",
  conceded: "gave way on its own terms",
  tamed: "tamed, and follows the party now",
  bribed: "paid off and gone",
  left: "left",
  gone: "overcome",
};
const PARTY_OUT: Record<CyaOut, string> = {
  down: "knocked out",
  dying: "down and dying",
  dead: "dead, killed in this fight. They do not wake, speak or act again, not even if they are the player's own character",
  fled: "got away",
  yielded: "gave up",
  conceded: "gave in on their own terms: their player says how they leave the scene, and it is not their death",
  tamed: "left",
  bribed: "left",
  left: "lost to it",
  gone: "gone",
};
const ENDED: Record<CyaOutcomeKind, string> = {
  won: "The party won.",
  lost: "The party lost.",
  fled: "The party got away.",
  conceded: "The party gave the fight up on its own terms, and stays alive.",
  talked: "It ended in words, with nobody made to fall.",
  ended: "It broke off, with nobody the winner.",
};

const state = (unit: CyaUnit) =>
  [
    ...unit.meters
      .filter((meter) => meter.max > 0 || meter.shape === "number")
      .map((meter) => `${meter.label} ${meter.value}${meter.shape === "number" ? "" : `/${meter.max}`}`),
    ...unit.marks,
  ].join(", ");

/** What changes a throw that already lay on the table. */
const TURNS: ReadonlySet<string> = new Set(["invokes", "foes_spend", "spends"]);

/** The lines of the recap, in plain English: a prompt, not words on the screen. */
export function cyaRecapLines(fight: CyaState): string[] {
  const lines = [ENDED[fight.outcome?.kind ?? "ended"]];
  if (fight.outcome?.text) lines.push(fight.outcome.text);
  // A party that outran its hunters is told as gone from the place, not as still there with the foe at the door.
  const ran = fight.outcome?.kind === "fled";
  if (ran)
    lines.push(
      `${fight.log.some((entry) => entry.code?.startsWith("chase")) ? "It became a chase, and they won it. " : ""}They are no longer where the fight was, and nobody is on their heels: go on from where they catch their breath.`,
    );
  const foes = fight.units.filter((unit) => unit.side === "foe");
  lines.push(
    `Against: ${foes
      .map(
        (unit) =>
          `${unit.name} (${unit.out ? FOE_OUT[unit.out] : `${ran ? "left behind" : "still there"}${state(unit) ? `: ${state(unit)}` : ""}`})`,
      )
      .join("; ")}`,
  );
  /** The round somebody left the fight in, where the log still has it. */
  const outIn = (unit: CyaUnit) =>
    fight.log.filter((entry) => entry.actor === unit.id && entry.code === `out_${unit.out}`).at(-1)?.round;
  for (const unit of fight.units)
    if (unit.side === "party") {
      const when = unit.out && outIn(unit);
      // Somebody who had run has no part in what came after.
      const absent =
        when && when < fight.round ? ` in round ${when} of ${fight.round}, and did nothing in it after that` : "";
      lines.push(
        `${unit.name}${unit.helper ? " (of the story, at the party's side)" : ""}: ${[unit.out ? `${unit.spared ? "beaten, hurt and alive" : PARTY_OUT[unit.out]}${absent}` : "still standing", state(unit)].filter(Boolean).join("; ")}`,
      );
    }
  // The turns the story will want to know of, the latest last: who was struck down by whom, who broke, who ran.
  const name = (id?: string) => fight.units.find((unit) => unit.id === id)?.name ?? "";
  const told = fight.log
    .filter((entry) => (entry.text && entry.code !== "bout" ? !entry.code : entry.code === "bout"))
    .slice(-12)
    .map((entry) => `${name(entry.actor)}: ${entry.text ?? ""}`);
  if (told.length) lines.push(`Said and done: ${told.join(" / ")}`);
  // Turn by turn, so the story gives each deed to whoever did it.
  // How each came out is its last throw: what somebody spent on it, or against it, may have turned the first one round.
  const deeds: Array<{
    text: string;
    /** What they took with it, and what it marked on anybody: a bargain the story still owes, a mind that slips. */
    with?: string[];
    actor?: string;
    target?: string;
    result?: string;
    good?: boolean;
    label?: string;
  }> = [];
  for (const entry of fight.log) {
    const deed = deeds.at(-1);
    if (entry.code === "does" || entry.code === "does_so")
      deeds.push({
        with: entry.values?.with === undefined ? [] : [String(entry.values.with)],
        text: `round ${entry.round}, ${name(entry.actor)}${entry.target ? ` to ${name(entry.target)}` : ""}: ${String(entry.values?.action ?? "")}${entry.code === "does_so" && entry.values?.words ? `, in their words "${String(entry.values.words)}"` : ""}`,
        actor: entry.actor,
        target: entry.target,
      });
    else if (entry.code === "loses_turn")
      deeds.push({ text: `round ${entry.round}, ${name(entry.actor)} loses the turn` });
    else if (entry.code === "held")
      deeds.push({ text: `round ${entry.round}, ${name(entry.target)} has hold of ${name(entry.actor)} for a turn` });
    else if (entry.code === "marks" && deed?.with)
      deed.with.push(
        `${entry.actor === deed.actor ? "" : `${name(entry.actor)} `}${entry.values?.counter} ${entry.values?.by}`,
      );
    else if ((entry.code === "harm" || entry.code === "harm_rolled") && deed?.with)
      deed.with.push(`${name(entry.actor)} takes ${entry.values?.amount} harm`);
    else if (entry.code === "answered" && entry.values?.answer && deed?.actor && !deed.good)
      [deed.result, deed.good, deed.label] = [
        `beaten by ${name(deed.target)}'s ${entry.values?.answer}`,
        false,
        undefined,
      ];
    else if (entry.code?.startsWith("out_"))
      deeds.push({
        text: `${name(entry.actor)} ${entry.code === "out_yielded" ? "gives up" : entry.code === "out_fled" ? "gets away" : "is out of it"}`,
      });
    // MRPG fights write each deed as a line of its own. A foe's nerve matters only when it breaks, and its leaving says so.
    else if (entry.text && entry.code?.startsWith("marinara.") && !entry.code.startsWith("marinara.nerve"))
      deeds.push({ text: `round ${entry.round}, ${entry.text}` });
    else if (deed?.actor) {
      const own = entry.rolls?.find((roll) => roll.who === deed.actor);
      const answer = entry.rolls?.find((roll) => roll.who === deed.target);
      // Of several shots at once, one that hit is what came of it.
      const another = !!own?.good && !deed.good && own.label === deed.label;
      if (own?.result && (deed.result === undefined || another || TURNS.has(entry.code ?? "")))
        [deed.result, deed.good, deed.label] = [own.result, own.good, own.label];
      else if (answer?.good && deed.result !== undefined && deed.good !== false && TURNS.has(entry.code ?? ""))
        [deed.result, deed.good] = ["turned aside after all", false];
    }
  }
  if (deeds.length)
    lines.push(
      `Who did what, the latest last${deeds.length > 60 ? "" : " (nobody did anything else)"}: ${deeds
        .slice(-60)
        .map((deed) => {
          const more = [deed.result, ...(deed.with ?? [])].filter(Boolean).join("; ");
          return more ? `${deed.text} (${more})` : deed.text;
        })
        .join(" / ")}`,
    );
  return lines;
}

const share = (unit: CyaUnit) => {
  const meter = unit.meters.find((one) => one.tone === "good");
  return meter ? { hp: meter.value, maxHp: meter.max } : { hp: unit.out ? 0 : 1, maxHp: 1 };
};

/** The fight as the rest of the game reads the end of one. `lines` are what its rules add to the recap. */
export function cyaSummary(fight: CyaState, more: readonly string[] = []): CombatSummary {
  const kind = fight.outcome?.kind ?? "ended";
  const outcome =
    kind === "won" || kind === "talked" ? "victory" : kind === "lost" || kind === "conceded" ? "defeat" : "flee";
  return {
    outcome,
    rounds: fight.round,
    party: fight.units
      .filter((unit) => unit.side === "party")
      .map((unit) => ({
        name: unit.name,
        ...share(unit),
        ko: !!unit.out && unit.out !== "fled" && unit.out !== "conceded",
        statusEffects: unit.marks,
      })),
    enemies: fight.units
      .filter((unit) => unit.side === "foe")
      .map((unit) => ({
        name: unit.name,
        defeated: unit.out === "down" || unit.out === "dying" || unit.out === "dead" || unit.out === "gone",
        ...share(unit),
        ...(unit.out === "yielded" || unit.out === "conceded"
          ? { left: "surrendered" as const }
          : unit.out === "tamed"
            ? { left: "tamed" as const }
            : unit.out === "fled" || unit.out === "left" || unit.out === "bribed"
              ? { left: "fled" as const }
              : {}),
      })),
    cya: { kind, lines: [...cyaRecapLines(fight), ...more] },
  };
}
