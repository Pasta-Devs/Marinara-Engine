// VN turns never moved the game's clock unless the Scene Analyzer read a new time of day from the narration, so an hour of
// talk left the clock where it was. Every Game Master turn out of a fight now takes the span its [time:] tag names, or a
// talk's. The Game Master also never read where the party was next to the time, nor heard that a map move had just
// taken it somewhere new.
import assert from "node:assert/strict";
import {
  gameTimeFromLabel,
  GAME_TURN_SPANS,
  addMinutes,
  createInitialTime,
  gameTurnMinutes,
} from "../../../packages/server/src/services/game/time.service.js";
import { buildGmFormatReminder, gameMapPlaceLabel } from "../../../packages/server/src/services/game/gm-prompts.js";

assert.equal(gameTurnMinutes("They talk by the fire."), GAME_TURN_SPANS.talk, "a turn with no tag is a talk");
assert.equal(gameTurnMinutes('You search the study. [time: took="search"]'), 25);
assert.equal(gameTurnMinutes("[time: took='sleep']"), 480, "single quotes are read too");
assert.equal(gameTurnMinutes('[time: took="Travel"]'), 120, "the kind is read in any case");
assert.equal(
  gameTurnMinutes('[time: took="moment"] then [time: took="explore"]'),
  30,
  "the longest span wins when a reply names two",
);
assert.equal(gameTurnMinutes('[time: took="forever"]'), GAME_TURN_SPANS.talk, "an unknown kind falls back to a talk");
assert.equal(gameTurnMinutes('[time: took="constructor"]'), GAME_TURN_SPANS.talk, "prototype names are not kinds");
assert.deepEqual(addMinutes({ day: 1, hour: 23, minute: 50 }, gameTurnMinutes("")), { day: 2, hour: 0, minute: 5 });
assert.deepEqual(addMinutes(createInitialTime(), GAME_TURN_SPANS.sleep), { day: 1, hour: 16, minute: 0 });

// The Game Master reads the clock and the party's one place in its current state, and hears when the party just arrived.
const reminder = (extra: Record<string, unknown>) =>
  buildGmFormatReminder({
    gameActiveState: "exploration",
    sessionNumber: 1,
    map: null,
    partyNames: ["Mari"],
    playerName: "Player",
    gameTime: "Day 2, 14:20 (afternoon)",
    ...extra,
  });
assert.match(reminder({}), /\[time: took="moment\|talk\|/u, "the reminder teaches the time tag");
assert.match(
  reminder({ gameWhere: { place: "Old Mill", justArrived: false } }),
  /Time Day 2, 14:20 \(afternoon\) \| Where Old Mill/u,
);
assert.doesNotMatch(reminder({ gameWhere: { place: "Old Mill", justArrived: false } }), /just arrived/u);
assert.match(
  reminder({ gameWhere: { place: "Old Mill", justArrived: true } }),
  /The party has just arrived at Old Mill\. This turn takes place there/u,
);
assert.equal(
  gameMapPlaceLabel({
    type: "node",
    name: "Vale",
    partyPosition: "n2",
    nodes: [
      { id: "n1", label: "Inn" },
      { id: "n2", label: "Old Mill" },
    ],
  } as unknown as Parameters<typeof gameMapPlaceLabel>[0]),
  "Old Mill",
);
assert.equal(
  gameMapPlaceLabel({
    type: "grid",
    name: "Vale",
    partyPosition: { x: 1, y: 0 },
    cells: [{ x: 1, y: 0, label: "Ford" }],
  } as unknown as Parameters<typeof gameMapPlaceLabel>[0]),
  "Ford",
);

// A game whose clock was never set starts from the tracker's hour.
assert.deepEqual(gameTimeFromLabel("10:00"), { day: 1, hour: 10, minute: 0 });
assert.deepEqual(gameTimeFromLabel("Day 3, 21:40 (evening)"), { day: 3, hour: 21, minute: 40 });
assert.equal(gameTimeFromLabel("dusk"), null);
assert.equal(gameTimeFromLabel("25:00"), null);
