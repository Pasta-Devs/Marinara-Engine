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
  setTimeOfDay,
} from "../../../packages/server/src/services/game/time.service.js";
import { buildGmFormatReminder, gameMapPlaceLabel } from "../../../packages/server/src/services/game/gm-prompts.js";
import { lastGameMasterReplyExtra } from "../../../packages/server/src/services/game/game-memories.service.js";
import { runNamedCases } from "../fixtures/named-cases.js";

await runNamedCases([
  {
    name: "a label read from a reply does not count its turn's minutes twice",
    run: () => {
      const at = (day: number, hour: number, minute: number) => ({ day, hour, minute });
      // Slept from 23:30 to 07:30 by the turn's own tag: "dawn" is already passed.
      assert.deepEqual(setTimeOfDay(at(2, 7, 30), "dawn", { turnMinutes: 480 }), at(2, 7, 30));
      // A talk from 19:50 to 20:05: the sunset the narration told is already passed.
      assert.deepEqual(setTimeOfDay(at(1, 20, 5), "evening", { turnMinutes: 15 }), at(1, 20, 5));
      // An untagged reply from 23:30 that reaches dawn still moves to the next morning.
      assert.deepEqual(setTimeOfDay(at(1, 23, 45), "dawn", { turnMinutes: 15 }), at(2, 6, 0));
      assert.deepEqual(setTimeOfDay(at(1, 21, 15), "midnight", { turnMinutes: 15 }), at(2, 0, 0));
      assert.deepEqual(setTimeOfDay(at(1, 9, 15), "evening", { turnMinutes: 15 }), at(1, 18, 0));
      // A label for a time of day already behind the clock does not jump to the next day's.
      assert.deepEqual(setTimeOfDay(at(1, 21, 45), "evening", { turnMinutes: 15 }), at(1, 21, 45));
      assert.deepEqual(setTimeOfDay(at(3, 10, 15), "dawn", { turnMinutes: 15 }), at(3, 10, 15));
      // A regeneration adds no minutes: the label alone rolls over as before.
      assert.equal(setTimeOfDay(at(1, 20, 5), "evening").day, 2);
    },
  },
  {
    name: "a turn takes the span its time tag names, or a talk's",
    run: () => {
      assert.equal(gameTurnMinutes("They talk by the fire."), GAME_TURN_SPANS.talk, "a turn with no tag is a talk");
      assert.equal(gameTurnMinutes('You search the study. [time: took="search"]'), 25);
      assert.equal(gameTurnMinutes("[time: took='sleep']"), 480, "single quotes are read too");
      assert.equal(gameTurnMinutes('[time: took="Travel"]'), 120, "the kind is read in any case");
      assert.equal(
        gameTurnMinutes('[time: took="moment"] then [time: took="explore"]'),
        30,
        "the longest span wins when a reply names two",
      );
      assert.equal(
        gameTurnMinutes('[time: took="forever"]'),
        GAME_TURN_SPANS.talk,
        "an unknown kind falls back to a talk",
      );
      assert.equal(
        gameTurnMinutes('[time: took="constructor"]'),
        GAME_TURN_SPANS.talk,
        "prototype names are not kinds",
      );
      assert.deepEqual(addMinutes({ day: 1, hour: 23, minute: 50 }, gameTurnMinutes("")), {
        day: 2,
        hour: 0,
        minute: 5,
      });
      assert.deepEqual(addMinutes(createInitialTime(), GAME_TURN_SPANS.sleep), { day: 1, hour: 16, minute: 0 });
    },
  },
  {
    name: "the Game Master reads the clock, the one place and an arrival",
    run: () => {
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
    },
  },
  {
    name: "a clock never set starts from the tracker's hour, 12- or 24-hour",
    run: () => {
      // A game whose clock was never set starts from the tracker's hour.
      assert.deepEqual(gameTimeFromLabel("10:00"), { day: 1, hour: 10, minute: 0 });
      assert.deepEqual(gameTimeFromLabel("Day 3, 21:40 (evening)"), { day: 3, hour: 21, minute: 40 });
      assert.equal(gameTimeFromLabel("dusk"), null);
      assert.equal(gameTimeFromLabel("25:00"), null);
      // (a 12-hour label means the same hour as its 24-hour one)
      for (const [twelve, twentyFour] of [
        ["2:30 PM", "14:30"],
        ["12:00 AM", "00:00"],
        ["12:15 pm", "12:15"],
        ["Day 2, 9:05 a.m.", "Day 2, 09:05"],
      ] as const)
        assert.deepEqual(gameTimeFromLabel(twelve), gameTimeFromLabel(twentyFour), twelve);
      assert.equal(gameTimeFromLabel("13:00 PM"), null);
    },
  },
  {
    name: "arrivals and weeks are read against the last saved Game Master reply",
    run: () => {
      // An arrival and a new week are read against the last Game Master reply before the turn, so a retry or a regeneration
      // reads the same one.
      const messages = [
        {
          id: "g1",
          role: "assistant",
          content: "The road.",
          extra: JSON.stringify({ gameTurnTold: { mapAt: "n1", bondWeek: 0 } }),
        },
        { id: "u1", role: "user", content: "We go on." },
        {
          id: "g2",
          role: "assistant",
          content: "The mill.",
          extra: JSON.stringify({ gameTurnTold: { mapAt: "n2", bondWeek: 1 } }),
        },
      ];
      assert.deepEqual(lastGameMasterReplyExtra(messages)?.gameTurnTold, { mapAt: "n2", bondWeek: 1 });
      assert.deepEqual(lastGameMasterReplyExtra(messages, { replacingMessageId: "g2" })?.gameTurnTold, {
        mapAt: "n1",
        bondWeek: 0,
      });
      assert.equal(lastGameMasterReplyExtra(messages, { replacingMessageId: "g1" }), null);
      assert.deepEqual(
        lastGameMasterReplyExtra(messages, { continuingMessageId: "g2" })?.gameTurnTold,
        { mapAt: "n2", bondWeek: 1 },
        "a continued reply told this turn already",
      );
      const withSummary = [...messages, { id: "f1", role: "assistant", content: "The fight is over." }];
      assert.deepEqual(
        lastGameMasterReplyExtra(withSummary)?.gameTurnTold,
        { mapAt: "n2", bondWeek: 1 },
        "a reply without the marker, such as a fight summary, is skipped",
      );
    },
  },
]);
