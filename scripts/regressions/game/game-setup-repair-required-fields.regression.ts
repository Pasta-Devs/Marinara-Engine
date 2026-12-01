import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findMissingGameSetupFields } from "../../../packages/shared/src/utils/game-setup-required.js";

// Phone panel p8-09: the repair dialog said "JSON is valid." above `{}` while the server rejected it for missing
// fields. Both now use one list of required setup fields.
assert.deepEqual(findMissingGameSetupFields({}), ["storyArc", "worldOverview", "plotTwists", "startingNpcs"]);
assert.deepEqual(findMissingGameSetupFields(null), ["storyArc", "worldOverview", "plotTwists", "startingNpcs"]);
assert.deepEqual(
  findMissingGameSetupFields({
    storyArc: "arc",
    worldOverview: "world",
    plotTwists: ["twist"],
    startingNpcs: [{ name: "Ada" }, { name: " " }],
  }),
  ["startingNpcs[1].name"],
);
assert.deepEqual(
  findMissingGameSetupFields({ storyArc: "a", worldOverview: "w", plotTwists: ["t"], startingNpcs: [{ name: "Ada" }] }),
  [],
);

const modal = readFileSync(
  new URL("../../../packages/client/src/components/game/GameJsonRepairModal.tsx", import.meta.url),
  "utf8",
);
assert.match(modal, /findMissingGameSetupFields\(parsed\)/u, "the dialog checks required setup fields as you edit");
assert.match(modal, /ui\.game\.gamejsonrepairmodal\.missingFields/u, "and names the missing ones");
const routes = readFileSync(new URL("../../../packages/server/src/routes/game.routes.ts", import.meta.url), "utf8");
assert.match(routes, /const missing = findMissingGameSetupFields\(setupData\);/u, "the server uses the same list");

console.info("Game setup repair: the dialog and the server agree on the required fields.");
