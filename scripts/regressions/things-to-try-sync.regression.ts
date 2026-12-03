import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  mergeThingsToTry,
  parseThingsToTry,
  THINGS_TO_TRY_SETTINGS_PATH,
} from "../../packages/client/src/lib/things-to-try-progress.js";

// QC panel 4 #43: "Things to try" progress lived in one browser, so the tablet showed 4 of 10 where the computer
// showed 7 and suggested steps already done. It is kept on the server too, and the two copies merge.

const empty = { done: {}, ticked: {}, skipped: {}, explorer: {}, started: false };
const desktop = {
  done: { KW1: 0, S2: 1_000, M1: 5_000 },
  ticked: { M1: 5_000 },
  skipped: { G3: 2_000 },
  explorer: { keyboard: 3_000 },
  started: true,
};
const tablet = {
  done: { S2: 500, KW7: 4_000 },
  ticked: {},
  skipped: { G3: 9_000, P1: 7_000 },
  explorer: {},
  started: true,
};

const merged = mergeThingsToTry(tablet, desktop);
assert.deepEqual(Object.keys(merged.done).sort(), ["KW1", "KW7", "M1", "S2"], "done on either device is done");
assert.equal(merged.done.S2, 500, "the earlier time wins");
assert.equal(merged.done.KW1, 0, "a baseline task stays baseline");
assert.deepEqual(merged.ticked, { M1: 5_000 }, "a hand tick follows its task");
assert.deepEqual(merged.skipped, { G3: 2_000, P1: 7_000 }, "skipped on either device is skipped");
assert.deepEqual(merged.explorer, { keyboard: 3_000 });
assert.equal(mergeThingsToTry(empty, desktop).started, true, "a merge never resets started");
assert.equal(mergeThingsToTry(desktop, empty).started, true);
assert.deepEqual(mergeThingsToTry(desktop, desktop), desktop, "merging a copy with itself changes nothing");

// A tick whose task is no longer done on either side is dropped.
assert.deepEqual(mergeThingsToTry({ ...empty, ticked: { X: 1 } }, empty).ticked, {});

assert.deepEqual(parseThingsToTry(null), empty);
assert.deepEqual(parseThingsToTry("not json"), empty);
assert.deepEqual(parseThingsToTry(JSON.stringify(desktop)), desktop);

// The server accepts the key.
assert.equal(THINGS_TO_TRY_SETTINGS_PATH, "/app-settings/things_to_try_progress");
const routes = readFileSync(
  new URL("../../packages/server/src/routes/app-settings.routes.ts", import.meta.url),
  "utf8",
);
assert.match(routes, /"things_to_try_progress"/, "the app-settings route allows the key");

console.log("things-to-try-sync: ok");
