// Chat settings on a computer or an iPad sideways rendered every section as it opened (about 900 elements and two
// dozen requests), and stuttered for seconds (panel #24). Now only the sections that fill the first screen render
// before the first paint; the rest wait as light stand-ins until the tap has settled, a scroll, a search, a jump or Tab.
// These checks cover which sections count as the first screen and how a section, once rendered, stays rendered.
import assert from "node:assert/strict";

const { createSlotsApi, pickFirstScreenSections } =
  await import("../../../packages/client/src/features/chat-settings/lib/section-slots.js");

const candidates = [
  { id: "agents", estimate: 160, domOrder: 30 },
  { id: "model", estimate: 160, domOrder: 10 },
  { id: "persona", estimate: 44, domOrder: 20 },
  { id: "memory", estimate: 160, domOrder: 40 },
  { id: "translation", estimate: 44, domOrder: 50 },
];
const none = () => false;

assert.deepEqual(
  pickFirstScreenSections(candidates, [], none, 10_000),
  ["model", "persona", "agents", "memory", "translation"],
  "a tall window renders every section, in the order the page shows them",
);
assert.deepEqual(
  pickFirstScreenSections(candidates, [], none, 300),
  ["model", "persona", "agents"],
  "sections are taken until their estimated heights fill the screen (the last one may run past it)",
);
assert.deepEqual(
  pickFirstScreenSections(candidates, ["memory", "translation"], none, 300),
  ["memory", "translation", "model"],
  "the saved arrangement comes before the default order",
);
assert.deepEqual(
  pickFirstScreenSections(candidates, [], (id) => id === "model" || id === "persona", 300),
  ["agents", "memory"],
  "hidden sections, and sections left out of the Quick view, never take first-screen room",
);
assert.deepEqual(pickFirstScreenSections([], [], none, 900), [], "an empty list picks nothing");

const slots = createSlotsApi();
let updates = 0;
slots.store.subscribe(() => updates++);
slots.render(["model", "persona"], "now");
assert.deepEqual(slots.store.getState().rendered, { model: "now", persona: "now" }, "the first screen renders now");
slots.render(["model", "persona", "agents", "memory"], "later");
assert.deepEqual(
  slots.store.getState().rendered,
  { model: "now", persona: "now", agents: "later", memory: "later" },
  "the later batch adds the rest and leaves the first screen as it was",
);
slots.render(["agents"], "now");
assert.equal(slots.store.getState().rendered.agents, "later", "a rendered section is never rendered again");
assert.equal(updates, 2, "asking again for sections already rendered changes nothing");

console.log("Chat settings renders the first screen first and keeps each section once rendered.");
