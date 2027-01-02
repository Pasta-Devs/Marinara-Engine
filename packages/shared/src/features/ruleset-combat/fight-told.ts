// What happened in a fight, in a few lines for whoever writes the story after it. Without them the Game Master knew who
// won and made up the rest: a shot that was never fired, two goblins who got away.
import type { RulesetCombatEvent } from "./types.js";

/** The rounds told blow by blow: the end of a long fight matters most. */
const ROUNDS = 6;
const LINE = 420;

/** One line per round, oldest first; empty for a fight in which nobody did anything. */
export function rulesetFightTold(
  events: ReadonlyArray<{ type: string }>,
  nameOf: (id: string) => string | undefined,
  /** A condition as the story may say it: who shifted into war form was told as fighting in human shape. Left out, conditions go untold. */
  conditionOf?: (id: string) => string | undefined,
): string[] {
  const rounds: Array<{ round: number; said: string[] }> = [{ round: 1, said: [] }];
  // The blow that landed as a critical hit, until its damage is told: "source/target".
  let critical = "";
  let hurt: { key: string; at: number; dealt: number; text: (dealt: number) => string } | undefined;
  const say = (text: string) => {
    hurt = undefined;
    rounds.at(-1)!.said.push(text);
  };
  for (const event of events as ReadonlyArray<RulesetCombatEvent>) {
    const who = (id: string | undefined) => (id && nameOf(id)) || "somebody";
    if (event.type === "round") {
      hurt = undefined;
      if (event.round > rounds.at(-1)!.round) rounds.push({ round: event.round, said: [] });
    } else if (event.type === "attack") {
      critical = event.outcome === "critical" ? `${event.actorId}/${event.targetId}` : "";
      if (event.outcome === "miss") say(`${who(event.actorId)} missed ${who(event.targetId)} with ${event.label}`);
    } else if (event.type === "damage") {
      if (event.dealt <= 0) {
        say(
          `${event.label ?? "a blow"}${event.sourceId ? ` from ${who(event.sourceId)}` : ""} did not hurt ${who(event.targetId)}`,
        );
        continue;
      }
      // The parts of one blow, and blows of a kind in a row, are one.
      const key = `${event.sourceId}/${event.targetId}/${event.label}`;
      const said = rounds.at(-1)!.said;
      if (hurt?.key === key) {
        hurt.dealt += event.dealt;
        said[hurt.at] = hurt.text(hurt.dealt);
        continue;
      }
      const { sourceId, targetId, label } = event;
      // (which boxes of a wound track it fills)
      const kind = event.pool?.kind ? ` ${event.pool.kind}` : "";
      // Told as any other hit, a critical one looked like damage past the weapon's most.
      const great = critical === `${sourceId}/${targetId}` ? ", a critical hit" : "";
      const text = (dealt: number) =>
        sourceId && sourceId !== targetId
          ? `${who(sourceId)} hurt ${who(targetId)} with ${label ?? "a blow"} (${dealt}${kind}${great})`
          : `${who(targetId)} took ${dealt}${kind} from ${label ?? "what ailed them"}`;
      hurt = { key, at: said.length, dealt: event.dealt, text };
      said.push(text(event.dealt));
    } else if (event.type === "heal") {
      const back = event.amount;
      // (the roll may have been more than they had lost)
      if (back > 0)
        say(
          `${who(event.sourceId ?? event.targetId)} healed ${who(event.targetId)} (by up to ${back}, now ${event.health} of ${event.maxHealth})`,
        );
    } else if (event.type === "condition") {
      const label = event.active && event.reason === "applied" ? conditionOf?.(event.condition) : undefined;
      if (label) say(`${who(event.targetId)} is now: ${label}`);
    } else if (event.type === "down") say(`${who(event.actorId)} went down`);
    else if (event.type === "defeated") say(`${who(event.actorId)} was out of the fight`);
    else if (event.type === "morale") {
      // One shot in the back was told as rushing in.
      if (event.outcome === "flee") say(`${who(event.actorId)} lost heart and ran`);
      else if (event.outcome === "surrender") say(`${who(event.actorId)} gave up`);
    } else if (event.type === "fled") say(`${who(event.actorId)} got away`);
  }
  const told = rounds.filter((one) => one.said.length > 0);
  return told.slice(-ROUNDS).map(({ round, said }) => {
    let line = said.join("; ");
    // The end of a crowded round says how it came out.
    if (line.length > LINE) line = `… ${line.slice(line.indexOf("; ", line.length - LINE) + 2)}`;
    return `Round ${round}: ${line}.`;
  });
}

/** Who of these never began a turn or answered: they did nothing at all, whatever the story would like. */
export function rulesetNeverActed(events: ReadonlyArray<{ type: string }>, ids: readonly string[]): string[] {
  const acted = new Set(
    (events as ReadonlyArray<RulesetCombatEvent>).flatMap((event) =>
      event.type === "turn" || event.type === "attack" ? [event.actorId] : [],
    ),
  );
  return ids.filter((id) => !acted.has(id));
}
