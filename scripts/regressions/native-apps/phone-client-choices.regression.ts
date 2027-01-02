// What the client offers when it runs on a phone's own core (RUNS_ON_PHONE), where a page shows it only in part: the
// introduction's way to a character without the card browser, LinkAPI's place among the services, and a saved Dottore
// style. e2e/web-core-bed/phone-client.bed.ts looks at the screens themselves.
import assert from "node:assert/strict";
import "../fixtures/vite-module-shim.js";
import type { IntroductionSnapshot } from "../../../packages/client/src/lib/ai-introduction-cards.js";

// The phone app's mark, which this one module reads as it loads. The rest loads without a page, as in every regression.
Object.assign(globalThis, { document: { querySelector: () => ({ getAttribute: () => "phone" }) } });
const { RUNS_ON_PHONE } = await import("../../../packages/client/src/lib/build-flags.js");
Reflect.deleteProperty(globalThis, "document");
assert.equal(RUNS_ON_PHONE, true);
const { chooseInIntroduction, INTRODUCTION_CARDS, introductionCard, isCardDone, nextCard, previousCard } =
  await import("../../../packages/client/src/lib/ai-introduction-cards.js");
const { freshIntroduction, withMadeInIntroduction } =
  await import("../../../packages/client/src/lib/ai-introduction-state.js");
const { getMariAppearancePack, MARI_APPEARANCE_PACKS } =
  await import("../../../packages/client/src/lib/mari-work-animations.js");
const { SERVICE_GROUPS } = await import("../../../packages/client/src/components/modals/create-connection/shared.js");
const { normalizeChatWidgetPreset } = await import("../../../packages/client/src/stores/ui.store.js");

// Whoever does not write a character sees the websites, then brings a card file, and goes on once it is imported.
const app: IntroductionSnapshot = {
  panels: [],
  modal: null,
  cardBrowser: false,
  editorDirty: false,
  connections: [],
  anyAccount: false,
  characters: 0,
  conversations: false,
  chat: null,
  typed: false,
  seen: false,
  failed: false,
};
let state = freshIntroduction("running");
while (!introductionCard(state).choices?.some(({ choose }) => choose.character === "pick")) {
  state = nextCard(state, app);
}
state = chooseInIntroduction(state, { character: "pick" }, app);
assert.equal(introductionCard(state).id, "pick-websites");
state = nextCard(state, app);
assert.equal(introductionCard(state).id, "pick-file");
assert.equal(isCardDone(state, app), false);
state = withMadeInIntroduction(state, "character", "imported")!;
assert.equal(isCardDone(state, { ...app, modal: "import-character" }), false, "the window still says something");
assert.equal(isCardDone(state, app), true);
assert.equal(introductionCard(nextCard(state, app)).id, "pick-done");
assert.deepEqual(
  INTRODUCTION_CARDS.filter((card) => card.place === "browser").map((card) => card.id),
  [],
  "no card points into the card browser",
);
// A place saved in the card browser goes on at the websites, and Back leaves them at once.
const browserCards = ["pick-open", "pick-search", "pick-import", "pick-as-character"];
for (const [index, card] of browserCards.entries()) {
  const trail = ["character-choice", ...browserCards.slice(0, index)];
  const saved = { ...freshIntroduction("running"), card, choices: { character: "pick" as const }, trail };
  assert.equal(introductionCard(saved).id, "pick-websites", card);
  assert.equal(introductionCard(nextCard(saved, app)).id, "pick-file", card);
  assert.equal(introductionCard(previousCard(saved, app)).id, "character-choice", card);
}

// LinkAPI stands once, among all the others, which the window sorts by name.
assert.deepEqual(
  SERVICE_GROUPS.filter((group) => group.services.includes("linkapi")).map((group) => group.id),
  ["all"],
);

// A saved Dottore choice shows the usual look.
assert.equal(normalizeChatWidgetPreset("dottore"), "default");
assert.equal(normalizeChatWidgetPreset("mari"), "mari");
assert.ok(!MARI_APPEARANCE_PACKS.some((pack) => pack.id === "dottore"));
assert.equal(getMariAppearancePack("dottore").id, "basic");

console.log("Phone client choices regression checks passed.");
