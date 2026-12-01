import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Phone panel p8-05: the schedules page showed today highlighted but its editor hidden until another day was
// picked, Add activity sat a screen below the day view, and Save scrolled away at the top.
const source = readFileSync(
  new URL("../../../packages/client/src/components/chat/CharacterScheduleEditorModal.tsx", import.meta.url),
  "utf8",
).replace(/\r\n?/gu, "\n");
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");

assert.match(
  source,
  /initialDay \?\? \(embedded \? CONVERSATION_SCHEDULE_DAYS\[\(new Date\(\)\.getDay\(\) \+ 6\) % 7\]! : null\)/u,
  "the schedules page opens with today's editor expanded, matching the highlighted day",
);
assert.match(source, /className="ov-day__add" onClick=\{\(\) => onAdd\(shownDay\)\}/u, "Add activity sits beside the day's name");
assert.match(
  css,
  /@container ov-sched \(max-width: 32rem\) \{[^}]*\}\s*\/\*[^*]*\*\/\s*\.ov-schedEd > div:last-child \{\s*position: sticky;/u,
  "the Save row stays in reach on a phone",
);

console.info("Phone schedule editor: today is editable at once, Add activity is by the day view, Save stays in reach.");
