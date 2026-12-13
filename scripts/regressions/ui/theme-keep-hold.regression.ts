// QC panel 8, V-95: "Keep this theme?" waits while the app is in use, as the guide says. Moving the pointer and
// scrolling count (looking around a chat is mostly reading), the hold lasts a while after the last move, Esc never
// holds it, and it never holds past the budget.
import assert from "node:assert/strict";
import {
  KEEP_ACTIVITY_EVENTS,
  KEEP_ACTIVITY_HOLD_BUDGET_MS,
  KEEP_ACTIVITY_HOLD_MS,
  createKeepActivityHold,
} from "../../../packages/client/src/lib/theme-safety.js";

assert.ok(KEEP_ACTIVITY_EVENTS.includes("pointermove"));
assert.ok(KEEP_ACTIVITY_EVENTS.includes("scroll"));

let now = 0;
let nextId = 1;
const timers = new Map<number, { at: number; run: () => void }>();
const clock = {
  now: () => now,
  setTimeout: (run: () => void, ms: number) => {
    const id = nextId++;
    timers.set(id, { at: now + ms, run });
    return id;
  },
  clearTimeout: (id: number) => void timers.delete(id),
};
const advance = (ms: number) => {
  const end = now + ms;
  for (;;) {
    const due = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    now = due[1].at;
    timers.delete(due[0]);
    due[1].run();
  }
  now = end;
};

const states: boolean[] = [];
const hold = createKeepActivityHold((paused) => states.push(paused), clock);
const event = (type: string, key?: string) => ({ type, key }) as unknown as Event;

hold.onActivity(event("pointermove"));
assert.deepEqual(states, [true], "moving the pointer holds the countdown");
advance(KEEP_ACTIVITY_HOLD_MS - 1000);
hold.onActivity(event("scroll"));
advance(KEEP_ACTIVITY_HOLD_MS - 1000);
assert.deepEqual(states, [true], "still held while the person keeps looking");
advance(2000);
assert.deepEqual(states, [true, false], "runs again after a quiet while");

hold.onActivity(event("keydown", "Escape"));
assert.deepEqual(states, [true, false], "Esc never holds it");

// The budget: constant use still lets the countdown run in the end.
for (let spent = 0; spent <= KEEP_ACTIVITY_HOLD_BUDGET_MS + 5000; spent += 1000) {
  hold.onActivity(event("pointermove"));
  advance(1000);
}
assert.equal(states.at(-1), false, "past the budget the countdown runs");
hold.stop();

console.log("theme-keep-hold: ok");
