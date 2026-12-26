// The Pulse and RGB accents while nobody uses the app (#11698): the ticks stop with the 30-second rest, the colour on
// screen stays, and the first tick after the rest is one step from it. The cases that brought the steady accent back
// before still do.
import assert from "node:assert/strict";
import {
  accentMotion,
  createAccentClock,
  gradientAccentAt,
  solidAccentAt,
} from "../../../packages/client/src/lib/accent-animation.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const TICK_MS = 500;
const using = { canRun: true, typing: false, resting: false };

await runNamedCases([
  {
    name: "the rest and a focused text field hold the colour; a window nobody can see goes back to the steady accent",
    run() {
      assert.equal(accentMotion(using), "run");
      assert.equal(accentMotion({ ...using, resting: true }), "hold");
      assert.equal(accentMotion({ ...using, typing: true }), "hold");
      // canRun is false for a hidden or unfocused window, reduced motion and a fight on screen, rested or not.
      assert.equal(accentMotion({ ...using, canRun: false }), "steady");
      assert.equal(accentMotion({ ...using, canRun: false, resting: true }), "steady");
    },
  },
  {
    name: "the accent goes on after a rest from the colour it held",
    run() {
      const stops = ["#ff4d6d", "#ffe66d", "#3a86ff"];
      for (const colorAt of [
        (time: number) => solidAccentAt("#ec4b97", time),
        (time: number) => gradientAccentAt(stops, time),
      ]) {
        // Rests that end in every part of the 7.2 and 18 second cycles, an hour long, and two in a row.
        for (const rests of [[1_800], [3_600], [9_250], [3_600_000], [40_000, 71_300]]) {
          let page = 12_345;
          let undisturbed = page;
          const clock = createAccentClock(() => page);
          for (const rest of rests) {
            for (let tick = 0; tick < 3; tick += 1) {
              page += TICK_MS;
              undisturbed += TICK_MS;
              assert.equal(colorAt(clock.tick()), colorAt(undisturbed), "in use, the colour follows the clock");
            }
            // The rest begins between two ticks, and the first input ends it.
            page += 180;
            clock.rest();
            page += rest;
            clock.wake();
          }
          page += TICK_MS;
          undisturbed += TICK_MS;
          assert.equal(
            colorAt(clock.tick()),
            colorAt(undisturbed),
            `one step on after a rest of ${rests.join(", ")} ms`,
          );
        }
      }
    },
  },
  {
    name: "two rests with no tick between them, while a text field has the focus, count once each",
    run() {
      let page = 1_000;
      const clock = createAccentClock(() => page);
      const held = clock.tick();
      for (const [rest, wake] of [
        [31_000, 40_000],
        [70_000, 80_000],
      ] as const) {
        page = rest;
        clock.rest();
        page = wake;
        clock.wake();
      }
      page += TICK_MS;
      assert.equal(clock.tick(), held + TICK_MS);
    },
  },
  {
    name: "input without a rest before it changes nothing",
    run() {
      let page = 1_000;
      const clock = createAccentClock(() => page);
      page += TICK_MS;
      clock.tick();
      page += 250;
      clock.wake();
      page += 250;
      assert.equal(clock.tick(), page);
    },
  },
]);
