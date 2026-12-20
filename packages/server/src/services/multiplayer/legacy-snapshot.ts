import type { MultiplayerFight, MultiplayerSnapshot } from "@marinara-engine/shared";

export function legacyFightOptions(options: MultiplayerFight["options"]) {
  return options
    .filter(
      (option) =>
        !option.wall &&
        !option.destinations &&
        !option.kinds &&
        !option.alterNeeded &&
        !option.upcastOnly &&
        (option.pick !== "targets" || option.targetIds.length > 0) &&
        (option.pick !== "cell" || option.cells.length > 0),
    )
    .map(({ id, label, pick, count, targetIds, cells, moves }) => ({
      id,
      label,
      pick,
      count,
      targetIds,
      cells,
      moves,
    }));
}

/** Older version 1 guests reject unknown fields. Apply to a schema-validated copy so that
 * one guest's capabilities cannot affect the host or another guest. */
export function stripAdventureFields(snapshot: MultiplayerSnapshot) {
  delete snapshot.suggestions;
  delete snapshot.scene;
  if (snapshot.round) delete snapshot.round.offer;
  if (snapshot.fight?.style === "classic" || snapshot.fight?.style === "tactical") delete snapshot.fight;
  if (snapshot.fight) {
    delete snapshot.fight.style;
    delete snapshot.fight.hands;
    snapshot.fight.options = legacyFightOptions(snapshot.fight.options);
  }
  if (snapshot.round?.ownSubmission) delete snapshot.round.ownSubmission.itemUsed;
  if (snapshot.game) {
    delete snapshot.game.adventure;
    for (const item of snapshot.game.bag) delete item.control;
  }
}
