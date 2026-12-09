// Chat settings on a computer or an iPad sideways rendered every section as it opened (about 900 elements and two
// dozen requests), and stuttered for seconds (panel #24). Now only the sections that fill the first screen render
// before the first paint; the rest wait as light stand-ins until the tap has settled, a scroll, a search, a jump or Tab.
// These checks cover which sections count as the first screen and how a section, once rendered, stays rendered.
import assert from "node:assert/strict";

const {
  createSlotsApi,
  pickFirstScreenSections,
  pickMobileFirstScreenSections,
  registerOpenChatSettingsSlots,
  renderChatSettingsSlotSections,
  chatSettingsBodiesWanted,
  showChatSettingsBodies,
} = await import("../../../packages/client/src/features/chat-settings/lib/section-slots.js");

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

// Phones and tablets upright (panel 4 #12): every section mounted as the sheet opened on its Quick page, with the
// requests behind it. The first screen there is what the sheet's view shows.
const mobileIds = ["connection", "prompt-preset", "roleplay-persona", "lorebooks", "agents", "translation"];
const defaultPinned = (id: string) => id === "connection" || id === "prompt-preset" || id === "lorebooks";
assert.deepEqual(
  pickMobileFirstScreenSections(mobileIds, "quick", null, defaultPinned, none),
  ["connection", "prompt-preset", "roleplay-persona", "lorebooks"],
  "the Quick page renders its pinned sections and the persona, and nothing else",
);
assert.deepEqual(
  pickMobileFirstScreenSections(mobileIds, "quick", null, (id) => id === "agents", none),
  ["roleplay-persona", "agents"],
  "pins of your own fill the Quick page, and the persona row stays",
);
assert.deepEqual(
  pickMobileFirstScreenSections(mobileIds, "all", null, defaultPinned, (id) => id === "translation"),
  ["connection", "prompt-preset", "roleplay-persona", "lorebooks", "agents"],
  "All settings renders every row but the hidden ones",
);
assert.deepEqual(
  pickMobileFirstScreenSections(mobileIds, "page", "agents", defaultPinned, none),
  ["agents"],
  "a section's page renders that section only",
);
assert.deepEqual(
  pickMobileFirstScreenSections(mobileIds, "page", "gone", defaultPinned, none),
  [],
  "a page for a section that is not waiting renders nothing more",
);

// A jump from Find a setting renders the section it goes to, not every waiting one (it used to render them all,
// and a single typed letter in the search did the same to show On/Off beside the results).
const jumpSlots = createSlotsApi();
const unregister = registerOpenChatSettingsSlots(jumpSlots);
renderChatSettingsSlotSections(["agents"]);
assert.deepEqual(
  jumpSlots.store.getState().rendered,
  { agents: "now" },
  "a jump renders only its section, with its body",
);
unregister();
renderChatSettingsSlotSections(["memory"]);
const lateSlots = createSlotsApi();
registerOpenChatSettingsSlots(lateSlots);
assert.deepEqual(
  lateSlots.store.getState().rendered,
  { memory: "now" },
  "a jump made while Chat settings is still opening (Ctrl+K) renders its section once the list is there",
);
assert.deepEqual(jumpSlots.store.getState().rendered, { agents: "now" }, "a closed Chat settings is left alone");

// A jump to a far section first draws the sections above it (QC panel 6: drawn as the list scrolled past them, they
// pushed the found section off screen for a moment). That is for the open Chat settings only.
const aroundSlots = createSlotsApi();
const unregisterAround = registerOpenChatSettingsSlots(aroundSlots);
renderChatSettingsSlotSections(["model", "persona"], true);
assert.deepEqual(
  aroundSlots.store.getState().rendered,
  { model: "now", persona: "now" },
  "the sections above a jump render now, with their bodies",
);
unregisterAround();
renderChatSettingsSlotSections(["translation"], true);
const nextSlots = createSlotsApi();
registerOpenChatSettingsSlots(nextSlots);
assert.deepEqual(nextSlots.store.getState().rendered, {}, "with no Chat settings open, nothing waits for the next one");
showChatSettingsBodies(["model", "persona"]);
assert.deepEqual([...chatSettingsBodiesWanted.getState()], ["model", "persona"], "their bodies are asked to show");
showChatSettingsBodies(null);
assert.equal(chatSettingsBodiesWanted.getState().size, 0, "once the jump is over, a later open waits as usual");

console.log("Chat settings renders the first screen first and keeps each section once rendered.");
