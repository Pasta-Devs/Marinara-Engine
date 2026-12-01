import assert from "node:assert/strict";

// Phone panel p8-05: the schedules page showed today highlighted but its editor hidden until another day was
// picked. It now opens with today's editor expanded, matching the highlighted day.
const { scheduleStartDay, scheduleDayName } =
  await import("../../../packages/client/src/components/chat/schedule-start-day.js");

const wednesday = new Date(2026, 11, 2, 12);
assert.equal(scheduleDayName(wednesday), "Wednesday");
assert.equal(scheduleDayName(new Date(2026, 11, 6, 12)), "Sunday", "the week starts on Monday");
assert.equal(scheduleStartDay(null, true, wednesday), "Wednesday", "the schedules page opens with today's editor");
assert.equal(scheduleStartDay("Friday", true, wednesday), "Friday", "a day asked for wins");
assert.equal(scheduleStartDay(undefined, false, wednesday), null, "the dialog still opens folded");

console.info("Phone schedule editor: today is editable at once.");
