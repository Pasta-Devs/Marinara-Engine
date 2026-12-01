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

// The repair dialog's own check names what is missing instead of "JSON is valid".
const { validateJson } = await import("../../../packages/client/src/components/game/game-json-check.js");
assert.deepEqual(validateJson("```json\n{}\n```", "game_setup"), {
  valid: false,
  parsed: {},
  missing: ["storyArc", "worldOverview", "plotTwists", "startingNpcs"],
});
assert.equal(validateJson("{}").valid, true, "other repairs only need JSON that parses");
assert.equal(validateJson("{ nope", "game_setup").valid, false);
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.match(
  en["ui.game.gamejsonrepairmodal.missingFields"] ?? "",
  /\{\{fields\}\}/u,
  "the dialog names the missing ones",
);
// The server rejects the same payload with the same list.
const { validateGameSetupPayload } = await import("../../../packages/server/src/routes/game.routes.js");
assert.match(validateGameSetupPayload({ storyArc: "a" }) ?? "", /missing: worldOverview, plotTwists, startingNpcs\./u);
assert.equal(
  validateGameSetupPayload({ storyArc: "a", worldOverview: "w", plotTwists: ["t"], startingNpcs: [{ name: "Ada" }] }),
  null,
);

console.info("Game setup repair: the dialog and the server agree on the required fields.");
